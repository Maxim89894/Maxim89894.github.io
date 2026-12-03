// Страницы-кейсы для поисковиков: по одной странице на проект (RU и EN) с задачей, решением и результатом.
// Данные берутся из массива P в site/index.html: [название, подпись, строка, '', ЗАДАЧА, ЧТО СДЕЛАНО, РЕЗУЛЬТАТ].
// Вызывается из tools/seo/sync.js (`npm run seo`): страницы, их CSP и записи в sitemap пересобираются вместе с остальным.
//
// У проекта три состояния:
//   live   — заполнены все три поля и нет метки /*ПРИМЕР*/ → страница индексируется, есть в sitemap, на неё ведёт ссылка из SEO-блока;
//   draft  — поля заполнены, но стоит метка /*ПРИМЕР*/ (данные выдуманные) → страница лежит с noindex, в sitemap и ссылок на неё нет;
//   empty  — не хватает задачи, решения или результата → страницы нет (тонкие страницы без содержания поисковикам не нужны).
// Чтобы «draft» стал «live», замените текст реальными данными и удалите /*ПРИМЕР*/ в массиве P, затем `npm run seo`.
const fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '..', '..', 'site');
const U = 'https://maxim89894.github.io/';

// slug по номеру проекта в P (порядок тот же). Новый проект в P — допишите slug сюда.
const SLUGS = ['gorizont', 'telegram-bot', 'sait-agentstvo-nedvizhimosti', 'sait-smm-specialista', 'saity-shkola-programmirovaniya', 'faq-shkola', 'kalkulyator-zarplaty', 'erp-sistema'];
// тип проекта (массив PTY) → номер блока в TP (цена и «что это») и статьи, которые к нему подходят (номера в ARTS[язык])
const KIND = {'Сайт': {tp: 0, arts: [0, 1], ru: 'Сайт', en: 'Website'}, 'Telegram-бот': {tp: 1, arts: [2, 0], ru: 'Telegram-бот', en: 'Telegram bot'}, 'Приложение': {tp: 2, arts: [0], ru: 'Приложение', en: 'App'}};

const X = {
  ru: {kicker: 'Кейс', by: 'Максим', short: 'Коротко.', task: 'Задача', did: 'Что сделано', res: 'Результат', cost: 'Сколько стоит такой проект',
    ctaH: 'Обсудим вашу задачу?', ctaP: 'Расскажите в двух словах — отвечу как можно скорее.', ctaB: 'Обсудить задачу', talk: 'Обсудить', home: 'Главная',
    moreCases: 'Ещё кейсы', moreArts: 'Ещё статьи', loc: 'ru_RU', link: 'Читать кейс', titleEnd: ' — кейс'},
  en: {kicker: 'Case study', by: 'Maxim', short: 'In short.', task: 'Task', did: 'What I did', res: 'Result', cost: 'What a project like this costs',
    ctaH: 'Shall we discuss your project?', ctaP: 'Describe it in a couple of words and I’ll reply as soon as I can.', ctaB: 'Discuss your project', talk: 'Let’s talk', home: 'Home',
    moreCases: 'More case studies', moreArts: 'More articles', loc: 'en_US', link: 'Read the case study', titleEnd: ' — case study'},
};

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = s => esc(s).replace(/\*([^*]+)\*/g, '<strong>$1</strong>').replace(/\{n\}/g, '');
const plain = s => String(s).replace(/\*/g, '').replace(/\{n\}/g, '');
const lc = s => s.charAt(0).toLowerCase() + s.slice(1);
function cut(s, n) { if (s.length <= n) return s; const c = s.slice(0, n - 1), i = c.lastIndexOf(' '); return c.slice(0, i > 60 ? i : c.length).replace(/[\s,;:—-]+$/, '') + '…'; }

// какие проекты в каком состоянии: смотрим на «сырой» текст строки P, потому что метка /*ПРИМЕР*/ — комментарий и в данные не попадает
function status(P, rawP) {
  const pos = P.map(p => rawP.indexOf("['" + p[0] + "'"));
  return P.map((p, i) => {
    const seg = pos[i] < 0 ? '' : rawP.slice(pos[i], i + 1 < P.length && pos[i + 1] > pos[i] ? pos[i + 1] : rawP.length);
    const full = !!(p[4] && p[5] && p[6]), sample = seg.includes('/*ПРИМЕР*/');
    return {i, slug: SLUGS[i], name: p[0], state: !full ? 'empty' : sample ? 'draft' : 'live', missing: [['задача', p[4]], ['что сделано', p[5]], ['результат', p[6]]].filter(x => !x[1]).map(x => x[0])};
  });
}

const rel = (slug, L) => 'cases/' + slug + '-' + L + '.html';
const url = (slug, L) => U + rel(slug, L);

function page(c, L, ctx) {
  const {P, PTY, TP, ARTS, csp, icon, st} = ctx, x = X[L], p = P[c.i], k = KIND[PTY[c.i]];
  if (!k) throw new Error('cases: для типа «' + PTY[c.i] + '» (PTY[' + c.i + ']) нет записи в KIND');
  if (!c.slug) throw new Error('cases: для проекта «' + p[0] + '» нет slug: допишите его в SLUGS (tools/cases/lib.js)');
  const t = s => L === 'ru' ? s : (ctx.EN[s] !== undefined ? ctx.EN[s] : (/[А-Яа-яЁё]/.test(s) ? (ctx.missing.add(s), s) : s));
  const name = t(p[0]), cap = t(p[1]), lede = t(p[2]), task = t(p[4]), did = t(p[5]), res = t(p[6]);
  const title = plain(name + ': ' + lc(cap) + x.titleEnd);
  const desc = cut(plain(cap + '. ' + task + ' ' + res), 158);
  const me = url(c.slug, L), pair = url(c.slug, L === 'ru' ? 'en' : 'ru'), home = L === 'ru' ? U : U + 'en/', hp = L === 'ru' ? '../' : '../en/';
  const tp = TP[k.tp], draft = c.state === 'draft';
  const others = st.filter(o => o.state === 'live' && o.i !== c.i);
  const arts = k.arts.map(n => ARTS[L][n]).filter(Boolean);
  const ld = {'@context': 'https://schema.org', '@graph': [
    {'@type': 'Article', headline: title, description: desc, inLanguage: L, mainEntityOfPage: me, image: U + 'img/og.jpg', author: {'@type': 'Person', name: x.by, url: U}, about: plain(name)},
    {'@type': 'BreadcrumbList', itemListElement: [{'@type': 'ListItem', position: 1, name: x.home, item: home}, {'@type': 'ListItem', position: 2, name: plain(name), item: me}]}]};
  const words = [name, cap, lede, task, did, res, tp[1], tp[2]].join(' ').replace(/\*/g, '').split(/\s+/).filter(Boolean).length;
  ld['@graph'][0].wordCount = words;
  const head = '<!doctype html><html lang="' + L + '"><head><meta charset="utf-8"><meta name="referrer" content="strict-origin-when-cross-origin"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + esc(title) + '</title><meta name="description" content="' + esc(desc) + '">' +
    (draft ? '<meta name="robots" content="noindex,follow">' : '') +
    '<link rel="canonical" href="' + me + '"><link rel="alternate" hreflang="' + L + '" href="' + me + '"><link rel="alternate" hreflang="' + (L === 'ru' ? 'en' : 'ru') + '" href="' + pair + '">' +
    '<meta name="theme-color" content="#08070f" media="(prefers-color-scheme: dark)"><meta name="theme-color" content="#f7f5fc" media="(prefers-color-scheme: light)">' +
    '<meta property="og:type" content="article"><meta property="og:title" content="' + esc(title) + '"><meta property="og:description" content="' + esc(desc) + '"><meta property="og:url" content="' + me + '">' +
    '<meta property="og:image" content="' + U + 'img/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="' + x.loc + '"><meta name="twitter:card" content="summary_large_image">' +
    '<script type="application/ld+json">' + JSON.stringify(ld) + '</script>' + icon + '<link rel="stylesheet" href="../articles/article.css"></head>';
  const body = '<body><header class="top"><a class="home" href="' + hp + '"><i>←</i>' + x.by + '</a><a class="btn sm" href="' + hp + '#contact">' + x.talk + '</a></header>' +
    '<main><p class="kicker">' + x.kicker + ' · ' + k[L] + '</p><h1>' + inline(name) + '</h1><p class="meta"><span>' + x.by + '</span><span>' + inline(cap) + '</span></p>' +
    '<p class="note"><b>' + x.short + '</b> ' + inline(lede) + '</p>' +
    '<h2>' + x.task + '</h2><p>' + inline(task) + '</p><h2>' + x.did + '</h2><p>' + inline(did) + '</p><h2>' + x.res + '</h2><p>' + inline(res) + '</p>' +
    '<h2>' + x.cost + '</h2><p>' + inline(t(tp[1])) + '</p><p>' + inline(t(tp[2])) + '</p>' +
    '<div class="cta"><h2>' + x.ctaH + '</h2><p>' + x.ctaP + '</p><a class="btn" href="' + hp + '#contact">' + x.ctaB + '</a></div>' +
    (others.length ? '<nav class="more" aria-label="' + x.moreCases + '"><h2>' + x.moreCases + '</h2>' + others.map(o => '<a href="' + o.slug + '-' + L + '.html">' + esc(plain(t(o.name))) + '</a>').join('') + '</nav>' : '') +
    (arts.length ? '<nav class="more" aria-label="' + x.moreArts + '"><h2>' + x.moreArts + '</h2>' + arts.map(a => '<a href="../' + esc(a[1]) + '">' + esc(a[0]) + '</a>').join('') + '</nav>' : '') +
    '</main></body></html>\n';
  return csp.apply(head + body, 'static');
}

// ctx: {P, PTY, TP, ARTS, EN, csp, rawP}; результат: {list, files: [{rel, html}], missing: Set, live: [...]}
function build(ctx) {
  const st = status(ctx.P, ctx.rawP);
  const icon = (fs.readFileSync(path.join(SITE, 'articles', 'skolko-stoit-sait-ru.html'), 'utf8').match(/<link rel="icon"[^>]*>/) || [''])[0];
  const missing = new Set(), files = [];
  const c2 = Object.assign({}, ctx, {icon, st, missing});
  for (const c of st) if (c.state !== 'empty') for (const L of ['ru', 'en']) files.push({rel: rel(c.slug, L), html: page(c, L, c2)});
  return {list: st, files, missing, live: st.filter(c => c.state === 'live')};
}

// записи sitemap: страницы-кейсы со статусом live; существующие записи (и их lastmod) не трогаем
function sitemap(xml, live) {
  const want = new Set(); live.forEach(c => ['ru', 'en'].forEach(L => want.add(url(c.slug, L))));
  const re = /<url><loc>([^<]*\/cases\/[^<]*)<\/loc>[\s\S]*?<\/url>\n?/g, have = new Map();
  let out = xml.replace(re, (all, loc) => { if (want.has(loc)) { have.set(loc, all); return all; } return ''; });
  const add = [...want].filter(l => !have.has(l)).map(l => '<url><loc>' + l + '</loc><lastmod>' + new Date().toISOString().slice(0, 10) + '</lastmod></url>\n');
  if (add.length) {
    const at = out.indexOf('<url><loc>' + U + 'privacy.html</loc>');
    out = at < 0 ? out.replace('</urlset>', add.join('') + '</urlset>') : out.slice(0, at) + add.join('') + out.slice(at);
  }
  return out;
}

module.exports = {build, sitemap, status, SLUGS, rel, url};
