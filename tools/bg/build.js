#!/usr/bin/env node
// Фоновые картинки по разделам.
//
// Браузер не умеет читать содержимое папки, поэтому скрипт просматривает site/img/bg/<папка>/ и пишет
// список файлов в site/img/bg/manifest.json. Сайт берёт картинки оттуда.
//
//   npm run bg           создать недостающие папки, пересобрать manifest.json, показать таблицу
//   npm run bg:check     только проверить (код 1, если manifest.json устарел) — для CI
//
// Какая папка когда показывается — в таблице ниже (она же попадает в ЧИТАЙ-МЕНЯ.txt каждой папки и в README).

const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', 'site', 'img', 'bg');
const CHECK = process.argv.includes('--check');

// имена проектов берём из массива P в site/index.html (первое поле каждой записи)
function projectNames() {
  try {
    const html = fs.readFileSync(path.join(ROOT, '..', '..', 'index.html'), 'utf8');
    // в точечном фоне выше тоже есть переменная P: берём ту, что после блока НАСТРОЙКИ (как в tools/seo/sync.js)
    const m = html.slice(html.indexOf('/* ===== НАСТРОЙКИ')).match(/^var P=(.*);$/m);
    const ctx = {}; require('vm').runInNewContext('this.P=' + m[1], ctx);
    return ctx.P.map(p => p[0]);
  } catch (e) { return []; }
}

const SECTIONS = [
  ['start',    'Стартовый экран и главное меню',        'Сразу после загрузки сайта и каждый раз, когда нажимаете «← Назад» и возвращаетесь в главное меню. Если в другой папке пусто, показывается эта.'],
  ['site',     'Кнопка «Сайт»',                         'Когда посетитель нажимает «Сайт» (и пока идёт заявка на сайт).'],
  ['bot',      'Кнопка «Бот»',                          'Когда посетитель нажимает «Бот» (и пока идёт заявка на бота).'],
  ['app',      'Кнопка «Приложение»',                   'Когда посетитель нажимает «Приложение» (и пока идёт заявка на приложение).'],
  ['works',    'Кнопка «Работы» (список проектов)',     'Когда посетитель нажимает «Работы» и видит список проектов. Если у проекта нет своей папки, при его открытии остаётся эта картинка.'],
  ['prices',   'Кнопка «Цены»',                         'Когда нажимают «Цены», а также «Как работаю» и «Калькулятор» внутри цен.'],
  ['faq',      'Кнопка «Вопросы»',                      'Когда нажимают «Вопросы» и листают ответы.'],
  ['more',     'Кнопка «Ещё…»',                         'Когда нажимают «Ещё…» и её подпункты: Бесплатно, Подобрать формат, Полезно знать, Партнёрам, Статьи, Статистика, Поделиться.'],
  ['contact',  'Кнопка «Связаться»',                    'Когда нажимают «Связаться» (Telegram, WhatsApp, почта).'],
];
const projects = projectNames();
projects.forEach((n, i) => SECTIONS.push(['project-' + (i + 1), 'Проект №' + (i + 1) + ' «' + n + '»',
  'Когда в «Работы» открывают проект «' + n + '». Пусто — остаётся картинка из папки works.']));

const EXT = /\.(jpe?g|png|webp|avif|gif|mp4|webm)$/i;
const BAD = /\.(heic|heif|tiff?|bmp|psd|raw)$/i;
const SOFT_LIMIT = 1.5 * 1048576;   // выше — предупреждение: фон грузится на каждом нажатии
const HARD_LIMIT = 40 * 1048576;    // выше фон отказывается открывать картинку

const note = (title, when) => [
  title, '='.repeat(title.length), '',
  'КОГДА ПОЯВИТСЯ: ' + when, '',
  'Что делать:',
  '  1. Положите сюда картинки (JPG, PNG, WebP, AVIF) или короткое видео (MP4, WebM).',
  '  2. Запустите в корне проекта:  npm run bg',
  '  3. Откройте сайт — по нажатию на этот раздел фон превратится в вашу картинку из точек.',
  '',
  'Если картинок несколько, при каждом нажатии показывается следующая по имени файла (начиная со случайной).',
  'Чтобы задать порядок, называйте файлы 1.jpg, 2.jpg, 3.jpg.',
  'Папка пустая — показывается картинка из папки start, а если и там пусто, обычные точки.',
  '',
  'Советы: 1600–2000 px по длинной стороне, до 1,5 МБ. Лучше всего работают крупный контраст и один главный объект.',
  'HEIC с iPhone не открывается — сохраните как JPG. Включить подпись «какая папка и файл сейчас» — добавьте ?bgdebug к адресу сайта.',
  ''].join('\r\n');

fs.mkdirSync(ROOT, { recursive: true });
const manifest = {}, rows = [], warns = [];
for (const [dir, title, when] of SECTIONS) {
  const p = path.join(ROOT, dir);
  if (!CHECK) {
    fs.mkdirSync(p, { recursive: true });
    fs.writeFileSync(path.join(p, 'ЧИТАЙ-МЕНЯ.txt'), '\ufeff' + note(title, when));
  }
  const files = fs.existsSync(p) ? fs.readdirSync(p).filter(f => !f.startsWith('.')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : [];
  const ok = [];
  for (const f of files) {
    if (/\.txt$/i.test(f)) continue;
    const size = fs.statSync(path.join(p, f)).size;
    if (BAD.test(f)) { warns.push(dir + '/' + f + ': формат не открывается в браузере, сохраните как JPG'); continue; }
    if (!EXT.test(f)) { warns.push(dir + '/' + f + ': неизвестный формат, пропущен'); continue; }
    if (size > HARD_LIMIT) { warns.push(dir + '/' + f + ': больше 40 МБ, сайт его не откроет'); continue; }
    if (size > SOFT_LIMIT) warns.push(dir + '/' + f + ': ' + (size / 1048576).toFixed(1) + ' МБ — тяжело для телефона, лучше сжать до 1,5 МБ');
    ok.push(f);
  }
  if (ok.length) manifest[dir] = ok;
  rows.push([dir, ok.length, title]);
}

const out = JSON.stringify(manifest, null, 1) + '\n', mf = path.join(ROOT, 'manifest.json');
if (CHECK) {
  const cur = fs.existsSync(mf) ? fs.readFileSync(mf, 'utf8') : '';
  if (cur !== out) { console.error('bg: manifest.json устарел, запустите npm run bg'); process.exit(1); }
  console.log('bg: manifest.json актуален'); process.exit(0);
}
fs.writeFileSync(mf, out);
console.log('\nФоновые картинки (site/img/bg/):\n');
for (const [d, n, t] of rows) console.log('  ' + d.padEnd(12) + String(n).padStart(2) + ' файл.  ' + t);
if (warns.length) { console.log('\nВнимание:'); warns.forEach(w => console.log('  ! ' + w)); }
console.log('\nГотово. Пустые папки — не страшно: сайт возьмёт картинку из start или обычные точки.');
