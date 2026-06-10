import { Injectable, Logger } from '@nestjs/common';
import { PDFDocument, PDFForm, StandardFonts } from 'pdf-lib';
import * as fs from 'fs';
import * as path from 'path';
import { AccountsSheetData } from './report-data.service';

interface FieldRef {
  name: string;
  y: number;
}

interface FieldMap {
  dates: FieldRef[];
  descs: FieldRef[];
  tcs: FieldRef[];
  recIn: FieldRef[];
  recOut: FieldRef[];
  priIn: FieldRef[];
  priOut: FieldRef[];
  secIn: FieldRef[];
  secOut: FieldRef[];
  totals: Partial<Record<'recIn' | 'recOut' | 'priIn' | 'priOut' | 'secIn' | 'secOut', string>>;
}

/**
 * Fills the official S-26 fillable PDF (AcroForm). Field naming scheme:
 *   900_1..5_Text_C  → header (congregation, city, province, month, year)
 *   900_N @x≈21      → DATE column · 900_N @x≈45 → DESCRIPTION · 900_N @x≈232 → TC
 *   901 = RECEIPTS (IN/OUT) · 902 = PRIMARY · 903 = SECONDARY (·_53/_106 = totals)
 *   904_N            → page 2 (reconciliation + summary)
 */
@Injectable()
export class AccountsSheetService {
  private readonly logger = new Logger(AccountsSheetService.name);

  async generatePdf(data: AccountsSheetData): Promise<Buffer> {
    const templatePath = path.join(process.cwd(), 'assets', 's26-template.pdf');
    const pdfDoc = await PDFDocument.load(fs.readFileSync(templatePath));
    const form = pdfDoc.getForm();
    const font = await pdfDoc.embedFont(StandardFonts.TimesRoman);

    const set = (name: string | undefined, value: string | null | undefined, size = 8) => {
      if (!name || value === undefined || value === null || value === '') return;
      try {
        const f = form.getTextField(name);
        f.setText(value);
        f.setFontSize(size);
      } catch (e) {
        this.logger.warn(`Could not set field "${name}": ${(e as Error).message}`);
      }
    };

    // ── Header ──
    set('900_1_Text_C', data.congregation, 10);
    set('900_2_Text_C', data.city, 10);
    set('900_3_Text_C', '', 10);
    set('900_4_Text_C', data.month, 10);
    set('900_5_Text_C', data.year, 10);

    // ── Table rows ──
    const map = this.buildFieldMap(form);
    if (data.rows.length > map.dates.length) {
      this.logger.warn(`Sheet has ${data.rows.length} rows but template fits ${map.dates.length}`);
    }

    data.rows.slice(0, map.dates.length).forEach((row, i) => {
      set(map.dates[i]?.name, row.date);
      set(map.descs[i]?.name, row.description);
      set(map.tcs[i]?.name, row.tc);
      set(map.recIn[i]?.name, this.fmt(row.receiptsIn));
      set(map.recOut[i]?.name, this.fmt(row.receiptsOut));
      set(map.priIn[i]?.name, this.fmt(row.primaryIn));
      set(map.priOut[i]?.name, this.fmt(row.primaryOut));
    });

    // ── Totals row ──
    set(map.totals.recIn, this.fmt(data.totals.receiptsIn));
    set(map.totals.recOut, this.fmt(data.totals.receiptsOut));
    set(map.totals.priIn, this.fmt(data.totals.primaryIn));
    set(map.totals.priOut, this.fmt(data.totals.primaryOut));

    // ── Page 2: Primary Account Reconciliation (bank) ──
    set('904_1_Text_C', data.reconciliationDate, 9);
    set('904_2_S26Amount', this.fmt(data.closingBalance));       // 1. ending balance on statement
    set('904_5_S26TotalAmount', this.fmt(data.closingBalance));  // 4. total of lines 1–3
    set('904_23_S26TotalAmount', this.fmt(data.closingBalance)); // 9. reconciled bank balance

    // ── Page 2: Accounts Sheet Summary ──
    set('904_28_Text_C', `${data.month} ${data.year}`, 9);
    set('904_29_S26Amount', this.fmt(0));                          // receipts balance forward
    set('904_30_S26TotalAmount', this.fmt(data.totals.receiptsIn));
    set('904_31_S26TotalAmount', this.fmt(data.totals.receiptsOut));
    set('904_32_S26TotalAmount', this.fmt(0));                     // receipts ending balance
    set('904_33_S26Amount', this.fmt(data.openingBalance));
    set('904_34_S26TotalAmount', this.fmt(data.totalDeposits));
    set('904_35_S26TotalAmount', this.fmt(data.totalExpenditures));
    set('904_36_S26TotalAmount', this.fmt(data.closingBalance));
    set('904_42_S26TotalAmount', this.fmt(data.closingBalance));   // total funds on hand

    // Bake appearances and flatten so it renders identically everywhere
    form.updateFieldAppearances(font);
    form.flatten();

    return Buffer.from(await pdfDoc.save());
  }

  private buildFieldMap(form: PDFForm): FieldMap {
    const map: FieldMap = {
      dates: [], descs: [], tcs: [],
      recIn: [], recOut: [], priIn: [], priOut: [], secIn: [], secOut: [],
      totals: {},
    };

    for (const field of form.getFields()) {
      const name = field.getName();
      const widgets = (field as any).acroField.getWidgets();
      if (!widgets.length) continue;
      const r = widgets[0].getRectangle();
      const x = Math.round(r.x);
      const y = Math.round(r.y);

      const isTotal = name.includes('TotalValue') || y < 110;

      if (name.startsWith('900_')) {
        if (y > 780) continue; // header fields set by name
        if (x <= 22) map.dates.push({ name, y });
        else if (x <= 46) map.descs.push({ name, y });
        else if (x >= 230 && x <= 235) map.tcs.push({ name, y });
      } else if (name.startsWith('901_')) {
        if (isTotal) { x < 280 ? (map.totals.recIn = name) : (map.totals.recOut = name); continue; }
        x < 280 ? map.recIn.push({ name, y }) : map.recOut.push({ name, y });
      } else if (name.startsWith('902_')) {
        if (isTotal) { x < 390 ? (map.totals.priIn = name) : (map.totals.priOut = name); continue; }
        x < 390 ? map.priIn.push({ name, y }) : map.priOut.push({ name, y });
      } else if (name.startsWith('903_')) {
        if (isTotal) { x < 495 ? (map.totals.secIn = name) : (map.totals.secOut = name); continue; }
        x < 495 ? map.secIn.push({ name, y }) : map.secOut.push({ name, y });
      }
    }

    for (const key of ['dates', 'descs', 'tcs', 'recIn', 'recOut', 'priIn', 'priOut', 'secIn', 'secOut'] as const) {
      map[key].sort((a, b) => b.y - a.y);
    }
    return map;
  }

  /** Formats a number as "1,225.00"; null → undefined (field left blank) */
  private fmt(n: number | null): string | undefined {
    if (n === null || n === undefined) return undefined;
    return n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
}
