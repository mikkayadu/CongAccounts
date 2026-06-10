// Lists all AcroForm fields in the template with their positions.
// Run: node scripts/inspect-fields.js
const { PDFDocument } = require('pdf-lib');
const fs = require('fs');
const path = require('path');

async function main() {
  const templatePath = path.join(__dirname, '..', 'assets', 's30-template.pdf');
  const pdfDoc = await PDFDocument.load(fs.readFileSync(templatePath));
  const form = pdfDoc.getForm();
  const fields = form.getFields();

  console.log(`Total fields: ${fields.length}\n`);

  for (const field of fields) {
    const type = field.constructor.name;
    const name = field.getName();
    let extra = '';
    try {
      if (type === 'PDFTextField') {
        const text = field.getText();
        if (text) extra = ` value="${text}"`;
      }
    } catch {}
    // widget rect for position
    let rect = '';
    try {
      const widgets = field.acroField.getWidgets();
      if (widgets.length) {
        const r = widgets[0].getRectangle();
        rect = ` @(x=${r.x.toFixed(0)},y=${r.y.toFixed(0)},w=${r.width.toFixed(0)},h=${r.height.toFixed(0)})`;
      }
    } catch {}
    console.log(`${type}: "${name}"${extra}${rect}`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });

