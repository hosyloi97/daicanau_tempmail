import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

// Link and evaluate the real frontend entry module with a minimal browser stub.
// npm test previously exercised individual helpers but missed this import graph.
test('frontend entry boots and handles old or missing optional email viewer modules',()=>{
 const appUrl=new URL('../public/app.js?v=3.0',import.meta.url).href;
 const script=`
 import assert from 'node:assert/strict';
 const app={};const calls=[];
 globalThis.document={querySelector:()=>app,querySelectorAll:()=>[],addEventListener(){}};
 globalThis.window={addEventListener(){}};
 globalThis.setInterval=()=>0;
 globalThis.fetch=url=>{calls.push(url);return new Promise(()=>{})};
 const {resolveEmailViewer,autoLoadEmailImages}=await import(${JSON.stringify(appUrl)});
 assert.deepEqual(calls,['/api/me','/api/settings']);
 assert.equal(autoLoadEmailImages(),true);
 assert.equal(autoLoadEmailImages('on'),true);
 assert.equal(autoLoadEmailImages('off'),false);
 globalThis.localStorage={getItem:key=>key==='dcm_remote_images'?'off':null};
 assert.equal(autoLoadEmailImages(),false);
 delete globalThis.localStorage;
 assert.equal(typeof await resolveEmailViewer(),'function');
 assert.equal(await resolveEmailViewer(async()=>({buildEmailDocument(){},makeEmailFrame(){}})),null);
 assert.equal(await resolveEmailViewer(async()=>{throw Error('404')}),null);
 console.log('frontend-entry-ok');
 `;
 const result=spawnSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8',timeout:5000});
 assert.equal(result.status,0,result.stderr||result.error?.message);
 assert.match(result.stdout,/frontend-entry-ok/);
});
test('versioned bootstrap and mail frame assets agree with the release',()=>{
 const load=path=>readFileSync(new URL('../public/'+path,import.meta.url),'utf8');
 assert.match(load('index.html'),/\/boot\.js\?v=3\.0/);
 assert.match(load('index.html'),/\/style\.css\?v=3\.0/);
 assert.match(load('boot.js'),/import\('\/app\.js\?v=3\.0'\)/);
 assert.match(load('boot.js'),/catch\(error\)/);
 assert.match(load('app.js'),/import\('\.\/email-viewer\.js\?v=3\.0'\)/);
 assert.doesNotMatch(load('app.js'),/import\s*\{\s*mountEmailFrame\s*\}\s*from/);
 assert.match(load('email-viewer.js'),/frame\.srcdoc=srcdoc/);
 assert.match(load('app.js'),/const remote=autoLoadEmailImages\(\)/);
 assert.doesNotMatch(load('email-viewer.js'),/frame\.src='\/email-frame/);
 assert.match(load('email-frame.html'),/email-sanitizer\.js\?v=3\.0/);
 assert.match(load('email-frame.html'),/email-frame-runtime\.js\?v=3\.0/);
});
