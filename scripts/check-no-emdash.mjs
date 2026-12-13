#!/usr/bin/env node
// Fails if any text file in the repo contains an em dash (U+2014).
// Rule from docs/plan.md section 11.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage', '.next', 'data']);
const TEXT_EXT = new Set([
  '.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.md', '.csv', '.sql', '.css', '.html', '.yml', '.yaml', '.example', '.txt',
]);
const EM_DASH = String.fromCharCode(0x2014);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) yield* walk(full);
    else if (TEXT_EXT.has(extname(name)) || name === 'CLAUDE.md' || name.startsWith('.env')) yield full;
  }
}

const hits = [];
for (const file of walk(ROOT)) {
  if (file.endsWith('package-lock.json')) continue;
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (line.includes(EM_DASH)) hits.push(`${relative(ROOT, file)}:${i + 1}`);
  });
}

if (hits.length > 0) {
  console.error('Em-Dash (U+2014) gefunden. Bitte durch Punkt, Komma, Doppelpunkt oder Klammern ersetzen:');
  for (const h of hits) console.error(`  ${h}`);
  process.exit(1);
}
console.log('Keine Em-Dashes gefunden.');
