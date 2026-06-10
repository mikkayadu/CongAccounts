import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { BankStatementService } from './bank-statement.service';

interface ConfirmBody {
  monthYear: string;
  openingBalance: number;
  closingBalance: number;
  matched: Array<{
    lodgement: { date: string; description: string; amount: number; type: 'lodgement' };
    collectionIds: string[];
  }>;
  expenditures: Array<{
    date: string;
    amount: number;
    description: string;
    type: 'CONGREGATION' | 'WW_FORWARD' | 'BANK_CHARGE';
  }>;
}

@Controller('api/statements')
export class BankStatementController {
  constructor(private readonly bankStatement: BankStatementService) {}

  /**
   * Upload + analyse a bank statement PDF.
   * Returns parse results, matched/unmatched lodgements and withdrawals
   * needing explanation. Nothing is saved yet.
   */
  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @Query('month') month: string,
  ) {
    if (!file?.buffer) throw new BadRequestException('No file uploaded');
    if (!/^\d{4}-\d{2}$/.test(month ?? '')) throw new BadRequestException('month must be YYYY-MM');

    const statement = await this.bankStatement.parseStatement(file.buffer);
    const lodgements = statement.transactions.filter(t => t.type === 'lodgement');
    const withdrawals = statement.transactions.filter(t => t.type === 'withdrawal');

    const { matched, unmatched } = await this.bankStatement.matchLodgements(lodgements, month);
    const { pending, autoIdentified } = await this.bankStatement.classifyWithdrawals(withdrawals, month);

    // Resolve collection details so the UI can show what each deposit covers
    const matchedDetailed = await this.bankStatement.describeMatches(matched);

    return {
      monthYear: month,
      openingBalance: statement.openingBalance,
      closingBalance: statement.closingBalance,
      matched: matchedDetailed,
      unmatched,
      pendingWithdrawals: pending,
      autoIdentified,
    };
  }

  /** Persist the reviewed statement: deposits, expenditures, month record. */
  @Post('confirm')
  async confirm(@Body() body: ConfirmBody) {
    if (!/^\d{4}-\d{2}$/.test(body?.monthYear ?? '')) {
      throw new BadRequestException('monthYear must be YYYY-MM');
    }

    await this.bankStatement.saveDepositsAndExpenditures(
      body.monthYear,
      body.openingBalance,
      body.closingBalance,
      body.matched.map(m => ({
        lodgement: {
          date: new Date(m.lodgement.date),
          description: m.lodgement.description,
          amount: m.lodgement.amount,
          type: 'lodgement' as const,
        },
        collectionIds: m.collectionIds,
      })),
      body.expenditures.map(e => ({
        date: new Date(e.date),
        amount: e.amount,
        description: e.description,
        type: e.type,
      })),
    );
    await this.bankStatement.updateWwBoxes(body.monthYear);

    return { ok: true };
  }
}
