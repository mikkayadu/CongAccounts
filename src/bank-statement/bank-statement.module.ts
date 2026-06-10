import { Module } from '@nestjs/common';
import { BankStatementService } from './bank-statement.service';
import { MediaService } from './media.service';
import { PdfParserService } from './pdf-parser.service';

@Module({
  providers: [BankStatementService, MediaService, PdfParserService],
  exports: [BankStatementService],
})
export class BankStatementModule {}
