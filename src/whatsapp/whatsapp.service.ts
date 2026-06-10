import { Injectable, Logger } from '@nestjs/common';
import { MessagingService } from './messaging.service';
import { CollectionsService } from '../collections/collections.service';
import { BankStatementService } from '../bank-statement/bank-statement.service';
import { PdfGenerationService } from '../pdf-generation/pdf-generation.service';
import {
  CompletedExpenditure,
  MatchedLodgement,
  PendingWithdrawal,
} from '../bank-statement/types';

type Session =
  | { step: 'awaiting_report_month' }
  | { step: 'awaiting_date' }
  | { step: 'awaiting_ww'; date: string }
  | { step: 'awaiting_lc'; date: string; ww: string }
  | { step: 'awaiting_statement_month'; mediaId: string }
  | {
      step: 'explaining_withdrawals';
      monthYear: string;
      openingBalance: number;
      closingBalance: number;
      matched: MatchedLodgement[];
      pending: PendingWithdrawal[];
      completed: CompletedExpenditure[];
    };

@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);
  private readonly sessions = new Map<string, Session>();

  constructor(
    private readonly messaging: MessagingService,
    private readonly collections: CollectionsService,
    private readonly bankStatement: BankStatementService,
    private readonly pdfGeneration: PdfGenerationService,
  ) {}

  async processIncoming(body: any): Promise<void> {
    const entry = body?.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;

    if (!value?.messages?.length) return;

    const message = value.messages[0];
    const from = message.from;

    if (message.type === 'document') {
      await this.handleDocument(from, message.document);
      return;
    }

    if (message.type !== 'text') return;

    const text = message.text.body.trim();
    const session = this.sessions.get(from);

    if (!session) {
      if (text.toLowerCase() === 'report') {
        this.sessions.set(from, { step: 'awaiting_report_month' });
        await this.messaging.sendText(from, '📄 Which month? Reply MM/YYYY (e.g. *03/2026*)');
      } else {
        await this.startCollection(from);
      }
      return;
    }

    switch (session.step) {
      case 'awaiting_report_month':
        await this.handleReportMonth(from, text);
        break;
      case 'awaiting_date':
        await this.handleDate(from, text);
        break;
      case 'awaiting_ww':
        await this.handleWw(from, text, session);
        break;
      case 'awaiting_lc':
        await this.handleLc(from, text, session);
        break;
      case 'awaiting_statement_month':
        await this.handleStatementMonth(from, text, session);
        break;
      case 'explaining_withdrawals':
        await this.handleWithdrawalExplanation(from, text, session);
        break;
    }
  }

  // ─── Report generation ─────────────────────────────────────────────────────

  private async handleReportMonth(from: string, text: string): Promise<void> {
    const monthYear = this.parseMonthYear(text);
    if (!monthYear) {
      await this.messaging.sendText(from, '❌ Please use MM/YYYY format (e.g. 03/2026).');
      return;
    }

    this.sessions.delete(from);
    await this.messaging.sendText(from, '⏳ Generating reports...');

    try {
      const [yyyy, mm] = monthYear.split('-');
      const monthName = new Date(Number(yyyy), Number(mm) - 1).toLocaleString('en-US', { month: 'long' });
      const { accountsSheet, congregationReport } = await this.pdfGeneration.generate(monthYear);

      await this.messaging.sendDocument(from, accountsSheet, `${monthName} ${yyyy} Accounts Sheet.pdf`);
      await this.messaging.sendDocument(from, congregationReport, `${monthName} ${yyyy} Congregation Report.pdf`);
      await this.messaging.sendText(from, '✅ Both reports sent!');
    } catch (err) {
      this.logger.error('PDF generation failed', err);
      await this.messaging.sendText(from, '❌ Failed to generate reports. Please try again.');
    }
  }

  // ─── Collection entry ──────────────────────────────────────────────────────

  private async startCollection(from: string): Promise<void> {
    const today = this.todayFormatted();
    this.sessions.set(from, { step: 'awaiting_date' });
    await this.messaging.sendText(
      from,
      `📋 *Record Collection*\n\nDate? (send blank for today — ${today}, or enter DD/MM/YYYY)`,
    );
  }

  private async handleDate(from: string, text: string): Promise<void> {
    const date =
      text === '' || text.toLowerCase() === 'today'
        ? this.todayFormatted()
        : text;

    if (!this.isValidDate(date)) {
      await this.messaging.sendText(from, '❌ Invalid date. Please use DD/MM/YYYY (e.g. 21/05/2026).');
      return;
    }

    this.sessions.set(from, { step: 'awaiting_ww', date });
    await this.messaging.sendText(from, `WW amount (GHS)? Enter *0* if none.`);
  }

  private async handleWw(
    from: string,
    text: string,
    session: Extract<Session, { step: 'awaiting_ww' }>,
  ): Promise<void> {
    const ww = this.parseAmount(text);
    if (ww === null) {
      await this.messaging.sendText(from, '❌ Please enter a valid number (e.g. 2.10 or 0).');
      return;
    }
    this.sessions.set(from, { step: 'awaiting_lc', date: session.date, ww: ww.toString() });
    await this.messaging.sendText(from, `LC amount (GHS)?`);
  }

  private async handleLc(
    from: string,
    text: string,
    session: Extract<Session, { step: 'awaiting_lc' }>,
  ): Promise<void> {
    const lc = this.parseAmount(text);
    if (lc === null) {
      await this.messaging.sendText(from, '❌ Please enter a valid number (e.g. 91.00).');
      return;
    }

    this.sessions.delete(from);
    const record = await this.collections.save(session.date, session.ww, lc.toString());

    const ww = Number(record.wwAmount);
    const lcVal = Number(record.lcAmount);

    await this.messaging.sendText(
      from,
      `✅ ${this.formatFullDate(record.date)}\nWW - ${this.fmt(ww)}\nLC - ${this.fmt(lcVal)}\nTotal - ${this.fmt(ww + lcVal)}\n\nSend any message to record another entry.`,
    );
  }

  // ─── Bank statement ────────────────────────────────────────────────────────

  private async handleDocument(from: string, document: any): Promise<void> {
    this.logger.log(`Document received from ${from}: ${document?.filename}`);
    this.sessions.set(from, { step: 'awaiting_statement_month', mediaId: document.id });
    await this.messaging.sendText(
      from,
      `🏦 Bank statement received!\n\nWhich month is this for? Reply with MM/YYYY (e.g. *03/2026*)`,
    );
  }

  private async handleStatementMonth(
    from: string,
    text: string,
    session: Extract<Session, { step: 'awaiting_statement_month' }>,
  ): Promise<void> {
    const monthYear = this.parseMonthYear(text);
    if (!monthYear) {
      await this.messaging.sendText(from, '❌ Please use MM/YYYY format (e.g. 03/2026).');
      return;
    }

    await this.messaging.sendText(from, `⏳ Processing statement...`);

    try {
      const statement = await this.bankStatement.downloadAndParse(session.mediaId);
      const lodgements = statement.transactions.filter(t => t.type === 'lodgement');
      const withdrawals = statement.transactions.filter(t => t.type === 'withdrawal');

      const { matched, unmatched } = await this.bankStatement.matchLodgements(lodgements, monthYear);
      const { pending, autoIdentified } = await this.bankStatement.classifyWithdrawals(withdrawals, monthYear);

      let summary = `📊 *Statement processed*\n`;
      summary += `Opening balance: GHS ${this.fmt(statement.openingBalance)}\n`;
      summary += `Deposits: ${matched.length} matched`;
      if (unmatched.length) summary += `, ${unmatched.length} unmatched ⚠️`;
      summary += `\n`;

      if (autoIdentified.length) {
        summary += `\n✅ Auto-identified:\n`;
        for (const e of autoIdentified) {
          summary += `• Payment to Branch — GHS ${this.fmt(e.amount)}\n`;
        }
      }

      if (unmatched.length) {
        summary += `\n⚠️ Unmatched deposits (check your collection records):\n`;
        for (const u of unmatched) {
          summary += `• GHS ${this.fmt(u.lodgement.amount)} on ${this.formatShortDate(u.lodgement.date)}\n`;
        }
      }

      await this.messaging.sendText(from, summary);

      if (pending.length === 0) {
        await this.bankStatement.saveDepositsAndExpenditures(
          monthYear, statement.openingBalance, statement.closingBalance, matched, autoIdentified,
        );
        await this.bankStatement.updateWwBoxes(monthYear);
        this.sessions.delete(from);
        await this.messaging.sendText(from, `✅ All done! Reply *report* when you're ready to generate the PDFs.`);
        return;
      }

      this.sessions.set(from, {
        step: 'explaining_withdrawals',
        monthYear,
        openingBalance: statement.openingBalance,
        closingBalance: statement.closingBalance,
        matched,
        pending,
        completed: autoIdentified,
      });

      await this.askNextWithdrawal(from, pending);
    } catch (err) {
      this.logger.error('Statement processing failed', err);
      this.sessions.delete(from);
      await this.messaging.sendText(from, '❌ Failed to process the statement. Please try again.');
    }
  }

  private async handleWithdrawalExplanation(
    from: string,
    text: string,
    session: Extract<Session, { step: 'explaining_withdrawals' }>,
  ): Promise<void> {
    const [current, ...remaining] = session.pending;

    const expenditure: CompletedExpenditure = {
      date: current.date,
      amount: current.amount,
      description: text,
      type: 'CONGREGATION',
    };

    const completed = [...session.completed, expenditure];

    if (remaining.length === 0) {
      // All withdrawals explained — save everything
      await this.bankStatement.saveDepositsAndExpenditures(
        session.monthYear,
        session.openingBalance,
        session.closingBalance,
        session.matched,
        completed,
      );
      await this.bankStatement.updateWwBoxes(session.monthYear);
      this.sessions.delete(from);
      await this.messaging.sendText(
        from,
        `✅ All withdrawals recorded!\n\nReply *report* when you're ready to generate the PDFs.`,
      );
    } else {
      this.sessions.set(from, { ...session, pending: remaining, completed });
      await this.askNextWithdrawal(from, remaining);
    }
  }

  private async askNextWithdrawal(from: string, pending: PendingWithdrawal[]): Promise<void> {
    const next = pending[0];
    await this.messaging.sendText(
      from,
      `💳 Withdrawal ${pending.length > 1 ? `(${pending.length} remaining)` : ''}:\nGHS ${this.fmt(next.amount)} on ${this.formatShortDate(next.date)}\n\nWhat was this for?`,
    );
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  private parseMonthYear(text: string): string | null {
    const match = text.match(/^(\d{2})\/(\d{4})$/);
    if (!match) return null;
    const [, mm, yyyy] = match;
    const m = parseInt(mm);
    if (m < 1 || m > 12) return null;
    return `${yyyy}-${mm}`;
  }

  private formatFullDate(date: Date): string {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
  }

  private formatShortDate(date: Date): string {
    return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
  }

  private fmt(n: number): string {
    return n % 1 === 0 ? n.toString() : n.toFixed(2);
  }

  private todayFormatted(): string {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  private isValidDate(str: string): boolean {
    const parts = str.split('/');
    if (parts.length !== 3) return false;
    const [dd, mm, yyyy] = parts.map(Number);
    if (isNaN(dd) || isNaN(mm) || isNaN(yyyy)) return false;
    const date = new Date(yyyy, mm - 1, dd);
    return date.getDate() === dd && date.getMonth() === mm - 1 && date.getFullYear() === yyyy;
  }

  private parseAmount(text: string): number | null {
    const num = parseFloat(text.replace(',', '.'));
    return isNaN(num) || num < 0 ? null : num;
  }
}
