// Dumps pdf-parse v2 output (text + tables) from the sample bank statement.
// Run: node scripts/dump-statement-text.js
const fs = require('fs');
const { PDFParse } = require('pdf-parse');

const file = 'C:\\Users\\michael.adu-gyamfi\\Documents\\Accounts\\April 2026\\April 2026 Congregation Bank Statement.pdf';

async function main() {
  const parser = new PDFParse({ data: new Uint8Array(fs.readFileSync(file)) });

  console.log('════════ getText() ════════');
  const textResult = await parser.getText();
  textResult.text.split('\n').forEach((line, i) => console.log(`${String(i).padStart(3)}| ${line}`));

  console.log('\n════════ getTable() ════════');
  try {
    const tableResult = await parser.getTable();
    for (const page of tableResult.pages ?? []) {
      for (const [ti, table] of (page.tables ?? []).entries()) {
        console.log(`-- page ${page.pageNumber ?? '?'} table ${ti} --`);
        // table may be array of rows
        for (const row of table) {
          console.log(JSON.stringify(row));
        }
      }
    }
  } catch (e) {
    console.log('getTable failed:', e.message);
  }

  await parser.destroy?.();
}

main().catch(e => { console.error(e); process.exit(1); });
