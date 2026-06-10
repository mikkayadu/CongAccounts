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

// Mock weekly collections with realistic chronology:
// - Late-March week (carryover, monthYear 2026-03) + first April week → both deposited 10-APR
// - Each later week deposited after its collections
// 194.00 = 90 + 104 (Mar 27/29) · 162.00 = 70 + 92 (Apr 3/5)
// 289.50 = 140.50 + 149 (Apr 10/12, deposited 13-APR) · 365.00 = 165 + 200 (Apr 17/19, deposited 21-APR)
const mockCollections = [
  { date: '2026-03-27', ww: 0,    lc: 90.00,  monthYear: '2026-03' },
  { date: '2026-03-29', ww: 1.50, lc: 102.50, monthYear: '2026-03' },
  { date: '2026-04-03', ww: 0,    lc: 70.00,  monthYear: '2026-04' },
  { date: '2026-04-05', ww: 0,    lc: 92.00,  monthYear: '2026-04' },
  { date: '2026-04-10', ww: 0,    lc: 140.50, monthYear: '2026-04' },
  { date: '2026-04-12', ww: 0,    lc: 149.00, monthYear: '2026-04' },
  { date: '2026-04-17', ww: 0,    lc: 165.00, monthYear: '2026-04' },
  { date: '2026-04-19', ww: 0,    lc: 200.00, monthYear: '2026-04' },
];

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

    // ── Clean late-March carryover mocks from any previous run ──
    await prisma.collection.deleteMany({
      where: { monthYear: '2026-03', date: { gte: new Date('2026-03-27') } },
    });

    // ── Seed collections (incl. late-March carryover week) ──
    for (const c of mockCollections) {
      await prisma.collection.create({
        data: { date: new Date(c.date), wwAmount: c.ww, lcAmount: c.lc, monthYear: c.monthYear },
      });
    }
    console.log(`Seeded ${mockCollections.length} collections (2 late-March carryover + 6 April)\n`);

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
    await prisma.collection.deleteMany({
      where: { monthYear: '2026-03', date: { gte: new Date('2026-03-27') } },
    });
    await prisma.month.deleteMany({ where: { monthYear: MONTH } });
    await prisma.$disconnect();
    console.log('\n(test data cleaned up)');
  }
}

main().catch(e => { console.error(e); process.exit(1); });
