import puppeteer from 'puppeteer-core';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A real Chrome with a throwaway profile, never your own. Override with CHROME_PATH.
const chrome =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const base = process.env.APP_URL ?? 'http://localhost:5181';

export function launch() {
  return puppeteer.launch({
    executablePath: chrome,
    headless: true,
    userDataDir: mkdtempSync(join(tmpdir(), 'metrimunch-check-')),
    args: ['--no-first-run', '--no-default-browser-check'],
  });
}

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
