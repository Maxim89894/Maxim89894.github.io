// SEO, доступность скрытого блока, политика и sitemap
const {test,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path'),cp=require('child_process');
const root=path.join(__dirname,'..'),site=p=>fs.readFileSync(path.join(root,'site',p),'utf8');

test('static SEO block matches the dialog texts',()=>{
 expect(()=>cp.execFileSync('node',['tools/seo/sync.js','--check'],{cwd:root,stdio:'pipe'})).not.toThrow();
});

test('raw HTML holds the dialog content in its own language, no FAQPage markup',async({request})=>{
 for(const [u,words,absent] of [['/',['Сколько стоит?','Кому принадлежит результат?','Спокойствие','Калькулятор: ориентировочные вилки'],['Do you work with clients abroad?','Salary calculator']],
                                ['/en/',['Do you work with clients abroad?','Salary calculator','Calculator: indicative ranges'],['Сколько стоит?','Калькулятор: ориентировочные вилки']]]){
  const html=await (await request.get(u)).text();
  expect(html).not.toContain('FAQPage');
  for(const m of html.matchAll(/<script type=\"application\/ld\+json\">([\s\S]*?)<\/script>/g))JSON.parse(m[1]);
  for(const t of words)expect(html,u+' → '+t).toContain(t);
  const seo=html.slice(html.indexOf('<!--seo:start-->'),html.indexOf('<!--seo:end-->')); // словарь перевода внутри скрипта содержит оба языка, смотрим только статичный блок
  for(const t of absent)expect(seo,u+': в SEO-блоке не должно быть «'+t+'»').not.toContain(t);
 }
});

for(const [l,u] of [['ru','/'],['en','/en/']])test(`hidden text is not read twice by screen readers (${l})`,async({page})=>{
 await page.goto(u);await page.waitForSelector('#ctl');
 const r=await page.evaluate(l=>{
  const s=document.getElementById('seo'),own=s.querySelector(`:scope>[lang=${l}]`);
  const focusable=[...s.querySelectorAll('a,button,input,[tabindex]')].filter(e=>!e.closest('[inert],[hidden]'));
  return {blocks:s.children.length,ownHidden:own.hidden,
   h1Exposed:!own.querySelector('h1').closest('[inert],[aria-hidden=true]'),
   restHidden:[...own.children].filter(n=>n.tagName!=='H1').every(n=>n.inert&&n.getAttribute('aria-hidden')==='true'),
   focusable:focusable.length,mains:document.querySelectorAll('main').length}},l);
 expect(r).toEqual({blocks:1,ownHidden:false,h1Exposed:true,restHidden:true,focusable:0,mains:1});
});

test('without JavaScript the text is readable and the dialog does not cover it',async({browser})=>{
 const ctx=await browser.newContext({javaScriptEnabled:false}),p=await ctx.newPage();
 await p.goto('/');
 await expect(p.locator('#seo h1').first()).toBeVisible();
 await expect(p.locator('#seo a[href="privacy.html"]')).toBeVisible();
 await expect(p.locator('.talk')).toBeHidden();
 await ctx.close();
});

test('privacy policy lists every browser-storage key the site writes',()=>{
 /* сканируем ВЕСЬ встроенный скрипт, включая DotBG (его ключ dotbg:v1 лежит выше блока НАСТРОЙКИ) */
 const js=site('index.html');
 const known=['v15','cookies','dotbg:v1','dotbg:safe','mwSeen','mwLang','leadDraft','mwEggs'];
 const used=new Set([...js.matchAll(/(?:sessionStorage|localStorage)\.(?!getItem|setItem|removeItem|length|key|clear)(\w+)/g)].map(m=>m[1]));
 for(const m of js.matchAll(/(?:sessionStorage|localStorage)\.(?:setItem|getItem)\('([\w:.-]+)'/g))used.add(m[1]);
 for(const m of js.matchAll(/\b(?:KEY|LS|DK)\s*=\s*'([\w:.-]+)'/g))used.add(m[1]);   // DK — ключ черновика заявки (sessionStorage)
 for(const k of used)expect(known,'новый ключ хранилища «'+k+'»: впишите его в политику и в known').toContain(k);
 for(const k of known)expect(used.has(k),'ключ «'+k+'» в known, но в коде его нет').toBe(true);
 for(const f of ['privacy.html','privacy-en.html'])for(const k of known)expect(site(f),f+' → '+k).toContain('<code>'+k+'</code>');
});

test('sitemap lists existing pages with valid, non-future dates',()=>{
 const xml=site('sitemap.xml'),today=new Date().toISOString().slice(0,10);
 const locs=[...xml.matchAll(/<url><loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)];
 expect(locs.length).toBeGreaterThan(5);
 const files=new Set();
 for(const [,loc,mod] of locs){
  expect(mod).toMatch(/^\d{4}-\d\d-\d\d$/);expect(mod<=today,loc).toBe(true);
  const u=new URL(loc);let f=u.pathname;if(f.endsWith('/'))f+='index.html';
  expect(fs.existsSync(path.join(root,'site',f)),loc).toBe(true);files.add(f.slice(1));
 }
 for(const f of ['en/index.html','privacy.html','privacy-en.html',...fs.readdirSync(path.join(root,'site','articles')).filter(n=>n.endsWith('.html')).map(n=>'articles/'+n)])expect(files.has(f),f+' нет в sitemap').toBe(true);
});

test('home pages: own canonical and hreflang pair per language, local fonts, no ?lang URLs in sitemap',async({request})=>{
 const en=await (await request.get('/en/')).text();
 expect(en.match(/rel="canonical"/g)).toHaveLength(1);
 expect(en).toContain('<link rel="canonical" href="https://maxim89894.github.io/en/">');
 for(const h of [await (await request.get('/')).text(),en])for(const x of ['hreflang="ru" href="https://maxim89894.github.io/"','hreflang="en" href="https://maxim89894.github.io/en/"','hreflang="x-default" href="https://maxim89894.github.io/"'])expect(h).toContain(x);
 expect(en).toContain('<html lang="en"');expect(en).toContain('<title>Maxim — websites, bots and apps</title>');expect(en).toContain('og:locale" content="en_US"');
 expect(en).not.toMatch(/<(title|meta name="description")[^>]*>[^<]*[А-Яа-я]/);
 const html=await (await request.get('/')).text();
 expect(html.match(/rel="canonical"/g)).toHaveLength(1);
 expect(html).toContain('<link rel="canonical" href="https://maxim89894.github.io/">');
 expect(html).not.toContain('hreflang="en" href="https://maxim89894.github.io/?lang=');
 expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
 for(const f of ['Jost-lat','Jost-cyr','Jost-latext'])expect(fs.existsSync(path.join(root,'site','fonts',f+'.woff2')),f).toBe(true);
 expect(site('sitemap.xml')).not.toContain('?lang=');
 for(const f of fs.readdirSync(path.join(root,'site','articles')).filter(n=>n.endsWith('.html')))expect(site('articles/'+f),f).not.toContain('FAQPage');
});

test('manifest: 192 and 512 icons exist, maskable is a separate entry',()=>{
 const m=JSON.parse(site('manifest.webmanifest'));
 for(const i of m.icons)expect(fs.existsSync(path.join(root,'site',i.src)),i.src).toBe(true);
 expect(m.icons.some(i=>i.sizes==='192x192')).toBe(true);
 expect(m.icons.some(i=>i.sizes==='512x512'&&i.purpose==='any')).toBe(true);
 expect(m.icons.some(i=>i.purpose==='maskable')).toBe(true);
 expect(m.icons.every(i=>!/any\s+maskable/.test(i.purpose||''))).toBe(true);
});

test('head: referrer policy, OG image alt/locale, twitter title; fonts with size-adjust fallback; SEO block is a labelled region',()=>{
 const h=site('index.html');
 for(const x of ['name="referrer"','og:image:alt','og:locale','twitter:title','size-adjust','"Jost Fallback"','<section class="sr" id="seo" aria-label='])expect(h,x).toContain(x);
 expect(h.match(/rel="preload"[^>]*Jost-cyr/g)||[]).toHaveLength(1);
 expect(site('en/index.html').match(/rel="preload"[^>]*Jost-cyr/g)||[]).toHaveLength(0); /* английской странице кириллица не нужна */
 for(const f of ['404.html','privacy.html','privacy-en.html',...fs.readdirSync(path.join(root,'site','articles')).filter(n=>n.endsWith('.html')).map(n=>'articles/'+n),...(fs.existsSync(path.join(root,'site','cases'))?fs.readdirSync(path.join(root,'site','cases')).filter(n=>n.endsWith('.html')).map(n=>'cases/'+n):[])])expect(site(f),f).toContain('name="referrer"');
});
