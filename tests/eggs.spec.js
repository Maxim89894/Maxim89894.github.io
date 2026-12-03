// «Секреты»: три пасхалки (сдуть точки, восемь стрелок, слово), код скидки, ссылка ?go=hunt, код в заявке.
// Кнопка «Сдуть точки» есть только при WebGL, поэтому первый секрет здесь имитируется событием dotbg:blow (его шлёт панель фона),
// а на «слабом» устройстве (класс nogl) проверяется запасной путь.
const {test, expect} = require('@playwright/test');
const {check, eggSum} = require('../tools/egg/check.js');

const chips = page => page.locator('#ctl .ch');
const clickChip = (page, re) => chips(page).filter({hasText: re}).first().click();
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('mwEggs') || 'null'));
const ARROWS = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight'];

function code(daysFromNow) {
  const d = new Date(); d.setDate(d.getDate() + daysFromNow);
  const p = n => ('0' + n).slice(-2);
  const body = 'DOTS5-' + p(d.getDate()) + p(d.getMonth() + 1) + p(d.getFullYear() % 100);
  return body + '-' + eggSum(body);
}
async function open(page, path = '/') {
  await page.goto(path);
  await expect(chips(page).filter({hasText: /Связаться|Get in touch/})).toBeVisible({timeout: 20000});
}
async function press(page, keys) { for (const k of keys) await page.keyboard.press(k); }

test('до первой находки пункта «Секреты» в меню нет', async ({page}) => {
  await page.goto('/?go=more');   // ?go=more сразу открывает «Ещё кое-что», кнопки «Связаться» там может не быть
  await expect(chips(page).filter({hasText: 'Статьи'})).toBeVisible({timeout: 30000});
  await expect(chips(page).filter({hasText: /Секреты|Мой код/})).toHaveCount(0);
});

test('восемь стрелок: плашка, запись в localStorage, повтор не засчитывается', async ({page}) => {
  await open(page);
  await press(page, ARROWS);
  await expect(page.locator('.egg.on')).toContainText('Секрет 1 из 3 найден');
  expect((await stored(page)).f).toEqual(['keys']);
  await press(page, ARROWS);
  await expect(page.locator('.egg.on')).toContainText('уже найден');
  expect((await stored(page)).f).toEqual(['keys']);
});

test('стрелки внутри набранного текста кодом не считаются', async ({page}) => {
  await open(page);
  await page.locator('#ctl input').fill('привет');
  await press(page, ARROWS);
  await expect(page.locator('.egg.on')).toHaveCount(0);
  expect(await stored(page)).toBeNull();
});

test('слово «секрет» в поле вопроса — секрет, а не заявка', async ({page}) => {
  await open(page);
  await page.locator('#ctl input').fill('Секрет!');
  await page.keyboard.press('Enter');
  await expect(page.locator('#feed')).toContainText(/секрет\s*1\s*из\s*3/i, {timeout: 20000});
  expect((await stored(page)).f).toEqual(['word']);
  await expect(chips(page).filter({hasText: 'Связаться'})).toBeVisible({timeout: 30000});
  await expect(chips(page).filter({hasText: 'Оставить заявку'})).toHaveCount(0);
});

test('все три: код нужного вида, настоящий по tools/egg/check.js, срок 14 дней', async ({page}) => {
  await open(page);
  await press(page, ARROWS);
  await page.evaluate(() => window.dispatchEvent(new Event('dotbg:blow')));
  await expect(page.locator('.egg.on')).toContainText('Секрет 2 из 3 найден');
  await page.locator('#ctl input').fill('пасхалка'); await page.keyboard.press('Enter');
  await expect(chips(page).filter({hasText: 'Скопировать код'})).toBeVisible({timeout: 40000});
  const st = await stored(page);
  expect(st.f.sort()).toEqual(['dots', 'keys', 'word']);
  expect(st.c).toMatch(/^DOTS5-\d{6}-[0-9A-Z]{3}$/);
  const r = check(st.c);
  expect(r.ok).toBe(true);
  expect(r.pct).toBe(5);
  expect(r.left).toBeGreaterThanOrEqual(14);
  await expect(page.locator('#feed')).toContainText(st.c);
  await expect(page.locator('#feed')).toContainText('Действует до', {timeout: 20000});
  await expect(chips(page).filter({hasText: /^Мой код скидки$|Секреты/})).toHaveCount(0);   // это экран награды, не меню
});

test('слабое устройство (nogl): секрет с точками засчитывается сам, когда найдены два других', async ({page}) => {
  await open(page);
  await page.evaluate(() => { const h = document.getElementById('dotbg-ui'); if (h) h.classList.add('nogl'); });
  await press(page, ARROWS);
  await page.locator('#ctl input').fill('secret'); await page.keyboard.press('Enter');
  await expect(chips(page).filter({hasText: 'Скопировать код'})).toBeVisible({timeout: 40000});
  const st = await stored(page);
  expect(st.f.sort()).toEqual(['dots', 'keys', 'word']);
  expect(st.a).toBe(1);
  await expect(page.locator('#feed')).toContainText('Ваш код', {timeout: 20000});
});

test('ссылка ?go=hunt открывает охоту с нуля, подсказки меняются', async ({page}) => {
  await page.goto('/?go=hunt');
  await expect(chips(page).filter({hasText: 'Поделиться охотой'})).toBeVisible({timeout: 40000});
  await expect(page.locator('#feed')).toContainText(/Подсказка|настройки фона/, {timeout: 20000});
  await expect(chips(page).filter({hasText: 'Другая подсказка'})).toBeVisible();
  expect(await stored(page)).toBeNull();
});

test('просроченный код: награды нет, об этом сказано честно', async ({page}) => {
  const old = code(-3);
  await page.addInitScript(c => localStorage.setItem('mwEggs', JSON.stringify({f: ['dots', 'keys', 'word'], c, a: 0})), old);
  await page.goto('/?go=hunt');
  await expect(chips(page).filter({hasText: 'Поделиться охотой'})).toBeVisible({timeout: 40000});
  await expect(page.locator('#feed')).toContainText('Код больше не действует');
  await expect(chips(page).filter({hasText: 'Скопировать код'})).toHaveCount(0);
  expect(check(old).ok).toBe(false);
});

test('английская версия: слово и перевод строк', async ({page}) => {
  await page.goto('/en/');
  await expect(chips(page).filter({hasText: 'Get in touch'})).toBeVisible({timeout: 20000});
  await page.locator('#ctl input').fill('easter egg'); await page.keyboard.press('Enter');
  await expect(page.locator('#feed')).toContainText(/secret\s*1\s*of\s*3/i, {timeout: 20000});
});

test('код из «Секретов» уходит первой строкой текста заявки', async ({page}) => {
  const c = code(10);
  await page.addInitScript(v => localStorage.setItem('mwEggs', JSON.stringify({f: ['dots', 'keys', 'word'], c: v, a: 0})), c);
  const calls = [];
  await page.route('http://localhost:3000/', async r => {
    const res = await r.fetch();
    let b = await res.text();
    b = b.replace(/var ENDPOINT='[^']*';/, "var ENDPOINT='https://lead.test/';").replace("var THANKS='thanks.html';", "var THANKS='';").replace(/<meta[^>]*Content-Security-Policy[^>]*>/, '');
    await r.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: b});
  });
  const CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS'};
  await page.route('https://lead.test/', async r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({status: 204, headers: CORS});
    calls.push(JSON.parse(r.request().postData() || '{}'));
    return r.fulfill({status: 200, headers: CORS, contentType: 'application/json', body: '{"ok":true}'});
  });
  await open(page);
  await clickChip(page, /Связаться/); await clickChip(page, /Оставить заявку/); await clickChip(page, /^Сайт$/);
  await page.waitForSelector('#ctl input', {timeout: 20000});
  await page.fill('#ctl input', 'Аня'); await page.keyboard.press('Enter');
  await page.waitForSelector('#ctl input', {timeout: 20000});
  await page.fill('#ctl input', 'anna@example.com'); await page.keyboard.press('Enter');
  await expect(chips(page).filter({hasText: 'Согласен, отправить'})).toBeVisible({timeout: 30000});
  await clickChip(page, /Согласен, отправить/);
  await expect.poll(() => calls.length, {timeout: 20000}).toBeGreaterThan(0);
  expect(calls[0].message.split('\n')[0]).toBe('Код скидки: ' + c);
});
