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
  sqlite.exec('PRAGMA foreign_keys=ON;'+schema+readFileSync(new URL('../migrations/0002_password_auth.sql',import.meta.url),'utf8')+readFileSync(new URL('../migrations/0003_platform.sql',import.meta.url),'utf8')+readFileSync(new URL('../migrations/0004_html_email.sql',import.meta.url),'utf8'));
  const DB={async batch(stmts){sqlite.exec('BEGIN');try{const out=[];for(const s of stmts)out.push(await s.run());sqlite.exec('COMMIT');return out}catch(e){sqlite.exec('ROLLBACK');throw e}},prepare(sql){let params=[];return {bind(...args){params=args;return this},async first(){return sqlite.prepare(sql).get(...params)||null},async all(){return {results:sqlite.prepare(sql).all(...params)}},async run(){sqlite.prepare(sql).run(...params);return {success:true}}}}};
  return {env:{DB,PUBLIC_ORIGIN:ORIGIN,RATE_SECRET:'test-only',ASSETS:{async fetch(){return new Response('site')}}},sqlite}
}
async function session(sqlite,id){
  const raw=(id==='a'?'a':'b').repeat(64);
  sqlite.prepare('INSERT INTO users(id,google_sub,name,email,created_at) VALUES (?,?,?,?,?)').run(id,'sub-'+id,'User '+id,id+'@example.com',Date.now());
  sqlite.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await digest(raw),id,Date.now()+600000);
  return raw;
}
async function request(env,path,{auth,body,origin=ORIGIN,method,apiKey}={}){
  const r=await fetchHandler(new Request(ORIGIN+'/api'+path,{method:method||(body!==undefined?'POST':'GET'),headers:{...(apiKey?{authorization:'Bearer '+apiKey}:{}),...(auth?{cookie:'__Host-tm_session='+auth}:{}),...((body!==undefined||method==='DELETE')?{origin,'content-type':'application/json'}:{}),'CF-Connecting-IP':'192.0.2.1'},...(body!==undefined?{body:JSON.stringify(body)}:{})}),env);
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
  sqlite.exec('UPDATE domains SET enabled=0');await cleanup(env);assert.equal(sqlite.prepare('SELECT count(*) AS n FROM messages').get().n,1);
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
  assert.equal(message.html,'<script>alert(1)</script><p>OTP: 123456</p>');
  assert.deepEqual(message.codes,['123456']);
});
test('release deletes only owned inbox and removes old messages before reuse',async()=>{
 const {env,sqlite}=setup(),a=await session(sqlite,'a'),b=await session(sqlite,'b');
 const x=(await request(env,'/mailboxes',{auth:a,body:box('release','private')})).data.mailbox;await deliver(env,x.address);
 assert.equal((await request(env,'/mailboxes/'+x.id,{auth:b,method:'DELETE'})).status,404);
 assert.equal((await request(env,'/mailboxes/'+x.id+'/messages',{auth:a,method:'DELETE'})).status,200);await deliver(env,x.address);
 assert.equal((await request(env,'/mailboxes/bulk-delete',{auth:b,body:{ids:[x.id]}})).status,200);
 assert.equal((await request(env,'/mailboxes/'+x.id+'/messages',{auth:a})).data.messages.length,1);
 assert.equal((await request(env,'/mailboxes/bulk-delete',{auth:a,body:{all:true}})).status,200);
 const y=(await request(env,'/mailboxes',{auth:b,body:box('release','private')})).data.mailbox;
 assert.notEqual(y.id,x.id);assert.equal((await request(env,'/mailboxes/'+y.id+'/messages',{auth:b})).data.messages.length,0);
 assert.equal(sqlite.prepare('SELECT count(*) AS n FROM messages').get().n,0)
});
test('API keys hashed, scoped and cannot read another user mailbox or admin',async()=>{
 const {env,sqlite}=setup(),a=await session(sqlite,'a'),b=await session(sqlite,'b');
 const x=(await request(env,'/mailboxes',{auth:b,body:box('others','private')})).data.mailbox;
 const key=(await request(env,'/keys',{auth:a,body:{name:'demo',write:false,days:1}})).data.key;
 assert.ok(key.startsWith('dcm_'));assert.notEqual(sqlite.prepare('SELECT key_hash FROM api_keys').get().key_hash,key);
 assert.equal((await request(env,'/v1/mine',{apiKey:key})).status,200);
 assert.equal((await request(env,'/v1/mailboxes/'+x.id+'/messages',{apiKey:key})).status,404);
 assert.equal((await request(env,'/v1/mailboxes',{apiKey:key,body:box('never','private')})).status,403);
 assert.equal((await request(env,'/v1/admin/overview',{apiKey:key})).status,404);
 const id=sqlite.prepare('SELECT id FROM api_keys').get().id;await request(env,'/keys/'+id,{auth:a,method:'DELETE'});assert.equal((await request(env,'/v1/mine',{apiKey:key})).status,401)
});
test('Admin role enforced; admin metadata never includes password hashes or private messages',async()=>{
 const {env,sqlite}=setup(),a=await session(sqlite,'a'),b=await session(sqlite,'b');
 assert.equal((await request(env,'/admin/overview',{auth:a})).status,403);
 sqlite.exec("UPDATE users SET role='admin' WHERE id='a'");const x=(await request(env,'/mailboxes',{auth:b,body:box('owned','private')})).data.mailbox;await deliver(env,x.address);
 assert.equal((await request(env,'/admin/overview',{auth:a})).status,200);
 assert.equal((await request(env,'/mailboxes/'+x.id+'/messages',{auth:a})).status,404);
 const u=await request(env,'/admin/users',{auth:a});assert.equal(u.status,200);assert.ok(!JSON.stringify(u.data).includes('password_hash'));
 const c=await request(env,'/admin/settings',{auth:a,body:{theme:'blue',announcementVi:'Hi'}});assert.equal(c.data.config.theme,'blue');assert.equal((await request(env,'/settings')).data.config.theme,'blue');
 assert.equal((await request(env,'/admin/settings',{auth:b,body:{theme:'dark'}})).status,403);
});
test('private and members-only domains enforce access at create, open and list',async()=>{
 const {env,sqlite}=setup(),a=await session(sqlite,'a'),b=await session(sqlite,'b');
 sqlite.exec("INSERT INTO domains(name,kind,owner_id) VALUES('private.example','private','a'),('members.example','members','a')");
 assert.equal((await request(env,'/mailboxes',{body:box('x','public','private.example')})).status,404);
 assert.equal((await request(env,'/mailboxes',{auth:b,body:box('x','private','private.example')})).status,404);
 const x=(await request(env,'/mailboxes',{auth:a,body:box('x','private','private.example')})).data.mailbox;
 assert.equal((await request(env,'/open?address='+encodeURIComponent(x.address),{auth:b})).status,404);
 const y=(await request(env,'/mailboxes',{auth:a,body:box('x','public','members.example')})).data.mailbox;
 assert.equal((await request(env,'/open?address='+encodeURIComponent(y.address))).status,404);
 assert.equal((await request(env,'/open?address='+encodeURIComponent(y.address),{auth:b})).status,200);
 assert.ok(!(await request(env,'/directory',{auth:b})).data.domains.some(z=>z.name==='private.example'));
});
test('community request requires DNS + signed test delivery + admin and prevents replay',async()=>{
 const {env,sqlite}=setup(),a=await session(sqlite,'a'),b=await session(sqlite,'b');sqlite.exec("UPDATE users SET role='admin' WHERE id='a'");
 const req=await request(env,'/domain-requests',{auth:b,body:{domain:'bridge.example',kind:'community'}});assert.equal(req.status,201);
 const r=req.data;assert.equal((await request(env,'/admin/domain-requests/'+r.id,{auth:a,body:{approve:true}})).status,409);
 const original=globalThis.fetch;
 globalThis.fetch=async url=>Response.json({Answer:[{type:16,data:'"'+r.txtValue+'"'},{type:15,data:'10 mx.example.'}]});
 try{
 const v=await request(env,'/domain-requests/'+r.id+'/verify',{auth:b,body:{}});assert.equal(v.data.verified,true);
 const {hmac,digest}=await import('../src/helpers.js');
 async function bridge(to,nonce=crypto.randomUUID(),bad=false,html){const stamp=String(Date.now()),raw=JSON.stringify({to,text:'OTP: 123456',...(html===undefined?{}:{html}),sender:'sender@example.net',subject:'Test',from:'sender@example.net',rawSize:120}),sig=await hmac(await digest(r.bridgeSecret),'bridge.example\n'+stamp+'\n'+nonce+'\n'+raw);const res=await fetchHandler(new Request(ORIGIN+'/api/ingress',{method:'POST',body:raw,headers:{'content-type':'application/json','x-dcm-domain':'bridge.example','x-dcm-time':stamp,'x-dcm-nonce':nonce,'x-dcm-signature':bad?'0'.repeat(64):sig}}),env);return res.status}
 assert.equal(await bridge(r.probeAddress,crypto.randomUUID(),true),401);const nonce=crypto.randomUUID();assert.equal(await bridge(r.probeAddress,nonce),200);assert.equal(await bridge(r.probeAddress,nonce),409);
 assert.equal((await request(env,'/admin/domain-requests/'+r.id,{auth:b,body:{approve:true}})).status,403);
 assert.equal((await request(env,'/admin/domain-requests/'+r.id,{auth:a,body:{approve:true}})).status,200);
 const m=(await request(env,'/mailboxes',{auth:b,body:box('test','private','bridge.example')})).data.mailbox;
 assert.equal(await bridge(m.address),200);
 const html='<table><tr><td><a href="https://example.test/login">Sign in</a></td></tr></table>';
 assert.equal(await bridge(m.address,crypto.randomUUID(),false,html),200);
 assert.equal(await bridge(m.address,crypto.randomUUID(),false,42),400);
 const list=(await request(env,'/mailboxes/'+m.id+'/messages',{auth:b})).data.messages;assert.equal(list.length,2);
 assert.ok(list.every(x=>!('html' in x)));
 const details=await Promise.all(list.map(x=>request(env,'/mailboxes/'+m.id+'/messages/'+x.id,{auth:b})));
 assert.ok(details.some(x=>x.data.message.html===html));assert.ok(details.some(x=>x.data.message.html===''));
 assert.equal((await request(env,'/mailboxes/'+m.id+'/messages/'+list[0].id,{auth:a})).status,404);
 assert.equal((await request(env,'/mailboxes/'+m.id+'/messages',{auth:a})).status,404)
 }finally{globalThis.fetch=original}
});
test('V1.1 rows, old password hashes and mailbox ownership survive migration',async()=>{
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON;'+schema+readFileSync(new URL('../migrations/0002_password_auth.sql',import.meta.url),'utf8'));
 db.exec("INSERT INTO users(id,google_sub,name,email,created_at,username,password_hash,password_salt) VALUES ('old','local:old','legacy','','1','legacy','oldhash','salt'); INSERT INTO mailboxes(id,domain_id,local_part,owner_id,visibility,created_at) VALUES ('oldbox',1,'old','old','private',1); INSERT INTO messages(id,mailbox_id,sender,envelope_from,subject,body,received_at,raw_size) VALUES ('oldmail','oldbox','a','a','old','body',1,10);");
 db.exec(readFileSync(new URL('../migrations/0003_platform.sql',import.meta.url),'utf8')+readFileSync(new URL('../migrations/0004_html_email.sql',import.meta.url),'utf8'));
 assert.equal(db.prepare("SELECT hash_version FROM users WHERE id='old'").get().hash_version,1);
 assert.equal(db.prepare("SELECT owner_id FROM mailboxes WHERE id='oldbox'").get().owner_id,'old');
 assert.deepEqual({...db.prepare("SELECT body,body_html FROM messages WHERE id='oldmail'").get()},{body:'body',body_html:''});
});

test('direct mailbox URL serves app shell, and CSP forbids third-party scripts', async()=>{
 const {env}=setup();let requested;
 env.ASSETS={fetch:async req=>{requested=new URL(req.url).pathname;return new Response('<html>mail</html>')}};
 const r=await fetchHandler(new Request(ORIGIN+'/test@daicanau.site'),env);
 assert.equal(r.status,200);assert.equal(requested,'/');assert.equal(r.headers.get('cache-control'),'no-cache, no-store');assert.match(r.headers.get('content-security-policy'),/script-src 'self'/);
 await fetchHandler(new Request(ORIGIN+'/downloads/daicanau-domain-bridge.zip'),env);assert.equal(requested,'/downloads/daicanau-domain-bridge.zip');
});
test('bulk delete chunks respect D1 bind limit and preserve other owners',async()=>{
 const {env,sqlite}=setup(),a=await session(sqlite,'a'),b=await session(sqlite,'b');
 const ids=[],insert=sqlite.prepare("INSERT INTO mailboxes(id,domain_id,local_part,owner_id,visibility,created_at,creator_id) VALUES(?,1,?,?,'private',?,?)");
 for(let i=0;i<112;i++){const id=crypto.randomUUID();insert.run(id,'batch-'+i,'a',Date.now(),'a');ids.push(id)}
 const other=crypto.randomUUID();insert.run(other,'other','b',Date.now(),'b');ids.push(other);
 const orig=env.DB.prepare.bind(env.DB);env.DB.prepare=sql=>{const q=orig(sql),bind=q.bind.bind(q);q.bind=(...args)=>{assert.ok(args.length<=100);return bind(...args)};return q};
 assert.equal((await request(env,'/mailboxes/bulk-delete',{auth:a,body:{ids}})).status,200);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM mailboxes WHERE owner_id='a'").get().n,0);
 assert.equal((await request(env,'/mine',{auth:b})).data.mailboxes.length,1);
});


test('HTML-only email keeps link and layout, preview skips Outlook comment and blank lines',async()=>{
 const {env,sqlite}=setup();
 const auth=await session(sqlite,'a');
 const m=(await request(env,'/mailboxes',{auth,body:box('html','private')})).data.mailbox;
 const html='<!doctype html><html><head><title>title</title><style>p{color:red}</style><!--[if mso]><xml><dpi>96</dpi></xml><![endif]--></head><body>'+('\n '.repeat(50))+'<h1>Sign in to your account</h1><p>Click below.&#160; &amp; Help &#183; Privacy</p><a style="padding:12px;background-color:#111;color:white" href="https://example.test/sign-in?token=demo&amp;x=2">Sign in</a></body></html>';
 await receiveEmail({to:m.address,from:'sender@example.com',rawSize:1500,setReject(){assert.fail('unexpected reject')}},env,async()=>({subject:'Link',html,text:'   \n   '}));
 const list=(await request(env,'/mailboxes/'+m.id+'/messages',{auth})).data.messages;assert.equal(list.length,1);assert.match(list[0].preview,/^Sign in to your account Click below/);assert.equal(list[0].html,undefined);
 const path='/mailboxes/'+m.id+'/messages/'+list[0].id;
 const detail=(await request(env,path,{auth})).data.message;
 assert.equal(detail.html,html);assert.match(detail.body,/Help · Privacy/);assert.deepEqual(detail.codes,[]);
 assert.equal((await request(env,path)).status,404);
});
test('legacy preview collapses whitespace before slicing; migration keeps stored text intact',async()=>{
 const {env,sqlite}=setup();const m=(await request(env,'/mailboxes',{body:box('legacy')})).data.mailbox;await deliver(env,m.address);
 const body='96'+(' \n'.repeat(100))+'Sign in to your account&#160; Help &#183; Privacy';
 sqlite.prepare('UPDATE messages SET body=?').run(body);
 const list=(await request(env,'/mailboxes/'+m.id+'/messages')).data.messages;assert.equal(list[0].preview,'96 Sign in to your account Help · Privacy');
 const detail=(await request(env,'/mailboxes/'+m.id+'/messages/'+list[0].id)).data.message;
 assert.match(detail.body,/Sign in to your account/);assert.equal(detail.html,'');
 assert.equal(sqlite.prepare('SELECT body FROM messages').get().body,body);
});

test('real MIME multipart parse and native delivery (requires npm install)',async t=>{
 let PostalMime;
 try{({default:PostalMime}=await import('postal-mime'))}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'){t.skip('postal-mime not installed');return}throw e}
 const {env}=setup();const m=(await request(env,'/mailboxes',{body:box('mime')})).data.mailbox;
 const html='<html><head><style>.cta{color:white}</style></head><body><h1>Account sign-in</h1><a class="cta" href="https://example.test/confirm?token=fake">Sign in</a></body></html>';
 const raw=['From: Tester <sender@example.test>','To: '+m.address,'Subject: Verify account','MIME-Version: 1.0','Content-Type: multipart/alternative; boundary="dcm-test-boundary"','','--dcm-test-boundary','Content-Type: text/plain; charset=utf-8','Content-Transfer-Encoding: quoted-printable','','Account sign-in','--dcm-test-boundary','Content-Type: text/html; charset=utf-8','Content-Transfer-Encoding: base64','',Buffer.from(html).toString('base64'),'--dcm-test-boundary--',''].join('\r\n');
 const bytes=new TextEncoder().encode(raw);
 await receiveEmail({to:m.address,from:'sender@example.test',raw:bytes,rawSize:bytes.length,setReject(){assert.fail('MIME delivery rejected')}},env,x=>PostalMime.parse(x));
 const list=(await request(env,'/mailboxes/'+m.id+'/messages')).data.messages;
 const detail=(await request(env,'/mailboxes/'+m.id+'/messages/'+list[0].id)).data.message;
 assert.match(detail.body,/Account sign-in/);assert.ok(detail.html.includes('https://example.test/confirm?token=fake'));
});


test('email policies preserve script and connection isolation while permitting HTTPS images',async()=>{
 const {env}=setup();
 const main=await fetchHandler(new Request(ORIGIN+'/'),env);const sitePolicy=main.headers.get('content-security-policy');
 assert.match(sitePolicy,/img-src 'self' data: https:;/);assert.match(sitePolicy,/frame-ancestors 'none'/);
 assert.match(sitePolicy,/script-src 'self';/);assert.match(sitePolicy,/connect-src 'self';/);
 for(const remote of [false,true]){
  const r=await fetchHandler(new Request(ORIGIN+'/email-frame.html?images='+(remote?'1':'0')),env);
  const csp=r.headers.get('content-security-policy');
  assert.equal(r.status,200);
  assert.match(csp,remote?/img-src data: https:;/:/img-src data:;/);
  assert.match(csp,/sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox$/);
  assert.match(csp,/connect-src 'none'/);assert.match(csp,/frame-ancestors 'self'/);
  assert.doesNotMatch(csp,/allow-same-origin|unsafe-eval|script-src 'unsafe-inline'/);
  assert.equal(r.headers.get('cache-control'),'no-cache, no-store');
 }
});

test('frontend JS and CSS avoid stale caching while the mail-frame CSP stays intact',async()=>{
 const {env}=setup();
 for(const path of ['/boot.js?v=3.0','/app.js?v=3.0','/email-viewer.js?v=3.0','/style.css?v=3.0']){
  const r=await fetchHandler(new Request(ORIGIN+path),env);
  assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);
  assert.match(r.headers.get('content-security-policy'),/script-src 'self'/);
 }
});
