#!/usr/bin/env node
// Статичный текст для поисковиков, зависящий от диалога в site/index.html.
//
// Диалог рождает тексты кликами, поэтому поисковик почти ничего из него не видит. Этот скрипт берёт те же
// данные и реплики прямо из скрипта страницы (P, FAQ, KNOW, TP, CALC, EN и функции how/about/packs/…)
// и записывает их обычным HTML в блок <div id="seo"> между маркерами <!--seo:start--> и <!--seo:end-->.
// Так статичный текст не расходится с диалогом: поправили реплику — запустили `npm run seo`.
//
// Тот же скрипт собирает всё, что выводится из site/index.html (русская версия — единственный исходник):
//   • site/en/index.html — английская страница (tools/seo/en-page.js), со своим английским SEO-блоком;
//   • страницы-кейсы site/cases/*.html по одной на проект, у которого заполнены задача, решение и результат (tools/cases/lib.js),
//     и их записи в sitemap.xml;
//   • CSP-политику (<meta http-equiv>) на всех страницах сайта (tools/seo/csp.js): хеши встроенных скриптов
//     пересчитываются, поэтому после любой правки скриптов в index.html нужно запускать `npm run seo`.
//
//   node tools/seo/sync.js           переписать блок, английскую страницу и CSP
//   node tools/seo/sync.js --check   только проверить (код 1, если что-то устарело) — для тестов и CI

const fs = require('fs'), vm = require('vm'), path = require('path');
const SITE = path.join(__dirname, '..', '..', 'site');
const FILE = path.join(SITE, 'index.html');
const FILE_EN = path.join(SITE, 'en', 'index.html');
const csp = require('./csp.js'), {toEn} = require('./en-page.js'), cases = require('../cases/lib.js');
const CHECK = process.argv.includes('--check');
const html = fs.readFileSync(FILE, 'utf8');
// диалог — последний <script>; в точечном фоне выше тоже есть переменные P, R и т. п., их не трогаем
const START = html.indexOf('/* ===== НАСТРОЙКИ');
if (START < 0) { console.error('seo: в index.html не найден блок НАСТРОЙКИ'); process.exit(1); }
const dialog = html.slice(START);

const fail = m => { console.error('seo: ' + m); process.exit(1); };

/* ---------- данные диалога ---------- */
// однострочные «var X=…;» выполняем в песочнице
const ctx = {};
for (const n of ['EN', 'ARTS', 'P', 'PTY', 'FAQ', 'CALC', 'PRICE', 'STEPS']) {
  const m = dialog.match(new RegExp('^var ' + n + '=.*;$', 'm'));
  if (!m) fail('в index.html не найдена переменная ' + n);
  vm.runInNewContext(m[0].replace(/^var /, 'this.'), ctx);
}
const tp = dialog.match(/^var TP=\[\n[\s\S]*?\]\];$/m);
if (!tp) fail('в index.html не найдена переменная TP');
vm.runInNewContext(tp[0].replace(/^var /, 'this.'), ctx);
const MAIL = (dialog.match(/var MAIL='([^']+)'/) || [])[1];
if (!MAIL) fail('в index.html не найдена константа MAIL');
const {EN, ARTS, P, PTY, FAQ, CALC, TP, PRICE, STEPS} = ctx;
const rawP = dialog.match(/^var P=.*;$/m)[0];

/* ---------- вывод ---------- */
const missing = new Set();
const T = {ru: s => s, en: s => { if (EN[s] !== undefined) return EN[s]; if (!/[А-Яа-яЁё]/.test(s)) return s; missing.add(s); return s; }};
// страницы-кейсы (RU и EN): собираются из P; недостающие переводы попадают в общий список
const cs = cases.build({P, PTY, TP, ARTS, EN, csp, rawP});
cs.missing.forEach(m => missing.add(m));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// *слово* → <strong>; {n} (имя собеседника) убираем; {r}/{time}/{mail} в статичный текст не попадают
const inline = s => esc(s).replace(/\*([^*]+)\*/g, '<strong>$1</strong>').replace(/\{n\}/g, '');
const fm = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

const TXT = {
  ru: {
    h1: 'Максим — сайты, боты и приложения',
    intro: 'Сайт не приносит заявок? Это решается. Делаю то, что окупается. Идея, дизайн и код — в одних руках. В цену входят 2 круга правок на каждый этап.',
    what: 'Что я делаю', price: 'Цены', calc: 'Калькулятор: ориентировочные вилки', calcNote: 'Это порядок цифр. Точную цену назову после короткого разговора.',
    task: 'Задача', did: 'Что сделано', res: 'Результат', works: 'Работы', how: 'Как я работаю', faq: 'Вопросы и ответы', know: 'Полезно знать',
    mat: 'Материалы', mail: 'Почта', caseLink: 'Читать кейс',
    docs: [['Образец договора (PDF)', 'docs/contract-ru.pdf'], ['Чек-лист: почему сайт не продаёт (PDF)', 'docs/checklist-ru.pdf'], ['Политика конфиденциальности', 'privacy.html']],
  },
  en: {
    h1: 'Maxim — websites, bots and apps',
    intro: 'Website not bringing in leads? That can be fixed. Websites, bots and apps that pay off. Design, code and launch in one pair of hands. 2 rounds of revisions per stage are included.',
    what: 'What I build', price: 'Pricing', calc: 'Calculator: indicative ranges', calcNote: 'These are ballpark figures. I give the exact price after a short conversation.',
    task: 'Task', did: 'What I did', res: 'Result', works: 'Selected work', how: 'How I work', faq: 'Questions and answers', know: 'Good to know',
    mat: 'Materials', mail: 'Email', caseLink: 'Read the case study',
    docs: [['Sample contract (PDF)', 'docs/contract-en.pdf'], ['Checklist: why your site doesn’t sell (PDF)', 'docs/checklist-en.pdf'], ['Privacy policy', 'privacy-en.html']],
  },
};

function block(L) {
  const t = T[L], x = TXT[L], o = [];
  o.push('<h1>' + esc(x.h1) + '</h1>', '<p>' + esc(x.intro) + '</p>');

  o.push('<h2>' + x.what + '</h2>');
  TP.forEach(a => {
    o.push('<h3>' + inline(t(a[0])) + '</h3>');
    a.slice(1).forEach(s => o.push('<p>' + inline(t(s)) + '</p>'));
  });

  o.push('<h2>' + x.price + '</h2><ul>');
  PRICE.forEach(r => o.push('<li>' + esc(t(r[0])) + ' — ' + esc(t(r[1])) + (r[2] ? '. ' + esc(t(r[2])) : '') + '</li>'));
  o.push('</ul>', '<h3>' + x.calc + '</h3><ul>');
  Object.keys(CALC.t).forEach(k => o.push('<li>' + esc(t(k)) + ' — ' + fm(CALC.t[k][0]) + '–' + fm(CALC.t[k][1]) + ' $</li>'));
  Object.keys(CALC.f).forEach(k => o.push('<li>+ ' + esc(t(k)) + ': ' + fm(CALC.f[k][0]) + '–' + fm(CALC.f[k][1]) + ' $</li>'));
  o.push('</ul><p>' + esc(x.calcNote) + '</p>');

  o.push('<h2>' + x.works + '</h2>');
  P.forEach((p, i) => {
    o.push('<h3>' + esc(t(p[0])) + '</h3>');
    o.push('<p>' + (p[1] == 'Смотреть в деле' ? '' : esc(t(p[1])) + '. ') + esc(t(p[2])) + '</p>'); // «Смотреть в деле» — подпись кнопки, не описание
    [[x.task, p[4]], [x.did, p[5]], [x.res, p[6]]].forEach(([l, v]) => { if (v) o.push('<p>' + esc(l) + ': ' + esc(t(v)) + '</p>'); });
    const c = cs.list[i];   // у готового кейса (без метки /*ПРИМЕР*/) есть своя страница: даём на неё ссылку, чтобы её нашли поисковики
    if (c && c.state === 'live') o.push('<p><a href="' + cases.rel(c.slug, L) + '">' + esc(x.caseLink) + '</a></p>');
  });

  o.push('<h2>' + x.how + '</h2><ol>');
  STEPS.forEach(s => o.push('<li><strong>' + esc(t(s[0])) + '</strong> — ' + esc(t(s[1])) + '</li>'));
  o.push('</ol>');

  o.push('<h2>' + x.faq + '</h2>');
  FAQ.forEach(q => o.push('<h3>' + esc(t(q[0])) + '</h3><p>' + esc(t(q[1])) + '</p>'));

  o.push('<h2>' + x.mat + '</h2><ul>');
  ARTS[L].forEach(a => o.push('<li><a href="' + esc(a[1]) + '">' + esc(a[0]) + '</a></li>'));
  x.docs.forEach(d => o.push('<li><a href="' + d[1] + '">' + esc(d[0]) + '</a></li>'));
  o.push('</ul>', '<p>' + x.mail + ': <a href="mailto:' + esc(MAIL) + '">' + esc(MAIL) + '</a></p>');
  return '<div lang="' + L + '">\n' + o.join('\n') + '\n</div>';
}

const seoSection = L => '<!--seo:start-->\n<section class="sr" id="seo" aria-label="' + (L === 'ru' ? 'Максим — сайты, боты и приложения' : 'Maxim — websites, bots and apps') + '">\n' + block(L) + '\n</section>\n<!--seo:end-->';
const generated = seoSection('ru');   // на русской странице — только русский текст, на английской — только английский
const generatedEn = seoSection('en');
if (missing.size) fail('нет английского перевода в словаре EN для:\n  ' + [...missing].map(s => JSON.stringify(s)).join('\n  '));

const re = /<!--seo:start-->[\s\S]*?<!--seo:end-->/;
if (!re.test(html)) fail('в index.html нет маркеров <!--seo:start--> … <!--seo:end-->');

// 1) русская страница: SEO-блок + CSP
let ruNext = html.replace(re, () => generated);
try { ruNext = csp.apply(ruNext, 'app'); } catch (e) { fail(e.message); }
// 2) английская страница выводится из русской (уже с блоком, но до CSP-пересчёта хешей: скрипты у неё свои)
let enNext;
try { enNext = csp.apply(toEn(ruNext, generatedEn), 'app'); } catch (e) { fail(e.message); }

// 3) CSP на статических страницах
const pages = [path.join(SITE, '404.html'), path.join(SITE, 'privacy.html'), path.join(SITE, 'privacy-en.html')]
  .concat(fs.readdirSync(path.join(SITE, 'articles')).filter(n => n.endsWith('.html')).map(n => path.join(SITE, 'articles', n)));

const jobs = [[FILE, html, ruNext], [FILE_EN, fs.existsSync(FILE_EN) ? fs.readFileSync(FILE_EN, 'utf8') : '', enNext]];
for (const p of pages) { const h = fs.readFileSync(p, 'utf8'); try { jobs.push([p, h, csp.apply(h, 'static')]); } catch (e) { fail(p + ': ' + e.message); } }

// страницы «Спасибо» (адрес цели для рекламы и аналитики): строятся из настроек index.html
{ const th = require('../thanks/build');
  for (const L of ['ru', 'en']) { const p = path.join(SITE, th.FILES[L]); let next; try { next = csp.apply(th.build(html, L), 'thanks'); } catch (e) { fail(p + ': ' + e.message); } jobs.push([p, fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '', next]); } }

// страницы-кейсы и sitemap
const casesDir = path.join(SITE, 'cases');
const wanted = new Set(cs.files.map(f => f.rel));
for (const f of cs.files) { const p = path.join(SITE, f.rel); jobs.push([p, fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '', f.html]); }
if (fs.existsSync(casesDir)) for (const n of fs.readdirSync(casesDir)) if (n.endsWith('.html') && !wanted.has('cases/' + n)) jobs.push([path.join(casesDir, n), fs.readFileSync(path.join(casesDir, n), 'utf8'), null]);   // кейс убрали или ему не хватает полей
{ const MAP = path.join(SITE, 'sitemap.xml'), xml = fs.readFileSync(MAP, 'utf8'); jobs.push([MAP, xml, cases.sitemap(xml, cs.live)]); }

const stale = jobs.filter(([, a, b]) => a !== b);
const rel = p => path.relative(path.join(SITE, '..'), p).replace(/\\/g, '/');
if (CHECK) {
  if (stale.length) fail('устарели (SEO-блок, английская страница или CSP): ' + stale.map(j => rel(j[0])).join(', ') + ' — запустите: npm run seo');
  console.log('seo: блок, английская страница и CSP актуальны');
} else if (!stale.length) {
  console.log('seo: без изменений');
} else {
  for (const [p, , b] of stale) { if (b === null) { fs.unlinkSync(p); continue; } fs.mkdirSync(path.dirname(p), {recursive: true}); fs.writeFileSync(p, b); }
  console.log('seo: обновлено: ' + stale.map(j => rel(j[0])).join(', '));
}

// Напоминание: примеры помечены /*ПРИМЕР*/ в site/index.html. Перед публикацией замените их своими данными и уберите метку.
{
  const left = (fs.readFileSync(FILE, 'utf8').match(/\/\*ПРИМЕР\*\//g) || []).length;
  if (left) console.log('seo: ВНИМАНИЕ: в site/index.html осталось примеров с меткой /*ПРИМЕР*/: ' + left + '. Замените их своими данными до публикации.');
}

// Сводка по страницам-кейсам: что опубликовано, что скрыто и чего не хватает
{
  const L = {live: 'опубликован (в sitemap)', draft: 'черновик: noindex, пока стоит метка /*ПРИМЕР*/', empty: 'страницы нет'};
  console.log('cases: ' + cs.list.filter(c => c.state === 'live').length + ' из ' + cs.list.length + ' проектов с индексируемой страницей-кейсом');
  for (const c of cs.list) console.log('  [' + (c.i + 1) + '] ' + c.name + ' — ' + L[c.state] + (c.state === 'empty' ? ' (нет: ' + c.missing.join(', ') + ')' : ''));
}
