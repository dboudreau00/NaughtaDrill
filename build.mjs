import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));

const UI_FILES = ['base', 'home', 'setup', 'run', 'debrief', 'report', 'main'];

export function build(dir = root) {
  const read = (p) => readFileSync(path.join(dir, p), 'utf8').replace(/\r\n/g, '\n');
  const scenarios = readdirSync(path.join(dir, 'scenarios'))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(read('scenarios/' + f)));
  const backslash = String.fromCharCode(92);
  const json = JSON.stringify(scenarios).replace(/</g, backslash + 'u003c');
  const app = '(function () {\n\'use strict\';\n' + UI_FILES.map((f) => read('src/ui/' + f + '.js')).join('\n') + '\n})();';
  const parts = { CSS: read('src/style.css').trim(), SCENARIOS: json, CORE: read('src/core.js').trim(), APP: app };
  for (const [k, v] of Object.entries(parts)) {
    if (/<\/script/i.test(v) && k !== 'CSS') throw new Error(k + ' contains a closing script tag');
    if (k === 'CSS' && /<\/style/i.test(v)) throw new Error('CSS contains a closing style tag');
  }
  const template = read('src/template.html');
  for (const k of Object.keys(parts)) {
    if (template.split('{{' + k + '}}').length !== 2) throw new Error('template.html must hold {{' + k + '}} exactly once');
  }
  // one pass over the template, so text inside an inserted part is never taken for a placeholder
  return template.replace(/\{\{(CSS|SCENARIOS|CORE|APP)\}\}/g, (m, k) => parts[k]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = build();
  const file = path.join(root, 'naughtadrill.html');
  if (process.argv.includes('--check')) {
    const have = existsSync(file) ? readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : '';
    if (have !== out) {
      console.error('naughtadrill.html is out of date. Run: node build.mjs');
      process.exit(1);
    }
    console.log('naughtadrill.html is up to date (' + out.length + ' bytes)');
  } else {
    writeFileSync(file, out);
    console.log('wrote naughtadrill.html (' + out.length + ' bytes)');
  }
}
