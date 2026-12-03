// Общение с посетителем в форме заявки: проверка контакта, статус отправки, повтор при сбое, понятные сообщения об ошибках.
// Воркер заявок подменяется в браузере (page.route), поэтому настоящий бэкенд не нужен.
const {test, expect} = require('@playwright/test');

const chips = page => page.locator('#ctl .ch');
const clickChip = (page, re) => chips(page).filter({hasText: re}).first().click();
const CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS'};

// открывает сайт с «подключённым» ENDPOINT и доводит форму до экрана согласия
async function toConsent(page, handler, contact, opts = {}) {
  const calls = [];
  await page.route('http://localhost:3000/', async r => {
    const res = await r.fetch();
    let b = await res.text();
    b = b.replace(/var ENDPOINT='[^']*';/, "var ENDPOINT='https://lead.test/';").replace("var THANKS='thanks.html';", "var THANKS='';").replace(/<meta[^>]*Content-Security-Policy[^>]*>/, '');
    await r.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: b});
  });
  await page.route('https://lead.test/', async r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({status: 204, headers: CORS});
    calls.push(JSON.parse(r.request().postData() || '{}'));
    return handler(r, calls.length);
  });
  await page.goto('/');
  await expect(chips(page).filter({hasText: 'Связаться'})).toBeVisible({timeout: 20000});
  await clickChip(page, /Связаться/); await clickChip(page, /Оставить заявку/);
  await clickChip(page, /^Сайт$/);
  await fillName(page);
  await page.waitForSelector('#ctl input', {timeout: 20000});
  await page.fill('#ctl input', contact); await page.keyboard.press('Enter');
  if (!opts.noConsent) await expect(chips(page).filter({hasText: 'Согласен, отправить'})).toBeVisible({timeout: 30000});
  return calls;
}
// порядок заявки: что нужно → имя → контакт → согласие (имя можно пропустить)
async function fillName(page) {
  await page.waitForSelector('#ctl input', {timeout: 20000});
  await page.fill('#ctl input', 'Аня'); await page.keyboard.press('Enter');
}
// детали — по желанию: кнопка на экране согласия ведёт к трём вопросам брифа, затем «пара слов»
async function skipBrief(page) {
  for (let i = 0; i < 3; i++) {
    await expect(chips(page).filter({hasText: /^Свой ответ$/})).toBeVisible({timeout: 30000});
    await chips(page).filter({hasText: /^Пропустить$/}).first().click();
  }
}
// короткий путь: сразу «Согласен, отправить»
async function skipMessage(page) {
  await expect(chips(page).filter({hasText: 'Согласен, отправить'})).toBeVisible({timeout: 30000});
  await clickChip(page, /Согласен, отправить/);
}
const ok = r => r.fulfill({status: 200, headers: CORS, contentType: 'application/json', body: '{"ok":true}'});

test('contact: a typo gets one friendly re-ask, then any answer is accepted', async ({page}) => {
  await toConsent(page, ok, 'asdf', {noConsent: true});
  await expect(page.locator('#feed')).toContainText(/Это не похоже на контакт/, {timeout: 20000});
  await page.waitForSelector('#ctl input', {timeout: 20000});   // поле снова на месте
  await page.fill('#ctl input', 'asdf'); await page.keyboard.press('Enter');
  await expect(chips(page).filter({hasText: 'Согласен, отправить'})).toBeVisible({timeout: 30000});   // со второго раза принято: идём дальше, к согласию
});

test('success: a Telegram link is stored as @name, the reply names the channel, language is sent', async ({page}) => {
  const calls = await toConsent(page, ok, 'https://t.me/maxim_dev');
  await skipMessage(page);
  await expect(page.locator('#feed')).toContainText(/Напишу вам в Telegram:\s*@maxim_dev/, {timeout: 30000});
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({kind: 'request', contact: '@maxim_dev', lang: 'ru'});
});

test('success by email mentions the spam folder', async ({page}) => {
  await toConsent(page, ok, 'anna@example.com');
  await skipMessage(page);
  await expect(page.locator('#feed')).toContainText(/на\s*anna@example\.com/, {timeout: 30000});
  await expect(page.locator('#feed')).toContainText(/Спам/);
});

test('a server error is retried once and the visitor never notices', async ({page}) => {
  const calls = await toConsent(page, (r, n) => r.fulfill({status: n === 1 ? 502 : 200, headers: CORS, contentType: 'application/json', body: '{}'}), 'anna@example.com');
  await skipMessage(page);
  await expect(page.locator('#feed')).toContainText(/Заявку\s*получил/, {timeout: 30000});
  expect(calls).toHaveLength(2);
});

test('failure: explains what happened, opens nothing by itself, offers retry, email and copy', async ({page}) => {
  let navigated = false;
  page.on('framenavigated', f => { if (/^mailto:/.test(f.url())) navigated = true; });
  const calls = await toConsent(page, r => r.abort('failed'), 'anna@example.com');
  await skipMessage(page);
  await expect(page.locator('#feed')).toContainText(/Не получилось отправить напрямую/, {timeout: 40000});
  for (const t of [/Попробовать ещё раз/, /Открыть письмо/, /Скопировать заявку/]) await expect(chips(page).filter({hasText: t})).toBeVisible({timeout: 20000});
  expect(calls).toHaveLength(2);        // одна попытка + один повтор
  expect(navigated).toBe(false);
});

test('English page: success and failure messages are translated', async ({page}) => {
  await page.route('http://localhost:3000/en/', async r => {
    const res = await r.fetch();
    let b = await res.text();
    b = b.replace(/var ENDPOINT='[^']*';/, "var ENDPOINT='https://lead.test/';").replace("var THANKS='thanks.html';", "var THANKS='';").replace(/<meta[^>]*Content-Security-Policy[^>]*>/, '');
    await r.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: b});
  });
  await page.route('https://lead.test/', r => r.request().method() === 'OPTIONS' ? r.fulfill({status: 204, headers: CORS}) : ok(r));
  await page.goto('/en/');
  await expect(chips(page).first()).toBeVisible({timeout: 20000});
  const html = await page.content();
  for (const en of ['Request received.', 'Couldn’t send it directly.', 'Try again', 'Open the email']) expect(html).toContain(en);
});

test('without a lead worker (default config) the mail flow still works', async ({page}) => {
  await page.route('http://localhost:3000/', async r => {   // ENDPOINT в index.html может быть уже заполнен: здесь нужен вид «без воркера»
    const res = await r.fetch();
    const b = (await res.text()).replace(/var ENDPOINT='[^']*';/, "var ENDPOINT='';").replace(/<meta[^>]*Content-Security-Policy[^>]*>/, '');
    await r.fulfill({response: res, body: b});
  });
  await page.goto('/');
  await expect(chips(page).filter({hasText: 'Связаться'})).toBeVisible({timeout: 20000});
  await clickChip(page, /Связаться/); await clickChip(page, /Оставить заявку/);
  await clickChip(page, /^Сайт$/);
  await fillName(page);
  await page.waitForSelector('#ctl input', {timeout: 20000});
  await page.fill('#ctl input', 'anna@example.com'); await page.keyboard.press('Enter');
  await skipMessage(page);
  await expect(page.locator('#feed')).toContainText(/Почти\s*готово/, {timeout: 40000});
  await expect(chips(page).filter({hasText: 'Скопировать заявку'})).toBeVisible({timeout: 20000});
  await expect(chips(page).filter({hasText: 'Открыть письмо ещё раз'})).toBeVisible();
});

// ---- бриф, черновик, статус доступности ----
async function toForm(page) {
  await page.goto('/');
  await expect(chips(page).filter({hasText: 'Связаться'})).toBeVisible({timeout: 20000});
  await clickChip(page, /Связаться/);
}

test('brief: answers (chip, own words, skipped) reach the request as q1…q3 fields', async ({page}) => {
  const calls = await toConsent(page, ok, 'anna@example.com');
  await clickChip(page, /^Добавить детали/);
  await expect(chips(page).filter({hasText: /^Свой ответ$/})).toBeVisible({timeout: 30000});
  await clickChip(page, /^Привлекать клиентов$/);
  await expect(chips(page).filter({hasText: /^Свой ответ$/})).toBeVisible({timeout: 30000});
  await clickChip(page, /^Свой ответ$/);
  await page.waitForSelector('#ctl input', {timeout: 20000});
  await page.fill('#ctl input', 'Есть старый на WordPress'); await page.keyboard.press('Enter');
  await expect(chips(page).filter({hasText: /^Свой ответ$/})).toBeVisible({timeout: 30000});
  await clickChip(page, /^Пропустить$/);
  await page.waitForSelector('#ctl .sk', {timeout: 20000});
  await page.locator('#ctl .sk').click();
  await expect(chips(page).filter({hasText: 'Согласен, отправить'})).toBeVisible({timeout: 30000});
  await clickChip(page, /Согласен, отправить/);
  await expect(page.locator('#feed')).toContainText(/Заявку\s*получил/, {timeout: 30000});
  expect(calls[0]['q1 Для чего нужен сайт?']).toBe('Привлекать клиентов');
  expect(calls[0]['q2 Есть ли уже сайт?']).toBe('Есть старый на WordPress');
  expect(Object.keys(calls[0]).filter(k => /^q3/.test(k))).toEqual([]);   // пропущенный вопрос не отправляется
});

test('draft: a page reload mid-form offers to continue where the visitor stopped', async ({page}) => {
  await toForm(page);
  await clickChip(page, /Оставить заявку/); await clickChip(page, /^Сайт$/);
  await fillName(page);
  await page.waitForSelector('#ctl input', {timeout: 20000});
  await page.fill('#ctl input', 'anna@example.com'); await page.keyboard.press('Enter');
  await expect(chips(page).filter({hasText: 'Согласен, отправить'})).toBeVisible({timeout: 30000});
  expect(await page.evaluate(() => sessionStorage.getItem('leadDraft'))).toContain('anna@example.com');
  await page.reload();
  await toForm(page);
  await clickChip(page, /Оставить заявку/);
  await expect(page.locator('#feed')).toContainText(/незаконченная заявка/, {timeout: 20000});
  await clickChip(page, /^Продолжить$/);
  await expect(chips(page).filter({hasText: 'Согласен, отправить'})).toBeVisible({timeout: 30000});  // имя и контакт вводить заново не нужно
});

test('draft: "Start over" clears it', async ({page}) => {
  await toForm(page);
  await page.evaluate(() => sessionStorage.setItem('leadDraft', JSON.stringify({n: 'Аня', c: 'anna@example.com', t: 'Сайт', m: '', b: [], l: 'ru'})));
  await clickChip(page, /Оставить заявку/);
  await expect(chips(page).filter({hasText: /^Начать заново$/})).toBeVisible({timeout: 20000});
  await clickChip(page, /^Начать заново$/);
  await expect(chips(page).filter({hasText: /^Сайт$/})).toBeVisible({timeout: 20000});
  expect(await page.evaluate(() => sessionStorage.getItem('leadDraft'))).toBeNull();
});

// время в браузере подменяется: HOURS по умолчанию — пн–пт, 10:00–19:00 по Тбилиси (UTC+4)
for (const [title, iso, want] of [
  ['working hours', '2026-12-02T10:20:00Z', /Сейчас у меня 14:20\.\s*Я на связи до 19:00 — отвечу сегодня/],
  ['late evening', '2026-12-02T17:00:00Z', /Сейчас у меня 21:00\.\s*Отвечу завтра после 10:00/],
  ['weekend', '2026-12-05T08:00:00Z', /Сейчас у меня 12:00\.\s*Отвечу в понедельник после 10:00/],
]) {
  test('availability: ' + title, async ({browser}) => {
    const ctx = await browser.newContext(), page = await ctx.newPage();
    await page.addInitScript(t => { const R = Date, off = t - R.now(); globalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }, Date.parse(iso));
    await toForm(page);
    await expect(page.locator('#feed')).toContainText(want, {timeout: 30000});
    await ctx.close();
  });
}

test('every new dialog string has an English translation', async () => {
  const fs = require('fs'), vm = require('vm');
  for (const f of ['site/index.html', 'site/en/index.html']) {
    const html = fs.readFileSync(f, 'utf8');
    const b = html.indexOf('var BRIEF='), e = html.indexOf('}; //', b);
    const BRIEF = vm.runInNewContext('(' + html.slice(b + 10, e + 1) + ')');
    const strings = new Set();
    for (const k of Object.keys(BRIEF)) for (const [q, opts] of BRIEF[k]) { strings.add(q); opts.forEach(o => strings.add(o)); }
    ['Страница, на которой клиент понимает ваше предложение и сразу оставляет заявку.', 'Посмотреть пример', 'Посчитать цену', 'Задайте свой вопрос', 'Готового ответа нет. *Отвечу лично* — оставьте контакт.', 'Напишите вопрос — *отвечу лично*.', 'Ваш вопрос', 'Вопрос', 'Добавить детали (по желанию)', 'Пришлю на {c}.', '← В начало',
     'Три быстрых вопроса.', 'Свой ответ', 'Напишите своими словами.', 'Ваш ответ', 'Есть незаконченная заявка. *Продолжим?*', 'Хотите, подберу формат за три вопроса?', 'Опишите задачу в паре слов.', 'Оплата: *50 %* вперёд, остальное — по этапам.', 'Точную цену назову после короткого разговора.', '*Заявку получил.* Отвечу на {c}. Если письма нет — загляните в «Спам».', '*Заявку получил.* Напишу вам в Telegram: {c}.', '*Заявку получил.* Свяжусь с вами по номеру {c}.', '*Заявку получил.*', 'Хостинг и домен под присмотром, исправление ошибок, мелкие правки текстов и цен.', 'Всё из «Спокойствия» плюс новые разделы и функции, аналитика, ежемесячный отчёт.', 'Продолжить', 'Начать заново',
     'Сейчас у меня {time}.', 'Я на связи до {to} — отвечу сегодня.', 'Отвечу {when} после {from}.', 'сегодня', 'завтра', 'в понедельник', 'в воскресенье'].forEach(x => strings.add(x));
    const k = html.indexOf('var EN={"'), dic = html.slice(k, html.indexOf('};', k));
    const missing = [...strings].filter(x => !dic.includes('"' + x + '":'));
    expect(missing, f).toEqual([]);
  }
});

// ---- логика диалога: вопросы, услуги, порядок заявки, после отправки ----
test('«Сайт» explains first and offers order, example and estimate instead of the form', async ({page}) => {
  await page.goto('/');
  await expect(chips(page).filter({hasText: 'Связаться'})).toBeVisible({timeout: 20000});
  await clickChip(page, /^Сайт$/);
  for (const t of [/^Заказать$/, /^Посмотреть пример$/, /^Посчитать цену$/]) await expect(chips(page).filter({hasText: t})).toBeVisible({timeout: 30000});
  await expect(page.locator('#ctl input')).toHaveCount(0);
});

test('«Вопросы» has a text field; an unknown question is sent as a request of type «Вопрос»', async ({page}) => {
  const calls = [];
  await page.route('http://localhost:3000/', async r => {
    const res = await r.fetch();
    let b = await res.text();
    b = b.replace(/var ENDPOINT='[^']*';/, "var ENDPOINT='https://lead.test/';").replace("var THANKS='thanks.html';", "var THANKS='';").replace(/<meta[^>]*Content-Security-Policy[^>]*>/, '');
    await r.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: b});
  });
  await page.route('https://lead.test/', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({status: 204, headers: CORS}); calls.push(JSON.parse(r.request().postData() || '{}')); return ok(r); });
  await page.goto('/');
  await expect(chips(page).filter({hasText: 'Связаться'})).toBeVisible({timeout: 20000});
  await clickChip(page, /^Вопросы$/);
  await page.waitForSelector('#ctl input', {timeout: 20000});
  await page.fill('#ctl input', 'Какая предоплата?'); await page.keyboard.press('Enter');
  await expect(page.locator('#feed')).toContainText('50 %', {timeout: 20000});
  await page.waitForSelector('#ctl input', {timeout: 20000});
  await page.fill('#ctl input', 'Умеете делать игры на Unity?'); await page.keyboard.press('Enter');
  await page.waitForSelector('#ctl .sk', {timeout: 20000}); await page.locator('#ctl .sk').click();   // имя можно пропустить
  await page.waitForSelector('#ctl input', {timeout: 20000});
  await page.fill('#ctl input', 'anna@example.com'); await page.keyboard.press('Enter');
  await skipMessage(page);
  await expect(chips(page).filter({hasText: /^Работы$/})).toBeVisible({timeout: 30000});
  expect(calls[0]).toMatchObject({type: 'Вопрос', message: 'Умеете делать игры на Unity?', contact: 'anna@example.com'});
  // после заявки — другие кнопки: не меню заказа
  for (const t of [/^Работы$/, /^Статьи$/, /чек-лист/i]) await expect(chips(page).filter({hasText: t})).toBeVisible();
  await expect(chips(page).filter({hasText: /^Сайт$/})).toHaveCount(0);
});

// ---- приветствие, цвет, черновик, обещания ----
test('the menu is clickable at once and a click cuts the greeting short', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', {get: () => false}));   // обычный темп: приветствие идёт ~15 с, клик точно попадает в него
  await page.goto('/');
  await expect(chips(page).filter({hasText: /^Сайт$/})).toBeVisible({timeout: 5000});
  await clickChip(page, /^Сайт$/);
  await expect(chips(page).filter({hasText: /^Заказать$/})).toBeVisible({timeout: 30000});
  await page.waitForTimeout(3000);
  await expect(page.locator('#feed')).not.toContainText('Что нужно?');   // хвост приветствия не появился после нажатия
});

test('accent colour belongs to the section, not to the click count', async ({page}) => {
  await page.goto('/');
  const ac = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ac').trim());
  await clickChip(page, /^Сайт$/); await expect(chips(page).filter({hasText: /^Заказать$/})).toBeVisible({timeout: 30000});
  const a1 = await ac();
  await clickChip(page, /← Назад/); await expect(chips(page).filter({hasText: /^Цены$/})).toBeVisible({timeout: 30000});
  await clickChip(page, /^Цены$/); await expect(chips(page).filter({hasText: /^Заказать$/})).toBeVisible({timeout: 30000});
  const a2 = await ac();
  await clickChip(page, /← Назад/); await expect(chips(page).filter({hasText: /^Сайт$/})).toBeVisible({timeout: 30000});
  await clickChip(page, /^Сайт$/); await expect(chips(page).filter({hasText: /^Заказать$/})).toBeVisible({timeout: 30000});
  expect(await ac()).toBe(a1);
  expect(a2).not.toBe(a1);
});

test('an unfinished draft is offered the same way from every entry to the form', async ({page}) => {
  await page.goto('/');
  await page.evaluate(() => sessionStorage.setItem('leadDraft', JSON.stringify({n: 'Аня', c: 'anna@example.com', t: 'Сайт', m: '', b: [], l: 'ru'})));
  await clickChip(page, /^Бот$/); await expect(chips(page).filter({hasText: /^Заказать$/})).toBeVisible({timeout: 30000});
  await clickChip(page, /^Заказать$/);
  await expect(page.locator('#feed')).toContainText(/незаконченная заявка/, {timeout: 20000});
});

test('the dialog does not promise «в течение дня» and the first draft is named only in FAQ and steps', async ({page}) => {
  await page.goto('/');
  const src = await page.evaluate(() => [...document.scripts].map(x => x.textContent).join('\n'));
  const code = src.replace(/var EN=\{[^\n]*\n/g, '');      // словарь переводов не считаем
  expect(code).not.toMatch(/в течение дня/);
  expect((code.match(/Первый вариант/g) || []).length).toBeLessThanOrEqual(4);   // шаг «Как работаю», FAQ «Какие сроки?», приветствие рекламного лендинга и карточка «Коротко»
});
