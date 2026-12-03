// Cloudflare Worker: заявки с сайта -> Telegram (+ резервная копия в KV, автоответ посетителю на почту, экспорт).
// Turnstile и honeypot проверяются здесь.
// Секреты: wrangler secret put TG_TOKEN (токен бота от @BotFather), TG_CHAT (ваш chat id), TURNSTILE_SECRET (по желанию).
// Переменная ALLOW (адрес сайта) задаётся в wrangler.toml. Адрес воркера вставьте в site/index.html в ENDPOINT.
//
// Необязательно (каждое включается отдельно, без него воркер работает как раньше):
//   LEADS          — привязка KV (см. wrangler.toml): заявка сохраняется до отправки в Telegram и не пропадёт, если Telegram не ответил;
//                    недоставленные досылаются по расписанию (scheduled), хранятся LEAD_TTL_DAYS дней (по умолчанию 365).
//   EXPORT_TOKEN   — секрет от 16 символов: GET /export (json или ?format=csv) и DELETE /lead/<id> с заголовком Authorization: Bearer <токен>.
//   RESEND_KEY + MAIL_FROM (+ MAIL_REPLY_TO) — автоответ посетителю на почту через Resend (resend.com), только если контакт похож на почту и включена капча (TURNSTILE_SECRET).
//   LIMITER        — Cloudflare Rate Limiting, см. wrangler.toml.
const TITLE = {request: 'Новая заявка', checklist: 'Запрос чек-листа', brief: 'Ответы на бриф'};
const TAG = {request: 'заявка', checklist: 'чеклист', brief: 'бриф'};

// Запасное ограничение в памяти одного экземпляра воркера: не больше 5 заявок за 10 минут с одного IP.
// Экземпляров бывает несколько, поэтому это только подстраховка; надёжнее Turnstile и привязка LIMITER.
const hits = new Map();
const tooMany = (ip, t = Date.now()) => {
  const a = (hits.get(ip) || []).filter(x => t - x < 600000);
  a.push(t); hits.set(ip, a);
  if (hits.size > 2000) hits.delete(hits.keys().next().value);
  return a.length > 5;
};

const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]));
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const safeEq = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

// тот же разбор контакта, что и на сайте (cKind в index.html)
const kindOf = v => {
  v = String(v || '').trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'mail';
  if (/^(?:@|(?:https?:\/\/)?t\.me\/)?[A-Za-z][A-Za-z0-9_]{4,31}$/.test(v)) return 'tg';
  if (/^[\d\s()+.\-]+$/.test(v) && /^\d{7,15}$/.test(v.replace(/[\s()+.\-]/g, ''))) return 'tel';
  return '';
};

// Из тела запроса берём только известные поля и режем длину. Ответы брифа приходят полями вида «q1 Текст вопроса».
const norm = b => ({
  kind: clip(b.kind, 20), name: clip(b.name, 80), contact: clip(b.contact, 160), type: clip(b.type, 80),
  message: clip(b.message, 800), lang: b.lang == 'en' ? 'en' : 'ru', ref: clip(b.ref, 60), ab: clip(b.ab, 120), consent: clip(b.consent, 40),
  brief: Object.keys(b).filter(k => /^q\d+ /.test(k) && b[k]).slice(0, 10).map(k => ({q: clip(k.replace(/^q\d+ /, ''), 120), a: clip(b[k], 400)})),
});

const tag = s => { const x = String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 30); return x ? '#' + x : ''; };

// Кнопка «Ответить» под уведомлением. Telegram принимает в кнопках только http(s)-ссылки, поэтому для почты — окно письма в Gmail.
const replyMarkup = l => {
  const c = l.contact.trim(), k = kindOf(c), row = [];
  if (k == 'tg') row.push({text: 'Ответить в Telegram', url: 'https://t.me/' + c.replace(/^(?:@|(?:https?:\/\/)?t\.me\/)/, '')});
  else if (k == 'tel') { const d = c.replace(/\D/g, ''); row.push({text: 'Telegram', url: 'https://t.me/+' + d}, {text: 'WhatsApp', url: 'https://wa.me/' + d}); }
  else if (k == 'mail') row.push({text: 'Ответить по почте', url: 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(c) + '&su=' + encodeURIComponent(l.lang == 'en' ? 'Re: your request' : 'Re: ваша заявка')});
  return row.length ? {inline_keyboard: [row]} : null;
};

const buildText = l => {
  const tags = [tag(TAG[l.kind] || l.kind), tag(l.type), l.lang == 'en' ? '#EN' : '#RU'].filter(Boolean).join(' ');
  const line = (label, v, code) => v ? label + ': ' + (code ? '<code>' + esc(v) + '</code>' : esc(v)) : '';
  return [
    '<b>' + esc(TITLE[l.kind] || 'Сообщение с сайта (' + clip(l.kind, 40) + ')') + '</b>  ' + tags,
    line('Имя', l.name),
    line('Связь', l.contact, true),
    l.lang == 'en' ? 'Язык: English — ответить по-английски' : '',
    line('Что нужно', l.type),
    esc(l.message),
    ...l.brief.map(x => '<b>' + esc(x.q) + '</b>\n' + esc(x.a)),
    line('Реферал', l.ref),
    line('Заголовок на сайте', l.ab),
    line('Согласие на обработку ПД', l.consent), // дата и время — доказательство согласия при проверке
  ].filter(Boolean).join('\n');
};

async function sendTelegram(env, l) {
  const html = buildText(l);
  const plain = html.length > 3900; // лимит Telegram — 4096 символов; в слишком длинном тексте разметку не режем, а отправляем простым текстом
  const body = {chat_id: env.TG_CHAT, text: plain ? unesc(html.replace(/<[^>]+>/g, '')).slice(0, 3900) : html, disable_web_page_preview: true};
  if (!plain) body.parse_mode = 'HTML';
  const kb = replyMarkup(l);
  const post = async b => fetch('https://api.telegram.org/bot' + env.TG_TOKEN + '/sendMessage', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(b)})
    .catch(e => { console.error('lead: Telegram недоступен', String(e)); return null; });
  let x = await post(kb ? {...body, reply_markup: kb} : body);
  if (x && x.status == 400 && kb) x = await post(body); // странный контакт сломал кнопку — отправляем без неё, заявка важнее
  if (x && !x.ok) console.error('lead: Telegram ответил ' + x.status, (await x.text().catch(() => '')).slice(0, 300)); // токен в лог не попадает
  return !!(x && x.ok);
}

// Резервная копия: сначала в KV (ключ lead:), плюс метка «не доставлено» (pend:), которую снимаем после отправки в Telegram.
async function saveLead(env, l) {
  if (!env.LEADS) return null;
  const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  const ttl = Math.max(1, +env.LEAD_TTL_DAYS || 365) * 86400;
  try {
    await env.LEADS.put('lead:' + id, JSON.stringify({id, ts: new Date().toISOString(), ...l}), {expirationTtl: ttl});
    await env.LEADS.put('pend:' + id, '1', {expirationTtl: 7 * 86400});
    return id;
  } catch (e) { console.error('lead: не удалось записать в KV', String(e)); return null; }
}

// Когда ждать ответ: рабочие часы из переменных WORK_FROM, WORK_TO, WORK_DAYS (например «1,2,3,4,5»), TZ (по умолчанию Asia/Tbilisi 10–19, пн–пт)
const DAYS_RU = ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу'];
const DAYS_EN = ['on Sunday', 'on Monday', 'on Tuesday', 'on Wednesday', 'on Thursday', 'on Friday', 'on Saturday'];
function replyWhen(env, en, now = new Date()) {
  const from = +env.WORK_FROM || 10, to = +env.WORK_TO || 19, tz = env.TZ || 'Asia/Tbilisi';
  const days = String(env.WORK_DAYS || '1,2,3,4,5').split(',').map(Number);
  let p;
  try { p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: tz, weekday: 'short', hour: 'numeric', hourCycle: 'h23'}).formatToParts(now).map(x => [x.type, x.value])); } catch (e) { return ''; }
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), h = +p.hour;
  const two = n => String(n).padStart(2, '0') + ':00';
  if (days.includes(dow) && h >= from && h < to) return en ? 'I am online until ' + two(to) + ' and will reply today.' : 'Я на связи до ' + two(to) + ' и отвечу сегодня.';
  for (let i = (days.includes(dow) && h < from) ? 0 : 1; i <= 7; i++) {
    const d = (dow + i) % 7;
    if (days.includes(d)) {
      const when = i == 0 ? (en ? 'today' : 'сегодня') : i == 1 ? (en ? 'tomorrow' : 'завтра') : (en ? DAYS_EN[d] : DAYS_RU[d]);
      return en ? 'I will reply ' + when + ' after ' + two(from) + ' (' + tz + ').' : 'Отвечу ' + when + ' после ' + two(from) + ' (' + tz + ').';
    }
  }
  return '';
}

// Автоответ посетителю: копия заявки, срок ответа и ссылки на договор и чек-лист. Текст заявки повторяем только при включённой капче:
// иначе через форму можно было бы слать произвольный текст на чужие адреса. Нужны RESEND_KEY и MAIL_FROM; ссылки строятся от SITE_URL (по умолчанию ALLOW).
async function autoReply(env, l) {
  // без капчи автоответ не шлём: иначе форму можно использовать для рассылки с вашего домена на чужие адреса
  if (!env.RESEND_KEY || !env.MAIL_FROM || !env.TURNSTILE_SECRET || l.kind != 'request' || kindOf(l.contact) != 'mail') return;
  const to = l.contact.trim().toLowerCase();
  if (env.LEADS) { // не чаще одного письма в час на один адрес
    if (await env.LEADS.get('mail:' + to).catch(() => null)) return;
    await env.LEADS.put('mail:' + to, '1', {expirationTtl: 3600}).catch(() => {});
  }
  const en = l.lang == 'en', nm = clip(l.name, 60).replace(/[\r\n]+/g, ' ').trim();
  const site = String(env.SITE_URL || env.ALLOW || '').replace(/\/$/, ''), L = en ? 'en' : 'ru';
  const echoLines = env.TURNSTILE_SECRET && (l.type || l.message) ? [l.type, clip(l.message, 300)].filter(Boolean) : [];
  const when = replyWhen(env, en);
  const links = site ? [[en ? 'Sample contract (PDF)' : 'Образец договора (PDF)', site + '/docs/contract-' + L + '.pdf'], [en ? 'Free checklist (PDF)' : 'Бесплатный чек-лист (PDF)', site + '/docs/checklist-' + L + '.pdf']] : [];
  const hello = en ? 'Hello' + (nm ? ', ' + nm : '') + '!' : 'Здравствуйте' + (nm ? ', ' + nm : '') + '!';
  const got = en ? 'I got your request.' : 'Получил вашу заявку.';
  const copy = en ? 'A copy of your request:' : 'Копия вашей заявки:';
  const add = en ? 'If you want to add something, just reply to this email.' : 'Если захотите что-то добавить, просто ответьте на это письмо.';
  const doc = en ? 'While you wait: how I work, the contract is fixed upfront.' : 'Пока ждёте: договор и порядок работы заранее известны.';
  const foot = en ? 'You are receiving this because you left a request on the website. If it was not you, simply ignore this email.' : 'Вы получили это письмо, потому что оставили заявку на сайте. Если это были не вы, просто проигнорируйте его.';
  const text = [hello, '', got + (when ? ' ' + when : ''), ...(echoLines.length ? ['', copy, ...echoLines] : []), ...(links.length ? ['', doc, ...links.map(x => x[0] + ': ' + x[1])] : []), '', add, '', foot].join('\n');
  const H = s => esc(s).replace(/\n/g, '<br>');
  const html = '<div style="font:16px/1.55 system-ui,sans-serif;color:#111;max-width:520px">' + '<p>' + H(hello) + '</p><p>' + H(got + (when ? ' ' + when : '')) + '</p>'
    + (echoLines.length ? '<p style="color:#555;border-left:3px solid #ccc;padding-left:10px"><b>' + H(copy) + '</b><br>' + echoLines.map(H).join('<br>') + '</p>' : '')
    + (links.length ? '<p>' + H(doc) + '<br>' + links.map(x => '<a href="' + esc(x[1]) + '">' + H(x[0]) + '</a>').join('<br>') + '</p>' : '')
    + '<p>' + H(add) + '</p><p style="color:#888;font-size:13px">' + H(foot) + '</p></div>';
  const body = {from: env.MAIL_FROM, to: [to], subject: en ? 'I got your request' : 'Получил вашу заявку', text, html};
  if (env.MAIL_REPLY_TO) body.reply_to = env.MAIL_REPLY_TO;
  const x = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {'content-type': 'application/json', Authorization: 'Bearer ' + env.RESEND_KEY}, body: JSON.stringify(body)})
    .catch(e => { console.error('lead: автоответ не отправлен', String(e)); return null; });
  if (x && !x.ok) console.error('lead: Resend ответил ' + x.status, (await x.text().catch(() => '')).slice(0, 300));
}

// Служебные адреса (нужны LEADS и EXPORT_TOKEN): GET /export[?format=csv], DELETE /lead/<id>. Без верного токена воркер отвечает 404.
const csvCell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }; // апостроф — защита от формул в Excel
async function admin(r, env, url) {
  const J = (body, status = 200, type = 'application/json') => new Response(typeof body == 'string' ? body : JSON.stringify(body), {status, headers: {'Content-Type': type, 'Cache-Control': 'no-store'}});
  const tok = env.EXPORT_TOKEN || '';
  if (!env.LEADS || tok.length < 16 || !safeEq(r.headers.get('Authorization') || '', 'Bearer ' + tok)) return J({}, 404);
  if (url.pathname == '/export' && r.method == 'GET') {
    const rows = []; let cursor;
    do {
      const ls = await env.LEADS.list({prefix: 'lead:', cursor, limit: 1000});
      for (let i = 0; i < ls.keys.length; i += 50) {
        const got = await Promise.all(ls.keys.slice(i, i + 50).map(k => env.LEADS.get(k.name).catch(() => null)));
        got.forEach(v => { try { if (v) rows.push(JSON.parse(v)); } catch (e) {} });
      }
      cursor = ls.list_complete ? undefined : ls.cursor;
    } while (cursor && rows.length < 5000);
    rows.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
    if (url.searchParams.get('format') == 'csv') {
      const cols = ['id', 'ts', 'kind', 'name', 'contact', 'type', 'message', 'brief', 'lang', 'ref', 'ab', 'consent'];
      const out = [cols.join(',')].concat(rows.map(x => cols.map(c => csvCell(c == 'brief' ? (x.brief || []).map(y => y.q + ': ' + y.a).join(' | ') : x[c])).join(',')));
      return J('\ufeff' + out.join('\r\n'), 200, 'text/csv; charset=utf-8');
    }
    return J(rows);
  }
  const m = /^\/lead\/([a-z0-9-]{3,40})$/.exec(url.pathname);
  if (m && r.method == 'DELETE') { await env.LEADS.delete('lead:' + m[1]); await env.LEADS.delete('pend:' + m[1]); return J({ok: true}); }
  return J({}, 404);
}

export {replyWhen};
export default {
  async fetch(r, env, ctx) {
    const url = new URL(r.url);
    if (url.pathname == '/export' || url.pathname.startsWith('/lead/')) return admin(r, env, url);
    // ALLOW обязателен: без него воркер закрыт (раньше при пустом ALLOW он принимал запросы с любого сайта)
    const H = {'Access-Control-Allow-Origin': env.ALLOW || 'null', 'Access-Control-Allow-Headers': 'content-type', 'Content-Type': 'application/json', 'Vary': 'Origin'};
    const reply = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: H});
    if (!env.ALLOW) { console.error('lead: не задана переменная ALLOW (адрес сайта) в wrangler.toml'); return reply({ok: false}, 500); }
    if (r.method == 'OPTIONS') return new Response(null, {headers: H});
    if (r.method != 'POST') return reply({}, 405);
    // простая защита от ботов, которые шлют запросы мимо сайта: чужой Origin и слишком большое тело отсекаем сразу
    if (r.headers.get('Origin') != env.ALLOW) return reply({}, 403);
    if (+(r.headers.get('content-length') || 0) > 20000) return reply({}, 413);
    if (!env.TG_TOKEN || !env.TG_CHAT) { console.error('lead: не заданы секреты TG_TOKEN / TG_CHAT'); return reply({ok: false}, 500); }
    const ip = r.headers.get('CF-Connecting-IP') || 'unknown';
    if (env.LIMITER) { if (!(await env.LIMITER.limit({key: ip})).success) return reply({ok: false}, 429); }
    else if (tooMany(ip)) return reply({ok: false}, 429);

    // заголовок content-length можно не слать (chunked), поэтому длину проверяем и по самому тексту
    const raw = await r.text().catch(() => '');
    if (raw.length > 20000) return reply({}, 413);
    let b = null; try { b = JSON.parse(raw); } catch (e) {}
    if (!b || typeof b != 'object' || Array.isArray(b)) return reply({}, 400);
    if (b.hp) return reply({ok: true}); // бот заполнил скрытое поле: делаем вид, что всё прошло
    if (typeof b.t == 'number' && b.t < 3000) return reply({ok: true}); // форма «отправлена» быстрее чем за 3 с после открытия страницы: человек так не успевает (если поля нет — старая страница из кэша — пропускаем)
    // заявка и чек-лист принимаются только с отметкой согласия на обработку персональных данных
    if ((b.kind == 'request' || b.kind == 'checklist') && !b.consent) return reply({ok: false}, 400);

    if (env.TURNSTILE_SECRET) {
      const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: new URLSearchParams({secret: env.TURNSTILE_SECRET, response: b.cf_token || '', remoteip: ip}),
      }).then(x => x.json()).catch(() => null);
      if (!v || !v.success) { console.warn('lead: Turnstile отклонил запрос', JSON.stringify(v && v['error-codes'])); return reply({ok: false}, 403); }
    }

    const l = norm(b);
    let dk = null;
    if (env.LEADS) { // та же заявка (контакт + текст) в течение 10 минут — дубль: отвечаем «ок», но не шлём второй раз
      dk = 'dup:' + await sha(l.contact.trim().toLowerCase() + '|' + l.message + '|' + l.type);
      if (await env.LEADS.get(dk).catch(() => null)) return reply({ok: true});
      await env.LEADS.put(dk, '1', {expirationTtl: 600}).catch(() => {});
    }
    const id = await saveLead(env, l);               // 1) сначала сохраняем
    const sent = await sendTelegram(env, l);         // 2) потом уведомляем
    if (sent && id) await env.LEADS.delete('pend:' + id).catch(() => {});
    const accepted = sent || !!id;                   // заявка не потеряна, если она хотя бы в KV: досылка пойдёт по расписанию
    if (!accepted && dk) await env.LEADS.delete(dk).catch(() => {}); // не приняли: повторная отправка не должна считаться дублем
    if (accepted) {
      const p = autoReply(env, l).catch(e => console.error('lead: автоответ', String(e)));
      if (ctx && ctx.waitUntil) ctx.waitUntil(p); else await p;
    }
    return reply(accepted ? (sent ? {ok: true} : {ok: true, queued: true}) : {ok: false}, accepted ? 200 : 502);
  },

  // Досылка заявок, которые не дошли до Telegram (нужны LEADS и расписание [triggers] в wrangler.toml)
  async scheduled(event, env) {
    if (!env.LEADS || !env.TG_TOKEN || !env.TG_CHAT) return;
    const ls = await env.LEADS.list({prefix: 'pend:', limit: 100});
    for (const k of ls.keys) {
      const id = k.name.slice(5), v = await env.LEADS.get('lead:' + id).catch(() => null);
      if (!v) { await env.LEADS.delete(k.name); continue; } // запись уже удалена или истёк срок хранения
      let l; try { l = JSON.parse(v); } catch (e) { await env.LEADS.delete(k.name); continue; }
      if (await sendTelegram(env, l)) await env.LEADS.delete(k.name);
    }
  },
};
