// Content-Security-Policy для страниц сайта. GitHub Pages не отдаёт заголовки, поэтому политика кладётся в <meta http-equiv>.
// Политика собирается из самой страницы:
//   • хеши sha256 всех встроенных скриптов (поэтому после ЛЮБОЙ правки скрипта нужно `npm run seo`: хеши пересчитаются);
//   • сторонние адреса добавляются только если соответствующая настройка заполнена (ENDPOINT, ASK_URL, STATS_URL, YM_ID, GA_ID, TURNSTILE_SITEKEY).
// В meta не работают frame-ancestors, report-uri и sandbox: это ограничение механизма, не политики.
const crypto = require('crypto');

const sha = t => "'sha256-" + crypto.createHash('sha256').update(t, 'utf8').digest('base64') + "'";

// исполняемые встроенные скрипты (без src; JSON-LD и другие data-блоки политике не подчиняются)
function inlineScripts(html) {
  const out = [], re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    if (/\bsrc\s*=/i.test(m[1])) continue;
    const t = (m[1].match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
    if (t && !/^(text\/javascript|module)$/i.test(t)) continue;
    out.push(m[2]);
  }
  return out;
}
const inlineStyles = html => [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]);

function settings(html) {
  const g = n => (html.match(new RegExp('var ' + n + "='([^']*)'")) || [])[1] || '';
  const origin = u => { try { return new URL(u).origin; } catch (e) { return ''; } };
  return {endpoint: origin(g('ENDPOINT')), ask: origin(g('ASK_URL')), stats: origin(g('STATS_URL')), ym: !!g('YM_ID'), ga: !!g('GA_ID'), ts: !!g('TURNSTILE_SITEKEY')};
}

const uniq = a => [...new Set(a.filter(Boolean))];
const join = o => Object.entries(o).map(([k, v]) => v.length ? k + ' ' + v.join(' ') : k).join('; ');

// главная страница (диалог + DotBG): скрипты по хешам, стили «unsafe-inline»
// (DotBG создаёт <style> в shadow DOM через innerHTML — хешем это не закрыть; скриптовую часть политики это не ослабляет)
function forApp(html) {
  const s = settings(html);
  const YM = ['https://mc.yandex.ru', 'https://mc.yandex.com'];
  const GA = ['https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com'];
  const CF = 'https://challenges.cloudflare.com';
  return join({
    "default-src": ["'none'"],
    "script-src": uniq([...inlineScripts(html).map(sha), ...(s.ym ? YM : []), ...(s.ga ? [GA[0]] : []), s.ts && CF]),
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": uniq(["'self'", 'data:', 'blob:', ...(s.ym ? YM : []), ...(s.ga ? GA : [])]),
    "media-src": ["'self'", 'blob:'],
    "font-src": ["'self'"],
    "connect-src": uniq(["'self'", s.endpoint, s.ask, s.stats, ...(s.ym ? YM : []), ...(s.ga ? GA : []), s.ts && CF]),
    "frame-src": s.ts ? [CF] : [],
    "worker-src": ["'self'", 'blob:'],
    "manifest-src": ["'self'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
  }).replace(/frame-src(?=;|$)/, "frame-src 'none'");
}

// статические страницы: без скриптов, встроенные <style> — по хешам
function forStatic(html) {
  return join({
    "default-src": ["'none'"],
    "style-src": uniq(["'self'", ...inlineStyles(html).map(sha)]),
    "img-src": ["'self'", 'data:'],
    "font-src": ["'self'"],
    "manifest-src": ["'self'"],
    "base-uri": ["'self'"],
    "form-action": ["'none'"],
  });
}

// страницы «Спасибо»: один встроенный скрипт (по хешу) и счётчики, если заданы YM_ID / GA_ID
function forThanks(html) {
  const s = settings(html);
  const YM = ['https://mc.yandex.ru', 'https://mc.yandex.com'];
  const GA = ['https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com'];
  return join({
    "default-src": ["'none'"],
    "script-src": uniq([...inlineScripts(html).map(sha), ...(s.ym ? YM : []), ...(s.ga ? [GA[0]] : [])]),
    "style-src": ["'self'"],
    "img-src": uniq(["'self'", 'data:', ...(s.ym ? YM : []), ...(s.ga ? GA : [])]),
    "font-src": ["'self'"],
    "connect-src": uniq(["'self'", ...(s.ym ? YM : []), ...(s.ga ? GA : [])]),
    "manifest-src": ["'self'"],
    "base-uri": ["'self'"],
    "form-action": ["'none'"],
  });
}

const tag = p => '<meta http-equiv="Content-Security-Policy" content="' + p + '">';

// вставляет/обновляет meta. В страницах-приложениях вокруг неё стоят маркеры <!--csp:start--><!--csp:end-->
function apply(html, kind) {
  const p = ({app: forApp, thanks: forThanks}[kind] || forStatic)(html), t = tag(p);
  if (kind === 'app') {
    const re = /<!--csp:start-->[\s\S]*?<!--csp:end-->/;
    if (!re.test(html)) throw new Error('csp: нет маркеров <!--csp:start--><!--csp:end-->');
    return html.replace(re, () => '<!--csp:start-->' + t + '<!--csp:end-->');
  }
  const re = /<meta http-equiv="Content-Security-Policy"[^>]*>/;
  if (re.test(html)) return html.replace(re, () => t);
  if (!html.includes('<meta charset="utf-8">')) throw new Error('csp: нет <meta charset="utf-8">');
  return html.replace('<meta charset="utf-8">', () => '<meta charset="utf-8">' + t);
}

module.exports = {apply, forApp, forStatic, forThanks, inlineScripts, settings, sha};
