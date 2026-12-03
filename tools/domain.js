#!/usr/bin/env node
// Переезд на свой домен одной командой:   npm run domain -- https://example.com
// Меняет адрес сайта во всех файлах (site/, tools/, tests/, workers/*/wrangler.toml, README) и пересобирает SEO-блок и CSP.
//   --dry   только показать, что изменится
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const dry = process.argv.includes('--dry');
const arg = process.argv.slice(2).find(a => !a.startsWith('--'));
if (!arg || !/^https?:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(arg)) { console.error('Использование: npm run domain -- https://example.com'); process.exit(1); }
const next = arg.replace(/\/$/, '');
const robots = fs.readFileSync(path.join(ROOT, 'site', 'robots.txt'), 'utf8');
const m = robots.match(/Sitemap:\s*(https?:\/\/[^\s/]+)/);
if (!m) { console.error('В site/robots.txt не найден адрес Sitemap: не могу определить текущий домен'); process.exit(1); }
const prev = m[1];
if (prev === next) { console.log('Домен уже ' + next); process.exit(0); }
const SKIP = new Set(['node_modules', '_archive', '.git', 'test-results', 'playwright-report', '.wrangler', '.lighthouseci']);
const EXT = /\.(html|js|json|toml|md|txt|xml|yml|webmanifest)$/;
let files = 0, hits = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, {withFileTypes: true})) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (EXT.test(e.name) && e.name !== 'package-lock.json' && p !== __filename) {
      const t = fs.readFileSync(p, 'utf8');
      if (!t.includes(prev)) continue;
      hits += t.split(prev).length - 1; files++;
      if (!dry) fs.writeFileSync(p, t.split(prev).join(next));
      console.log((dry ? '[dry] ' : '') + path.relative(ROOT, p));
    }
  }
})(ROOT);
// домен без «https://» тоже может встречаться в тексте (политика конфиденциальности)
console.log(`${prev} → ${next}: ${hits} замен в ${files} файлах`);
if (!dry) { cp.execFileSync('node', [path.join(__dirname, 'seo', 'sync.js')], {cwd: ROOT, stdio: 'inherit'}); console.log('Готово. Не забудьте wrangler deploy для обоих воркеров (в ALLOW теперь новый домен).'); }
