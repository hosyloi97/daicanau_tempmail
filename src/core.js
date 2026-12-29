import {emailFramePolicy} from './email-frame-policy.js';
import {HOUR,DAY,uid,token,now,first,all,run,respond,fail,origin,normalize,localValid,domainValid,splitAddress,body,limit,clip,digest} from './helpers.js';
import {currentUser,apiUser,passwordAuth,logout,passwordChange,keys} from './auth.js';
import {domainAccess,directory,domainRoutes,ingress,receiveNative,refreshHealth} from './domains.js';
import {config,publicConfig,page} from './config.js';
import {adminRoutes} from './admin.js';
import {displayText,makePreview} from './email-content.js';
import {findCodes} from '../public/otp.js';
const base='SELECT m.id,m.local_part,m.visibility,m.owner_id,m.creator_id,m.created_at,d.name AS domain,d.kind,d.owner_id AS domain_owner,d.enabled FROM mailboxes m JOIN domains d ON d.id=m.domain_id';
const owns=(m,u)=>!!u&&(m?.owner_id===u.id||m?.creator_id===u.id);
const allowed=(m,u)=>!!m&&domainAccess(m,u)&&(u?.api?owns(m,u):(m.visibility==='public'||m.owner_id===u?.id));
const dto=(m,u)=>({id:m.id,address:m.local_part+'@'+m.domain,visibility:m.visibility,owned:owns(m,u),canDelete:owns(m,u),createdAt:m.created_at,favorite:!!m.favorite});
const uuid='[a-f0-9-]{36}';
const uiPaths=new Set(['/','/admin','/domains','/custom-domain','/my-domains','/api-docs','/api-keys','/2fa','/terms','/privacy','/acceptable-use','/abuse','/contact','/status','/faq','/changelog','/about','/favorites','/history','/settings']);
async function assets(req,env,url){
 let p;try{p=decodeURIComponent(url.pathname)}catch{return fail('Bad URL',400)}
 const route=uiPaths.has(p)||splitAddress(p.slice(1));
 const response=await env.ASSETS.fetch(route?new Request(url.origin+'/',req):req);
 const h=new Headers(response.headers);
 h.set('content-security-policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' https:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; worker-src 'self'");
 h.set('x-content-type-options','nosniff');h.set('referrer-policy','no-referrer');h.set('permissions-policy','camera=(), microphone=(), geolocation=()');
 if(p==='/email-frame.html'){
  h.set('content-security-policy',emailFramePolicy(url.origin,url.searchParams.get('images')==='1'));
  h.set('cache-control','no-cache, no-store');
 }else if(route)h.set('cache-control','no-cache, no-store');
 else if(/\.(?:js|css|html)$/i.test(p))h.set('cache-control','no-cache, no-store, must-revalidate');
 return new Response(response.body,{status:response.status,headers:h});
}
async function handle(req,env){
 const url=new URL(req.url),method=req.method,db=env.DB;
 if(url.origin!==origin(env))return fail('Dùng địa chỉ website chính thức.',421,'origin');
 let path=url.pathname;
 if(!path.startsWith('/api/'))return assets(req,env,url);
 if(method==='POST'&&path==='/api/ingress')return ingress(req,env);
 if(!['GET','POST','DELETE'].includes(method))return fail('Không hỗ trợ.',405);
 const external=path.startsWith('/api/v1/');
 if(!external&&method!=='GET'&&req.headers.get('origin')!==url.origin)return fail('Yêu cầu không hợp lệ.',403,'csrf');
 if(env.RATE_SECRET){const ip=req.headers.get('CF-Connecting-IP')||'local';if(await first(db,'SELECT ip_hash FROM blocked_ips WHERE ip_hash=?',await digest(env.RATE_SECRET+'|block|'+ip)))return fail('Truy cập bị giới hạn.',403,'blocked')}
 const cfg=await config(db);
 if(method==='POST'&&path==='/api/auth/login')return passwordAuth(req,env,false);
 if(method==='POST'&&path==='/api/auth/register'){if(cfg.maintenance)return fail('Hệ thống đang bảo trì.',503,'maintenance');return passwordAuth(req,env,true)}
 let user=external?await apiUser(req,env):await currentUser(req,env);
 if(external){
  if(!cfg.apiEnabled)return fail('API disabled',503,'disabled');if(!user)return fail('API key required',401,'loginRequired');if(user.limited)return fail('Rate limited',429,'rate');
  if(!user.scopes.includes(method==='GET'?'read':'write'))return fail('Insufficient scope',403,'scope');
  path=path.replace('/api/v1/','/api/');
  if(!/^\/api\/(domains|mine|mailboxes(?:\/.*)?)$/.test(path))return fail('Not found',404,'notFound');
 }
 if(method==='GET'&&path==='/api/me')return respond({user,loginAvailable:true});
 if(method==='POST'&&path==='/api/logout')return logout(req,env);
 if(method==='GET'&&path==='/api/settings')return respond({config:publicConfig(cfg)});
 if(method==='GET'&&path==='/api/status')return respond({status:cfg.maintenance?'maintenance':'operational',domains:await all(db,"SELECT name,enabled,health,checked_at,last_received FROM domains WHERE kind IN ('community','official') ORDER BY name"),time:now()});
 if(method==='GET'&&path.startsWith('/api/pages/')){const p=await page(db,path.split('/').pop());return p?respond({page:p}):fail('Không tìm thấy.',404,'notFound')}
 if(cfg.maintenance&&user?.role!=='admin'&&method!=='GET'&&!path.startsWith('/api/tickets'))return fail('Hệ thống đang bảo trì.',503,'maintenance');
 let b={};if(method==='POST'){try{b=await body(req, (path.startsWith('/api/admin/pages/')||path==='/api/admin/settings'||path==='/api/mailboxes/bulk-delete')?65536:16000)}catch{return fail('Dữ liệu không hợp lệ.',400,'invalid')}}
 if(path.startsWith('/api/admin/'))return adminRoutes(req,env,user,path,method,b);
 if(path.startsWith('/api/keys'))return (await keys(req,env,user,path,method,b))||fail('Không tìm thấy.',404);
 if(method==='POST'&&path==='/api/auth/change')return passwordChange(req,env,user,b);
 if(path==='/api/directory'||path.startsWith('/api/domain-requests'))return (await domainRoutes(req,env,user,path,method,b,cfg))||fail('Không tìm thấy.',404);
 if(method==='GET'&&path==='/api/domains')return respond({domains:await directory(db,user,true)});
 if(method==='GET'&&path==='/api/mine'){
  if(!user)return fail('Cần đăng nhập.',401,'loginRequired');
  const rows=await all(db,base+' WHERE m.owner_id=? OR m.creator_id=? ORDER BY m.created_at DESC LIMIT 1000',user.id,user.id);
  const fav=new Set((await all(db,'SELECT mailbox_id FROM favorites WHERE user_id=?',user.id)).map(x=>x.mailbox_id));
  return respond({mailboxes:rows.filter(m=>domainAccess(m,user)).map(m=>dto({...m,favorite:fav.has(m.id)},user))});
 }
 if(method==='POST'&&path==='/api/mailboxes'){
  if(!await limit(req,env,'create',40,HOUR,user))return fail('Tạo quá nhiều địa chỉ. Thử lại sau.',429,'rate');
  const domain=normalize(b.domain),visibility=b.visibility==='private'||user?.api?'private':'public';
  if(visibility==='private'&&!user)return fail('Đăng nhập để tạo hộp thư riêng.',401,'loginRequired');
  if(!domainValid(domain))return fail('Tên miền không hợp lệ.',400,'invalidDomain');
  const d=await first(db,'SELECT id,name,kind,owner_id AS domain_owner FROM domains WHERE name=? AND enabled=1',domain);
  if(!domainAccess(d,user))return fail('Tên miền chưa được hỗ trợ.',404,'invalidDomain');
  if(d.kind==='private'&&visibility!=='private')return fail('Domain riêng chỉ cho phép hộp thư riêng.',400,'privateDomain');
  let local=normalize(b.local);const random=!local;
  if(!random&&!localValid(local))return fail('Tên email không hợp lệ.',400,'invalidLocal');
  for(let i=0;i<(random?5:1);i++){
   if(random)local='mail-'+token().slice(0,14);
   const id=uid(),createdAt=now();
   // One statement with unique constraint and active domain guard.
   const created=await first(db,"INSERT INTO mailboxes(id,domain_id,local_part,owner_id,visibility,created_at,creator_id) SELECT ?,d.id,?,?,?,?,? FROM domains d WHERE d.id=? AND d.enabled=1 AND (d.kind IN ('official','community') OR (d.kind='members' AND ? IS NOT NULL) OR (d.kind='private' AND d.owner_id=? AND ?='private')) ON CONFLICT(domain_id,local_part) DO NOTHING RETURNING id",id,local,visibility==='private'?user.id:null,visibility,createdAt,user?.id||null,d.id,user?.id||null,user?.id||null,visibility);
   if(created)return respond({mailbox:{id,address:local+'@'+domain,visibility,owned:!!user,canDelete:!!user,createdAt}},201);
   if(!random){const m=await first(db,base+' WHERE m.domain_id=? AND m.local_part=?',d.id,local);
    if(allowed(m,user)&&((visibility==='public'&&m.visibility==='public')||(visibility==='private'&&m.visibility==='private'&&m.owner_id===user?.id)))return respond({mailbox:dto(m,user),existing:true});
    return fail('Địa chỉ này không khả dụng.',409,'conflict')
   }
  }
  return fail('Chưa tạo được địa chỉ.',503,'unavailable');
 }
 if(method==='GET'&&path==='/api/open'){
  const p=splitAddress(url.searchParams.get('address'));if(!p)return fail('Địa chỉ không hợp lệ.',400,'invalidLocal');
  const m=await first(db,base+' WHERE m.local_part=? AND d.name=?',p[0],p[1]);
  if(!allowed(m,user))return fail('Không tìm thấy hộp thư có thể truy cập.',404,'notFound');
  return respond({mailbox:dto(m,user)})
 }
 if(method==='POST'&&path==='/api/mailboxes/bulk-delete'){
  if(!user)return fail('Cần đăng nhập.',401,'loginRequired');
  if(b.all===true){await run(db,'DELETE FROM mailboxes WHERE owner_id=? OR creator_id=?',user.id,user.id);return respond({ok:true})}
  const ids=Array.isArray(b.ids)?[...new Set(b.ids)].filter(x=>typeof x==='string'&&new RegExp('^'+uuid+'$').test(x)).slice(0,1000):[];
  if(!ids.length)return fail('Chọn địa chỉ cần xóa.',400,'invalid');
  const statements=[];for(let i=0;i<ids.length;i+=95){const chunk=ids.slice(i,i+95);statements.push(db.prepare('DELETE FROM mailboxes WHERE (owner_id=? OR creator_id=?) AND id IN ('+chunk.map(()=>'?').join(',')+')').bind(user.id,user.id,...chunk))}await db.batch(statements);
  return respond({ok:true})
 }
 const boxMatch=path.match(new RegExp('^/api/mailboxes/('+uuid+')(?:/(favorite|messages)(?:/('+uuid+'))?(?:/(read))?)?$'));
 if(boxMatch){
  const [,id,sub,mid,action]=boxMatch,m=await first(db,base+' WHERE m.id=?',id);
  if(!allowed(m,user))return fail('Không tìm thấy hộp thư có thể truy cập.',404,'notFound');
  if(sub==='favorite'&&method==='POST'&&user&&!user.api){if(!owns(m,user))return fail('Chỉ ghim hộp thư thuộc tài khoản.',403,'forbidden');if(b.favorite){await run(db,'INSERT INTO favorites VALUES(?,?) ON CONFLICT DO NOTHING',user.id,id)}else await run(db,'DELETE FROM favorites WHERE user_id=? AND mailbox_id=?',user.id,id);return respond({ok:true})}
  if(!sub&&method==='DELETE'){if(!owns(m,user))return fail('Không có quyền xóa.',403,'forbidden');await run(db,'DELETE FROM mailboxes WHERE id=? AND (owner_id=? OR creator_id=?)',id,user.id,user.id);return respond({ok:true})}
  if(sub==='messages'){
   if(method==='DELETE'){if(!owns(m,user))return fail('Không có quyền xóa.',403,'forbidden');await run(db,'DELETE FROM messages WHERE mailbox_id=?'+(mid?' AND id=?':''),id,...(mid?[mid]:[]));return respond({ok:true})}
   if(method==='POST'&&mid&&action==='read'&&user&&!user.api){await run(db,'INSERT INTO message_reads(user_id,message_id) SELECT ?,id FROM messages WHERE id=? AND mailbox_id=? ON CONFLICT DO NOTHING',user.id,mid,id);return respond({ok:true})}
   if(method==='GET'&&mid){const x=await first(db,'SELECT id,sender,envelope_from AS envelopeFrom,subject,body,body_html AS html,received_at AS receivedAt,attachment_count AS attachmentCount,raw_size AS rawSize FROM messages WHERE mailbox_id=? AND id=?',id,mid);return x?respond({message:{...x,body:displayText(x.body,!x.html),codes:findCodes(x.subject,displayText(x.body,!x.html))}}):fail('Không tìm thấy thư.',404,'notFound')}
   if(method==='GET'&&!mid){
    const p=Math.max(0,Math.min(1000,parseInt(url.searchParams.get('page')||'0',10)||0)),q=clip(url.searchParams.get('q'),150).toLowerCase(),unread=url.searchParams.get('unread')==='1'&&!!user;
    const rows=await all(db,"SELECT x.id,x.sender,x.subject,substr(x.body,1,8000) AS sample,(x.body_html='') AS legacy,x.received_at AS receivedAt,x.attachment_count AS attachmentCount,EXISTS(SELECT 1 FROM message_reads r WHERE r.user_id=? AND r.message_id=x.id) AS read FROM messages x WHERE x.mailbox_id=? AND (?='' OR instr(lower(x.subject||' '||x.sender||' '||x.body),?)>0) "+(unread?'AND NOT EXISTS(SELECT 1 FROM message_reads r WHERE r.user_id=? AND r.message_id=x.id) ':'')+'ORDER BY x.received_at DESC,x.id DESC LIMIT 51 OFFSET ?',user?.id||'',id,q,q,...(unread?[user.id]:[]),p*50);
    return respond({messages:rows.slice(0,50).map(({sample,legacy,...x})=>{const text=displayText(sample,!!legacy);return {...x,preview:makePreview(text),codes:findCodes(x.subject,text)}}),hasMore:rows.length>50,page:p,mailbox:dto(m,user)})
   }
  }
 }
 if(path==='/api/tickets'&&method==='POST'){
  if(!await limit(req,env,'ticket',5,HOUR,user))return fail('Thử lại sau.',429,'rate');
  const kind=b.kind==='abuse'?'abuse':'support',description=clip(b.description,4000).trim();if(description.length<10)return fail('Mô tả ít nhất 10 ký tự.',400,'invalid');
  const id=uid();await run(db,'INSERT INTO tickets(id,user_id,kind,category,related,description,contact,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',id,user?.id||null,kind,clip(b.category,80),clip(b.related,253),description,clip(b.contact,320),now(),now());return respond({id},201)
 }
 if(path==='/api/tickets'&&method==='GET'&&user)return respond({tickets:await all(db,'SELECT id,kind,category,related,description,status,created_at,updated_at FROM tickets WHERE user_id=? ORDER BY updated_at DESC LIMIT 100',user.id)});
 return fail('Không tìm thấy.',404,'notFound');
}
export async function fetchHandler(req,env){try{return await handle(req,env)}catch(e){console.error('Request failed',e?.name);return fail('Lỗi hệ thống. Vui lòng thử lại.',500,'server')}}
export const receiveEmail=receiveNative;
export async function cleanup(env){
 const db=env.DB;await run(db,'DELETE FROM sessions WHERE expires_at<=?',now());await run(db,'DELETE FROM rate_limits WHERE expires_at<=?',now());await run(db,'DELETE FROM ingress_nonces WHERE expires_at<=?',now());await run(db,'DELETE FROM api_keys WHERE expires_at IS NOT NULL AND expires_at<=?',now());
 // Domain checks are bounded; DNS status is not a claim of end-to-end delivery.
 for(const d of await all(db,'SELECT name FROM domains WHERE enabled=1 ORDER BY coalesce(checked_at,0) LIMIT 10'))await refreshHealth(db,d.name);
}
