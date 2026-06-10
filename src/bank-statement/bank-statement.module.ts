import { Module } from '@nestjs/common';
import { BankStatementService } from './bank-statement.service';
import { BankStatementController } from './bank-statement.controller';
import { PdfParserService } from './pdf-parser.service';

@Module({
  controllers: [BankStatementController],
  providers: [BankStatementService, PdfParserService],
  exports: [BankStatementService],
})
export class BankStatementModule {}
