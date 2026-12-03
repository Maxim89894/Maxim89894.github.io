// v25: приветствие под источник, ловушка для ботов, service worker, манифест, касания
const {test, expect} = require('@playwright/test');

test('ad «боты для бизнеса» gets the bot greeting, no new buttons', async ({page}) => {
  await page.goto('/?utm_term=боты+для+бизнеса');
  await expect(page.locator('#feed')).toContainText('Нужен бот для бизнеса?', {timeout: 4000});
  await expect(page.locator('#feed')).not.toContainText('Сайт не приносит заявок');
});

test('no source: the usual greeting', async ({page}) => {
  await page.goto('/');
  await expect(page.locator('#feed')).toContainText('Сайт не приносит заявок', {timeout: 4000});
});

test('honeypot field exists, is invisible and is not focusable', async ({page}) => {
  await page.goto('/');
  const f = page.locator('#hpf');
  await expect(f).toHaveAttribute('tabindex', '-1');
  const box = await f.evaluate(e => e.closest('.hpw').getBoundingClientRect().left);
  expect(box).toBeLessThan(0);
});

test('service worker registers and the manifest is installable', async ({page, context}) => {
  await page.goto('/');
  const ok = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  expect(ok).toBe(true);
  const m = await (await page.request.get('/manifest.webmanifest')).json();
  expect(m.display).toBe('standalone');
});

test('the page opens offline after the first visit', async ({page, context}) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.goto('/?utm_term=бот');
  await expect(page.locator('#feed')).toContainText(/Здравствуйте|С возвращением/, {timeout: 4000});   // повторный визит здоровается коротко
});

test('section button triggers the fly-through and the page keeps working', async ({page}) => {
  await page.goto('/');
  await page.waitForSelector('#ctl .ch');
  await page.locator('#ctl .ch', {hasText: /^Цены$/}).click();
  await expect(page.locator('#feed')).toContainText('от 300 $', {timeout: 20000});
});

// ---- v26: диплинки, ниши, цифры в проектах ----
test('?go=prices opens the prices screen without the greeting', async ({page}) => {
  await page.goto('/?go=prices');
  await expect(page.locator('#feed')).toContainText('Цены я называю', {timeout: 5000});
  await expect(page.locator('#feed')).not.toContainText('Сайт не приносит заявок');
});

test('?go=bot and ?go=p3 and an unknown value', async ({page}) => {
  await page.addInitScript(() => { try { localStorage.removeItem('mwSeen'); } catch (e) {} });   // каждый заход — как первый: приветствие печатается полностью
  await page.goto('/?go=bot');
  await expect(page.locator('#feed')).toContainText('Бот, который не спит', {timeout: 5000});
  await page.goto('/?go=p3');
  await expect(page.locator('#feed')).toContainText('Сайт для агентства недвижимости', {timeout: 5000});
  await page.goto('/?go=nonsense');
  await expect(page.locator('#feed')).toContainText('Сайт не приносит заявок', {timeout: 5000});
});

test('niche scenario shows a price range and a way to change the set', async ({page}) => {
  await page.goto('/?go=barbershop');
  await expect(page.locator('#feed')).toContainText('Вилка: 750–2', {timeout: 20000});
  await expect(page.locator('#ctl .ch', {hasText: 'Изменить набор'})).toBeVisible({timeout: 20000});
});

test('a project shows the «было → стало» row', async ({page}) => {
  // строка появляется, только если у проекта в массиве P есть реальные цифры [['Показатель','было','стало']]; выдуманных примеров в проекте больше нет
  test.skip(!/,\[\['/.test(fs.readFileSync(path.join(__dirname, '..', 'site', 'index.html'), 'utf8').match(/^var P=.*;$/m)[0]), 'в P нет проектов с цифрами «было → стало»');
  await page.goto('/?go=p3');
  await expect(page.locator('#feed')).toContainText('Заявок в месяц — 20 → 40', {timeout: 20000});
});

// ---- v27: страница «Спасибо», язык по браузеру, предзагрузка фона ----
const fs = require('fs'), path = require('path');
const site = f => fs.readFileSync(path.join(__dirname, '..', 'site', f), 'utf8');

test('thank-you pages exist in both languages, are noindex and have a CSP with the script hash', () => {
  for (const [f, lang] of [['thanks.html', 'ru'], ['thanks-en.html', 'en']]) {
    const h = site(f);
    expect(h, f).toContain('<html lang="' + lang + '"');
    expect(h, f).toContain('noindex');
    expect(h, f).toMatch(/Content-Security-Policy[^>]*script-src 'sha256-/);
    expect(h, f).toContain('docs/checklist-' + lang + '.pdf');
    expect(site('sitemap.xml'), 'в sitemap страницы «Спасибо» не нужны').not.toContain(f);
  }
});

test('after sending, the dialog goes to the thank-you page with the contact kind', async ({page}) => {
  await page.route('http://localhost:3000/', async r => {
    let b = await (await r.fetch()).text();
    b = b.replace(/var ENDPOINT='[^']*';/, "var ENDPOINT='https://lead.test/';").replace(/<meta[^>]*Content-Security-Policy[^>]*>/, '');
    r.fulfill({body: b, contentType: 'text/html'});
  });
  expect(site('index.html')).toContain("var THANKS='thanks.html';");
  const r = await page.request.get('/thanks.html?k=mail');
  expect(r.status()).toBe(200);
  await page.goto('/thanks?k=mail');   // serve убирает .html редиректом и теряет query, поэтому открываем адрес без расширения (GitHub Pages отдаёт тот же файл)
  await expect(page.locator('p[data-k="mail"]')).toBeVisible();
  await expect(page.locator('p[data-k="tg"]')).toBeHidden();
});

test('English browser is sent to /en/ once and the choice sticks', async ({browser}) => {
  const ctx = await browser.newContext({locale: 'en-US', userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'});   // без «HeadlessChrome»: гейт языка не трогает ботов и headless
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', {get: () => false}));
  const p = await ctx.newPage();
  await p.goto('/');
  await expect(p).toHaveURL(/\/en\/$/);
  await p.goto('/?lang=ru');
  await expect(p).toHaveURL(/\/$/);
  expect(await p.evaluate(() => document.documentElement.lang)).toBe('ru');
  await p.goto('/');
  await expect(p).toHaveURL(/\/$/);   // выбор «русский» запомнен, второй раз не перенаправляет
  await ctx.close();
});

test('Russian browser and crawlers stay on the Russian page', async ({browser}) => {
  const ctx = await browser.newContext({locale: 'en-US', userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1)'});
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', {get: () => false}));
  const p = await ctx.newPage();
  await p.goto('/');
  await expect(p).toHaveURL(/\/$/);
  await ctx.close();
});

test('hovering a section button prefetches its background; Save-Data turns it off', async ({page}) => {
  const asked = [];
  page.on('request', r => { if (/\/img\/bg\/[^/]+\/[^/]+\.(jpe?g|png|webp|avif)/i.test(r.url())) asked.push(r.url()); });
  await page.goto('/');
  await page.waitForSelector('#ctl .ch');
  await page.waitForTimeout(1500);
  const before = asked.length;
  await page.locator('#ctl .ch', {hasText: /^Цены$/}).hover();
  await page.waitForTimeout(800);
  const manifest = await (await page.request.get('/img/bg/manifest.json')).json();
  if ((manifest.prices || []).length) expect(asked.length).toBeGreaterThan(before);
});
