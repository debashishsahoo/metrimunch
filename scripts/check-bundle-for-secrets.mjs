// Fails if the built web bundle contains a privileged Supabase key.
//
// The browser may only ever hold the publishable key. A plain text search for
// "sb_secret_" is not enough, because supabase-js itself contains that string
// to recognise key formats. So this looks for actual key material:
//   - secret keys: "sb_secret_" followed by a key body
//   - legacy JWT keys whose payload says role = service_role
//
// Usage: node scripts/check-bundle-for-secrets.mjs apps/web/dist

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SECRET_KEY = /sb_secret_[A-Za-z0-9_-]{16,}/g;
const JWT = /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;

function* filesIn(directory) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) yield* filesIn(path);
    else if (/\.(js|mjs|html|json|map)$/.test(name)) yield path;
  }
}

function jwtRole(token) {
  try {
    const payload = token.split('.')[1];
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role ?? null;
  } catch {
    return null;
  }
}

const directory = process.argv[2];
if (!directory) {
  console.error('Usage: node scripts/check-bundle-for-secrets.mjs <build directory>');
  process.exit(2);
}

const findings = [];
for (const file of filesIn(directory)) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(SECRET_KEY)) {
    findings.push(`${file}: secret key ${match[0].slice(0, 14)}…`);
  }
  for (const match of text.matchAll(JWT)) {
    if (jwtRole(match[0]) === 'service_role') findings.push(`${file}: service_role JWT`);
  }
}

if (findings.length > 0) {
  console.error('Privileged Supabase keys found in the web bundle:');
  for (const finding of findings) console.error(`  ${finding}`);
  process.exit(1);
}
console.log(`No privileged keys found in ${directory}.`);
