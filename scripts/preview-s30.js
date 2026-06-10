// S-30 (Monthly Congregation Accounts Report) AcroForm fill preview.
// Run: node scripts/preview-s30.js
const { PDFDocument, StandardFonts } = require('pdf-lib');
const fs = require('fs');
const path = require('path');

// ─── March 2026 values (consistent with the real report) ───
const data = {
  congregation: 'Adjei Kojo South Twi',
  monthYear: 'March 2026',

  a: '1,072.66',          // total funds at beginning of month

  // Congregation receipts: line 1 printed = from boxes
  congReceiptsBoxes: '1,109.70',
  b: '1,109.70',

  // Other receipts: line 1 printed = WW from boxes
  otherReceiptsWw: '2.10',
  c: '2.10',

  d: '1,111.80',

  // Congregation expenditures: custom lines (printed lines 1-2 left blank this month)
  expLines: [
    { label: 'Transport to FreeTown for KH project', amount: '300.00' },
    { label: 'Charge for Cheque Book Issuance', amount: '120.00' },
    { label: 'CO Expenses', amount: '1,225.00' },
  ],
  e: '1,645.00',

  // Other disbursements (WW forwarded) — none in March (goes out in April)
  otherDisbWw: '',
  f: '',

  g: '1,645.00',
  h: '(533.20)',          // deficit shown in parentheses
  i: '539.46',
  j: '',
  k: '539.46',
};

async function main() {
  const templatePath = path.join(__dirname, '..', 'assets', 's30-template.pdf');
  const pdfDoc = await PDFDocument.load(fs.readFileSync(templatePath));
  const form = pdfDoc.getForm();
  const font = await pdfDoc.embedFont(StandardFonts.TimesRoman);

  const set = (name, value, size) => {
    if (!name || value === undefined || value === null || value === '') return;
    try {
      const f = form.getTextField(name);
      f.setText(String(value));
      if (size) f.setFontSize(size);
    } catch (e) {
      console.warn(`Could not set "${name}": ${e.message}`);
    }
  };

  // ── Header ──
  set('900_1_Text', data.congregation, 10);
  set('900_2_Text', data.monthYear, 10);

  // ── Receipts ──
  set('901_1_S30_Value', data.a, 9);             // (a)
  set('901_2_S30_Value', data.congReceiptsBoxes, 9);  // congregation receipts line 1 (printed: from boxes)
  set('901_6_S30_Total', data.b, 9);             // (b)
  set('901_7_S30_Value', data.otherReceiptsWw, 9);    // other receipts line 1 (printed: WW from boxes)
  set('901_10_S30_Total', data.c, 9);            // (c)
  set('901_11_S30_Total', data.d, 9);            // (d)

  // ── Congregation expenditures ──
  // 901_12, 901_13 = printed lines 1-2 (left blank this month)
  // 900_7..11 + 901_14..18 = custom label/amount lines
  const expLabelFields = ['900_7_Text', '900_8_Text', '900_9_Text', '900_10_Text', '900_11_Text'];
  const expAmountFields = ['901_14_S30_Value', '901_15_S30_Value', '901_16_S30_Value', '901_17_S30_Value', '901_18_S30_Value'];
  data.expLines.forEach((line, idx) => {
    set(expLabelFields[idx], line.label, 8);
    set(expAmountFields[idx], line.amount, 9);
  });
  set('901_19_S30_Total', data.e, 9);            // (e)

  // ── Other disbursements ──
  set('901_20_S30_Value', data.otherDisbWw, 9);  // printed: WW from boxes
  set('901_23_S30_Total', data.f, 9);            // (f)

  // ── Bottom figures ──
  set('901_24_S30_Total', data.g, 9);            // (g)
  set('901_25_S30_Total', data.h, 9);            // (h)
  set('901_26_S30_Total', data.i, 9);            // (i)
  set('901_29_S30_Total', data.j, 9);            // (j)
  set('901_30_S30_Total', data.k, 9);            // (k)

  // ── Page 2: announcement ──
  set('900_17_Text_C', data.monthYear, 9);       // month of report
  set('901_31_S30_Total', data.b, 9);            // received total (b)
  set('901_32_S30_Total', data.e, 9);            // expenditures (e)
  set('901_33_S30_Total', data.i, 9);            // month-end balance (i)
  set('901_34_S30_Total', data.f, 9);            // forwarded to branch (f)

  form.updateFieldAppearances(font);
  form.flatten();

  const out = path.join(__dirname, '..', 'tmp', 'preview-s30.pdf');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, await pdfDoc.save());
  console.log('Saved:', out);
}

main().catch(e => { console.error(e); process.exit(1); });
