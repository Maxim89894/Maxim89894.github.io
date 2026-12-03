#!/usr/bin/env node
// Подключает воркер заявок и капчу к сайту: вписывает значения в site/index.html и пересобирает CSP, SEO-блок и /en/.
//
//   npm run connect -- https://portfolio-lead.ВАШ-АККАУНТ.workers.dev 0x4AAAAAAA...
//                      └ адрес воркера (ENDPOINT)                       └ ключ сайта Turnstile (необязательно)
//   npm run connect -- --ask=https://portfolio-ask.ВАШ-АККАУНТ.workers.dev   подключить ИИ-ответы на свободные вопросы (только ASK_URL, остальное не трогает)
//   npm run connect -- --off      вернуть режим «письмом» (ENDPOINT и ключ капчи пустые)
//
// Подробно, с командами развёртывания: workers/lead/README.md

const fs = require('fs'), path = require('path'), cp = require('child_process');
const FILE = path.join(__dirname, '..', 'site', 'index.html');
const rawArgs = process.argv.slice(2);
const askArg = (rawArgs.find(a => a.startsWith('--ask=')) || '').slice(6);   // --ask=https://portfolio-ask.xxx.workers.dev — воркер ИИ-ответов (workers/ask)
const args = rawArgs.filter(a => !a.startsWith('--ask='));
const off = args.includes('--off');
const [endpoint = '', sitekey = ''] = off ? [] : args;

if (askArg && !args.length) {
  if (!/^https:\/\/[^\s'"]+$/.test(askArg)) { console.error('--ask: нужен адрес вида https://portfolio-ask.xxx.workers.dev'); process.exit(1); }
  let h = fs.readFileSync(FILE, 'utf8');
  if (!/var ASK_URL='[^']*';/.test(h)) { console.error('В index.html не найдена настройка ASK_URL'); process.exit(1); }
  h = h.replace(/var ASK_URL='[^']*';/, () => "var ASK_URL='" + askArg + "';");
  fs.writeFileSync(FILE, h);
  console.log('connect: ASK_URL=' + askArg);
  cp.execFileSync(process.execPath, [path.join(__dirname, 'seo', 'sync.js')], { stdio: 'inherit' });
  process.exit(0);
}
if (!off && !/^https:\/\/[^\s'"]+$/.test(endpoint)) {
  console.error('Нужен адрес воркера вида https://portfolio-lead.xxx.workers.dev\nПример: npm run connect -- https://portfolio-lead.me.workers.dev 0x4AAAAAAAxxxx');
  process.exit(1);
}
if (sitekey && !/^[0-9A-Za-z_-]{8,60}$/.test(sitekey)) { console.error('Ключ сайта Turnstile выглядит странно (обычно начинается с 0x4AAA). Это именно «Site Key», а не «Secret Key».'); process.exit(1); }

let html = fs.readFileSync(FILE, 'utf8');
const set = (name, v) => {
  const re = new RegExp("var " + name + "='[^']*';");
  if (!re.test(html)) { console.error('В index.html не найдена настройка ' + name); process.exit(1); }
  html = html.replace(re, () => "var " + name + "='" + v + "';");
};
set('ENDPOINT', endpoint);
set('TURNSTILE_SITEKEY', sitekey);
if (askArg) set('ASK_URL', askArg);
fs.writeFileSync(FILE, html);
console.log('connect: ENDPOINT=' + (endpoint || '(пусто)') + ', TURNSTILE_SITEKEY=' + (sitekey || '(пусто)'));
if (endpoint && !sitekey) console.log('connect: ВНИМАНИЕ: капча не подключена. Если у воркера задан TURNSTILE_SECRET, все заявки будут отклонены.');
if (endpoint && sitekey) console.log('connect: капча включена: у воркера обязательно должен быть секрет TURNSTILE_SECRET (wrangler secret put TURNSTILE_SECRET).');
cp.execFileSync(process.execPath, [path.join(__dirname, 'seo', 'sync.js')], { stdio: 'inherit' });
