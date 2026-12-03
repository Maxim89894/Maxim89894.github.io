// CSP: политика есть на каждой странице, реально применяется и ничего не ломает на живых страницах
const {test,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),site=p=>fs.readFileSync(path.join(root,'site',p),'utf8');
const csp=require('../tools/seo/csp.js');
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAE0lEQVR4nGP4z8DwH4YZGBgYAFx/Bf+8jOd9AAAAAElFTkSuQmCC','base64');

const pages=['index.html','en/index.html','404.html','privacy.html','privacy-en.html','thanks.html','thanks-en.html',...fs.readdirSync(path.join(root,'site','articles')).filter(n=>n.endsWith('.html')).map(n=>'articles/'+n),
 ...(fs.existsSync(path.join(root,'site','cases'))?fs.readdirSync(path.join(root,'site','cases')).filter(n=>n.endsWith('.html')).map(n=>'cases/'+n):[])];
const MENU='#ctl .ch.main';   // кнопки главного меню: первое, что видит посетитель
const policy=h=>(h.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/)||[])[1];

test('every page carries a strict CSP (no eval, no inline-script allowance)',()=>{
 for(const f of pages){
  const h=site(f),p=policy(h);
  expect(p,f+': нет CSP').toBeTruthy();
  expect(h.match(/http-equiv="Content-Security-Policy"/g),f).toHaveLength(1);
  expect(p,f).toContain("default-src 'none'");expect(p,f).toContain("base-uri 'self'");
  expect(p,f).not.toContain('unsafe-eval');
  const scriptSrc=(p.match(/script-src ([^;]*)/)||[])[1]||'';
  expect(scriptSrc,f).not.toContain('unsafe-inline');expect(scriptSrc,f).not.toContain('*');
  expect(h.indexOf('Content-Security-Policy'),f+': CSP должна стоять до скриптов и ссылок').toBeLessThan(h.search(/<link|<script/));
 }
});

test('script hashes cover every inline script of the app pages (and nothing else)',()=>{
 for(const f of ['index.html','en/index.html']){
  const h=site(f),p=policy(h),want=csp.inlineScripts(h).map(csp.sha);
  expect(want.length).toBeGreaterThanOrEqual(3);
  const have=[...p.match(/script-src ([^;]*)/)[1].matchAll(/'sha256-[^']+'/g)].map(m=>m[0]);
  expect(have.sort(),f).toEqual(want.sort());
 }
});

test('third-party origins appear only when their setting is filled',()=>{
 const h=site('index.html').replace(/var ENDPOINT='[^']*'/,"var ENDPOINT=''").replace(/var STATS_URL='[^']*'/,"var STATS_URL=''");   // вид «без настроек», что бы ни стояло в index.html
 const off=csp.forApp(h);
 for(const x of ['yandex','google','cloudflare','workers.dev'])expect(off,'по умолчанию '+x).not.toContain(x);
 expect(off).toContain("connect-src 'self';");
 const on=csp.forApp(h.replace("var ENDPOINT=''","var ENDPOINT='https://lead.example.workers.dev/submit'").replace("var STATS_URL=''","var STATS_URL='https://stats.example.workers.dev'")
   .replace("var YM_ID=''","var YM_ID='12345'").replace("var GA_ID=''","var GA_ID='G-ABC'").replace("var TURNSTILE_SITEKEY=''","var TURNSTILE_SITEKEY='0x4AAA'"));
 for(const x of ['https://lead.example.workers.dev','https://stats.example.workers.dev','https://mc.yandex.ru','https://www.googletagmanager.com','https://*.google-analytics.com','https://challenges.cloudflare.com'])expect(on,x).toContain(x);
 expect(on).toMatch(/frame-src https:\/\/challenges\.cloudflare\.com/);
});

for(const u of ['/','/en/'])test(`${u}: no CSP violations, no failed requests, no errors; dialog, background panel and file drop work`,async({browser})=>{
 const ctx=await browser.newContext({reducedMotion:'reduce'}),p=await ctx.newPage(),bad=[],errs=[];
 await ctx.route(/\.workers\.dev\//,r=>r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{}'}));   // настоящие воркеры принимают запросы только с адреса сайта, а не с localhost: в тесте отвечаем за них
 await p.addInitScript(()=>{window.__v=[];document.addEventListener('securitypolicyviolation',e=>window.__v.push(e.effectiveDirective+' '+e.blockedURI+' '+(e.sample||'').slice(0,80)))});
 p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 p.on('response',r=>{if(r.status()>=400)bad.push(r.status()+' '+r.url())});
 await p.goto(u+'?bgforce=1');await p.waitForSelector(MENU,{timeout:15000});   // ?bgforce=1: на CI без видеокарты фон иначе уйдёт в 2D и воркер с blob-картинкой не проверится. Диалог начинается с главного меню (поля ввода на первом экране нет)
 await p.locator('#ctl .ch.main').click();                               // «Связаться»
 await p.locator('#ctl .ch.main').click();                               // «Оставить заявку» → «Что нужно?»
 await p.locator('#ctl .ch').first().click();                            // «Сайт» → первый шаг заявки (имя)
 await p.waitForSelector('#ctl input',{timeout:20000});
 await p.fill('#ctl input','Test');await p.keyboard.press('Enter');       // имя → следующий шаг (контакт)
 await p.waitForSelector('#ctl input',{timeout:20000});
 await p.keyboard.press('F2');await p.waitForTimeout(700);
 await p.locator('#file').setInputFiles({name:'t.png',mimeType:'image/png',buffer:PNG});   // blob:-картинка через DotBG и его воркер
 await p.waitForTimeout(1500);
 expect(await p.evaluate(()=>window.__v),'CSP-нарушения').toEqual([]);
 expect(bad).toEqual([]);expect(errs).toEqual([]);
 expect(await p.evaluate(()=>!!document.querySelector('canvas')&&document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await ctx.close();
});

test('CSP is enforced in the browser: injected inline script, foreign script and foreign requests are blocked',async({page})=>{
 await page.goto('/en/');await page.waitForSelector(MENU,{timeout:15000});
 const r=await page.evaluate(async()=>{
  const v=[];document.addEventListener('securitypolicyviolation',e=>v.push(e.effectiveDirective));
  const s=document.createElement('script');s.textContent='window.__pwned=1';document.head.appendChild(s);
  let ext='allowed';try{await new Promise((ok,no)=>{const x=document.createElement('script');x.src='https://example.com/x.js';x.onload=ok;x.onerror=no;document.head.appendChild(x)})}catch(e){ext='blocked'}
  let net='allowed';try{await fetch('https://example.com/',{mode:'no-cors'})}catch(e){net='blocked'}
  await new Promise(r=>setTimeout(r,200));
  return {inline:window.__pwned===1?'allowed':'blocked',ext,net,v}});
 expect(r.inline).toBe('blocked');expect(r.ext).toBe('blocked');expect(r.net).toBe('blocked');
 expect(r.v.length).toBeGreaterThanOrEqual(3); // eval отдельно не проверяем: код из CDP-evaluate политике не подчиняется; 'unsafe-eval' в CSP отсутствует (тест выше)
});

test('language switch: RU↔EN buttons, ?lang redirects and the dialog language toggle',async({page})=>{
 await page.goto('/en/?ref=cv');await page.waitForSelector(MENU,{timeout:15000});
 await page.locator('.lg a[hreflang=ru]').click();await expect(page).toHaveURL(/\/$/);expect(await page.evaluate(()=>document.documentElement.lang)).toBe('ru');
 await page.locator('.lg a[hreflang=en]').click();await expect(page).toHaveURL(/\/en\/$/);expect(await page.evaluate(()=>document.documentElement.lang)).toBe('en');
 await page.goto('/?lang=en&ref=cv');await expect(page).toHaveURL(/\/en\/\?ref=cv$/);
 await page.goto('/en/?lang=ru');await expect(page).toHaveURL(/\/$/);
 await expect(page.locator('.lg a[aria-current=true]')).toHaveAttribute('hreflang','ru');
});

test('english page uses only english assets and keeps relative links working',async({page})=>{
 const urls=[];page.on('request',r=>urls.push(r.url()));
 await page.goto('/en/');await page.waitForSelector(MENU,{timeout:15000});await page.waitForTimeout(800);
 expect(urls.some(u=>u.endsWith('/fonts/Jost-lat.woff2')),'Jost-lat').toBe(true);
 expect(urls.some(u=>u.endsWith('/fonts/Jost-cyr.woff2')),'кириллица не нужна').toBe(false);
 expect(urls.filter(u=>u.includes('/en/')&&!u.endsWith('/en/')),'всё лежит в корне, не в /en/').toEqual([]);
 expect(await page.locator('#seo a[href="privacy-en.html"]').count()).toBe(1);
 expect(await page.evaluate(()=>new URL('privacy-en.html',document.baseURI).pathname)).toBe('/privacy-en.html');
});
