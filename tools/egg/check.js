#!/usr/bin/env node
// Проверка кода скидки из «Секретов»:  npm run egg -- DOTS5-151226-K7Q
//
// Код устроен так: ПРЕФИКС + размер скидки в % + «-» + дата окончания ДДММГГ + «-» + 3 знака контрольной суммы.
// Скрипт проверяет три вещи: форма кода верна (контрольная сумма сходится), срок не вышел, какая скидка.
// Честно о границах: это сайт без сервера, поэтому контрольная сумма ловит опечатки и случайные выдумки, но не защищает от человека,
// который прочитал исходник страницы и сам посчитал код. Условия («одна скидка на клиента», «на первый проект») соблюдаете вы:
// смотрите на заявку, в ней код стоит первой строкой («Код скидки: …»).
//
// Код выхода: 0 — код настоящий и действует, 1 — нет (подделка, опечатка или срок вышел), 2 — код не указан.

// те же 3 строки считают контрольную сумму на сайте (функция eggSum в site/index.html): менять их нужно только вместе
function eggSum(s) { let h = 7; s += '|mw'; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 46656; return ('00' + h.toString(36)).slice(-3).toUpperCase(); }

function check(raw, now = new Date()) {
  const code = String(raw || '').trim().toUpperCase();
  const m = /^([A-Z]{2,12})(\d{1,2})-(\d\d)(\d\d)(\d\d)-([0-9A-Z]{3})$/.exec(code);
  if (!m) return {ok: false, why: 'это не похоже на код (ждём вид DOTS5-151226-K7Q)'};
  const [, prefix, pct, dd, mm, yy, sum] = m;
  const body = prefix + pct + '-' + dd + mm + yy;
  if (eggSum(body) !== sum) return {ok: false, why: 'контрольная сумма не сходится: опечатка или такого кода сайт не выдавал'};
  const end = new Date(2000 + +yy, +mm - 1, +dd, 23, 59, 59);
  if (end.getFullYear() !== 2000 + +yy || end.getMonth() !== +mm - 1 || end.getDate() !== +dd) return {ok: false, why: 'в коде невозможная дата'};
  const left = Math.ceil((end - now) / 864e5);
  if (now > end) return {ok: false, why: 'срок вышел ' + end.toLocaleDateString('ru-RU') + ' (' + Math.abs(Math.floor((end - now) / 864e5)) + ' дн. назад)', pct: +pct, end};
  return {ok: true, pct: +pct, end, left};
}

if (require.main === module) {
  const arg = process.argv[2];
  if (!arg) { console.error('Укажите код: npm run egg -- DOTS5-151226-K7Q'); process.exit(2); }
  const r = check(arg);
  if (r.ok) { console.log('Код настоящий. Скидка ' + r.pct + ' %. Действует до ' + r.end.toLocaleDateString('ru-RU') + ' включительно (осталось дней: ' + r.left + ').'); process.exit(0); }
  console.log('Код не подходит: ' + r.why + '.'); process.exit(1);
}
module.exports = {check, eggSum};
