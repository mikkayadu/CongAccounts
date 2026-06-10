// Renders simple app icons (192 + 512) into web/public using puppeteer.
// Run: node scripts/make-icons.js
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const html = (size) => `<!doctype html><html><body style="margin:0">
<div style="width:${size}px;height:${size}px;background:#14532d;display:flex;align-items:center;justify-content:center;font-family:Georgia,serif">
  <div style="color:#fff;font-size:${size * 0.42}px;font-weight:bold;letter-spacing:-${size * 0.02}px">₵A</div>
</div></body></html>`;

async function main() {
  const outDir = path.join(__dirname, '..', 'web', 'public');
  fs.mkdirSync(outDir, { recursive: true });

  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage();

  for (const size of [192, 512]) {
    await page.setViewport({ width: size, height: size });
    await page.setContent(html(size));
    await page.screenshot({ path: path.join(outDir, `icon-${size}.png`) });
    console.log(`icon-${size}.png written`);
  }

  await browser.close();
}

main().catch(e => { console.error(e); process.exit(1); });
