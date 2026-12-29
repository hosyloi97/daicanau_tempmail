import {DAY,HOUR,MAX_RAW,token,digest,hmac,uid,now,first,all,run,respond,fail,normalize,domainValid,splitAddress,clip,equal,body,limit,record} from './helpers.js';
import {contentParts} from './email-content.js';
export async function dns(name,type){
 const u=new URL('https://cloudflare-dns.com/dns-query');u.search=new URLSearchParams({name,type}).toString();
 const r=await fetch(u,{headers:{accept:'application/dns-json'},signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('dns unavailable');const j=await r.json();
 return Array.isArray(j.Answer)?j.Answer.filter(x=>x.type===(type==='TXT'?16:15)).map(x=>String(x.data)):[];
}
export const domainAccess=(d,user)=>!!d&&(d.kind==='private'?user?.id===d.domain_owner:d.kind==='members'?!!user:true);
export async function directory(db,user,enabledOnly=false){
 return all(db,"SELECT name,kind,enabled,health,checked_at,last_received,ingress FROM domains WHERE (kind<>'private' OR owner_id=?)"+(enabledOnly?' AND enabled=1 AND (kind<>\'members\' OR ? IS NOT NULL)':'')+' ORDER BY CASE kind WHEN \'official\' THEN 0 ELSE 1 END,name',user?.id||null,...(enabledOnly?[user?.id||null]:[]));
}
async function verifyRequest(db,r){
 const [txt,mx]=await Promise.all([dns('_daicanau.'+r.domain,'TXT'),dns(r.domain,'MX')]);
 const verified=txt.some(x=>x.replace(/"/g,'').trim()==='daicanau='+r.dns_token);
 const at=verified?now():null;await run(db,'UPDATE domain_requests SET verified_at=? WHERE id=?',at,r.id);
 return {verified,mx,checkedAt:now()};
}
export async function domainRoutes(req,env,user,path,method,b,cfg){
 const db=env.DB;
 if(method==='GET'&&path==='/api/directory')return respond({domains:await directory(db,user)});
 if(!user||user.api)return fail('Cần đăng nhập.',401,'loginRequired');
 if(method==='GET'&&path==='/api/domain-requests')return respond({requests:await all(db,'SELECT id,domain,kind,dns_token,probe,verified_at,test_at,status,reason,created_at FROM domain_requests WHERE user_id=? ORDER BY created_at DESC',user.id)});
 if(method==='POST'&&path==='/api/domain-requests'){
  if(!cfg.communityEnabled)return fail('Tính năng đóng góp domain đang tắt.',403,'disabled');
  if(!await limit(req,env,'domain-request',5,DAY,user))return fail('Thử lại sau.',429,'rate');
  const domain=normalize(b.domain),kind=b.kind;if(!domainValid(domain)||!['community','private','members'].includes(kind))return fail('Tên miền hoặc loại domain không hợp lệ.',400,'invalid');
  if(await first(db,'SELECT id FROM domains WHERE name=?',domain))return fail('Domain đã có trong hệ thống.',409,'conflict');
  const id=uid(),dnsToken=token(),secret=token(),probe='dcm-verify-'+token().slice(0,20);
  const row=await first(db,"INSERT INTO domain_requests(id,domain,user_id,kind,dns_token,probe,bridge_hash,created_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(domain) DO NOTHING RETURNING id",id,domain,user.id,kind,dnsToken,probe,await digest(secret),now());
  if(!row)return fail('Domain đã có yêu cầu.',409,'conflict');
  return respond({id,domain,txtName:'_daicanau.'+domain,txtValue:'daicanau='+dnsToken,probeAddress:probe+'@'+domain,bridgeSecret:secret},201);
 }
 const m=path.match(/^\/api\/domain-requests\/([a-f0-9-]{36})\/(verify|rotate)$/);
 if(method==='POST'&&m){
  const r=await first(db,'SELECT * FROM domain_requests WHERE id=? AND user_id=?',m[1],user.id);if(!r)return fail('Không tìm thấy yêu cầu.',404,'notFound');
  if(m[2]==='verify'){if(!await limit(req,env,'dns',30,HOUR,user))return fail('Thử lại sau.',429,'rate');try{return respond(await verifyRequest(db,r))}catch{return fail('DNS không phản hồi, thử lại.',503,'dns')}}
  if(r.status==='rejected')return fail('Yêu cầu đã bị từ chối.',409,'conflict');
  const secret=token();await run(db,'UPDATE domain_requests SET bridge_hash=?,test_at=NULL WHERE id=?',await digest(secret),r.id);return respond({bridgeSecret:secret});
 }
 return null;
}
export async function refreshHealth(db,name){
 const d=await first(db,'SELECT * FROM domains WHERE name=?',name);if(!d)return null;
 let health='unknown',mx=[];try{mx=await dns(name,'MX');health=mx.length?(d.ingress==='native'?(mx.some(x=>/\.mx\.cloudflare\.net\.?$/i.test(x.trim())||/\broute[123]\.mx\.cloudflare\.net\.?$/i.test(x.trim()))?'mx-ok':'mx-other'):'mx-ok'):'no-mx'}catch{health='unknown'}
 if(d.ingress==='bridge'&&health==='mx-ok'){try{const r=await first(db,'SELECT dns_token FROM domain_requests WHERE domain=? AND status=\'approved\'',name);const txt=await dns('_daicanau.'+name,'TXT');if(!r||!txt.some(x=>x.replace(/"/g,'').trim()==='daicanau='+r.dns_token))health='txt-missing'}catch{health='unknown'}}
 await run(db,'UPDATE domains SET health=?,checked_at=? WHERE id=?',health,now(),d.id);return {health,mx};
}
export async function approveDomain(db,admin,id,approve,reason=''){
 const r=await first(db,'SELECT * FROM domain_requests WHERE id=?',id);if(!r||r.status!=='pending')return fail('Yêu cầu không còn chờ duyệt.',409,'conflict');
 if(!approve){await run(db,"UPDATE domain_requests SET status='rejected',reason=? WHERE id=? AND status='pending'",clip(reason,400),id);await record(db,admin,'domain.reject',r.domain);return respond({ok:true})}
 if(!r.verified_at||!r.test_at)return fail('Cần xác minh DNS và nhận thư thử trước.',409,'domainNotReady');
 let check;try{check=await verifyRequest(db,r)}catch{return fail('Không thể kiểm tra DNS.',503,'dns')}
 if(!check.verified||!check.mx.length)return fail('DNS TXT hoặc MX chưa hợp lệ.',409,'domainNotReady');
 // D1 batch is atomic: do not expose a domain if the approval update fails.
 const results=await db.batch([
 db.prepare("INSERT INTO domains(name,enabled,kind,owner_id,ingress,health,checked_at) SELECT domain,1,kind,user_id,'bridge','mx-ok',? FROM domain_requests WHERE id=? AND status='pending' AND verified_at IS NOT NULL AND test_at IS NOT NULL").bind(now(),id),
 db.prepare("UPDATE domain_requests SET status='approved',reason=NULL WHERE id=? AND status='pending'").bind(id)
 ]);
 if(results[0]?.meta?.changes===0)return fail('Yêu cầu không còn hợp lệ.',409,'conflict');
 await record(db,admin,'domain.approve',r.domain);return respond({ok:true});
}
export async function storeEmail(db,mailbox,domain,data,from,rawSize){
 const sender=clip(data.from?.address||from||'(unknown)',320),name=clip(data.from?.name||'',150).trim(),{text,html}=contentParts(data);
 // Atomic mailbox-ID conditional insertion. Old UUIDs are never reused.
 const result=await first(db,'INSERT INTO messages(id,mailbox_id,sender,envelope_from,subject,body,body_html,received_at,attachment_count,raw_size) SELECT ?,m.id,?,?,?,?,?,?,?,? FROM mailboxes m JOIN domains d ON d.id=m.domain_id WHERE m.id=? AND d.enabled=1 RETURNING id',uid(),name?name+' <'+sender+'>':sender,clip(from,320),clip(data.subject||'(Không có tiêu đề)',1000),text,html,now(),Number(data.attachmentCount??data.attachments?.length??0)||0,Number(rawSize)||0,mailbox);
 if(!result)return false;

 return true;
}
export async function receiveNative(message,env,parse){
 const p=splitAddress(message.to);if(!p){message.setReject('Recipient unavailable');return}
 const m=await first(env.DB,"SELECT m.id FROM mailboxes m JOIN domains d ON d.id=m.domain_id WHERE m.local_part=? AND d.name=? AND d.enabled=1 AND d.ingress='native'",p[0],p[1]);
 if(!m){message.setReject('Recipient unavailable');return}
 if(message.rawSize>MAX_RAW){message.setReject('Message too large');return}
 const data=await parse(message.raw);if(!await storeEmail(env.DB,m.id,p[1],data,message.from,message.rawSize))message.setReject('Recipient unavailable');
}
export async function ingress(req,env){
 const db=env.DB,domain=normalize(req.headers.get('x-dcm-domain')),stamp=req.headers.get('x-dcm-time')||'',nonce=req.headers.get('x-dcm-nonce')||'',sig=req.headers.get('x-dcm-signature')||'';
 if(!domainValid(domain)||!/^[0-9]{13}$/.test(stamp)||Math.abs(now()-Number(stamp))>300000||!/^[a-f0-9-]{36}$/.test(nonce)||!/^[a-f0-9]{64}$/.test(sig))return fail('Unauthorized',401);
 const r=await first(db,'SELECT * FROM domain_requests WHERE domain=? AND status IN (\'pending\',\'approved\')',domain);if(!r)return fail('Unauthorized',401);
 // Exact bytes are signed, bounded, and replay-protected.
 const len=Number(req.headers.get('content-length')||0);if(len>1024*1024)return fail('Too large',413);
 const reader=req.body?.getReader();if(!reader)return fail('Bad payload',400);
 let n=0;const chunks=[];for(;;){let x=await reader.read();if(x.done)break;n+=x.value.length;if(n>1024*1024){await reader.cancel();return fail('Too large',413)}chunks.push(x.value)}
 const bytes=new Uint8Array(n);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length}const raw=new TextDecoder().decode(bytes);
 const expected=await hmac(r.bridge_hash,domain+'\n'+stamp+'\n'+nonce+'\n'+raw);if(!equal(expected,sig))return fail('Unauthorized',401);
 if(!await limit(req,env,'ingress',2000,HOUR,{id:r.id}))return fail('Rate limited',429);
 let b;try{b=JSON.parse(raw)}catch{return fail('Invalid message',400)}
 const p=splitAddress(b?.to);if(!p||p[1]!==domain||(typeof b?.text!=='string'||(b.html!==undefined&&typeof b.html!=='string'))||!Number.isFinite(b.rawSize)||b.rawSize>MAX_RAW||b.rawSize<0)return fail('Invalid recipient/message',400);
 if(!await first(db,'INSERT INTO ingress_nonces VALUES(?,?) ON CONFLICT(key) DO NOTHING RETURNING key',r.id+':'+nonce,now()+600000))return fail('Replay',409);
 if(p[0]===r.probe){await run(db,'UPDATE domain_requests SET test_at=? WHERE id=?',now(),r.id);return respond({ok:true,probe:true})}
 if(r.status!=='approved')return fail('Domain pending',403);
 const m=await first(db,"SELECT m.id FROM mailboxes m JOIN domains d ON d.id=m.domain_id WHERE m.local_part=? AND d.name=? AND d.enabled=1 AND d.ingress='bridge'",p[0],domain);if(!m)return fail('Recipient unavailable',404);
 if(!await storeEmail(db,m.id,domain,{from:{address:clip(b.sender,320),name:clip(b.senderName,150)},subject:b.subject,text:b.text,html:b.html,attachmentCount:Math.max(0,Math.min(1000,Number(b.attachmentCount)||0))},b.from,b.rawSize))return fail('Recipient unavailable',404);
 return respond({ok:true});
}
