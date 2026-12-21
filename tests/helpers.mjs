import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const plotlySrc = readFileSync(join(root, 'node_modules/plotly.js-dist-min/plotly.min.js'), 'utf8');
export const pageUrl = pathToFileURL(join(root, 'index.html')).href;

let browser;
export async function getBrowser() {
  browser ??= await chromium.launch(process.env.HEADED ? { headless: false, slowMo: Number(process.env.SLOWMO ?? 150) } : {});
  return browser;
}
export async function closeBrowser() {
  if (browser) await browser.close();
  browser = undefined;
}

/** Ouvre index.html (file://) avec le CDN Plotly servi depuis node_modules. */
export async function openPage(hash = '') {
  const b = await getBrowser();
  const context = await b.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://cdn.jsdelivr.net/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: plotlySrc }),
  );
  await page.goto(pageUrl + hash);
  await page.waitForFunction(() => window.PlotTwist && window.PlotTwist.ready === true);
  page.errors = errors;
  return page;
}
