import { Module } from '@nestjs/common';
import { PdfGenerationService } from './pdf-generation.service';
import { ReportDataService } from './report-data.service';
import { AccountsSheetService } from './accounts-sheet.service';
import { CongregationReportService } from './congregation-report.service';

@Module({
  providers: [PdfGenerationService, ReportDataService, AccountsSheetService, CongregationReportService],
  exports: [PdfGenerationService],
})
export class PdfGenerationModule {}
