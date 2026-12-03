// Карточка «Коротко» и вопрос своими словами на главном экране (без воркера ИИ: ASK_URL пуст, ответ ищется по ключевым словам)
const {test, expect} = require('@playwright/test');
const chips = p => p.locator('#ctl .ch');

test('quick summary: services, prices from PRICE and a contact button, no dialog needed', async ({page}) => {
  await page.goto('/');
  await page.waitForSelector('#ctl .ch.main', {timeout: 20000});
  await chips(page).filter({hasText: /^Коротко$/}).click();
  const d = page.locator('#sd');
  await expect(d).toBeVisible();
  for (const t of ['от 400 $', 'от 700 $', 'от 300 $', 'от 2 000 $', 'от 50 $ / мес.']) await expect(d).toContainText(t);
  await expect(d).not.toContainText('{time}');
  await d.locator('.ch', {hasText: 'Связаться'}).click();
  await expect(d).toBeHidden();
  await expect(page.locator('#feed')).toContainText('Что нужно', {timeout: 20000});
});

test('quick summary: closes with the button and opens by ?go=summary', async ({page}) => {
  await page.goto('/?go=summary');
  await expect(page.locator('#sd')).toBeVisible({timeout: 10000});
  await page.locator('#sd .ch', {hasText: 'Закрыть'}).click();
  await expect(page.locator('#sd')).toBeHidden();
});

test('free question on the main screen: answer from the FAQ when there is no AI worker', async ({page}) => {
  await page.goto('/');
  await page.waitForSelector('#ctl .ch.main', {timeout: 20000});
  await page.fill('#ctl input', 'Сколько стоит бот?');
  await page.keyboard.press('Enter');
  await expect(page.locator('#feed')).toContainText('Бот от 300 $', {timeout: 20000});
});

test('free question without an answer goes to a request, not to an invented reply', async ({page}) => {
  await page.goto('/');
  await page.waitForSelector('#ctl .ch.main', {timeout: 20000});
  await page.fill('#ctl input', 'Умеете делать видеоигры на Unity?');
  await page.keyboard.press('Enter');
  await expect(page.locator('#feed')).toContainText('Отвечу лично', {timeout: 20000});
});

test('main screen keeps keyboard focus on the first button, not on the question field', async ({page}) => {
  await page.goto('/');
  await page.waitForSelector('#ctl .ch.main', {timeout: 5000});
  await expect(chips(page).first()).toBeFocused({timeout: 5000});
});
