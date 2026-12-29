// Optional real Chromium smoke test. Requires Playwright + a browser binary.
// Usage: node test/inbox-browser-run.js
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {createInboxFixtureServer} from './inbox-browser-server.js';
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
 assert.deepEqual(errors,[]);
 console.log('PASS: quick/custom/create, clipboard, QR, reader, plain text, recent domains, sidebar, settings, mobile');
}finally{await browser?.close();server.close()}
