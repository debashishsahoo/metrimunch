/**
 * Runs axe-core on the main pages of the production build, at phone and
 * desktop widths, in light and dark, and fails if anything is reported.
 * Needs the local database with data loaded, and the preview server:
 *
 *   npm run build -w apps/web && npm run preview -w apps/web -- --port 5181
 *   node apps/web/scripts/check-a11y.mjs
 */
import { createRequire } from 'node:module';
import { base, launch } from './browser.mjs';

const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const pages = [
  '/',
  '/explore',
  '/explore?kind=alcohol',
  '/menu/subway/chicken-strips-sub',
  '/menu/guzman-y-gomez/bowl',
  '/product/pure-blonde-ultra-low-carb-lager-330-ml',
  '/compare',
  '/optimise',
  '/diary',
  '/you',
  '/sign-in',
  '/about/data',
  '/nowhere',
];
const browser = await launch();
const page = await browser.newPage();
// The deployed site's Content-Security-Policy blocks injected scripts, axe included.
await page.setBypassCSP(true);
const found = new Map();
for (const [width, height] of [
  [375, 812],
  [1280, 860],
]) {
  for (const scheme of ['light', 'dark']) {
    await page.setViewport({ width, height });
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
    for (const path of pages) {
      await page.goto(base + path, { waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, path === '/optimise' ? 3000 : 800));
      await page.addScriptTag({ path: axePath });
      const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
      if ((scheme === 'dark') !== isDark) console.log('THEME MISMATCH', path, scheme);
      const result = await page.evaluate(async () =>
        (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          nodes: v.nodes.map(
            (n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n')[1],
          ),
        })),
      );
      for (const v of result) {
        const key = `${v.id}`;
        const entry = found.get(key) ?? { ...v, where: new Set() };
        entry.where.add(`${path} @${width} ${scheme}`);
        found.set(key, entry);
      }
    }
  }
}
for (const v of found.values()) {
  console.log(
    `\n[${v.impact}] ${v.id}: ${v.help}\n  on ${[...v.where].slice(0, 6).join(' | ')}${v.where.size > 6 ? ` (+${v.where.size - 6})` : ''}`,
  );
  const pairs = new Set(
    v.nodes.map(
      (n) =>
        (n.match(/foreground color: (#[0-9a-f]+), background color: (#[0-9a-f]+)/) || [])
          .slice(1)
          .join(' on ') +
        ' ' +
        n.split(' :: ')[0].slice(-60),
    ),
  );
  for (const p of [...pairs].slice(0, 12)) console.log('   ', p);
}
console.log(
  `\n${String(found.size)} distinct issues across ${String(pages.length)} pages × 4 views`,
);
await browser.close();
if (found.size > 0) process.exit(1);
