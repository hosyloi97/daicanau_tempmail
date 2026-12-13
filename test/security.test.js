import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {fetchHandler,receiveEmail,cleanup} from '../src/core.js';
const schema=readFileSync(new URL('../migrations/0001_initial.sql',import.meta.url),'utf8');
const ORIGIN='https://mail.daicanau.site';
const digest=async s=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
function setup(){
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON;'+schema+readFileSync(new URL('../migrations/0002_password_auth.sql',import.meta.url),'utf8'));
  const DB={prepare(sql){let params=[];return {bind(...args){params=args;return this},async first(){return sqlite.prepare(sql).get(...params)||null},async all(){return {results:sqlite.prepare(sql).all(...params)}},async run(){sqlite.prepare(sql).run(...params);return {success:true}}}}};
  return {env:{DB,PUBLIC_ORIGIN:ORIGIN,RATE_SECRET:'test-only',ASSETS:{async fetch(){return new Response('site')}}},sqlite}
}
async function session(sqlite,id){
  const raw=(id==='a'?'a':'b').repeat(64);
  sqlite.prepare('INSERT INTO users(id,google_sub,name,email,created_at) VALUES (?,?,?,?,?)').run(id,'sub-'+id,'User '+id,id+'@example.com',Date.now());
  sqlite.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await digest(raw),id,Date.now()+600000);
  return raw;
}
async function request(env,path,{auth,body,origin=ORIGIN}={}){
  const r=await fetchHandler(new Request(ORIGIN+'/api'+path,{method:body!==undefined?'POST':'GET',headers:{...(auth?{cookie:'__Host-tm_session='+auth}:{}),...(body!==undefined?{origin,'content-type':'application/json'}:{}),'CF-Connecting-IP':'192.0.2.1'},...(body!==undefined?{body:JSON.stringify(body)}:{})}),env);
  return {status:r.status,data:await r.json(),headers:r.headers};
}
const box=(local,visibility='public',domain='daicanau.site')=>({local,visibility,domain});
async function deliver(env,to,subject='Test OTP',body='Code: 123456'){
  let reject;
  await receiveEmail({to,from:'sender@example.com',rawSize:200,raw:null,setReject(r){reject=r}},env,async()=>({from:{address:'sender@example.com'},subject,text:body,attachments:[]}));
  return reject;
}
test('guest public inbox can be shared by exact address and messages are readable',async()=>{
  const {env}=setup();
  const made=await request(env,'/mailboxes',{body:box('guest')});assert.equal(made.status,201);
  const second=await request(env,'/mailboxes',{body:box('GUEST')});assert.equal(second.status,200);assert.equal(second.data.mailbox.id,made.data.mailbox.id);
  const m=made.data.mailbox;assert.equal(await deliver(env,m.address),undefined);
  const opened=await request(env,'/open?address='+encodeURIComponent(m.address));assert.equal(opened.status,200);
  const list=await request(env,'/mailboxes/'+m.id+'/messages');assert.equal(list.data.messages.length,1);
  const detail=await request(env,'/mailboxes/'+m.id+'/messages/'+list.data.messages[0].id);assert.equal(detail.data.message.body,'Code: 123456');
});
test('guest cannot create private; another user cannot create, open, enumerate or read private mailbox',async()=>{
  const {env,sqlite}=setup();const a=await session(sqlite,'a');const b=await session(sqlite,'b');
  assert.equal((await request(env,'/mailboxes',{body:box('secret','private')})).status,401);
  const made=await request(env,'/mailboxes',{auth:a,body:box('secret','private')});assert.equal(made.status,201);
  const m=made.data.mailbox;await deliver(env,m.address);
  for(const auth of [undefined,b]){
    for(const visibility of ['public','private']){
      const r=await request(env,'/mailboxes',{auth,body:box('SeCrEt',visibility)});assert.equal(r.status,auth||visibility==='public'?409:401);
    }
    assert.equal((await request(env,'/open?address='+encodeURIComponent(m.address),{auth})).status,404);
    assert.equal((await request(env,'/mailboxes/'+m.id+'/messages',{auth})).status,404);
  }
  const list=await request(env,'/mailboxes/'+m.id+'/messages',{auth:a});assert.equal(list.status,200);
  const id=list.data.messages[0].id;assert.equal((await request(env,'/mailboxes/'+m.id+'/messages/'+id,{auth:b})).status,404);
  assert.equal((await request(env,'/mailboxes/'+m.id+'/messages/'+id,{auth:a})).status,200);
  assert.equal((await request(env,'/mine',{auth:b})).data.mailboxes.length,0);
  assert.equal((await request(env,'/mine',{auth:a})).data.mailboxes[0].id,m.id);
});
test('public address never becomes private; same local part across domains is independent',async()=>{
  const {env,sqlite}=setup();const a=await session(sqlite,'a');
  sqlite.exec("INSERT INTO domains(name) VALUES ('another.example')");
  assert.equal((await request(env,'/mailboxes',{body:box('same')})).status,201);
  assert.equal((await request(env,'/mailboxes',{auth:a,body:box('same','private')})).status,409);
  assert.equal((await request(env,'/mailboxes',{auth:a,body:box('same','private','another.example')})).status,201);
  assert.throws(()=>sqlite.exec("UPDATE mailboxes SET owner_id='a',visibility='private' WHERE local_part='same' AND owner_id IS NULL"));
  assert.equal((await request(env,'/domains')).data.domains.length,2);
});
test('cross-mailbox message ids do not work; disabled and unknown recipients rejected',async()=>{
  const {env,sqlite}=setup();
  const a=(await request(env,'/mailboxes',{body:box('first')})).data.mailbox;
  const b=(await request(env,'/mailboxes',{body:box('second')})).data.mailbox;
  await deliver(env,a.address);
  const id=(await request(env,'/mailboxes/'+a.id+'/messages')).data.messages[0].id;
  assert.equal((await request(env,'/mailboxes/'+b.id+'/messages/'+id)).status,404);
  assert.equal(await deliver(env,'unknown@daicanau.site'),'Recipient unavailable');
  sqlite.exec("UPDATE domains SET enabled=0");
  assert.equal(await deliver(env,b.address),'Recipient unavailable');
});
test('CSRF, session expiry, logout and cleanup never delete mail',async()=>{
  const {env,sqlite}=setup();const a=await session(sqlite,'a');
  assert.equal((await request(env,'/mailboxes',{auth:a,body:box('x','private'),origin:'https://evil.example'})).status,403);
  const m=(await request(env,'/mailboxes',{auth:a,body:box('x','private')})).data.mailbox;await deliver(env,m.address);
  assert.equal((await request(env,'/logout',{auth:a,body:{}})).status,200);
  assert.equal((await request(env,'/mine',{auth:a})).status,401);
  await cleanup(env);assert.equal(sqlite.prepare('SELECT count(*) AS n FROM messages').get().n,1);
});
test('password registration, login, session and uniqueness',async()=>{
 const {env,sqlite}=setup();const body={username:'Example',password:'long-password-123'};
 const r=await request(env,'/auth/register',{body});assert.equal(r.status,201);
 const raw=r.headers.get('set-cookie').match(/tm_session=([a-f0-9]+)/)[1];
 assert.equal((await request(env,'/me',{auth:raw})).data.user.name,'example');
 assert.equal((await request(env,'/auth/register',{body})).status,409);
 assert.equal((await request(env,'/auth/login',{body:{...body,password:'wrong-password'}})).status,401);
 assert.equal((await request(env,'/auth/login',{body})).status,200);
 assert.notEqual(sqlite.prepare('SELECT password_hash FROM users').get().password_hash,body.password);
});
test('large email is rejected before parsing; HTML-only message is converted to text',async()=>{
  const {env}=setup();const m=(await request(env,'/mailboxes',{body:box('safe')})).data.mailbox;
  let rejected;
  await receiveEmail({to:m.address,rawSize:3000000,setReject(s){rejected=s}},env,()=>{throw new Error('should not parse')});
  assert.equal(rejected,'Message too large');
  await receiveEmail({to:m.address,from:'sender@example.com',raw:null,rawSize:100,setReject(){}},env,async()=>({html:'<script>alert(1)</script><p>OTP: 123456</p>',subject:'HTML'}));
  const list=await request(env,'/mailboxes/'+m.id+'/messages');
  const message=(await request(env,'/mailboxes/'+m.id+'/messages/'+list.data.messages[0].id)).data.message;
  assert.equal(message.body,'OTP: 123456');
});
