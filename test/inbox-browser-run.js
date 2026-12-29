// Optional real Chromium smoke test. Requires Playwright + a browser binary.
// Usage: node test/inbox-browser-run.js
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {createInboxFixtureServer} from './inbox-browser-server.js';
import {WORKSPACE_PALETTES} from '../public/workspace-palette.js';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const server=createInboxFixtureServer();
let browser;
try{
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1350,height:900},permissions:['clipboard-read','clipboard-write']});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin);await page.locator('#random').waitFor();
 await page.locator('#random').click();await page.locator('[data-message]').first().waitFor();
 assert.match(await page.locator('.address-value').innerText(),/@example\.test$/);
 await page.locator('#copy-email').click();
 assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/@example\.test$/);
 await page.locator('#address-qr').click();assert.ok(await page.locator('#qr-canvas').evaluate(c=>c.width>100&&c.height===c.width));await page.locator('#modal .close').click();
 await page.locator('[data-message]').first().click();
 await page.locator('#email-reader iframe').waitFor();
 await page.frameLocator('#email-reader iframe').getByText('Example account confirmation').waitFor();
 assert.equal(await page.locator('.email-view-toolbar').count(),0);
 assert.equal(await page.locator('#list').isVisible(),false);
 await page.locator('#email-back').click();await page.locator('[data-message]').last().click();await page.locator('#email-reader pre').waitFor();assert.equal(await page.locator('#email-reader pre').innerText(),'This is a synthetic plain text message.');await page.locator('#email-back').click();
 await page.locator('#custom').click();await page.locator('#local-input').fill('my-demo');await page.locator('#domain-input').selectOption('other.test');assert.match(await page.locator('#creation-preview').innerText(),/my-demo@other\.test/);
 await page.locator('#create-form [type=submit]').click();await page.waitForFunction(()=>document.querySelector('.address-value')?.textContent==='my-demo@other.test');await page.locator('#modal').waitFor({state:'hidden'});
 assert.equal(await page.locator('.quick-domain').innerText(),'other.test');
 assert.ok(await page.locator('#recent-box option').count()>1);
 await page.locator('#sidebar-collapse').click();assert.ok(await page.locator('.shell').evaluate(x=>x.classList.contains('sidebar-compact')));
 await page.locator('details[data-nav-group="system"] summary').click();await page.locator('details[data-nav-group="system"] [data-nav="/settings"]').click();await page.locator('#remote-images-setting').waitFor();
 assert.equal(await page.locator('#remote-images-setting').isChecked(),true);
 await page.locator('#compact-inbox-setting').check();await page.locator('.brand[data-nav="/"]').click();await page.locator('.compact-inbox').waitFor();
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'desktop/mobile layout overflows');
 // Check actual computed colors on both breakpoints for every theme.
 const cssRgb=hex=>'rgb('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')+')';
 for(const [id,palette] of Object.entries(WORKSPACE_PALETTES)){
  await page.evaluate(id=>localStorage.setItem('dcm_theme',id),id);
  await page.reload();await page.locator('.mailbox-workspace').waitFor();
  assert.equal(await page.locator('html').getAttribute('data-theme'),id);
  for(const width of [1350,390,320]){
   await page.setViewportSize({width,height:900});
   const result=await page.evaluate(()=>{
    const css=selector=>getComputedStyle(document.querySelector(selector));
    return {hero:css('.mailbox-workspace').backgroundImage,head:css('.inbox-head').backgroundColor,filter:css('.inbox-filter').backgroundColor,base:css('.inbox').backgroundColor,address:css('.address-display').backgroundColor,overflows:document.documentElement.scrollWidth>innerWidth+1};
   });
   assert.ok(result.hero.includes(cssRgb(palette.primary))&&result.hero.includes(cssRgb(palette.deep)),id+' hero gradient');
   assert.equal(result.head,cssRgb(palette.primary),id+' inbox header');
   assert.equal(result.filter,cssRgb(palette.soft),id+' filter strip');
   assert.equal(result.base,cssRgb(palette.base),id+' inbox surface');
   assert.equal(result.address,cssRgb(palette.deep),id+' address inset');
   assert.equal(result.overflows,false,id+' at '+width+'px');
  }
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: quick/custom/create, clipboard, QR, reader, plain text, recent domains, sidebar, settings, all six themes at desktop/mobile');
}finally{await browser?.close();server.close()}
