const te = new TextEncoder();
const HOUR = 3600000;
const MAX_BODY = 120000;
const MAX_RAW = 2 * 1024 * 1024;
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2,'0')).join('');
const token = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async value => hex(await crypto.subtle.digest('SHA-256', te.encode(value)));
const uid = () => crypto.randomUUID();
const now = () => Date.now();
const first = (db,sql,...a) => db.prepare(sql).bind(...a).first();
const all = async (db,sql,...a) => (await db.prepare(sql).bind(...a).all()).results;
const run = (db,sql,...a) => db.prepare(sql).bind(...a).run();
const headers = {'cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const respond = (data,status=200,extra={}) => new Response(JSON.stringify(data), {status,headers:{...headers,'content-type':'application/json; charset=utf-8',...extra}});
const fail = (msg,status=400) => respond({error:msg},status);
const cookies = req => Object.fromEntries((req.headers.get('cookie') || '').split(';').map(s=>s.trim().split(/=(.*)/s).slice(0,2)).filter(x=>x[0]&&x[1]));
const origin = env => new URL(env.PUBLIC_ORIGIN).origin;
const cookieName = (env,name) => (origin(env).startsWith('https:')?'__Host-':'')+name;
const cookie = (env,name,value,seconds) => `${cookieName(env,name)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${origin(env).startsWith('https:')?'; Secure':''}`;
const redirect = (url,items=[]) => { const h=new Headers({...headers,location:url}); for(const item of items)h.append('set-cookie',item); return new Response(null,{status:303,headers:h}); };
const localValid = s => typeof s==='string' && /^[a-z0-9](?:[a-z0-9._-]{0,46}[a-z0-9])?$/.test(s) && !s.includes('..');
const domainValid = s => typeof s==='string' && /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(s) && s.length<=253;
const normalize = s => typeof s==='string'?s.trim().toLowerCase():'';
const splitAddress = address => {const p=normalize(address).split('@');return p.length===2&&localValid(p[0])&&domainValid(p[1])?p:null};
const base = 'SELECT m.id,m.local_part,m.visibility,m.owner_id,m.created_at,d.name AS domain FROM mailboxes m JOIN domains d ON d.id=m.domain_id';
const dto = (m,user) => ({id:m.id,address:m.local_part+'@'+m.domain,visibility:m.visibility,owned:!!user&&m.owner_id===user.id,createdAt:m.created_at});
const allowed = (m,user) => m && (m.visibility==='public'||(user && m.owner_id===user.id));
const oauthReady = env => !!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET&&env.PUBLIC_ORIGIN);
async function currentUser(req, env) {
  const raw=cookies(req)[cookieName(env,'tm_session')];
  if(!raw || !/^[a-f0-9]{64}$/.test(raw))return null;
  return first(env.DB,'SELECT u.id,u.name,u.email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?',await digest(raw),now());
}
async function limit(req,env,name,max,period,user=null){
  if(!env.RATE_SECRET)throw new Error('RATE_SECRET missing');
  const ip = req.headers.get('CF-Connecting-IP')||'local';
  const bucket = Math.floor(now()/period);
  const key = await digest(env.RATE_SECRET+'|'+name+'|'+(user?user.id:ip)+'|'+bucket);
  const value=await first(env.DB,'INSERT INTO rate_limits(key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 WHERE count<? RETURNING count',key,(bucket+1)*period,max);
  return !!value;
}
async function getBody(req){
  if(!(req.headers.get('content-type')||'').includes('application/json'))throw new Error('bad-body');
  if(Number(req.headers.get('content-length'))>4096)throw new Error('bad-body');
  const t=await req.text(); if(t.length>4096)throw new Error('bad-body');
  const value=JSON.parse(t); if(!value || typeof value!=='object'||Array.isArray(value))throw new Error('bad-body');return value;
}
async function oauthStart(req,env){
  if(!oauthReady(env))return fail('Chưa cấu hình đăng nhập Google.',503);
  if(!await limit(req,env,'oauth',30,HOUR))return fail('Thử lại sau.',429);
  const state=token(), verifier=token();
  const challenge=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',te.encode(verifier))))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:origin(env)+'/api/auth/callback',response_type:'code',scope:'openid email profile',state,code_challenge:challenge,code_challenge_method:'S256'}).toString();
  return redirect(u.toString(),[cookie(env,'tm_state',state,600),cookie(env,'tm_pkce',verifier,600)]);
}
async function oauthCallback(req,env,url){
  const rawCookies=cookies(req);
  const c=Object.fromEntries(['tm_state','tm_pkce','tm_session'].map(n=>[n,rawCookies[cookieName(env,n)]]));
  const clear=[cookie(env,'tm_state','',0),cookie(env,'tm_pkce','',0)];
  const denied=()=>redirect(origin(env)+'/?auth=failed',clear);
  if(!oauthReady(env)||!c.tm_state||!c.tm_pkce||url.searchParams.get('state')!==c.tm_state||!url.searchParams.get('code'))return denied();
  const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({code:url.searchParams.get('code'),client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:origin(env)+'/api/auth/callback',grant_type:'authorization_code',code_verifier:c.tm_pkce})});
  if(!r.ok)return denied();
  const t=await r.json();if(!t.access_token)return denied();
  const p=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{authorization:'Bearer '+t.access_token}});
  if(!p.ok)return denied();
  const info=await p.json();
  if(typeof info.sub!=='string'||!info.sub||info.email_verified!==true||typeof info.email!=='string')return denied();
  const user=await first(env.DB,'INSERT INTO users(id,google_sub,name,email,created_at) VALUES (?,?,?,?,?) ON CONFLICT(google_sub) DO UPDATE SET name=excluded.name,email=excluded.email RETURNING id',uid(),info.sub,String(info.name||info.email).slice(0,150),info.email.slice(0,320),now());
  if(c.tm_session)await run(env.DB,'DELETE FROM sessions WHERE token_hash=?',await digest(c.tm_session));
  const raw=token(), seconds=30*86400;
  await run(env.DB,'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,?)',await digest(raw),user.id,now()+seconds*1000);
  return redirect(origin(env)+'/',[...clear,cookie(env,'tm_session',raw,seconds)]);
}
async function handle(req,env){
  const url=new URL(req.url), path=url.pathname, method=req.method, db=env.DB;
  if(url.origin!==origin(env))return fail('Dùng địa chỉ website chính thức.',421);
  if(!path.startsWith('/api/')){
    const response=await env.ASSETS.fetch(req);
    const h=new Headers(response.headers);
    h.set('content-security-policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    h.set('x-content-type-options','nosniff');h.set('referrer-policy','no-referrer');h.set('permissions-policy','camera=(), microphone=(), geolocation=()');
    return new Response(response.body,{status:response.status,headers:h});
  }
  if(!['GET','POST'].includes(method))return fail('Không hỗ trợ.',405);
  if(method==='POST' && req.headers.get('origin')!==url.origin)return fail('Yêu cầu không hợp lệ.',403);
  if(method==='GET'&&path==='/api/auth/google')return oauthStart(req,env);
  if(method==='GET'&&path==='/api/auth/callback')return oauthCallback(req,env,url);
  const user=await currentUser(req,env);
  if(method==='GET'&&path==='/api/me')return respond({user,loginAvailable:oauthReady(env)});
  if(method==='POST'&&path==='/api/logout'){
    const raw=cookies(req)[cookieName(env,'tm_session')];if(raw)await run(db,'DELETE FROM sessions WHERE token_hash=?',await digest(raw));
    return respond({ok:true},200,{'set-cookie':cookie(env,'tm_session','',0)});
  }
  if(method==='GET'&&path==='/api/domains')return respond({domains:await all(db,'SELECT name FROM domains WHERE enabled=1 ORDER BY id')});
  if(method==='GET'&&path==='/api/mine'){
    if(!user)return fail('Cần đăng nhập.',401);
    return respond({mailboxes:(await all(db,base+' WHERE m.owner_id=? ORDER BY m.created_at DESC LIMIT 200',user.id)).map(m=>dto(m,user))});
  }
  if(method==='POST'&&path==='/api/mailboxes'){
    if(!await limit(req,env,'create',40,HOUR,user))return fail('Tạo quá nhiều địa chỉ. Thử lại sau.',429);
    let b;try{b=await getBody(req)}catch{return fail('Dữ liệu không hợp lệ.')}
    const domain=normalize(b.domain);
    const visibility=b.visibility==='private'?'private':'public';
    if(visibility==='private'&&!user)return fail('Đăng nhập để tạo hộp thư riêng.',401);
    if(!domainValid(domain))return fail('Tên miền không hợp lệ.');
    const d=await first(db,'SELECT id FROM domains WHERE name=? AND enabled=1',domain);
    if(!d)return fail('Tên miền chưa được hỗ trợ.',404);
    let local=normalize(b.local);
    const random=!local;
    if(!random&&!localValid(local))return fail('Tên email gồm 1–48 ký tự a-z, 0-9, dấu chấm, gạch dưới, gạch ngang; đầu và cuối là chữ/số.');
    for(let i=0;i<(random?5:1);i++){
      if(random)local='mail-'+token().slice(0,14);
      // Unique domain/local constraint is the authority, not a check-then-insert.
      const id=uid();
      const created=await first(db,"INSERT INTO mailboxes(id,domain_id,local_part,owner_id,visibility,created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(domain_id,local_part) DO NOTHING RETURNING id",id,d.id,local,visibility==='private'?user.id:null,visibility,now());
      if(created)return respond({mailbox:{id,address:local+'@'+domain,visibility,owned:visibility==='private',createdAt:now()}},201);
      if(!random){
        const m=await first(db,base+' WHERE m.domain_id=? AND m.local_part=?',d.id,local);
        // Public names stay public; private ones remain reserved to their original owner.
        if(visibility==='public'&&m?.visibility==='public')return respond({mailbox:dto(m,user),existing:true});
        if(visibility==='private'&&m?.visibility==='private'&&m.owner_id===user.id)return respond({mailbox:dto(m,user),existing:true});
        return fail('Địa chỉ này không khả dụng. Hãy chọn tên khác.',409);
      }
    }
    return fail('Chưa tạo được địa chỉ, thử lại.',503);
  }
  if(method==='GET'&&path==='/api/open'){
    const p=splitAddress(url.searchParams.get('address'));
    if(!p)return fail('Địa chỉ không hợp lệ.');
    const m=await first(db,base+' WHERE m.local_part=? AND d.name=?',p[0],p[1]);
    if(!allowed(m,user))return fail('Không tìm thấy hộp thư có thể truy cập.',404);
    return respond({mailbox:dto(m,user)});
  }
  const match=path.match(/^\/api\/mailboxes\/([a-f0-9-]{36})\/messages(?:\/([a-f0-9-]{36}))?$/);
  if(method==='GET'&&match){
    // Authorization is applied on EVERY list/detail request before reading any message.
    const m=await first(db,base+' WHERE m.id=?',match[1]);
    if(!allowed(m,user))return fail('Không tìm thấy hộp thư có thể truy cập.',404);
    if(match[2]){
      const message=await first(db,'SELECT id,sender,envelope_from AS envelopeFrom,subject,body,received_at AS receivedAt,attachment_count AS attachmentCount,raw_size AS rawSize FROM messages WHERE mailbox_id=? AND id=?',m.id,match[2]);
      return message?respond({message}):fail('Không tìm thấy thư.',404);
    }
    const page=Math.max(0,Math.min(1000,Number.parseInt(url.searchParams.get('page')||'0',10)||0));
    const messages=await all(db,'SELECT id,sender,subject,substr(body,1,140) AS preview,received_at AS receivedAt,attachment_count AS attachmentCount FROM messages WHERE mailbox_id=? ORDER BY received_at DESC,id DESC LIMIT 51 OFFSET ?',m.id,page*50);
    return respond({messages:messages.slice(0,50),hasMore:messages.length>50,page,mailbox:dto(m,user)});
  }
  return fail('Không tìm thấy.',404);
}
export async function fetchHandler(req,env) {
  try{return await handle(req,env)}catch(e){console.error('Request failed',e?.name);return fail('Lỗi hệ thống. Vui lòng thử lại.',500)}
}
// Non-rendered HTML-only fallback: remove scripts/styles/tags; UI always uses textContent.
function htmlText(html=''){
  return String(html).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
    .replace(/<\/?(?:br|p|div|li|tr|h[1-6])\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,' ')
    .replace(/&nbsp;/gi,' ').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;/gi,'"').replace(/&#39;/gi,"'").replace(/&amp;/gi,'&').trim();
}
export async function receiveEmail(message,env,parse){
  const p=splitAddress(message.to);
  if(!p){message.setReject('Recipient unavailable');return}
  // Ignore unknown or disabled aliases; never create public boxes from inbound email.
  const m=await first(env.DB,'SELECT m.id FROM mailboxes m JOIN domains d ON d.id=m.domain_id WHERE m.local_part=? AND d.name=? AND d.enabled=1',p[0],p[1]);
  if(!m){message.setReject('Recipient unavailable');return}
  if(message.rawSize>MAX_RAW){message.setReject('Message too large');return}
  const data=await parse(message.raw);
  const sender=String(data.from?.address||message.from||'(unknown)');
  const name=String(data.from?.name||'').trim();
  const text=String(data.text||htmlText(data.html)||'').slice(0,MAX_BODY);
  await run(env.DB,'INSERT INTO messages(id,mailbox_id,sender,envelope_from,subject,body,received_at,attachment_count,raw_size) VALUES (?,?,?,?,?,?,?,?,?)',uid(),m.id,(name?name+' <'+sender+'>':sender).slice(0,500),String(message.from||'').slice(0,320),String(data.subject||'(Không có tiêu đề)').slice(0,1000),text,now(),Array.isArray(data.attachments)?data.attachments.length:0,message.rawSize||0);
}
export async function cleanup(env){
  await run(env.DB,'DELETE FROM sessions WHERE expires_at<=?',now());
  await run(env.DB,'DELETE FROM rate_limits WHERE expires_at<=?',now());
}
