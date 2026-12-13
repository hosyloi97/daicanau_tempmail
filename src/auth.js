import {te,HOUR,DAY,hex,token,digest,uid,now,first,all,run,respond,fail,cookies,cookieName,cookie,normalize,equal,body,limit,hmac,record,clip} from './helpers.js';
const userFields='u.id,u.name,u.username,u.role,u.avatar';
async function passwordHash(password,salt,env,version=2){
 const key=await crypto.subtle.importKey('raw',te.encode(password),'PBKDF2',false,['deriveBits']);
 const derived=hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:te.encode(salt),iterations:100000},key,256));
 return version===1?derived:hmac(env.RATE_SECRET,'pw-v2:'+derived);
}
const valid=(username,password)=>/^[a-z0-9_]{3,32}$/.test(username)&&typeof password==='string'&&password.length>=10&&password.length<=128;
export async function currentUser(req,env){
 const raw=cookies(req)[cookieName(env,'tm_session')];if(!raw||!/^[a-f0-9]{64}$/.test(raw))return null;
 return first(env.DB,'SELECT '+userFields+' FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.disabled=0',await digest(raw),now());
}
export async function apiUser(req,env){
 const raw=(req.headers.get('authorization')||'').match(/^Bearer (dcm_[a-f0-9]{64})$/)?.[1];if(!raw)return null;
 const u=await first(env.DB,'SELECT '+userFields+',k.id AS key_id,k.scopes FROM api_keys k JOIN users u ON u.id=k.user_id WHERE k.key_hash=? AND (k.expires_at IS NULL OR k.expires_at>?) AND u.disabled=0',await digest(raw),now());if(!u)return null;
 if(!await limit(req,env,'api',300,HOUR,{id:u.key_id}))return {...u,api:true,limited:true};
 // Avoid writing on every read request.
 await run(env.DB,'UPDATE api_keys SET last_used=? WHERE id=? AND (last_used IS NULL OR last_used<?)',now(),u.key_id,now()-300000);
 return {...u,api:true,role:'member',scopes:u.scopes.split(',')};
}
async function newSession(req,env,user){
 const old=cookies(req)[cookieName(env,'tm_session')];if(old&&/^[a-f0-9]{64}$/.test(old))await run(env.DB,'DELETE FROM sessions WHERE token_hash=?',await digest(old));
 const raw=token(),seconds=30*86400;await run(env.DB,'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)',await digest(raw),user.id,now()+seconds*1000);
 return cookie(env,'tm_session',raw,seconds);
}
export async function passwordAuth(req,env,register){
 if(!await limit(req,env,register?'register':'login',register?5:20,HOUR))return fail('Thử lại sau.',429,'rate');
 let b;try{b=await body(req,4096)}catch{return fail('Dữ liệu không hợp lệ.',400,'invalid')}
 const username=normalize(b.username),password=b.password;if(!valid(username,password))return fail('Username 3–32 ký tự a-z, 0-9, _; mật khẩu 10–128 ký tự.',400,'credentials');
 let u;
 if(register){
  const id=uid(),salt=token(),hash=await passwordHash(password,salt,env),avatar=crypto.getRandomValues(new Uint8Array(1))[0]%12;
  u=await first(env.DB,'INSERT INTO users(id,google_sub,name,email,created_at,username,password_hash,password_salt,avatar,hash_version) VALUES(?,?,?,?,?,?,?,?,?,2) ON CONFLICT(username) DO NOTHING RETURNING id',id,'local:'+id,username,'',now(),username,hash,salt,avatar);
  if(!u)return fail('Username đã được sử dụng.',409,'usernameTaken');
 }else{
  if(!await limit(req,env,'login-account',10,15*60000,{id:username}))return fail('Thử lại sau.',429,'rate');
  u=await first(env.DB,'SELECT id,password_hash,password_salt,hash_version,disabled FROM users WHERE username=?',username);
  const hash=await passwordHash(password,u?.password_salt||'0'.repeat(64),env,u?.hash_version||2);
  if(!u||u.disabled||!u.password_hash||!equal(hash,u.password_hash))return fail('Sai username hoặc mật khẩu.',401,'badLogin');
  // Upgrade old hashes without breaking existing passwords.
  if(u.hash_version===1){await run(env.DB,'UPDATE users SET password_hash=?,hash_version=2 WHERE id=? AND hash_version=1',await hmac(env.RATE_SECRET,'pw-v2:'+hash),u.id)}
 }
 const session=await newSession(req,env,u);return respond({ok:true},register?201:200,{'set-cookie':session});
}
export async function logout(req,env){
 const raw=cookies(req)[cookieName(env,'tm_session')];if(raw&&/^[a-f0-9]{64}$/.test(raw))await run(env.DB,'DELETE FROM sessions WHERE token_hash=?',await digest(raw));
 return respond({ok:true},200,{'set-cookie':cookie(env,'tm_session','',0)});
}
export async function passwordChange(req,env,user,b){
 if(!user||user.api)return fail('Cần đăng nhập.',401,'loginRequired');
 if(!await limit(req,env,'password-change',5,HOUR,user))return fail('Thử lại sau.',429,'rate');
 if(typeof b.current!=='string'||!valid(user.username,b.password)||b.current.length>128)return fail('Mật khẩu không hợp lệ.',400,'credentials');
 const u=await first(env.DB,'SELECT password_hash,password_salt,hash_version FROM users WHERE id=?',user.id);
 if(!u||!equal(await passwordHash(b.current,u.password_salt,env,u.hash_version),u.password_hash))return fail('Mật khẩu hiện tại không đúng.',401,'badLogin');
 const salt=token(),hash=await passwordHash(b.password,salt,env);
 await run(env.DB,'UPDATE users SET password_hash=?,password_salt=?,hash_version=2 WHERE id=?',hash,salt,user.id);
 await run(env.DB,'DELETE FROM sessions WHERE user_id=?',user.id);
 await run(env.DB,'DELETE FROM api_keys WHERE user_id=?',user.id);
 return respond({ok:true},200,{'set-cookie':await newSession(req,env,user)});
}
export async function keys(req,env,user,path,method,b){
 if(!user||user.api)return fail('Cần đăng nhập.',401,'loginRequired');
 const db=env.DB;
 if(method==='GET'&&path==='/api/keys')return respond({keys:await all(db,'SELECT id,name,scopes,created_at,expires_at,last_used FROM api_keys WHERE user_id=? ORDER BY created_at DESC',user.id)});
 if(method==='POST'&&path==='/api/keys'){
  if(!await limit(req,env,'key-create',5,HOUR,user))return fail('Thử lại sau.',429,'rate');
  const name=clip(b.name,64).trim(),scopes=b.write?'read,write':'read',days=Math.min(365,Math.max(1,Number(b.days)||30));
  if(!name)return fail('Nhập tên API key.',400,'invalid');
  const n=await first(db,'SELECT count(*) AS n FROM api_keys WHERE user_id=?',user.id);if(n.n>=20)return fail('Tối đa 20 API keys.',400,'limit');
  const raw='dcm_'+token();await run(db,'INSERT INTO api_keys VALUES(?,?,?,?,?,?,?,NULL)',uid(),user.id,name,await digest(raw),scopes,now(),now()+days*DAY);return respond({key:raw},201);
 }
 const m=path.match(/^\/api\/keys\/([a-f0-9-]{36})$/);if(method==='DELETE'&&m){await run(db,'DELETE FROM api_keys WHERE id=? AND user_id=?',m[1],user.id);return respond({ok:true})}
 return null;
}
