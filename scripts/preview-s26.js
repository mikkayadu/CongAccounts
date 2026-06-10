// S-26 AcroForm fill preview — the template is a fillable form, so we set
// field values by name instead of drawing at coordinates.
// Run: node scripts/preview-s26.js
const { PDFDocument, StandardFonts } = require('pdf-lib');
const fs = require('fs');
const path = require('path');

// ─── March 2026 mock data (mirrors the real sheet) ───
const header = {
  congregation: 'Adjei Kojo South Twi',
  city: 'Ashaiman AA',
  province: '',
  month: 'March',
  year: '2026',
};

const rows = [
  { date: '(27)', desc: 'WW', tc: 'W', recIn: '0.00' },
  { date: '',     desc: 'LC', tc: 'C', recIn: '91.00' },
  { date: '01',   desc: 'WW', tc: 'W', recIn: '0.00' },
  { date: '',     desc: 'LC', tc: 'C', recIn: '116.00' },
  { date: '03',   desc: 'Transport to FreeTown for KH project', tc: 'E', priOut: '300.00' },
  { date: '03',   desc: 'Charge for Cheque Book Issuance', tc: 'E', priOut: '120.00' },
  { date: '06',   desc: 'WW', tc: 'W', recIn: '0.00' },
  { date: '',     desc: 'LC', tc: 'C', recIn: '228.00' },
  { date: '08',   desc: 'WW', tc: 'W', recIn: '2.10' },
  { date: '',     desc: 'LC', tc: 'C', recIn: '170.00' },
  { date: '10',   desc: 'WW', tc: 'W', recIn: '0.00' },
  { date: '',     desc: 'LC', tc: 'C', recIn: '101.20' },
  { date: '15',   desc: 'WW', tc: 'W', recIn: '0.00' },
  { date: '',     desc: 'LC', tc: 'C', recIn: '168.50' },
  { date: '18',   desc: 'Deposit for (27) and 01', tc: 'D', recOut: '207.00', priIn: '207.00' },
  { date: '18',   desc: 'Deposit for 06 and 08', tc: 'D', recOut: '400.10', priIn: '400.10' },
  { date: '18',   desc: 'Deposit for 10 and 15', tc: 'D', recOut: '269.70', priIn: '269.70' },
  { date: '19',   desc: 'CO Expenses', tc: 'E', priOut: '1,225.00' },
  { date: '20',   desc: 'WW', tc: 'W', recIn: '0.00' },
  { date: '',     desc: 'LC', tc: 'C', recIn: '50.00' },
  { date: '22',   desc: 'WW', tc: 'W', recIn: '0.00' },
  { date: '',     desc: 'LC', tc: 'C', recIn: '185.00' },
  { date: '26',   desc: 'Deposit for 20 and 22', tc: 'D', recOut: '235.00', priIn: '235.00' },
];

const totals = { recIn: '1,111.80', recOut: '1,111.80', priIn: '1,111.80', priOut: '1,645.00' };

const page2 = {
  dateCompleted: '12/04/2026',
  bankLine1: '539.46',   // ending balance on statement
  bankLine4: '539.46',   // total lines 1-3
  bankLine9: '539.46',   // reconciled balance
  monthEnding: 'March 2026',
  recFwd: '0.00', recIn: '1,111.80', recOut: '1,111.80', recEnd: '0.00',
  priFwd: '1,072.66', priIn: '1,111.80', priOut: '1,645.00', priEnd: '539.46',
  totalFunds: '539.46',
};

// ─── Classify fields into table columns by name prefix + x position ───
function buildFieldMap(form) {
  const map = {
    dates: [], descs: [], tcs: [],
    recIn: [], recOut: [], priIn: [], priOut: [], secIn: [], secOut: [],
    totals: {},
  };

  for (const field of form.getFields()) {
    const name = field.getName();
    const widgets = field.acroField.getWidgets();
    if (!widgets.length) continue;
    const r = widgets[0].getRectangle();
    const x = Math.round(r.x);
    const y = Math.round(r.y);

    const isTotal = name.includes('TotalValue') || y < 110;

    if (name.startsWith('900_')) {
      if (y > 780) continue;            // header fields handled separately
      if (x <= 22)      map.dates.push({ name, y });
      else if (x <= 46) map.descs.push({ name, y });
      else if (x >= 230 && x <= 235) map.tcs.push({ name, y });
    } else if (name.startsWith('901_')) {
      if (isTotal) { x < 280 ? map.totals.recIn = name : map.totals.recOut = name; continue; }
      x < 280 ? map.recIn.push({ name, y }) : map.recOut.push({ name, y });
    } else if (name.startsWith('902_')) {
      if (isTotal) { x < 390 ? map.totals.priIn = name : map.totals.priOut = name; continue; }
      x < 390 ? map.priIn.push({ name, y }) : map.priOut.push({ name, y });
    } else if (name.startsWith('903_')) {
      if (isTotal) { x < 495 ? map.totals.secIn = name : map.totals.secOut = name; continue; }
      x < 495 ? map.secIn.push({ name, y }) : map.secOut.push({ name, y });
    }
  }

  // Sort each column top-to-bottom so index = row number
  for (const key of ['dates', 'descs', 'tcs', 'recIn', 'recOut', 'priIn', 'priOut', 'secIn', 'secOut']) {
    map[key].sort((a, b) => b.y - a.y);
  }
  return map;
}

async function main() {
  const templatePath = path.join(__dirname, '..', 'assets', 's26-template.pdf');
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
  set('900_1_Text_C', header.congregation, 10);
  set('900_2_Text_C', header.city, 10);
  set('900_3_Text_C', header.province, 10);
  set('900_4_Text_C', header.month, 10);
  set('900_5_Text_C', header.year, 10);

  // ── Table rows ──
  const map = buildFieldMap(form);
  console.log(`Columns: dates=${map.dates.length} descs=${map.descs.length} tcs=${map.tcs.length} recIn=${map.recIn.length} recOut=${map.recOut.length} priIn=${map.priIn.length} priOut=${map.priOut.length}`);
  console.log('Totals fields:', map.totals);

  rows.forEach((row, i) => {
    set(map.dates[i]?.name, row.date, 8);
    set(map.descs[i]?.name, row.desc, 8);
    set(map.tcs[i]?.name, row.tc, 8);
    set(map.recIn[i]?.name, row.recIn, 8);
    set(map.recOut[i]?.name, row.recOut, 8);
    set(map.priIn[i]?.name, row.priIn, 8);
    set(map.priOut[i]?.name, row.priOut, 8);
  });

  // ── Totals row ──
  set(map.totals.recIn, totals.recIn, 8);
  set(map.totals.recOut, totals.recOut, 8);
  set(map.totals.priIn, totals.priIn, 8);
  set(map.totals.priOut, totals.priOut, 8);

  // ── Page 2 ──
  set('904_1_Text_C', page2.dateCompleted, 9);
  set('904_2_S26Amount', page2.bankLine1, 8);
  set('904_5_S26TotalAmount', page2.bankLine4, 8);
  set('904_23_S26TotalAmount', page2.bankLine9, 8);
  set('904_28_Text_C', page2.monthEnding, 9);
  set('904_29_S26Amount', page2.recFwd, 8);
  set('904_30_S26TotalAmount', page2.recIn, 8);
  set('904_31_S26TotalAmount', page2.recOut, 8);
  set('904_32_S26TotalAmount', page2.recEnd, 8);
  set('904_33_S26Amount', page2.priFwd, 8);
  set('904_34_S26TotalAmount', page2.priIn, 8);
  set('904_35_S26TotalAmount', page2.priOut, 8);
  set('904_36_S26TotalAmount', page2.priEnd, 8);
  set('904_42_S26TotalAmount', page2.totalFunds, 8);

  // Bake appearances with embedded font, then flatten so the PDF
  // renders identically everywhere (WhatsApp, phone viewers, print)
  form.updateFieldAppearances(font);
  form.flatten();

  const out = path.join(__dirname, '..', 'tmp', 'preview-s26.pdf');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, await pdfDoc.save());
  console.log('Saved:', out);
}

main().catch(e => { console.error(e); process.exit(1); });
