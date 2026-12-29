import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chooseDomain,validLocal,parseSender,recentMailboxes,imagePreference,unreadMessage} from '../public/inbox-ui.js';
import {qrMatrix} from '../public/address-qr.js';
import {localValid as backendValid} from '../src/helpers.js';
test('quick create remembers eligible domain, prefers official and never selects a disabled/private guest domain',()=>{
 const domains=[{name:'community.example',kind:'community',enabled:1},{name:'official.example',kind:'official',enabled:1},{name:'private.example',kind:'private',enabled:1},{name:'members.example',kind:'members'},{name:'disabled.example',kind:'official',enabled:0}];
 assert.equal(chooseDomain(domains),'official.example');
 assert.equal(chooseDomain(domains,'community.example'),'community.example');
 assert.equal(chooseDomain(domains,'private.example'),'official.example');
 assert.equal(chooseDomain(domains,'members.example'),'official.example');
 assert.equal(chooseDomain(domains,'private.example',true),'private.example');
 assert.equal(chooseDomain(domains,'disabled.example',true),'official.example');
 assert.equal(chooseDomain([{name:'private.example',kind:'private'}]),'');
 assert.equal(chooseDomain([]),'');
});
test('custom address preview validation agrees with unchanged backend',()=>{
 for(const name of ['a','your.name','mail-123','mail_1','a'.repeat(48),'a'.repeat(49),'a..b','-name','bad@name','A','a.',''])assert.equal(validLocal(name),backendValid(name),name);
 assert.equal(validLocal(undefined),false);
});
test('recent address selector deduplicates across authorized histories and excludes the active address',()=>{
 const pub=[{address:'a@example.com',time:10,visibility:'public'},{address:'b@example.com',time:20,visibility:'public'},{address:'a@example.com',time:30,visibility:'public'},{address:'secret@example.com',time:90,visibility:'private'},{address:'bad?name@example.com',time:100,visibility:'public'}];
 const priv=[{address:'private@example.com',time:40,visibility:'private'}];
 assert.deepEqual(recentMailboxes(pub,[]).map(x=>x.address),['a@example.com','b@example.com']);
 assert.deepEqual(recentMailboxes(pub,priv,'a@example.com').map(x=>x.address),['private@example.com','b@example.com']);
 assert.deepEqual(recentMailboxes(null,{}),[]);
});
test('sender names, remote image preference and unread status',()=>{
 assert.deepEqual(parseSender('"Example team" <mail@example.com>'),{name:'Example team',address:'mail@example.com'});
 assert.deepEqual(parseSender('mail@example.com'),{name:'mail@example.com',address:'mail@example.com'});
 assert.equal(imagePreference(undefined),true);assert.equal(imagePreference('on'),true);assert.equal(imagePreference('off'),false);
 assert.equal(unreadMessage({read:0},true,false),true);
 assert.equal(unreadMessage({read:1},true,false),false);
 assert.equal(unreadMessage({read:0},false,true),false);
});
test('generated QR matrices match independently generated reference symbols',()=>{
 const samples=[
 ['a@example.com','f8879ad8d4758a303d5316d0d61bbf1d8f2d8f5be041e784e79a49922ddc8bc1'],
 ['mail-759d21@example.test','aa22aec5bfb57ed35eeed2b5fd9d0c622415278c4cc994847bfa765a0a214303'],
 ['a'.repeat(105)+'@example.com','1ae8c75992c428d50efc69f56be92018c05909b6aebce02787412c6b849cd929'],
 ['a'.repeat(245)+'@example.com','8830fab862c59ffefd396e9bbdf5a608525e8bd0b0610a94949ce9fbf5eaddd7'],
 ['a'.repeat(300)+'@example.com','7db9a2412610bbfd5996bc053e0ddbddb03aa02e166fa2f0b827a136219922b3']
 ];
 for(const [text,expected] of samples){
  const m=qrMatrix(text,0);
  assert.equal(createHash('sha256').update(m.flat().map(Number).join('')).digest('hex'),expected);
  assert.equal(qrMatrix(text).length,m.length);
 }
 assert.throws(()=>qrMatrix('a'.repeat(500)),/too long/);
});
test('V3 reader no longer renders view-mode or image controls, persists settings, and uses correct sidebar order',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const settings=readFileSync(new URL('../public/pages-ui.js',import.meta.url),'utf8');
 const reader=app.slice(app.indexOf('function renderDetail(){'),app.indexOf('async function readMessage('));
 assert.doesNotMatch(reader,/email-view-toolbar|Always show images|Hide images|Plain text|Exit wide view/);
 assert.match(reader,/const remote=autoLoadEmailImages\(\)/);
 assert.match(reader,/mount\(reader,m\.html,\{remote/);
 assert.match(reader,/onError:\(\)=>plain\(true\)/);
 assert.match(settings,/id="remote-images-setting"/);
 assert.match(settings,/id="compact-inbox-setting"/);
 assert.ok(app.indexOf("[t('Công cụ','Developer')")<app.indexOf("[t('Tên miền','Domains')"));
 assert.match(app,/\$\('#new-box'\)\.onclick=quickCreate/);
 assert.match(app,/\$\('#random'\)\.onclick=quickCreate/);
});
