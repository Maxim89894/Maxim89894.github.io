// Пересборка статей: node tools/articles/build.js, затем npm run seo (вернёт CSP-метатег на страницы)
// Берёт тексты из content.js, вставляет между заголовком и блоком «Обсудим задачу», считает время чтения,
// добавляет блок «Частые вопросы» (видимый текст) и разметку BreadcrumbList для поисковиков. FAQPage не пишем: Google почти не показывает такие сниппеты обычным сайтам. Шапка и «Ещё статьи» не трогаются.
const fs = require('fs'), path = require('path');
const C = require('./content.js'), DIR = path.join(__dirname, '../../site/articles/'), U = 'https://maxim89894.github.io/';
const mins = {};
for (const [slug, a] of Object.entries(C)) {
  const f = DIR + slug + '.html', ru = slug.endsWith('-ru');
  let h = fs.readFileSync(f, 'utf8');
  const title = h.match(/<h1>([^<]*)<\/h1>/)[1];
  const faq = (ru ? '<h2>Частые вопросы</h2>' : '<h2>FAQ</h2>') + a.faq.map(([q, x]) => '<h3>' + q + '</h3><p>' + x + '</p>').join('');
  const words = (a.body + faq).replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length, m = Math.max(1, Math.round(words / 180));
  mins[slug] = m;
  const head = '<p class="kicker">' + (ru ? 'Статья · ' + m + ' мин' : 'Article · ' + m + ' min') + '</p><h1>' + title + '</h1>' +
    '<p class="meta"><span>' + (ru ? 'Максим' : 'Maxim') + '</span><span>' + (ru ? 'Обновлено 27 октября 2026' : 'Updated 27 October 2026') + '</span></p>';
  const a0 = h.indexOf('<main>') + 6, a1 = h.indexOf('<div class="cta">');
  h = h.slice(0, a0) + head + a.body.trim() + faq + h.slice(a1);
  // разметка: статья + вопросы + крошки
  const ld = h.match(/<script type="application\/ld\+json">([^<]*)<\/script>/);
  const art = JSON.parse(ld[1]), g = art['@graph'] ? art['@graph'][0] : art;
  delete g['@context']; g.wordCount = words;
  const graph = {'@context': 'https://schema.org', '@graph': [g,
    {'@type': 'BreadcrumbList', itemListElement: [{'@type': 'ListItem', position: 1, name: ru ? 'Главная' : 'Home', item: ru ? U : U + 'en/'},
      {'@type': 'ListItem', position: 2, name: title, item: U + 'articles/' + slug + '.html'}]}]};
  h = h.replace(ld[0], '<script type="application/ld+json">' + JSON.stringify(graph) + '</script>');
  fs.writeFileSync(f, h);
  console.log(slug, words + ' слов,', m + ' мин');
}
fs.writeFileSync(path.join(__dirname, 'minutes.json'), JSON.stringify(mins));
