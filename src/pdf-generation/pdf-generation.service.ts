import { Injectable, Logger } from '@nestjs/common';
import { ReportDataService } from './report-data.service';
import { AccountsSheetService } from './accounts-sheet.service';
import { CongregationReportService } from './congregation-report.service';

@Injectable()
export class PdfGenerationService {
  private readonly logger = new Logger(PdfGenerationService.name);

  constructor(
    private readonly reportData: ReportDataService,
    private readonly accountsSheet: AccountsSheetService,
    private readonly congregationReport: CongregationReportService,
  ) {}

  async generate(monthYear: string): Promise<{ accountsSheet: Buffer; congregationReport: Buffer }> {
    this.logger.log(`Generating PDFs for ${monthYear}`);

    const [asData, crData] = await Promise.all([
      this.reportData.getAccountsSheetData(monthYear),
      this.reportData.getCongregationReportData(monthYear),
    ]);

    // Both forms are official fillable PDFs — we set field values and flatten
    const [accountsSheet, congregationReport] = await Promise.all([
      this.accountsSheet.generatePdf(asData),
      this.congregationReport.generatePdf(crData),
    ]);

    this.logger.log('PDFs generated successfully');
    return { accountsSheet, congregationReport };
  }
}
