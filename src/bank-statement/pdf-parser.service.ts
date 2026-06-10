import { Injectable, Logger } from '@nestjs/common';
import { ParsedStatement, ParsedTransaction } from './types';

/**
 * Parses Access Bank Ghana statements using pdf-parse v2's table extraction.
 *
 * The statement contains two tables:
 *  - Summary: rows like ["...","OPENING BALANCE","539.46"]
 *  - Transactions: header ["Date","Transaction Details","Reference","Value Date",
 *    "Withdrawals","Lodgements","Balance"], then one row per transaction.
 *    Dates are DD-MMM-YYYY (case varies: "01-Apr-2026", "10-APR-2026").
 */
@Injectable()
export class PdfParserService {
  private readonly logger = new Logger(PdfParserService.name);

  async parse(buffer: Buffer): Promise<ParsedStatement> {
    const { PDFParse } = require('pdf-parse');
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      const result = await parser.getTable();
      return this.extract(result);
    } finally {
      await parser.destroy?.();
    }
  }

  private extract(result: any): ParsedStatement {
    const tables: string[][][] = [];
    for (const page of result.pages ?? []) {
      for (const table of page.tables ?? []) tables.push(table);
    }
    if (!tables.length) throw new Error('No tables found in bank statement PDF');

    let openingBalance = 0;
    let closingBalance = 0;
    const transactions: ParsedTransaction[] = [];

    for (const table of tables) {
      // ── Summary table: scan label/value pairs ──
      for (const row of table) {
        for (let i = 0; i < row.length - 1; i++) {
          const label = (row[i] ?? '').trim().toUpperCase();
          if (label === 'OPENING BALANCE') openingBalance = this.amount(row[i + 1]) ?? openingBalance;
          if (label === 'CLOSING BALANCE') closingBalance = this.amount(row[i + 1]) ?? closingBalance;
        }
      }

      // ── Transaction table: identified by its header row ──
      const headerIdx = table.findIndex(row =>
        row.some(c => /^date$/i.test((c ?? '').trim())) &&
        row.some(c => /withdrawals/i.test(c ?? '')) &&
        row.some(c => /lodgements/i.test(c ?? '')),
      );
      if (headerIdx === -1) continue;

      const header = table[headerIdx].map(c => (c ?? '').trim().toLowerCase());
      const col = {
        date: header.findIndex(c => c === 'date'),
        details: header.findIndex(c => c.includes('transaction')),
        withdrawals: header.findIndex(c => c.includes('withdrawals')),
        lodgements: header.findIndex(c => c.includes('lodgements')),
        balance: header.findIndex(c => c.includes('balance')),
      };

      for (const row of table.slice(headerIdx + 1)) {
        const dateStr = (row[col.date] ?? '').trim();
        const details = (row[col.details] ?? '').replace(/\s*\n\s*/g, ' ').trim();
        const date = this.parseDate(dateStr);
        if (!date) continue;

        // Opening/Closing pseudo-rows carry balances but are not transactions
        if (/opening balance/i.test(details)) {
          const bal = this.amount(row[col.balance]);
          if (bal !== null && !openingBalance) openingBalance = bal;
          continue;
        }
        if (/closing balance/i.test(details)) {
          const bal = this.amount(row[col.balance]);
          if (bal !== null && !closingBalance) closingBalance = bal;
          continue;
        }

        const withdrawal = this.amount(row[col.withdrawals]);
        const lodgement = this.amount(row[col.lodgements]);

        if (lodgement !== null && lodgement > 0) {
          transactions.push({ date, description: details, amount: lodgement, type: 'lodgement' });
        } else if (withdrawal !== null && withdrawal > 0) {
          transactions.push({ date, description: details, amount: withdrawal, type: 'withdrawal' });
        }
      }
    }

    this.logger.log(
      `Parsed statement: opening=${openingBalance}, closing=${closingBalance}, ` +
      `lodgements=${transactions.filter(t => t.type === 'lodgement').length}, ` +
      `withdrawals=${transactions.filter(t => t.type === 'withdrawal').length}`,
    );

    return { openingBalance, closingBalance, transactions };
  }

  /** Parses "10-APR-2026" / "01-Apr-2026" → Date, or null if not a date */
  private parseDate(str: string): Date | null {
    const m = str.match(/^(\d{2})-([A-Za-z]{3})-(\d{4})$/);
    if (!m) return null;
    const months: Record<string, number> = {
      JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5,
      JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11,
    };
    const month = months[m[2].toUpperCase()];
    if (month === undefined) return null;
    return new Date(Number(m[3]), month, Number(m[1]));
  }

  /** Parses "1,184.96" → 1184.96, or null for blank/non-numeric */
  private amount(str: string | undefined): number | null {
    if (!str) return null;
    const cleaned = str.replace(/,/g, '').trim();
    if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
    return parseFloat(cleaned);
  }
}
