// Вид диалога: на экране всегда одна строка, она стоит посередине, кнопки лежат ниже, печать идёт неспешно.
const {test, expect} = require('@playwright/test');
const sizes = [[1440, 900], [390, 844], [844, 390], [320, 640]];

const probe = () => {
  const v = [...document.querySelectorAll('#feed .l:not(.gone)')];
  const c = document.querySelector('#ctl').getBoundingClientRect(), r = v[0] && v[0].getBoundingClientRect();
  return {n: v.length, mid: r ? (r.top + r.bottom) / 2 : 0, bottom: r ? r.bottom : 0, ctop: c.top, ih: innerHeight, on: v[0] ? v[0].querySelectorAll('.c.on').length : 0};
};

for (const [w, h] of sizes) test(`one line, centred, buttons below ${w}x${h}`, async ({browser}) => {
  const ctx = await browser.newContext({viewport: {width: w, height: h}}), p = await ctx.newPage();
  await p.goto('/');
  await p.locator('#ctl .ch').filter({hasText: /^Цены$/}).click();
  const t0 = Date.now(); let seen = 0;
  while (Date.now() - t0 < 6000) {
    const r = await p.evaluate(probe);
    expect(r.n, 'на экране больше одной строки').toBeLessThanOrEqual(1);
    if (r.n === 1) {
      seen++;
      expect(Math.abs(r.mid - r.ih / 2), 'строка не посередине экрана').toBeLessThan(r.ih * 0.03);
      expect(r.bottom, 'строка заходит на кнопки').toBeLessThanOrEqual(r.ctop);
    }
    await p.waitForTimeout(100);
  }
  expect(seen).toBeGreaterThan(10);
  await ctx.close();
});

test('typing is unhurried: under 25 letters a second', async ({browser}) => {
  const ctx = await browser.newContext({viewport: {width: 1440, height: 900}}), p = await ctx.newPage();
  await p.addInitScript(() => Object.defineProperty(navigator, 'webdriver', {get: () => false}));   // в автотестах печать намеренно ускорена
  await p.goto('/');
  await p.locator('#ctl .ch').filter({hasText: /^Цены$/}).click();
  let a = null, b = null; const t0 = Date.now();
  while (Date.now() - t0 < 8000) {
    const r = await p.evaluate(probe), t = Date.now();
    if (r.n === 1 && r.on >= 3 && !a) a = {t, on: r.on};
    // меряем на отрезке подлиннее (до 20 знаков): на 8 знаках дрожание опроса под нагрузкой давало ложные 27/с
    if (a && r.n === 1 && r.on > (b ? b.on : a.on + 7)) b = {t, on: r.on};
    if (b && b.on >= a.on + 20) break;
    await p.waitForTimeout(40);
  }
  expect(a && b, 'строка не напечаталась').toBeTruthy();
  expect((b.on - a.on) / ((b.t - a.t) / 1000)).toBeLessThan(25);
  await ctx.close();
});

test('the first greeting lines are on screen at once, not typed', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', {get: () => false}));   // обычный темп, как у посетителя
  // Первая строка видна всего ~0,3 с, потом диалог идёт дальше, поэтому поллинг после goto('load') её иногда не успевал поймать.
  // Запоминаем её в момент появления (MutationObserver), а не ловим опросом.
  await page.addInitScript(() => {
    window.__first = null;
    new MutationObserver(() => {
      if (window.__first) return;
      const l = document.querySelector('#feed .l:not(.gone)');
      if (l && l.textContent.trim()) window.__first = {t: l.textContent.trim(), c: l.querySelectorAll('.c').length};
    }).observe(document, {childList: true, subtree: true, characterData: true});
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => window.__first), {timeout: 3000}).not.toBeNull();
  const first = await page.evaluate(() => window.__first);
  expect(first.t).toContain('Здравствуйте!');
  expect(first.c).toBe(0);   // обычный текст, не побуквенная печать: страница не пуста и LCP наступает сразу
});

// ---- правки v23: касание строки, вернувшийся посетитель, «Назад», «Хочу такое», целые предложения ----
const chipsOf = p => p.locator('#ctl .ch');
const clickChip = (p, re) => chipsOf(p).filter({hasText: re}).first().click();

test('a tap on the line finishes typing it at once', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', {get: () => false}));   // обычный темп
  await page.goto('/');
  await clickChip(page, /^Цены$/);
  await page.waitForTimeout(500);
  const before = await page.evaluate(probe);
  expect(before.on).toBeGreaterThan(0);
  await page.mouse.click(200, 200);
  await page.waitForTimeout(80);
  const after = await page.evaluate(() => { const l = document.querySelector('#feed .l:not(.gone)'); return {on: l.querySelectorAll('.c.on').length, all: l.querySelectorAll('.c').length}; });
  expect(after.on).toBe(after.all);
});

test('a returning visitor gets a short greeting', async ({page}) => {
  await page.goto('/');
  await page.waitForSelector('#ctl .ch.main');
  await page.reload();
  await expect(page.locator('#feed')).toContainText('С возвращением!', {timeout: 4000});
  await expect(page.locator('#feed')).not.toContainText('Сайт не приносит заявок');
});

test('a whole sentence is one line: it is never cut in half', async ({page}) => {
  await page.goto('/');
  await clickChip(page, /^Сайт$/);
  await expect(page.locator('#feed')).toContainText('Визитка — от 400 $, лендинг под рекламу — от 700 $.', {timeout: 20000});
  const lines = await page.locator('#feed .l').allTextContents();
  expect(lines).toContain('Визитка — от 400 $, лендинг под рекламу — от 700 $.');
});

test('«Назад» is one step back, «Хочу такое» does not ask what is needed', async ({page}) => {
  await page.goto('/');
  await clickChip(page, /^Работы$/);
  await clickChip(page, /^Бот в Telegram$/);
  await expect(chipsOf(page).filter({hasText: 'Хочу такое'})).toBeVisible({timeout: 20000});
  const asked = async () => ((await page.locator('#feed').textContent()).match(/Что нужно\?/g) || []).length;
  const before = await asked();                                       // #feed хранит всю беседу, и приветствие уже содержит «Что нужно?»: считаем, сколько раз спросили к этому моменту
  await clickChip(page, /Хочу такое/);
  await page.waitForSelector('#ctl input', {timeout: 20000});
  await expect(page.locator('#feed')).toContainText('Как вас зовут?');
  expect(await asked(), 'после «Хочу такое» «Что нужно?» не задаётся второй раз').toBe(before);
  await clickChip(page, /← Назад/);                                   // с первого шага заявки — обратно на проект
  await expect(chipsOf(page).filter({hasText: 'Хочу такое'})).toBeVisible({timeout: 5000});
  await clickChip(page, /Другие работы/);
  await clickChip(page, /← Назад/);                                   // из «Работ» — в главное меню
  await expect(chipsOf(page).filter({hasText: /^Цены$/})).toBeVisible({timeout: 5000});
});

test('with the on-screen keyboard open the dialog fits the visible area', async ({browser}) => {
  const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}), p = await ctx.newPage();
  await p.addInitScript(() => {   // имитация visualViewport при открытой клавиатуре
    const L = {}, fake = {height: innerHeight, offsetTop: 0, addEventListener(t, f) { (L[t] = L[t] || []).push(f); }};
    Object.defineProperty(window, 'visualViewport', {get: () => fake});
    window.__vv = h => { fake.height = h; (L.resize || []).forEach(f => f()); };
  });
  await p.goto('/');
  await clickChip(p, /^Связаться$/); await clickChip(p, /Оставить заявку/); await clickChip(p, /^Сайт$/);
  await p.waitForSelector('#ctl input', {timeout: 20000});
  await p.evaluate(() => window.__vv(544));
  await p.waitForTimeout(400);
  const r = await p.evaluate(() => ({talk: document.querySelector('.talk').getBoundingClientRect().bottom, inp: document.querySelector('#ctl input').getBoundingClientRect().bottom}));
  expect(r.talk).toBeLessThanOrEqual(545);
  expect(r.inp).toBeLessThanOrEqual(545);
  await ctx.close();
});
