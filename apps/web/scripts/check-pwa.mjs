/**
 * Checks the production build behaves as an installed app: the service
 * worker takes over, catalog pages are cached as they're viewed, and both a
 * viewed product and the guest diary open with no connection.
 *
 *   npm run build -w apps/web && npm run preview -w apps/web -- --port 5181
 *   node apps/web/scripts/check-pwa.mjs
 */
import { base, launch, wait } from './browser.mjs';

const browser = await launch();
const page = await browser.newPage();
const failures = [];
page.on('requestfailed', (r) => failures.push(`${r.failure()?.errorText} ${r.url().slice(0, 80)}`));

await page.goto(base, { waitUntil: 'networkidle0' });
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload({ waitUntil: 'networkidle0' }); // now controlled by the worker
const product = `${base}/product/bulla-high-protein-cottage-cheese-original-500-g`;
await page.goto(product, { waitUntil: 'networkidle0' });
await wait(1000);
const online = await page.evaluate(async () => ({
  controlled: !!navigator.serviceWorker.controller,
  title: document.querySelector('main h1')?.textContent,
  cached: (await (await caches.open('catalog')).keys()).length,
}));

await page.setOfflineMode(true);
await page.goto(product, { waitUntil: 'networkidle0' }).catch((e) => e.message);
await wait(6000);
const offline = await page.evaluate(() => ({
  title: document.querySelector('main h1')?.textContent,
  banner: document.querySelector('[role=status]')?.textContent?.slice(0, 40),
}));
await page.goto(`${base}/diary`, { waitUntil: 'networkidle0' }).catch((e) => e.message);
await wait(2000);
const diary = await page.evaluate(() => document.querySelector('main h1')?.textContent);

const report = { online, offline, diaryOffline: diary, failuresWhileOnline: failures.slice(0, 5) };
console.log(JSON.stringify(report, null, 2));
await browser.close();
const ok =
  online.controlled &&
  online.cached > 0 &&
  offline.title === online.title &&
  diary === 'Diary' &&
  failures.length === 0;
if (!ok) {
  console.error('The installed-app check failed.');
  process.exit(1);
}
console.log('Works offline.');
