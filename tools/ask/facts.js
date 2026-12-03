#!/usr/bin/env node
// Собирает workers/ask/facts.js из site/index.html: единственный источник цен, сроков и условий для ИИ-ответов.
// Поменяли цену в PRICE или ответ в FAQ — запустите `npm run ask:facts` и задеплойте воркер заново (`wrangler deploy` в workers/ask).
// ИИ видит ТОЛЬКО этот файл. Цифр, которых в нём нет, воркер в ответ не пропускает (см. workers/ask/worker.js, guard()).
const fs = require('fs'), path = require('path'), vm = require('vm');
const FILE = path.join(__dirname, '..', '..', 'site', 'index.html');
const OUT = path.join(__dirname, '..', '..', 'workers', 'ask', 'facts.js');
const html = fs.readFileSync(FILE, 'utf8');

// вырезает литерал массива/объекта, который идёт после `var NAME=`, учитывая строки и скобки
function literal(name, first = '[') {   // first: ожидаемая скобка (в index.html есть и другой `var P={…}` — настройки точечного фона)
  const m = new RegExp('(^|\\n)\\s*var ' + name + '\\s*=\\s*(?=\\' + first + ')').exec(html);
  if (!m) throw new Error('в index.html не найден var ' + name);
  let i = m.index + m[0].length;
  const open = html[i], close = open == '[' ? ']' : '}';
  if (open != '[' && open != '{') throw new Error(name + ': ожидался массив или объект');
  let depth = 0, q = '';
  for (let j = i; j < html.length; j++) {
    const c = html[j];
    if (q) { if (c == '\\') j++; else if (c == q) q = ''; continue; }
    if (c == '"' || c == "'" || c == '`') { q = c; continue; }
    if (c == open) depth++;
    else if (c == close && --depth == 0) return html.slice(i, j + 1);
  }
  throw new Error(name + ': не закрыта скобка');
}
const get = n => vm.runInNewContext('(' + literal(n, '[') + ')');
const clean = t => String(t == null ? '' : t).replace(/\*/g, '').trim();

const FAQ = get('FAQ'), PRICE = get('PRICE'), STEPS = get('STEPS'), TP = get('TP'), P = get('P');
const hours = (html.match(/var HOURS=\{from:(\d+),to:(\d+),days:\[([\d,]+)\]\}/) || []);
const tz = (html.match(/var TZ='([^']*)'/) || [])[1] || '';

const facts = {
  services: TP.map((t, i) => ({name: ['Сайт', 'Telegram-бот', 'Приложение'][i], about: clean(t[1]), price: clean(t[2])})),
  prices: PRICE.map(r => ({name: clean(r[0]), price: clean(r[1]), note: clean(r[2])})),
  faq: FAQ.map(r => ({q: clean(r[0]), a: clean(r[1])})),
  steps: STEPS.map(r => clean(r[0]) + ' — ' + clean(r[1])),
  works: P.filter(p => p[4] || p[5] || p[6]).map(p => ({name: clean(p[0]), about: clean(p[1]), task: clean(p[4]), done: clean(p[5]), result: clean(p[6])})),
  worksShort: P.map(p => clean(p[0]) + (p[1] ? ' (' + clean(p[1]) + ')' : '')),
  hours: hours[1] ? {from: +hours[1], to: +hours[2], days: hours[3], tz} : null,
};
fs.writeFileSync(OUT, '// Сгенерировано командой `npm run ask:facts` из site/index.html. Руками не править: правьте FAQ, PRICE, TP, P в index.html и запустите команду заново.\nexport default ' + JSON.stringify(facts, null, 2) + ';\n');
console.log('ask:facts: ' + facts.prices.length + ' цен, ' + facts.faq.length + ' ответов FAQ, ' + facts.works.length + ' кейсов → workers/ask/facts.js');
