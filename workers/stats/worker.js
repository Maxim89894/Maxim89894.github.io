// Cloudflare Worker + Durable Object: счётчик визитов, «сейчас на сайте» и время на сайте.
// Все запросы идут в ОДИН Durable Object «main»: он обрабатывает их по очереди, поэтому счётчики атомарны
// (в KV «прочитать → прибавить → записать» терял обновления при параллельных визитах).
//   • в хранилище пишутся только /hit и /end (два раза за визит); /ping живёт в памяти и ничего не пишет;
//   • /hit считается один раз на id посетителя, /end — один раз на id (сайт шлёт id вместе с запросом);
//   • не больше 90 запросов в минуту с одного IP (вкладка шлёт ~3 /ping в минуту);
//   • запись принимается только с Origin сайта (переменная ALLOW в wrangler.toml). Это защита от случайных
//     запросов, а не от целенаправленной накрутки: Origin вне браузера подделывается, поэтому счётчик
//     считайте ориентировочным.
// Адрес воркера вставьте в site/index.html в STATS_URL.

const ID = /^[\w-]{6,40}$/, DAY = 12 * 3600e3, MAX = 20000;
const json = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {'Content-Type': 'application/json'}});
// Map хранит порядок вставки: просроченные записи всегда в начале
const sweep = (m, ttl, t) => { for (const [k, v] of m) { if (t - v <= ttl) break; m.delete(k); } };
const put = (m, k, t) => { m.delete(k); m.set(k, t); if (m.size > MAX) m.delete(m.keys().next().value); };

export class Stats {
  constructor(state) {
    this.st = state.storage;
    this.s = {visits: 0, sum: 0, n: 0, b: [0, 0, 0, 0]};
    this.on = new Map(); this.seen = new Map(); this.ended = new Map(); this.rl = new Map();
    state.blockConcurrencyWhile(async () => { const v = await this.st.get('s'); if (v) this.s = v; });
  }
  limited(ip, t) {
    const e = this.rl.get(ip);
    if (!e || t - e.t > 60000) { if (this.rl.size > 5000) this.rl.clear(); this.rl.set(ip, {t, n: 1}); return false; }
    return ++e.n > 90;
  }
  async fetch(r) {
    const u = new URL(r.url), t = Date.now();
    if (r.method == 'POST') {
      if (this.limited(r.headers.get('x-ip') || '?', t)) return json({}, 429);
      let b = {}; try { b = JSON.parse(await r.text()) || {}; } catch (e) {}
      const id = typeof b.id == 'string' && ID.test(b.id) ? b.id : null;
      if (!id) return json({});
      if (u.pathname == '/hit') {
        sweep(this.seen, DAY, t);
        if (!this.seen.has(id)) { put(this.seen, id, t); this.s.visits++; await this.st.put('s', this.s); }
      } else if (u.pathname == '/ping') {
        put(this.on, id, t);
      } else if (u.pathname == '/end') {
        const s = Math.min(+b.s || 0, 7200);
        sweep(this.ended, DAY, t);
        if (s >= 3 && !this.ended.has(id)) {
          put(this.ended, id, t);
          this.s.sum += s; this.s.n++; this.s.b[s < 30 ? 0 : s < 120 ? 1 : s < 300 ? 2 : 3]++;
          await this.st.put('s', this.s);
        }
      }
      return json({});
    }
    sweep(this.on, 60000, t);
    const s = this.s;
    return json({visits: s.visits, online: this.on.size, avg: s.n ? Math.round(s.sum / s.n) : 0, b: s.b});
  }
}

export default {
  async fetch(r, env) {
    // ALLOW обязателен: без него воркер закрыт, а не открыт для всех
    const H = {'Access-Control-Allow-Origin': env.ALLOW || 'null', 'Access-Control-Allow-Headers': 'content-type', 'Content-Type': 'application/json', 'Vary': 'Origin'};
    if (!env.ALLOW) { console.error('stats: не задана переменная ALLOW (адрес сайта) в wrangler.toml'); return new Response('{}', {status: 500, headers: H}); }
    if (r.method == 'OPTIONS') return new Response(null, {headers: H});
    const post = r.method == 'POST';
    if (post && r.headers.get('Origin') != env.ALLOW) return new Response('{}', {status: 403, headers: H});
    if (post && +(r.headers.get('content-length') || 0) > 2000) return new Response('{}', {status: 413, headers: H});
    const body = post ? await r.text() : undefined;
    if (post && body.length > 2000) return new Response('{}', {status: 413, headers: H}); // chunked без content-length
    const stub = env.STATS.get(env.STATS.idFromName('main'));
    const x = await stub.fetch(r.url, {method: post ? 'POST' : 'GET', body, headers: {'x-ip': r.headers.get('CF-Connecting-IP') || ''}});
    return new Response(x.body, {status: x.status, headers: post ? H : {...H, 'Cache-Control': 'max-age=15'}});
  },
};
