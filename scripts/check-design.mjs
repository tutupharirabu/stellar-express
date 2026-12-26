// Design rules a machine can check. Run with `npm run check`; the reasons are in design/themes/stellar-express/DESIGN.md.
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const problems = [];

const CSS = 'src/styles/global.css';
const I18N = 'src/i18n.ts';
const TOKENS = 'design/themes/stellar-express/tokens.json';

read(I18N).split('\n').forEach((line, i) => {
  if (/·|\\u00B7/i.test(line)) problems.push(`${I18N}:${i + 1} "·" in UI copy: rewrite the text without it`);
});

// Blank out comments but keep the line numbers.
const css = read(CSS).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
css.split('\n').forEach((line, i) => {
  for (const [, prop, value] of line.matchAll(/(?<![\w-])(font-size|font):\s*([^;}]+)/g)) {
    if (!/var\(--text-[\w-]+\)|^inherit\b/.test(value)) problems.push(`${CSS}:${i + 1} ${prop}: ${value.trim()} is not on the --text-* scale`);
  }
});

// tokens.json mirrors the first :root block. ".5" and "0.5" are the same value.
const same = (v) => String(v).replace(/\s+/g, ' ').replace(/(?<!\d)\./g, '0.').trim();
const root = css.slice(css.indexOf(':root {'), css.indexOf('\n}'));
const inCss = new Map([...root.matchAll(/--([\w-]+):\s*((?:"[^"]*"|[^;"])*);/g)].map(([, name, value]) => [name, same(value)]));
const inJson = new Map();
for (const group of Object.values(JSON.parse(read(TOKENS)))) {
  for (const [name, token] of Object.entries(group)) {
    if (!token.$value && token.$value !== 0) continue; // $type and $description
    inJson.set(name, same(Array.isArray(token.$value) ? `cubic-bezier(${token.$value.join(', ')})` : token.$value));
  }
}
for (const name of new Set([...inCss.keys(), ...inJson.keys()])) {
  if (inCss.get(name) !== inJson.get(name)) problems.push(`--${name}: ${inCss.get(name) ?? 'missing'} in ${CSS}, ${inJson.get(name) ?? 'missing'} in ${TOKENS}`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Design check passed (${inCss.size} tokens)`);
