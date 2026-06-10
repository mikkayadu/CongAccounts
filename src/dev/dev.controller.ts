import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { PdfGenerationService } from '../pdf-generation/pdf-generation.service';

const MONTH = '2026-03';
const DOWNLOADS = 'C:\\Users\\michael.adu-gyamfi\\Downloads';

@Controller('dev')
export class DevController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pdfGeneration: PdfGenerationService,
  ) {}

  @Get('calibrate')
  async calibrate(@Res() res: Response) {
    const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
    const fs = require('fs');
    const path = require('path');

    const templateBytes = fs.readFileSync(path.join(process.cwd(), 'assets', 's26-template.pdf'));
    const pdfDoc = await PDFDocument.load(templateBytes);
    const page = pdfDoc.getPages()[0];
    const { width, height } = page.getSize();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    // Draw labelled horizontal lines every 50 points so we can see the coordinate grid
    for (let y = 0; y <= height; y += 50) {
      page.drawLine({ start: { x: 0, y }, end: { x: 50, y }, thickness: 0.5, color: rgb(1, 0, 0) });
      page.drawText(`y=${y}`, { x: 2, y: y + 1, size: 6, font, color: rgb(1, 0, 0) });
    }
    // Also mark every 10 points on right edge
    for (let x = 0; x <= width; x += 100) {
      page.drawLine({ start: { x, y: 0 }, end: { x, y: 15 }, thickness: 0.5, color: rgb(0, 0, 1) });
      page.drawText(`x=${x}`, { x: x + 1, y: 2, size: 6, font, color: rgb(0, 0, 1) });
    }

    const bytes = await pdfDoc.save();
    fs.writeFileSync(path.join(DOWNLOADS, 'Calibration.pdf'), Buffer.from(bytes));

    res.send(`✅ Calibration PDF saved. Page size: ${width.toFixed(1)} × ${height.toFixed(1)} pts`);
  }

  @Get('preview')
  async preview(@Res() res: Response) {
    await this.seedMockData();

    const { accountsSheet, congregationReport } = await this.pdfGeneration.generate(MONTH);

    fs.writeFileSync(path.join(DOWNLOADS, 'Preview - Accounts Sheet.pdf'), accountsSheet);
    fs.writeFileSync(path.join(DOWNLOADS, 'Preview - Congregation Report.pdf'), congregationReport);

    res.send('✅ PDFs saved to Downloads folder: "Preview - Accounts Sheet.pdf" and "Preview - Congregation Report.pdf"');
  }

  private async seedMockData() {
    // Wipe existing mock data for this month cleanly
    await this.prisma.depositItem.deleteMany({ where: { deposit: { monthYear: MONTH } } });
    await this.prisma.deposit.deleteMany({ where: { monthYear: MONTH } });
    await this.prisma.expenditure.deleteMany({ where: { monthYear: MONTH } });
    await this.prisma.collection.deleteMany({ where: { monthYear: MONTH } });
    // Also clear Feb 27 mock entry if it exists
    await this.prisma.collection.deleteMany({
      where: { monthYear: '2026-02', date: { gte: new Date('2026-02-27'), lte: new Date('2026-02-27') } },
    });
    await this.prisma.month.deleteMany({ where: { monthYear: MONTH } });

    // ── Collections ───────────────────────────────────────────────
    // Feb 27 recorded live in February (monthYear = 2026-02)
    const c1 = await this.prisma.collection.create({
      data: { date: new Date('2026-02-27'), wwAmount: 0, lcAmount: 91.00, monthYear: '2026-02', isPrevMonth: false },
    });
    const c2 = await this.prisma.collection.create({
      data: { date: new Date('2026-03-01'), wwAmount: 0, lcAmount: 116.00, monthYear: MONTH, isPrevMonth: false },
    });
    const c3 = await this.prisma.collection.create({
      data: { date: new Date('2026-03-06'), wwAmount: 0, lcAmount: 228.00, monthYear: MONTH, isPrevMonth: false },
    });
    const c4 = await this.prisma.collection.create({
      data: { date: new Date('2026-03-08'), wwAmount: 2.10, lcAmount: 170.00, monthYear: MONTH, isPrevMonth: false },
    });
    const c5 = await this.prisma.collection.create({
      data: { date: new Date('2026-03-10'), wwAmount: 0, lcAmount: 101.20, monthYear: MONTH, isPrevMonth: false },
    });
    const c6 = await this.prisma.collection.create({
      data: { date: new Date('2026-03-15'), wwAmount: 0, lcAmount: 168.50, monthYear: MONTH, isPrevMonth: false },
    });
    const c7 = await this.prisma.collection.create({
      data: { date: new Date('2026-03-20'), wwAmount: 0, lcAmount: 50.00, monthYear: MONTH, isPrevMonth: false },
    });
    const c8 = await this.prisma.collection.create({
      data: { date: new Date('2026-03-22'), wwAmount: 0, lcAmount: 185.00, monthYear: MONTH, isPrevMonth: false },
    });

    // ── Deposits (Mar 18 × 3, Mar 26 × 1) ───────────────────────
    const d1 = await this.prisma.deposit.create({
      data: { depositDate: new Date('2026-03-18'), amount: 207.00, monthYear: MONTH },
    });
    await this.prisma.depositItem.createMany({
      data: [{ depositId: d1.id, collectionId: c1.id }, { depositId: d1.id, collectionId: c2.id }],
    });

    const d2 = await this.prisma.deposit.create({
      data: { depositDate: new Date('2026-03-18'), amount: 400.10, monthYear: MONTH },
    });
    await this.prisma.depositItem.createMany({
      data: [{ depositId: d2.id, collectionId: c3.id }, { depositId: d2.id, collectionId: c4.id }],
    });

    const d3 = await this.prisma.deposit.create({
      data: { depositDate: new Date('2026-03-18'), amount: 269.70, monthYear: MONTH },
    });
    await this.prisma.depositItem.createMany({
      data: [{ depositId: d3.id, collectionId: c5.id }, { depositId: d3.id, collectionId: c6.id }],
    });

    const d4 = await this.prisma.deposit.create({
      data: { depositDate: new Date('2026-03-26'), amount: 235.00, monthYear: MONTH },
    });
    await this.prisma.depositItem.createMany({
      data: [{ depositId: d4.id, collectionId: c7.id }, { depositId: d4.id, collectionId: c8.id }],
    });

    // ── Expenditures ─────────────────────────────────────────────
    await this.prisma.expenditure.createMany({
      data: [
        { date: new Date('2026-03-03'), amount: 300.00, description: 'T&T to FreeTown Kingdom Hall project', type: 'CONGREGATION', monthYear: MONTH },
        { date: new Date('2026-03-03'), amount: 120.00, description: 'Cheque Book Issuance', type: 'CONGREGATION', monthYear: MONTH },
        { date: new Date('2026-03-19'), amount: 1225.00, description: 'CO Expenses', type: 'CONGREGATION', monthYear: MONTH },
      ],
    });

    // ── Month record ─────────────────────────────────────────────
    await this.prisma.month.create({
      data: {
        monthYear: MONTH,
        openingBalance: 1072.66,
        closingBalance: 539.46,
        wwBoxesCollected: 2.10,
        resolvedDonation: 588,
        prevMonthWwBoxes: 0,
        prevMonthResolved: 588,
        bankStatementUploaded: true,
      },
    });
  }
}
