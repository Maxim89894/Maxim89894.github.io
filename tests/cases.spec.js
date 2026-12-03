// Страницы-кейсы (site/cases): разметка, пары RU/EN, CSP, sitemap и правило «выдуманные примеры не индексируются»
const {test,expect}=require('@playwright/test');
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..'),siteDir=path.join(root,'site'),read=p=>fs.readFileSync(path.join(siteDir,p),'utf8');
const csp=require('../tools/seo/csp.js'),cases=require('../tools/cases/lib.js');
const U='https://maxim89894.github.io/';

// данные диалога — так же, как их читает tools/seo/sync.js
function load(){
 const html=read('index.html'),dialog=html.slice(html.indexOf('/* ===== НАСТРОЙКИ')),ctx={};
 for(const n of ['EN','ARTS','P','PTY']){vm.runInNewContext(dialog.match(new RegExp('^var '+n+'=.*;$','m'))[0].replace(/^var /,'this.'),ctx)}
 vm.runInNewContext(dialog.match(/^var TP=\[\n[\s\S]*?\]\];$/m)[0].replace(/^var /,'this.'),ctx);
 return {...ctx,csp,rawP:dialog.match(/^var P=.*;$/m)[0],html};
}
const dir=path.join(siteDir,'cases'),files=fs.existsSync(dir)?fs.readdirSync(dir).filter(n=>n.endsWith('.html')):[];
const sitemap=read('sitemap.xml'),inMap=loc=>sitemap.includes('<loc>'+loc+'</loc>');
const text=h=>h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g,'').replace(/<[^>]+>/g,' ');

test('every case page is well-formed: CSP, canonical, RU/EN pair, one h1, task/solution/result',()=>{
 for(const f of files){
  const h=read('cases/'+f),ru=f.endsWith('-ru.html'),L=ru?'ru':'en',other=f.replace(/-(ru|en)\.html$/,'-'+(ru?'en':'ru')+'.html'),me=U+'cases/'+f;
  expect(fs.existsSync(path.join(dir,other)),f+': нет пары '+other).toBe(true);
  expect(h,f).toContain('<html lang="'+L+'"');
  expect(h,f).toContain('<link rel="canonical" href="'+me+'">');
  expect(h,f).toContain('hreflang="'+L+'" href="'+me+'"');expect(h,f).toContain('hreflang="'+(ru?'en':'ru')+'" href="'+U+'cases/'+other+'"');
  expect(h.match(/<h1>/g),f).toHaveLength(1);
  expect(h,f).toContain('name="referrer"');expect(h,f).toContain('href="../articles/article.css"');
  for(const t of ru?['<h2>Задача</h2>','<h2>Что сделано</h2>','<h2>Результат</h2>']:['<h2>Task</h2>','<h2>What I did</h2>','<h2>Result</h2>'])expect(h,f).toContain(t);
  expect((h.match(/http-equiv="Content-Security-Policy" content="([^"]*)"/)||[])[1],f).toBe(csp.forStatic(h));
  expect(h,f).not.toMatch(/<script(?![^>]*ld\+json)/);
  for(const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))JSON.parse(m[1]);
  if(!ru)expect(text(h).replace(/Maxim/g,''),f+': в английской странице нет кириллицы').not.toMatch(/[А-Яа-яЁё]/);
 }
});

test('only finished cases are indexable: noindex pages stay out of the sitemap and off the home page',()=>{
 const d=load(),st=cases.status(d.P,d.rawP);
 for(const c of st){
  for(const L of ['ru','en']){
   const f='cases/'+c.slug+'-'+L+'.html',loc=U+f,exists=fs.existsSync(path.join(siteDir,f));
   expect(exists,f+' ('+c.state+')').toBe(c.state!=='empty');
   if(!exists){expect(inMap(loc),loc+' в sitemap без страницы').toBe(false);continue}
   const h=read(f),noindex=/<meta name="robots" content="noindex/.test(h);
   expect(noindex,f).toBe(c.state==='draft');
   expect(inMap(loc),loc).toBe(c.state==='live');
   expect(read(L==='ru'?'index.html':'en/index.html').includes('href="'+f+'"'),f+': ссылка из SEO-блока').toBe(c.state==='live');
  }
 }
 for(const m of sitemap.matchAll(/<loc>([^<]*\/cases\/[^<]*)<\/loc>/g))expect(fs.existsSync(path.join(siteDir,new URL(m[1]).pathname)),m[1]).toBe(true);
});

test('removing the /*ПРИМЕР*/ mark turns a sample into a live, indexable page',()=>{
 const d=load(),samples=cases.status(d.P,d.rawP).filter(c=>c.state==='draft');
 test.skip(!samples.length,'в index.html нет примеров с меткой /*ПРИМЕР*/: проверять нечего');
 const real=cases.build({...d,rawP:d.rawP.replace(/\/\*ПРИМЕР\*\//g,'')});
 expect(real.missing.size,'нет английского перевода: '+[...real.missing].join(' | ')).toBe(0);
 expect(real.live.map(c=>c.slug).sort()).toEqual(samples.map(c=>c.slug).sort());
 for(const f of real.files){expect(f.html,f.rel).not.toContain('noindex');expect(f.html,f.rel).toContain('<link rel="canonical"')}
 const first=real.files.find(f=>f.rel.endsWith('-ru.html')).html;
 for(const c of real.live.filter(x=>!first.includes(x.slug)))expect(first,'«Ещё кейсы» ведёт на '+c.slug).toContain('href="'+c.slug+'-ru.html"');
 // sitemap: записи появляются, повтор ничего не меняет, при исчезновении кейса записи уходят
 const bare=sitemap.replace(/<url><loc>[^<]*\/cases\/[^<]*<\/loc>[\s\S]*?<\/url>\n?/g,''),withCases=cases.sitemap(bare,real.live);
 for(const c of real.live)for(const L of ['ru','en'])expect(withCases).toContain('<loc>'+U+'cases/'+c.slug+'-'+L+'.html</loc>');
 expect(cases.sitemap(withCases,real.live)).toBe(withCases);
 expect(cases.sitemap(withCases,[])).toBe(bare);
 expect(withCases.indexOf('/cases/')).toBeLessThan(withCases.indexOf('privacy.html'));
});

test('a case page opens without errors and does not scroll sideways on a phone',async({browser})=>{
 test.skip(!files.length,'страниц-кейсов нет');
 const ctx=await browser.newContext({viewport:{width:320,height:640}}),p=await ctx.newPage(),errs=[];
 p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});p.on('pageerror',e=>errs.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errs.push(r.status()+' '+r.url())});
 for(const f of files){
  await p.goto('/cases/'+f);await expect(p.locator('h1')).toBeVisible();
  expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),f+': горизонтальная прокрутка').toBe(true);
 }
 expect(errs).toEqual([]);await ctx.close();
});
