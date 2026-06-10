// End-to-end test: real April statement → parser → lodgement matching →
// withdrawal classification. Seeds mock April collections, then cleans up.
// Run: node scripts/test-statement-pipeline.js
require('dotenv').config();
const fs = require('fs');

const { PrismaService } = require('../dist/src/prisma/prisma.service');
const { PdfParserService } = require('../dist/src/bank-statement/pdf-parser.service');
const { MediaService } = require('../dist/src/bank-statement/media.service');
const { BankStatementService } = require('../dist/src/bank-statement/bank-statement.service');

const STATEMENT = 'C:/Users/michael.adu-gyamfi/Documents/Accounts/April 2026/April 2026 Congregation Bank Statement.pdf';
const MONTH = '2026-04';

// Mock weekly collections: each Fri+Sun pair sums to one bank lodgement
// 162.00 = 70 + 92 · 194.00 = 90 + 104 · 289.50 = 140.50 + 149 · 365.00 = 165 + 200
const mockCollections = [
  { date: '2026-04-03', ww: 0,    lc: 70.00 },
  { date: '2026-04-05', ww: 0,    lc: 92.00 },
  { date: '2026-04-10', ww: 1.50, lc: 88.50 },
  { date: '2026-04-12', ww: 0,    lc: 104.00 },
  { date: '2026-04-17', ww: 0,    lc: 140.50 },
  { date: '2026-04-19', ww: 0,    lc: 149.00 },
  { date: '2026-04-24', ww: 0,    lc: 165.00 },
  { date: '2026-04-26', ww: 0,    lc: 200.00 },
];
// Note: week 2 = 1.50 + 88.50 + 104 = 194.00 ✓ (WW included in deposit sum)

async function main() {
  const prisma = new PrismaService();
  await prisma.$connect();
  const parser = new PdfParserService();
  const svc = new BankStatementService(prisma, new MediaService(), parser);

  try {
    // ── Clean any previous April test data ──
    await prisma.depositItem.deleteMany({ where: { deposit: { monthYear: MONTH } } });
    await prisma.deposit.deleteMany({ where: { monthYear: MONTH } });
    await prisma.expenditure.deleteMany({ where: { monthYear: MONTH } });
    await prisma.collection.deleteMany({ where: { monthYear: MONTH } });
    await prisma.month.deleteMany({ where: { monthYear: MONTH } });

    // ── Ensure March month record exists with WW boxes 2.10 (for 588+2.10 detection) ──
    await prisma.month.upsert({
      where: { monthYear: '2026-03' },
      create: { monthYear: '2026-03', openingBalance: 1072.66, closingBalance: 539.46, wwBoxesCollected: 2.10 },
      update: { wwBoxesCollected: 2.10 },
    });

    // ── Seed April collections ──
    for (const c of mockCollections) {
      await prisma.collection.create({
        data: { date: new Date(c.date), wwAmount: c.ww, lcAmount: c.lc, monthYear: MONTH },
      });
    }
    console.log(`Seeded ${mockCollections.length} April collections\n`);

    // ── Parse the real statement ──
    const statement = await parser.parse(fs.readFileSync(STATEMENT));
    const lodgements = statement.transactions.filter(t => t.type === 'lodgement');
    const withdrawals = statement.transactions.filter(t => t.type === 'withdrawal');

    // ── Match lodgements to collections ──
    const { matched, unmatched } = await svc.matchLodgements(lodgements, MONTH);
    console.log('── Lodgement matching ──');
    for (const m of matched) {
      const cols = await prisma.collection.findMany({ where: { id: { in: m.collectionIds } }, orderBy: { date: 'asc' } });
      const dates = cols.map(c => c.date.toISOString().slice(5, 10)).join(' + ');
      console.log(`✓ ${m.lodgement.amount.toFixed(2).padStart(8)} on ${m.lodgement.date.toISOString().slice(0, 10)} ← collections ${dates}`);
    }
    for (const u of unmatched) {
      console.log(`✗ UNMATCHED: ${u.lodgement.amount} on ${u.lodgement.date.toISOString().slice(0, 10)}`);
    }

    // ── Classify withdrawals ──
    const { pending, autoIdentified } = await svc.classifyWithdrawals(withdrawals, MONTH);
    console.log('\n── Withdrawal classification ──');
    for (const a of autoIdentified) {
      console.log(`✓ AUTO: ${a.amount.toFixed(2)} → "${a.description}" (${a.type})`);
    }
    for (const p of pending) {
      console.log(`? NEEDS EXPLANATION: ${p.amount.toFixed(2)} on ${p.date.toISOString().slice(0, 10)} — "${p.rawDescription}"`);
    }

    console.log('\nOpening:', statement.openingBalance, ' Closing:', statement.closingBalance);
  } finally {
    // ── Clean up test data ──
    await prisma.depositItem.deleteMany({ where: { deposit: { monthYear: MONTH } } });
    await prisma.deposit.deleteMany({ where: { monthYear: MONTH } });
    await prisma.expenditure.deleteMany({ where: { monthYear: MONTH } });
    await prisma.collection.deleteMany({ where: { monthYear: MONTH } });
    await prisma.month.deleteMany({ where: { monthYear: MONTH } });
    await prisma.$disconnect();
    console.log('\n(test data cleaned up)');
  }
}

main().catch(e => { console.error(e); process.exit(1); });
