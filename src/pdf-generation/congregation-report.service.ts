import { Injectable, Logger } from '@nestjs/common';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import * as fs from 'fs';
import * as path from 'path';
import { CongregationReportData } from './report-data.service';

/**
 * Fills the official S-30 fillable PDF (AcroForm). Field scheme:
 *   900_1_Text   → congregation · 900_2_Text → month/year
 *   901_1        → (a) · 901_2..5 → congregation receipt lines · 901_6 → (b)
 *   901_7..9     → other receipt lines · 901_10 → (c) · 901_11 → (d)
 *   901_12       → KH operating · 901_13 → resolved donation
 *   900_7..11 + 901_14..18 → custom expenditure label/amount lines · 901_19 → (e)
 *   901_20..22   → other disbursement lines · 901_23 → (f) · 901_24..26 → (g)(h)(i)
 *   901_29 → (j) · 901_30 → (k) · 900_16_Text_C → accounts servant
 *   Page 2: 900_17_Text_C → month · 901_31..34 → figures (b)(e)(i)(f)
 */
@Injectable()
export class CongregationReportService {
  private readonly logger = new Logger(CongregationReportService.name);

  async generatePdf(data: CongregationReportData): Promise<Buffer> {
    const templatePath = path.join(process.cwd(), 'assets', 's30-template.pdf');
    const pdfDoc = await PDFDocument.load(fs.readFileSync(templatePath));
    const form = pdfDoc.getForm();
    const font = await pdfDoc.embedFont(StandardFonts.TimesRoman);

    const set = (name: string, value: string | null | undefined, size = 9) => {
      if (!name || value === undefined || value === null || value === '') return;
      try {
        const f = form.getTextField(name);
        f.setText(value);
        f.setFontSize(size);
      } catch (e) {
        this.logger.warn(`Could not set field "${name}": ${(e as Error).message}`);
      }
    };

    const fmt = (n: number | null | undefined): string | undefined => {
      if (n === null || n === undefined || n === 0) return undefined;
      return n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    };

    // Surplus shown plain, deficit in parentheses
    const fmtSigned = (n: number): string =>
      n < 0 ? `(${fmt(Math.abs(n))})` : (fmt(n) ?? '0.00');

    // ── Header ──
    set('900_1_Text', data.congregation, 10);
    set('900_2_Text', data.monthYear, 10);

    // ── Receipts ──
    set('901_1_S30_Value', fmt(data.a));            // (a)
    set('901_2_S30_Value', fmt(data.b));            // congregation receipts (from boxes)
    set('901_6_S30_Total', fmt(data.b));            // (b)
    set('901_7_S30_Value', fmt(data.c));            // WW from boxes
    set('901_10_S30_Total', fmt(data.c));           // (c)
    set('901_11_S30_Total', fmt(data.d));           // (d)

    // ── Congregation expenditures ──
    set('901_13_S30_Value', fmt(data.resolvedDonation)); // printed: resolved monthly donation
    const labelFields = ['900_7_Text', '900_8_Text', '900_9_Text', '900_10_Text', '900_11_Text'];
    const amountFields = ['901_14_S30_Value', '901_15_S30_Value', '901_16_S30_Value', '901_17_S30_Value', '901_18_S30_Value'];
    data.customExpenditures.slice(0, 5).forEach((line, idx) => {
      set(labelFields[idx], line.label, 9);
      set(amountFields[idx], fmt(line.amount));
    });
    if (data.customExpenditures.length > 5) {
      this.logger.warn(`${data.customExpenditures.length} expenditure lines but form fits 5`);
    }
    set('901_19_S30_Total', fmt(data.e));           // (e)

    // ── Other disbursements ──
    set('901_20_S30_Value', fmt(data.f));           // WW forwarded (from boxes)
    set('901_23_S30_Total', fmt(data.f));           // (f)

    // ── Bottom figures ──
    set('901_24_S30_Total', fmt(data.g));           // (g)
    set('901_25_S30_Total', fmtSigned(data.h));     // (h)
    set('901_26_S30_Total', fmt(data.i));           // (i)
    set('901_30_S30_Total', fmt(data.k));           // (k)

    // ── Signature ──
    set('900_16_Text_C', data.accountsServant, 9);

    // ── Page 2: announcement ──
    set('900_17_Text_C', data.monthYear);
    set('901_31_S30_Total', fmt(data.b));
    set('901_32_S30_Total', fmt(data.e));
    set('901_33_S30_Total', fmt(data.i));
    set('901_34_S30_Total', fmt(data.f));

    form.updateFieldAppearances(font);
    form.flatten();

    return Buffer.from(await pdfDoc.save());
  }
}
