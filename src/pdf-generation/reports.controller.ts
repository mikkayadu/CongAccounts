import { BadRequestException, Controller, Get, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PdfGenerationService } from './pdf-generation.service';

@Controller('api/reports')
export class ReportsController {
  constructor(private readonly pdfGeneration: PdfGenerationService) {}

  @Get(':monthYear/accounts-sheet.pdf')
  async accountsSheet(@Param('monthYear') monthYear: string, @Res() res: Response) {
    this.validate(monthYear);
    const { accountsSheet } = await this.pdfGeneration.generate(monthYear);
    this.sendPdf(res, accountsSheet, `${this.label(monthYear)} Accounts Sheet.pdf`);
  }

  @Get(':monthYear/congregation-report.pdf')
  async congregationReport(@Param('monthYear') monthYear: string, @Res() res: Response) {
    this.validate(monthYear);
    const { congregationReport } = await this.pdfGeneration.generate(monthYear);
    this.sendPdf(res, congregationReport, `${this.label(monthYear)} Congregation Report.pdf`);
  }

  private validate(monthYear: string) {
    if (!/^\d{4}-\d{2}$/.test(monthYear)) {
      throw new BadRequestException('monthYear must be YYYY-MM');
    }
  }

  private label(monthYear: string): string {
    const [yyyy, mm] = monthYear.split('-');
    const month = new Date(Number(yyyy), Number(mm) - 1).toLocaleString('en-US', { month: 'long' });
    return `${month} ${yyyy}`;
  }

  private sendPdf(res: Response, buffer: Buffer, filename: string) {
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    res.send(buffer);
  }
}
