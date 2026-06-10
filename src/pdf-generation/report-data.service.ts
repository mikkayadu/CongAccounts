import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface AccountsSheetRow {
  date: string;        // e.g. "(27)", "01", "18"
  description: string;
  tc: string;          // W, C, D, E
  receiptsIn: number | null;
  receiptsOut: number | null;
  primaryIn: number | null;
  primaryOut: number | null;
}

export interface AccountsSheetData {
  congregation: string;
  city: string;
  month: string;
  year: string;
  rows: AccountsSheetRow[];
  totals: { receiptsIn: number; receiptsOut: number; primaryIn: number; primaryOut: number };
  // Page 2
  openingBalance: number;
  closingBalance: number;
  totalDeposits: number;
  totalExpenditures: number;
  reconciliationDate: string;
}

export interface ReportLineItem { label: string; amount: number; }

export interface CongregationReportData {
  congregation: string;
  monthYear: string;
  accountsServant: string;
  a: number;  // opening balance
  b: number;  // total LC (congregation receipts from boxes)
  c: number;  // total WW collected (other receipts)
  d: number;  // total receipts = b + c
  resolvedDonation: number;            // printed line: resolved monthly donation (588 when paid this month)
  customExpenditures: ReportLineItem[]; // user-described withdrawals (max 5 lines on the form)
  e: number;  // total congregation expenditures
  f: number;  // WW boxes forwarded (other disbursements)
  g: number;  // total disbursements = e + f
  h: number;  // surplus / deficit = d - g
  i: number;  // end of month = a + h
  k: number;  // available = i (no reserved funds)
}

const RESOLVED_DONATION = 588;

@Injectable()
export class ReportDataService {
  constructor(private readonly prisma: PrismaService) {}

  async getAccountsSheetData(monthYear: string): Promise<AccountsSheetData> {
    const [yyyy, mm] = monthYear.split('-');
    const monthName = new Date(Number(yyyy), Number(mm) - 1).toLocaleString('en-US', { month: 'long' });

    const deposits = await this.prisma.deposit.findMany({
      where: { monthYear },
      include: { items: { include: { collection: true } } },
      orderBy: { depositDate: 'asc' },
    });

    const expenditures = await this.prisma.expenditure.findMany({
      where: { monthYear },
      orderBy: { date: 'asc' },
    });

    // Collections come from two sources:
    // 1. Collections linked to this month's deposits (may include prev-month dates)
    // 2. Collections in this monthYear not yet deposited
    const depositedIds = new Set(deposits.flatMap(d => d.items.map(i => i.collectionId)));
    const depositedCollections = deposits.flatMap(d => d.items.map(i => i.collection));

    const undepositedCollections = await this.prisma.collection.findMany({
      where: { monthYear, depositItems: { none: {} } },
      orderBy: { date: 'asc' },
    });

    const allCollections = [
      ...depositedCollections.filter((c, i, arr) => arr.findIndex(x => x.id === c.id) === i),
      ...undepositedCollections.filter(c => !depositedIds.has(c.id)),
    ];

    // Determine isPrevMonth based on reporting month (not stored flag)
    const [repYyyy, repMm] = monthYear.split('-').map(Number);
    const isFromPrevMonth = (date: Date) =>
      date.getFullYear() !== repYyyy || date.getMonth() + 1 !== repMm;

    // Use allCollections below but compute isPrevMonth on the fly
    const collections = allCollections.map(c => ({
      ...c,
      isPrevMonth: isFromPrevMonth(c.date),
    }));

    const month = await this.prisma.month.findUnique({ where: { monthYear } });
    const openingBalance = Number(month?.openingBalance ?? 0);
    const closingBalance = Number(month?.closingBalance ?? 0);

    // Build all events with a sortable date + type priority
    type Event =
      | { sortDate: Date; priority: number; row: AccountsSheetRow }

    const events: Event[] = [];

    // Collection rows (WW then LC per date, priority 0)
    for (const c of collections) {
      const dateLabel = this.dateLabel(c.date, c.isPrevMonth);
      events.push({
        sortDate: c.date,
        priority: 0,
        row: { date: dateLabel, description: 'WW', tc: 'W', receiptsIn: Number(c.wwAmount), receiptsOut: null, primaryIn: null, primaryOut: null },
      });
      events.push({
        sortDate: c.date,
        priority: 1,
        row: { date: '', description: 'LC', tc: 'C', receiptsIn: Number(c.lcAmount), receiptsOut: null, primaryIn: null, primaryOut: null },
      });
    }

    // Deposit rows (priority 2 — appear after collections on their date)
    for (const dep of deposits) {
      const colDates = dep.items
        .map(i => ({ date: i.collection.date, isPrevMonth: isFromPrevMonth(i.collection.date) }))
        .sort((a, b) => a.date.getTime() - b.date.getTime());
      const desc = this.depositDescription(colDates);
      events.push({
        sortDate: dep.depositDate,
        priority: 2,
        row: {
          date: String(dep.depositDate.getDate()).padStart(2, '0'),
          description: desc,
          tc: 'D',
          receiptsIn: null,
          receiptsOut: Number(dep.amount),
          primaryIn: Number(dep.amount),
          primaryOut: null,
        },
      });
    }

    // Expenditure rows (priority 3)
    for (const exp of expenditures) {
      events.push({
        sortDate: exp.date,
        priority: 3,
        row: {
          date: String(exp.date.getDate()).padStart(2, '0'),
          description: exp.description,
          tc: 'E',
          receiptsIn: null,
          receiptsOut: null,
          primaryIn: null,
          primaryOut: Number(exp.amount),
        },
      });
    }

    events.sort((a, b) =>
      a.sortDate.getTime() !== b.sortDate.getTime()
        ? a.sortDate.getTime() - b.sortDate.getTime()
        : a.priority - b.priority,
    );

    const rows = events.map(e => e.row);

    const totalReceiptsIn = collections.reduce((s, c) => s + Number(c.wwAmount) + Number(c.lcAmount), 0);
    const totalDeposits = deposits.reduce((s, d) => s + Number(d.amount), 0);
    const totalExpenditures = expenditures.reduce((s, e) => s + Number(e.amount), 0);

    return {
      congregation: process.env.CONGREGATION_NAME!,
      city: process.env.CONGREGATION_CITY!,
      month: monthName,
      year: yyyy,
      rows,
      totals: {
        receiptsIn: totalReceiptsIn,
        receiptsOut: totalReceiptsIn,
        primaryIn: totalDeposits,
        primaryOut: totalExpenditures,
      },
      openingBalance,
      closingBalance,
      totalDeposits,
      totalExpenditures,
      reconciliationDate: this.formatDate(new Date()),
    };
  }

  async getCongregationReportData(monthYear: string): Promise<CongregationReportData> {
    const [yyyy, mm] = monthYear.split('-');
    const monthName = new Date(Number(yyyy), Number(mm) - 1).toLocaleString('en-US', { month: 'long' });

    const expenditures = await this.prisma.expenditure.findMany({ where: { monthYear } });

    // Include all collections deposited this month (may span prev-month dates)
    const deposits = await this.prisma.deposit.findMany({
      where: { monthYear },
      include: { items: { include: { collection: true } } },
    });
    const depositedCollections = deposits
      .flatMap(d => d.items.map(i => i.collection))
      .filter((c, i, arr) => arr.findIndex(x => x.id === c.id) === i);
    const undepositedCollections = await this.prisma.collection.findMany({
      where: { monthYear, depositItems: { none: {} } },
    });
    const collections = [...depositedCollections, ...undepositedCollections];
    const month = await this.prisma.month.findUnique({ where: { monthYear } });

    const a = Number(month?.openingBalance ?? 0);
    const totalLc = collections.reduce((s, c) => s + Number(c.lcAmount), 0);
    const totalWw = collections.reduce((s, c) => s + Number(c.wwAmount), 0);

    const b = totalLc;
    const c = totalWw;
    const d = b + c;

    // Find WW_FORWARD expenditure if any
    const wwForward = expenditures.find(e => e.type === 'WW_FORWARD');
    const wwForwardAmount = wwForward ? Number(wwForward.amount) : 0;
    const resolvedDonation = wwForwardAmount > 0 ? RESOLVED_DONATION : 0;
    const f = wwForwardAmount > 0 ? Math.round((wwForwardAmount - RESOLVED_DONATION) * 100) / 100 : 0;

    // Custom expenditure lines (the resolved donation has its own printed line on the form)
    const customExpenditures: ReportLineItem[] = expenditures
      .filter(e => e.type !== 'WW_FORWARD')
      .map(exp => ({ label: exp.description, amount: Number(exp.amount) }));

    const e = resolvedDonation + customExpenditures.reduce((s, l) => s + l.amount, 0);
    const g = e + f;
    const h = Math.round((d - g) * 100) / 100;
    const i = Math.round((a + h) * 100) / 100;

    return {
      congregation: process.env.CONGREGATION_NAME!,
      monthYear: `${monthName} ${yyyy}`,
      accountsServant: process.env.ACCOUNTS_SERVANT_NAME!,
      a, b, c, d,
      resolvedDonation,
      customExpenditures,
      e, f, g, h, i, k: i,
    };
  }

  private dateLabel(date: Date, isPrevMonth: boolean): string {
    const day = String(date.getDate()).padStart(2, '0');
    return isPrevMonth ? `(${day})` : day;
  }

  private depositDescription(cols: Array<{ date: Date; isPrevMonth: boolean }>): string {
    const labels = cols.map(c => this.dateLabel(c.date, c.isPrevMonth));
    if (labels.length === 1) return `Deposit for ${labels[0]}`;
    if (labels.length === 2) return `Deposit for ${labels[0]} and ${labels[1]}`;
    return `Deposit for ${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
  }

  private formatDate(d: Date): string {
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }
}
