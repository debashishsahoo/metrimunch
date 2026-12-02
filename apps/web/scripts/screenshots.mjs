/**
 * Takes the README screenshots from the running app (APP_URL, the live site by default):
 * the home page, a restaurant's menu and a high-protein GYG Burrito Bowl being built, at
 * desktop and phone sizes.
 *
 *   APP_URL=https://metrimunch.com node apps/web/scripts/screenshots.mjs
 */
import { fileURLToPath } from 'node:url';
import { launch, wait } from './browser.mjs';

const base = process.env.APP_URL ?? 'https://metrimunch.com';
const out = fileURLToPath(new URL('../../../docs/screenshots/', import.meta.url));

// Grilled chicken, a second serve of it, and cos lettuce in place of rice.
const BUILD = [
  ['Extra Grilled Chicken', 'Add'],
  ['Swap White Rice for Cos Lettuce', 'Swap'],
  ['Pickled Jalapeños', 'Add'],
];

async function build(page) {
  await page.goto(`${base}/menu/guzman-y-gomez/bowl`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() =>
    document.querySelector('main')?.innerText.includes('Build your order'),
  );
  for (const [label, verb] of BUILD) {
    const clicked = await page.evaluate(
      (label, verb) => {
        const el = [...document.querySelectorAll('main *')].find(
          (e) => e.childElementCount === 0 && e.textContent.trim() === label,
        );
        let box = el;
        for (let i = 0; i < 6 && box; i++) {
          box = box.parentElement;
          const button = [...box.querySelectorAll('button')].find(
            (b) => b.textContent.trim() === verb,
          );
          if (button) {
            button.click();
            return true;
          }
        }
        return false;
      },
      label,
      verb,
    );
    if (!clicked) throw new Error(`Couldn't find "${label}"`);
  }
  await wait(600);
}

async function scrollToText(page, text, offset) {
  await page.evaluate(
    (text, offset) => {
      // The element whose own text (not its children's) is `text`.
      const own = (e) =>
        [...e.childNodes]
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => n.textContent)
          .join('')
          .trim();
      const el = [...document.querySelectorAll('main *')].find((e) => own(e) === text);
      window.scrollTo({
        top: el.getBoundingClientRect().top + window.scrollY - offset,
        behavior: 'instant',
      });
    },
    text,
    offset,
  );
  await wait(500);
}

const browser = await launch();
const page = await browser.newPage();
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);

// Desktop
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
await wait(1200);
await page.screenshot({ path: `${out}home-desktop.png` });

await build(page);
await page.screenshot({ path: `${out}bowl-desktop.png` });
await scrollToText(page, 'How we calculated this', 40);
await page.screenshot({ path: `${out}bowl-nutrition-desktop.png` });

// Phone
await page.setViewport({
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
await page.goto(`${base}/`, { waitUntil: 'networkidle0' });
await wait(1200);
await page.screenshot({ path: `${out}home-phone.png` });
await page.goto(`${base}/restaurants/guzman-y-gomez`, { waitUntil: 'networkidle0' });
await wait(1200);
await page.screenshot({ path: `${out}menu-phone.png` });
await build(page);
await page.screenshot({ path: `${out}bowl-phone.png` });

await browser.close();
console.log('Saved to', out);
