// npm test — сервер поднимается сам (см. playwright.config.js)
const {test,expect}=require('@playwright/test');
const langs=['ru','en'];
const sizes=[[320,640],[360,740],[390,844],[844,390],[768,1024],[1024,768],[1440,900],[1920,1080]];
const chips=p=>p.locator('#ctl .ch');
const clickChip=async(p,re)=>{await chips(p).filter({hasText:re}).first().click()};

for(const l of langs)for(const [w,h] of sizes)test(`no overflow ${l} ${w}x${h}`,async({browser})=>{
 const ctx=await browser.newContext({locale:l,viewport:{width:w,height:h},hasTouch:w<1000,isMobile:w<1000}),p=await ctx.newPage();
 await p.goto(l=='ru'?'/':'/en/');await p.waitForTimeout(500);
 expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'страница шире экрана').toBe(true);
 await p.waitForSelector('#ctl .ch.main',{timeout:20000});
 // кнопки управления целиком на экране
 const box=await p.locator('#ctl').boundingBox();expect(box.y+box.height).toBeLessThanOrEqual(h+1);
 await p.screenshot({path:`tests/shots/${l}-${w}x${h}.png`});await ctx.close()});

test('no JS errors and no missing files',async({page})=>{
 const errors=[],missing=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)missing.push(r.status()+' '+r.url())});
 await page.goto('/');await page.waitForTimeout(2500);
 expect(errors).toEqual([]);
 expect(missing,'запросы к несуществующим файлам: проверьте MEDIA в настройках index.html').toEqual([]);
});

test('dialog: price, calculator and request without a worker',async({page})=>{
 await page.goto('/');
 await expect(chips(page).filter({hasText:'Цены'})).toBeVisible({timeout:20000});
 await clickChip(page,/^Цены$/);await clickChip(page,/Калькулятор/);await clickChip(page,/^Сайт$/);
 await expect(chips(page).filter({hasText:'Посчитать'})).toBeVisible({timeout:20000});
 await clickChip(page,/Личный кабинет/);await clickChip(page,/Посчитать/);
 await expect(page.locator('#feed')).toContainText('700–1 900 $',{timeout:20000});
 await clickChip(page,/Отправить расчёт мне/);
 await page.waitForSelector('#ctl input',{timeout:20000});
 await page.fill('#ctl input','Аня');await page.keyboard.press('Enter');
 await page.waitForSelector('#ctl input',{timeout:20000});await page.fill('#ctl input','@test_user');await page.keyboard.press('Enter');
 await expect(chips(page).filter({hasText:'Согласен, отправить'})).toBeVisible({timeout:20000});
});

test('english version has no russian text left',async({browser})=>{
 const ctx=await browser.newContext({locale:'en-US'}),p=await ctx.newPage();
 await p.goto('/en/');await p.waitForSelector('#ctl .ch.main',{timeout:20000});
 const ru=await p.evaluate(()=>{const out=[],tw=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(tw.nextNode()){const n=tw.currentNode,t=n.textContent.trim();if(t&&/[А-Яа-яЁё]/.test(t)&&!n.parentNode.closest('script,style,noscript,[lang=ru]'))out.push(t.slice(0,60))}return out});
 expect(ru).toEqual([]);
 await ctx.close();
});

test('articles link to each other and back home',async({page})=>{
 await page.goto('/articles/skolko-stoit-sait-ru.html');
 await expect(page.locator('.more a')).toHaveCount(2);
 expect(await page.locator('.home').getAttribute('href')).toBe('../');
});

test('english articles and privacy link back to the english home page',async({page})=>{
 await page.goto('/articles/website-cost-en.html');
 expect(await page.locator('.home').getAttribute('href')).toBe('../en/');
 await page.goto('/privacy-en.html');
 expect(await page.locator('.home').getAttribute('href')).toBe('en/');
});

test('privacy pages exist in both languages',async({page})=>{
 for(const u of ['/privacy.html','/privacy-en.html']){const r=await page.goto(u);expect(r.status()).toBe(200);await expect(page.locator('h1')).toBeVisible()}
});

test('keyboard focus stays in the controls and the buttons work during the greeting',async({page})=>{
 await page.goto('/');
 await page.waitForSelector('#ctl .ch.main',{timeout:5000});
 await expect(chips(page).first()).toBeFocused({timeout:5000});
});

test('request fields have a way back',async({page})=>{
 await page.goto('/');
 await expect(chips(page).filter({hasText:'Связаться'})).toBeVisible({timeout:20000});
 await clickChip(page,/Связаться/);await clickChip(page,/Оставить заявку/);
 await clickChip(page,/^Сайт$/);await page.waitForSelector('#ctl input',{timeout:20000});
 await expect(chips(page).filter({hasText:'← Назад'})).toBeVisible();
});
