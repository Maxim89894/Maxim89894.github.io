#!/usr/bin/env node
// Обновляет <lastmod> в site/sitemap.xml по дате последнего изменения файла страницы.
//
//   • файл закоммичен и не менялся — дата последнего коммита (git log);
//   • файл изменён, но не закоммичен (или нет git) — дата изменения файла.
//
// В CI (.github/workflows/pages.yml) запускается перед публикацией на полной истории git,
// поэтому в опубликованном sitemap даты настоящие. Локально: npm run sitemap.
//   --check  ничего не пишет, код 1, если даты в sitemap расходятся с расчётом

const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const SITE = path.join(ROOT, 'site');
const MAP = path.join(SITE, 'sitemap.xml');
const CHECK = process.argv.includes('--check');

const git = args => { try { return cp.execFileSync('git', ['-c', 'safe.directory=*', ...args], {cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore']}).toString().trim(); } catch (e) { return ''; } };
const day = d => d.toISOString().slice(0, 10);

// адрес → файл, от которого зависит содержимое страницы
function source(loc) {
  const u = new URL(loc);
  let p = decodeURIComponent(u.pathname);
  if (p.endsWith('/')) p += 'index.html';
  return path.join(SITE, p);
}

function lastmod(file) {
  const rel = path.relative(ROOT, file);
  const dirty = git(['status', '--porcelain', '--', rel]) !== '';
  const ts = dirty ? '' : git(['log', '-1', '--format=%ct', '--', rel]);   // unix-время: дата считается в UTC, как и в тесте (не по поясу автора коммита)
  if (/^\d+$/.test(ts)) return day(new Date(+ts * 1000));
  return day(fs.statSync(file).mtime);
}

const xml = fs.readFileSync(MAP, 'utf8');
let bad = 0;
const next = xml.replace(/<url><loc>([^<]+)<\/loc><lastmod>[^<]*<\/lastmod>/g, (all, loc) => {
  const f = source(loc);
  if (!fs.existsSync(f)) { console.error('sitemap: нет файла для ' + loc + ' (' + path.relative(ROOT, f) + ')'); bad++; return all; }
  return '<url><loc>' + loc + '</loc><lastmod>' + lastmod(f) + '</lastmod>';
});
if (bad) process.exit(1);
if (CHECK) {
  if (next !== xml) { console.error('sitemap: lastmod устарел — запустите: npm run sitemap'); process.exit(1); }
  console.log('sitemap: даты актуальны');
} else if (next === xml) {
  console.log('sitemap: без изменений');
} else {
  fs.writeFileSync(MAP, next);
  console.log('sitemap: lastmod обновлён');
}
