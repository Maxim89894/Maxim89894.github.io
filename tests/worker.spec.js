// Воркер заявок: Telegram-кнопки, резервная копия в KV, автоответ, экспорт. Всё на моках, сеть не нужна.
const {test, expect} = require('@playwright/test');
const fs = require('fs'), path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'workers', 'lead', 'worker.js'), 'utf8').replace('export {replyWhen};', '').replace('export default', 'module.exports =');
const load = () => { const m = {exports: {}}; new Function('module', src)(m); return m.exports; };

class KV {
  constructor() { this.m = new Map(); this.ttl = {}; }
  async get(k) { return this.m.has(k) ? this.m.get(k) : null; }
  async put(k, v, o) { this.m.set(k, v); this.ttl[k] = o && o.expirationTtl; }
  async delete(k) { this.m.delete(k); }
  async list({prefix = ''} = {}) { return {keys: [...this.m.keys()].filter(k => k.startsWith(prefix)).map(name => ({name})), list_complete: true}; }
}
const ORIGIN = 'https://site.test';
const mk = (body, o = {}) => new Request('https://w.test' + (o.path || '/'), {method: o.method || 'POST', headers: {Origin: ORIGIN, 'content-type': 'application/json', ...(o.headers || {})}, body: o.method == 'GET' || o.method == 'DELETE' ? undefined : JSON.stringify(body)});
const REQ = {kind: 'request', name: 'Аня', contact: '@anna_dev', type: 'Сайт', message: 'Нужен <лендинг> & всё', consent: '2026-11-27T10:00:00Z', lang: 'ru',
  'q1 Для чего нужен сайт?': 'Привлекать клиентов', 'q2 Есть ли уже сайт?': 'Нет, с нуля'};

// подмена fetch: Telegram и Resend
function net({tg = 200, captcha = false} = {}) {
  const calls = {tg: [], mail: []};
  globalThis.fetch = async (u, o) => {
    let body = {}; try { body = JSON.parse(o.body); } catch (e) {} // у Turnstile тело не JSON
    if (String(u).includes('api.telegram.org')) { calls.tg.push(body); return new Response('{}', {status: typeof tg == 'function' ? tg(body) : tg}); }
    if (String(u).includes('turnstile')) return new Response(JSON.stringify({success: captcha}), {status: 200});
    if (String(u).includes('api.resend.com')) { calls.mail.push({body, auth: o.headers.Authorization}); return new Response('{}', {status: 200}); }
    return new Response('{}', {status: 200});
  };
  return calls;
}
const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });
const base = {ALLOW: ORIGIN, TG_TOKEN: 't', TG_CHAT: 'c'};
// как в Cloudflare: ответ уходит сразу, а фоновые задачи (автоответ) доделываются после; тест дожидается и их
const run = async (w, env, req) => { const ps = []; const r = await w.fetch(req, env, {waitUntil: p => ps.push(p)}); await Promise.all(ps); return r; };

test('telegram: HTML-escaped text, hashtags, reply button to the contact', async () => {
  const c = net(); const w = load();
  const r = await run(w, {...base}, mk(REQ));
  expect(r.status).toBe(200);
  const m = c.tg[0];
  expect(m.parse_mode).toBe('HTML');
  expect(m.text).toContain('#заявка #сайт #RU');
  expect(m.text).toContain('Нужен &lt;лендинг&gt; &amp; всё');
  expect(m.text).toContain('<b>Для чего нужен сайт?</b>\nПривлекать клиентов');
  expect(m.reply_markup.inline_keyboard[0][0].url).toBe('https://t.me/anna_dev');
});

test('telegram: email gets a compose link, phone gets Telegram and WhatsApp, English is flagged', async () => {
  let c = net(); let w = load();
  await run(w, {...base}, mk({...REQ, contact: 'anna@example.com', lang: 'en'}));
  expect(c.tg[0].text).toContain('#EN');
  expect(c.tg[0].text).toContain('Язык: English');
  expect(c.tg[0].reply_markup.inline_keyboard[0][0].url).toContain('mail.google.com/mail/?view=cm&fs=1&to=anna%40example.com');
  c = net();
  await run(w, {...base}, mk({...REQ, contact: '+995 599 12 34 56'}));
  const row = c.tg[0].reply_markup.inline_keyboard[0];
  expect(row.map(b => b.url)).toEqual(['https://t.me/+995599123456', 'https://wa.me/995599123456']);
});

test('telegram: a rejected button is dropped, the request still goes out', async () => {
  const c = net({tg: b => b.reply_markup ? 400 : 200}); const w = load();
  const r = await run(w, {...base}, mk(REQ));
  expect(r.status).toBe(200);
  expect(c.tg).toHaveLength(2);
  expect(c.tg[1].reply_markup).toBeUndefined();
});

test('KV: saved before Telegram; Telegram down -> accepted as queued; the scheduler delivers it later', async () => {
  const kv = new KV(); let c = net({tg: 502}); const w = load();
  const r = await run(w, {...base, LEADS: kv}, mk(REQ));
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ok: true, queued: true});
  const keys = [...kv.m.keys()];
  expect(keys.filter(k => k.startsWith('lead:'))).toHaveLength(1);
  expect(keys.filter(k => k.startsWith('pend:'))).toHaveLength(1);
  expect(kv.ttl[keys.find(k => k.startsWith('lead:'))]).toBe(365 * 86400);
  c = net({tg: 200});
  await w.scheduled({}, {...base, LEADS: kv});
  expect(c.tg).toHaveLength(1);
  expect([...kv.m.keys()].some(k => k.startsWith('pend:'))).toBe(false);
});

test('without KV a Telegram failure is still reported as failure (502)', async () => {
  net({tg: 502}); const w = load();
  expect((await run(w, {...base}, mk(REQ))).status).toBe(502);
});

test('auto-reply: never without captcha; with captcha only for email, in the visitor language, once an hour', async () => {
  const kv = new KV(); let c = net(); const w = load();
  const noCaptcha = {...base, LEADS: kv, RESEND_KEY: 'rk', MAIL_FROM: 'Максим <hi@x.test>'};
  await run(w, noCaptcha, mk({...REQ, contact: 'victim@example.com'}));
  expect(c.mail).toHaveLength(0);                                // без капчи письма чужим адресам не уходят
  c = net({captcha: true});
  const env = {...noCaptcha, TURNSTILE_SECRET: 's'};
  await run(w, env, mk({...REQ, contact: 'Anna@Example.com', lang: 'en', cf_token: 'ok'}));
  expect(c.mail).toHaveLength(1);
  expect(c.mail[0].auth).toBe('Bearer rk');
  expect(c.mail[0].body.to).toEqual(['anna@example.com']);
  expect(c.mail[0].body.subject).toBe('I got your request');
  await run(w, env, mk({...REQ, contact: 'anna@example.com', message: 'другой текст', cf_token: 'ok'}));
  expect(c.mail).toHaveLength(1);                                // повтор в течение часа не шлём
  await run(w, env, mk({...REQ, contact: '@anna_dev', cf_token: 'ok'}));
  expect(c.mail).toHaveLength(1);                                // не почта — письма нет
  const c2 = net();
  await run(w, {...base, RESEND_KEY: 'rk', MAIL_FROM: 'a@b.test', TURNSTILE_SECRET: 's'}, mk({...REQ, contact: 'b@example.com', cf_token: 'x'}));
  expect(c2.mail).toHaveLength(0);                               // капча не пройдена: заявки нет, письма нет
});

test('a failed submission (nothing saved, Telegram down) does not poison the duplicate check', async () => {
  const kv = new KV(); const w = load();
  const c = net({tg: 502});
  const env = {...base, LEADS: {get: k => kv.get(k), put: async (k, v, o) => { if (k.startsWith('lead:')) throw new Error('kv down'); return kv.put(k, v, o); }, delete: k => kv.delete(k), list: o => kv.list(o)}};
  const r1 = await run(w, env, mk({...REQ, contact: 'dup@example.com'}));
  expect(r1.status).toBe(502);
  const c3 = net();
  const r2 = await run(w, env, mk({...REQ, contact: 'dup@example.com'}));
  expect(r2.status).toBe(200);
  expect(c3.tg.length).toBeGreaterThan(0);                       // повтор снова дошёл до Telegram, а не был принят как «дубль»
});

test('auto-reply with captcha includes a copy of the request', async () => {
  const c = net({captcha: true}); const w = load();
  await run(w, {...base, RESEND_KEY: 'rk', MAIL_FROM: 'a@b.test', TURNSTILE_SECRET: 's'}, mk({...REQ, contact: 'b@example.com', cf_token: 'ok'}));
  expect(c.mail).toHaveLength(1);
  expect(c.mail[0].body.text).toContain('Копия вашей заявки');
  expect(c.mail[0].body.text).toContain('Нужен <лендинг>');
});

test('export and delete: 404 without the right token, CSV is safe against formulas', async () => {
  const kv = new KV(); net(); const w = load();
  const env = {...base, LEADS: kv, EXPORT_TOKEN: 'x'.repeat(20)};
  await run(w, env, mk({...REQ, name: '=HYPERLINK("http://evil")'}));
  const get = (p, h) => run(w, env, new Request('https://w.test' + p, {method: 'GET', headers: h || {}}));
  expect((await get('/export')).status).toBe(404);
  expect((await get('/export', {Authorization: 'Bearer wrong'})).status).toBe(404);
  expect((await run(w, {...env, EXPORT_TOKEN: 'short'}, new Request('https://w.test/export', {headers: {Authorization: 'Bearer short'}}))).status).toBe(404);
  const ok = await get('/export', {Authorization: 'Bearer ' + 'x'.repeat(20)});
  const rows = await ok.json();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({contact: '@anna_dev', type: 'Сайт'});
  const csv = await (await get('/export?format=csv', {Authorization: 'Bearer ' + 'x'.repeat(20)})).text();
  expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
  const del = await run(w, env, new Request('https://w.test/lead/' + rows[0].id, {method: 'DELETE', headers: {Authorization: 'Bearer ' + 'x'.repeat(20)}}));
  expect(del.status).toBe(200);
  expect([...kv.m.keys()].filter(k => k.startsWith('lead:'))).toHaveLength(0);
});

test('long text is sent as plain text instead of broken HTML', async () => {
  const c = net(); const w = load();
  const brief = {}; for (let i = 1; i <= 10; i++) brief['q' + i + ' ' + 'В'.repeat(100)] = '&<>'.repeat(130);
  await run(w, {...base}, mk({...REQ, message: '&'.repeat(800), ...brief}));
  expect(c.tg[0].parse_mode).toBeUndefined();
  expect(c.tg[0].text.length).toBeLessThanOrEqual(3900);
});
