// Страницы «Спасибо» (site/thanks.html и site/thanks-en.html). Генерируются из настроек site/index.html командой `npm run seo`.
// На них посетитель попадает сразу после успешной отправки заявки: это отдельный адрес для цели в Яндекс Метрике / Google Analytics
// (цель «посещение страницы /thanks.html»). Счётчики подключаются только после согласия на cookie, как и на главной.
const U = 'https://maxim89894.github.io/';

function settings(html) {
  const g = n => (html.match(new RegExp('var ' + n + "='([^']*)'")) || [])[1] || '';
  const hm = html.match(/var HOURS=\{from:(\d+),to:(\d+),days:\[([\d,\s]*)\]\}/);
  return {
    mail: g('MAIL'), tg: (html.match(/var CONTACT=\{tg:'([^']*)'/) || [])[1] || '', ym: g('YM_ID'), ga: g('GA_ID'), call: g('CALL_URL'), tz: g('TZ') || 'Asia/Tbilisi',
    hours: hm ? {from: +hm[1], to: +hm[2], days: hm[3].split(',').map(s => +s.trim()).filter(Boolean)} : null,
  };
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const DAYS = {ru: ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'], en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']};
const t2 = n => String(n).padStart(2, '0') + ':00';

function hoursText(s, L) {
  if (!s.hours) return '';
  const d = [...s.hours.days].sort((a, b) => a - b), N = DAYS[L];
  const run = d.length > 2 && d.every((x, i) => i == 0 || x == d[i - 1] + 1);
  const days = run ? N[d[0] - 1] + '–' + N[d[d.length - 1] - 1] : d.map(x => N[x - 1]).join(', ');
  return days + ', ' + t2(s.hours.from) + '–' + t2(s.hours.to) + ' (' + s.tz + ')';
}

// встроенный скрипт: показывает подсказку под способ связи (?k=mail|tg|tel) и подключает счётчики после согласия на cookie
function script(s) {
  return "(function(){var YM_ID='" + s.ym + "';var GA_ID='" + s.ga + "';\n"
    + "try{var k=new URLSearchParams(location.search).get('k')||'';[].forEach.call(document.querySelectorAll('[data-k]'),function(e){e.hidden=e.getAttribute('data-k').split(' ').indexOf(k)<0})}catch(e){}\n"
    + "var ck='';try{ck=localStorage.cookies}catch(e){}\n"
    + "if(ck!=='yes'||(!YM_ID&&!GA_ID))return;\n"
    + "if(YM_ID){(function(m,e,t,r,i,kk,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};m[i].l=1*new Date();kk=e.createElement(t);a=e.getElementsByTagName(t)[0];kk.async=1;kk.src=r;a.parentNode.insertBefore(kk,a)})(window,document,'script','https://mc.yandex.ru/metrika/tag.js','ym');ym(+YM_ID,'init',{clickmap:true,trackLinks:true,accurateTrackBounce:true,webvisor:false});ym(+YM_ID,'reachGoal','thanks_view')}\n"
    + "if(GA_ID){var s=document.createElement('script');s.async=1;s.src='https://www.googletagmanager.com/gtag/js?id='+GA_ID;document.head.appendChild(s);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config',GA_ID);gtag('event','thanks_view')}\n"
    + "})();";
}

const T = {
  ru: {
    file: 'thanks.html', other: 'thanks-en.html', otherName: 'English', home: './', lang: 'ru', title: 'Спасибо — заявка получена', desc: 'Заявка получена. Что будет дальше и полезные материалы.',
    h1: 'Спасибо! Заявка получена', lead: 'Я уже вижу её и отвечу лично.',
    k: {mail: 'Ответ придёт на указанную почту. Если письма нет, загляните в «Спам».', tg: 'Напишу вам в Telegram.', tel: 'Свяжусь с вами по указанному номеру.', other: 'Отвечу тем способом связи, который вы указали.'},
    next: 'Что будет дальше', reply: 'Отвечу в рабочие часы', replyNoHours: 'Отвечу в ближайшее рабочее время.',
    steps: ['Созвонимся или обсудим в переписке, как вам удобнее: уточню задачу и пожелания.', 'Пришлю план, срок и цену письменно. Цену называю до старта.', 'Договор письменно. Оплата: 50 % вперёд, остальное по этапам. Код и права ваши после оплаты.'],
    call: 'Выбрать время созвона', callTg: 'Предложить время в Telegram', callMail: 'Предложить время письмом', callSubj: 'Созвон по заявке',
    wait: 'Пока ждёте', check: 'Бесплатный чек-лист (PDF)', contract: 'Образец договора (PDF)', back: 'На главную', docs: ['docs/checklist-ru.pdf', 'docs/contract-ru.pdf'],
  },
  en: {
    file: 'thanks-en.html', other: 'thanks.html', otherName: 'Русский', home: 'en/', lang: 'en', title: 'Thank you — request received', desc: 'Your request has arrived. What happens next and useful materials.',
    h1: 'Thank you! Request received', lead: 'I can already see it and will reply personally.',
    k: {mail: 'The reply will arrive at the email you gave. If it is not there, check “Spam”.', tg: 'I will message you on Telegram.', tel: 'I will contact you at the number you gave.', other: 'I will reply the way you asked to be contacted.'},
    next: 'What happens next', reply: 'I reply during working hours', replyNoHours: 'I will reply during the nearest working hours.',
    steps: ['A short call or a chat, whichever you prefer: I will clarify the task and your wishes.', 'I will send a plan, a deadline and a price in writing. The price is named before we start.', 'A written contract. Payment: 50 % upfront, the rest by stages. The code and rights are yours after payment.'],
    call: 'Pick a time for a call', callTg: 'Suggest a time on Telegram', callMail: 'Suggest a time by email', callSubj: 'Call about my request',
    wait: 'While you wait', check: 'Free checklist (PDF)', contract: 'Sample contract (PDF)', back: 'Back to the home page', docs: ['docs/checklist-en.pdf', 'docs/contract-en.pdf'],
  },
};

const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%232997ff'/%3E%3Cstop offset='.5' stop-color='%23bf5af2'/%3E%3Cstop offset='1' stop-color='%23ff9f0a'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='url(%23g)'/%3E%3C/svg%3E";

// index — исходный текст site/index.html; L — 'ru' | 'en'. CSP добавляет csp.apply(…, 'thanks')
function build(index, L) {
  const s = settings(index), t = T[L], ht = hoursText(s, L);
  const callHref = s.call || (s.tg ? 'https://t.me/' + s.tg + '?text=' + encodeURIComponent(t.callSubj) : s.mail ? 'mailto:' + s.mail + '?subject=' + encodeURIComponent(t.callSubj) : '');
  const callText = s.call ? t.call : s.tg ? t.callTg : t.callMail;
  const kinds = ['mail', 'tg', 'tel'];
  const notes = kinds.map(k => '<p data-k="' + k + '" hidden>' + esc(t.k[k]) + '</p>').join('\n') + '\n<p data-k="" hidden>' + esc(t.k.other) + '</p>';
  return '<!doctype html><html lang="' + L + '"><head><meta charset="utf-8"><meta name="referrer" content="strict-origin-when-cross-origin"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + esc(t.title) + ' — ' + (L === 'ru' ? 'Максим' : 'Maxim') + '</title><meta name="description" content="' + esc(t.desc) + '"><meta name="robots" content="noindex,nofollow">'
    + '<link rel="alternate" hreflang="' + (L === 'ru' ? 'en' : 'ru') + '" href="' + U + t.other + '">'
    + '<meta name="theme-color" content="#08070f" media="(prefers-color-scheme: dark)"><meta name="theme-color" content="#f7f5fc" media="(prefers-color-scheme: light)">'
    + '<link rel="icon" href="' + ICON + '"><link rel="stylesheet" href="articles/article.css"></head>\n'
    + '<body><header class="top"><a class="home" href="' + t.home + '"><i>←</i>' + (L === 'ru' ? 'Максим' : 'Maxim') + '</a><a class="btn sm" href="' + t.other + '" hreflang="' + (L === 'ru' ? 'en' : 'ru') + '" lang="' + (L === 'ru' ? 'en' : 'ru') + '">' + t.otherName + '</a></header>\n'
    + '<main class="doc">\n<h1>' + esc(t.h1) + '</h1>\n<p>' + esc(t.lead) + '</p>\n' + notes + '\n'
    + '<h2>' + esc(t.next) + '</h2>\n<ol>\n<li>' + esc(ht ? t.reply + ': ' + ht + '.' : t.replyNoHours) + '</li>\n' + t.steps.map(x => '<li>' + esc(x) + '</li>').join('\n') + '\n</ol>\n'
    + (callHref ? '<p><a class="btn" href="' + esc(callHref) + '">' + esc(callText) + '</a></p>\n' : '')
    + '<h2>' + esc(t.wait) + '</h2>\n<p><a class="btn" href="' + t.docs[0] + '">' + esc(t.check) + '</a> <a class="btn" href="' + t.docs[1] + '">' + esc(t.contract) + '</a></p>\n'
    + '<p><a href="' + t.home + '">' + esc(t.back) + '</a></p>\n</main>\n<script>' + script(s) + '</script></body></html>\n';
}

module.exports = {build, settings, FILES: {ru: 'thanks.html', en: 'thanks-en.html'}};
