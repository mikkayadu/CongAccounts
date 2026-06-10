import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PdfParserService } from './pdf-parser.service';
import {
  CompletedExpenditure,
  MatchedLodgement,
  ParsedStatement,
  ParsedTransaction,
  PendingWithdrawal,
  UnmatchedLodgement,
} from './types';

const RESOLVED_DONATION = 588;

@Injectable()
export class BankStatementService {
  private readonly logger = new Logger(BankStatementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly parser: PdfParserService,
  ) {}

  async parseStatement(buffer: Buffer): Promise<ParsedStatement> {
    return this.parser.parse(buffer);
  }

  /**
   * Matches lodgements to collection records by finding subsets
   * of undeposited collections whose WW+LC sum equals each lodgement amount.
   */
  async matchLodgements(
    lodgements: ParsedTransaction[],
    monthYear: string,
  ): Promise<{ matched: MatchedLodgement[]; unmatched: UnmatchedLodgement[] }> {
    // Include the previous month's undeposited collections too — the last
    // Fri/Sun of a month is usually deposited early the next month
    const collections = await this.prisma.collection.findMany({
      where: {
        monthYear: { in: [this.prevMonth(monthYear), monthYear] },
        depositItems: { none: {} },
      },
      orderBy: { date: 'asc' },
    });

    const matched: MatchedLodgement[] = [];
    const unmatched: UnmatchedLodgement[] = [];
    const used = new Set<string>();

    for (const lodgement of lodgements) {
      // Only collections taken on or before the deposit date can be in it
      const available = collections.filter(
        c => !used.has(c.id) && c.date.getTime() <= lodgement.date.getTime(),
      );
      const subset = this.findSubset(available, lodgement.amount);

      if (subset) {
        subset.forEach(c => used.add(c.id));
        matched.push({ lodgement, collectionIds: subset.map(c => c.id) });
      } else {
        unmatched.push({ lodgement });
      }
    }

    return { matched, unmatched };
  }

  /** Attaches collection details to matches so the UI can display them */
  async describeMatches(matched: MatchedLodgement[]) {
    const allIds = matched.flatMap(m => m.collectionIds);
    const collections = await this.prisma.collection.findMany({ where: { id: { in: allIds } } });
    const byId = new Map(collections.map(c => [c.id, c]));

    return matched.map(m => ({
      lodgement: m.lodgement,
      collectionIds: m.collectionIds,
      collections: m.collectionIds
        .map(id => byId.get(id))
        .filter(Boolean)
        .map(c => ({
          id: c!.id,
          date: c!.date,
          ww: Number(c!.wwAmount),
          lc: Number(c!.lcAmount),
        }))
        .sort((a, b) => a.date.getTime() - b.date.getTime()),
    }));
  }

  async saveDepositsAndExpenditures(
    monthYear: string,
    openingBalance: number,
    closingBalance: number,
    matched: MatchedLodgement[],
    expenditures: CompletedExpenditure[],
  ): Promise<void> {
    // Save or update the Month record
    await this.prisma.month.upsert({
      where: { monthYear },
      create: { monthYear, openingBalance, closingBalance, bankStatementUploaded: true },
      update: { openingBalance, closingBalance, bankStatementUploaded: true },
    });

    // Save deposits
    for (const { lodgement, collectionIds } of matched) {
      const deposit = await this.prisma.deposit.create({
        data: { depositDate: lodgement.date, amount: lodgement.amount, monthYear },
      });

      await this.prisma.depositItem.createMany({
        data: collectionIds.map(collectionId => ({ depositId: deposit.id, collectionId })),
      });
    }

    // Save expenditures
    for (const exp of expenditures) {
      await this.prisma.expenditure.create({
        data: {
          date: exp.date,
          amount: exp.amount,
          description: exp.description,
          type: exp.type,
          monthYear,
        },
      });
    }

    this.logger.log(`Saved ${matched.length} deposits and ${expenditures.length} expenditures for ${monthYear}`);
  }

  /**
   * Checks if a withdrawal is the combined "Payment to Branch"
   * (RESOLVED_DONATION + previous month's WW boxes).
   */
  async identifyPaymentToBranch(
    withdrawal: ParsedTransaction,
    monthYear: string,
  ): Promise<boolean> {
    const prevMonthYear = this.prevMonth(monthYear);
    const prevMonth = await this.prisma.month.findUnique({ where: { monthYear: prevMonthYear } });
    const prevWwBoxes = Number(prevMonth?.wwBoxesCollected ?? 0);
    const expected = Math.round((RESOLVED_DONATION + prevWwBoxes) * 100) / 100;
    return Math.round(withdrawal.amount * 100) === Math.round(expected * 100);
  }

  async classifyWithdrawals(
    withdrawals: ParsedTransaction[],
    monthYear: string,
  ): Promise<{ pending: PendingWithdrawal[]; autoIdentified: CompletedExpenditure[] }> {
    const pending: PendingWithdrawal[] = [];
    const autoIdentified: CompletedExpenditure[] = [];

    for (const w of withdrawals) {
      const isPaymentToBranch = await this.identifyPaymentToBranch(w, monthYear);
      if (isPaymentToBranch) {
        autoIdentified.push({
          date: w.date,
          amount: w.amount,
          description: 'Payment to Branch',
          type: 'WW_FORWARD',
        });
      } else {
        pending.push({ date: w.date, amount: w.amount, rawDescription: w.description });
      }
    }

    return { pending, autoIdentified };
  }

  /**
   * After all expenditures are recorded, update the month's WW boxes
   * with the total WW collected this month (for carry-forward next month).
   */
  async updateWwBoxes(monthYear: string): Promise<void> {
    const collections = await this.prisma.collection.findMany({ where: { monthYear } });
    const total = collections.reduce((sum, c) => sum + Number(c.wwAmount), 0);
    await this.prisma.month.update({
      where: { monthYear },
      data: { wwBoxesCollected: total },
    });
  }

  // Finds a subset of collections whose total WW+LC sum equals the target amount
  private findSubset(
    collections: Array<{ id: string; wwAmount: any; lcAmount: any }>,
    target: number,
  ): Array<{ id: string; wwAmount: any; lcAmount: any }> | null {
    const targetCents = Math.round(target * 100);

    // Try pairs first (most common), then singles, then triples
    for (const size of [2, 1, 3]) {
      const result = this.subsetSearch(collections, targetCents, size);
      if (result) return result;
    }
    return null;
  }

  private subsetSearch(
    items: Array<{ id: string; wwAmount: any; lcAmount: any }>,
    targetCents: number,
    size: number,
    start = 0,
    current: Array<{ id: string; wwAmount: any; lcAmount: any }> = [],
  ): Array<{ id: string; wwAmount: any; lcAmount: any }> | null {
    if (current.length === size) {
      const sum = current.reduce(
        (s, c) => s + Math.round(Number(c.wwAmount) * 100) + Math.round(Number(c.lcAmount) * 100),
        0,
      );
      return sum === targetCents ? current : null;
    }
    for (let i = start; i < items.length; i++) {
      const result = this.subsetSearch(items, targetCents, size, i + 1, [...current, items[i]]);
      if (result) return result;
    }
    return null;
  }

  private prevMonth(monthYear: string): string {
    const [yyyy, mm] = monthYear.split('-').map(Number);
    const d = new Date(yyyy, mm - 2);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
}
