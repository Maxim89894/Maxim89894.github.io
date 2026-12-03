// Английская страница site/en/index.html — производная от site/index.html (русская версия — единственный исходник).
// Генерация строгая: если разметка исходника изменилась и подмена не нашла своё место, скрипт падает с понятным сообщением,
// а не выпускает страницу с русскими метатегами.
const U = 'https://maxim89894.github.io/';

const EN = {
  title: 'Maxim — websites, bots and apps',
  desc: 'Website not bringing in leads? I build websites, bots and apps that pay off. First draft in 3 days, price known upfront.',
  ogTitle: 'Website not bringing in leads? Fixable — Maxim',
  ogDesc: 'Websites, bots and apps that pay off. First draft in 3 days, price known upfront.',
  imgAlt: 'Maxim — websites, bots and apps that pay off',
};

function must(h, from, to) {
  if (!h.includes(from)) throw new Error('en-page: в index.html не найден фрагмент для подмены: ' + from.slice(0, 90));
  return h.replace(from, () => to);
}
const metaContent = (h, sel, val) => {
  const re = new RegExp('(<meta ' + sel + ' content=")[^"]*(">)');
  if (!re.test(h)) throw new Error('en-page: нет <meta ' + sel + '>');
  return h.replace(re, (a, b, c) => b + val + c);
};

// ru — готовый (после sync) текст русской страницы; seoEn — HTML блока <!--seo:start-->…<!--seo:end--> на английском
function toEn(ru, seoEn) {
  let h = ru;
  h = must(h, '<html lang="ru"', '<html lang="en"');
  // <base> стоит до любых относительных адресов: /en/ лежит на уровень глубже, а fonts/, img/, video/, docs/, articles/ — в корне
  h = must(h, '<meta charset="utf-8">', '<meta charset="utf-8"><base href="../">');
  // «?lang=ru» → на русскую страницу
  h = h.replace(/<script id="langgate">[\s\S]*?<\/script>/, () => '<script id="langgate">(function(){try{var u=new URL(location.href);if(u.searchParams.get(\'lang\')===\'ru\'){try{localStorage.mwLang=\'ru\'}catch(e){}u.searchParams.delete(\'lang\');var t=new URL(\'./\',document.baseURI);t.search=u.search;t.hash=u.hash;location.replace(t.href)}}catch(e){}})()</script>');
  if (!h.includes("get('lang')==='ru'")) throw new Error('en-page: не найден скрипт langgate');
  h = must(h, '<link rel="preload" href="fonts/Jost-cyr.woff2" as="font" type="font/woff2" crossorigin>', ''); // кириллица на английской странице не нужна
  h = must(h, '<label>Не заполняйте это поле<input', '<label>Leave this field empty<input'); // скрытая приманка для ботов: на английской странице без кириллицы
  h = h.replace(/<title>[^<]*<\/title>/, () => '<title>' + EN.title + '</title>');
  h = metaContent(h, 'name="description"', EN.desc);
  h = metaContent(h, 'property="og:title"', EN.ogTitle);
  h = metaContent(h, 'property="og:description"', EN.ogDesc);
  h = metaContent(h, 'property="og:image:alt"', EN.imgAlt);
  h = metaContent(h, 'property="og:locale"', 'en_US');
  h = metaContent(h, 'property="og:locale:alternate"', 'ru_RU');
  h = metaContent(h, 'property="og:url"', U + 'en/');
  h = metaContent(h, 'name="twitter:title"', EN.ogTitle);
  h = metaContent(h, 'name="twitter:description"', EN.ogDesc);
  h = metaContent(h, 'name="twitter:image:alt"', EN.imgAlt);
  h = must(h, '<link rel="canonical" href="' + U + '">', '<link rel="canonical" href="' + U + 'en/">');
  h = must(h, "var LANG='ru';/*page-lang*/", "var LANG='en';/*page-lang*/");
  const re = /<!--seo:start-->[\s\S]*?<!--seo:end-->/;
  if (!re.test(h)) throw new Error('en-page: нет маркеров seo');
  return h.replace(re, () => seoEn);
}

module.exports = {toEn, EN};
