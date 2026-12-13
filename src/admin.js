import {allProfiles} from '../public/theme-profiles.js';
import {DAY,HOUR,uid,now,first,all,run,respond,fail,normalize,domainValid,clip,isAdmin,record,limit,digest} from './helpers.js';
import {config,saveConfig,pages} from './config.js';
import {CONTENT} from './defaults.js';
import {approveDomain,refreshHealth} from './domains.js';
export async function adminRoutes(req,env,user,path,method,b){
 if(!isAdmin(user))return fail('Cần quyền Admin.',403,'adminRequired');
 const db=env.DB;
 if(method==='GET'&&path==='/api/admin/overview'){
  const n=await first(db,"SELECT (SELECT count(*) FROM users) AS users,(SELECT count(*) FROM mailboxes) AS boxes,(SELECT count(*) FROM messages) AS messages,(SELECT count(*) FROM domains WHERE enabled=1) AS domains,(SELECT count(*) FROM tickets WHERE status<>'resolved') AS tickets,(SELECT count(*) FROM domain_requests WHERE status='pending') AS pending,(SELECT coalesce(sum(raw_size),0) FROM messages) AS rawBytes");
  return respond({stats:n,traffic:await all(db,'SELECT day,received FROM daily_traffic ORDER BY day DESC LIMIT 30'),domains:await all(db,'SELECT name,kind,enabled,health,last_received,checked_at FROM domains ORDER BY name'),recent:await all(db,'SELECT a.action,a.target,a.created_at,u.username FROM audit a LEFT JOIN users u ON u.id=a.actor ORDER BY a.created_at DESC LIMIT 12')})
 }
 if(method==='GET'&&path==='/api/admin/users')return respond({users:await all(db,'SELECT id,username,name,role,disabled,avatar,created_at,(SELECT count(*) FROM mailboxes m WHERE m.owner_id=u.id OR m.creator_id=u.id) AS boxes FROM users u ORDER BY created_at DESC LIMIT 500')});
 if(method==='GET'&&path==='/api/admin/mailboxes')return respond({mailboxes:await all(db,'SELECT m.id,m.local_part||\'@\'||d.name AS address,m.visibility,m.created_at,u.username,(SELECT count(*) FROM messages x WHERE x.mailbox_id=m.id) AS messages FROM mailboxes m JOIN domains d ON d.id=m.domain_id LEFT JOIN users u ON u.id=coalesce(m.owner_id,m.creator_id) ORDER BY m.created_at DESC LIMIT 500')});
 if(method==='GET'&&path==='/api/admin/domains')return respond({domains:await all(db,'SELECT d.*,u.username FROM domains d LEFT JOIN users u ON u.id=d.owner_id ORDER BY d.name'),requests:await all(db,'SELECT r.id,r.domain,r.kind,r.status,r.verified_at,r.test_at,r.probe,r.reason,r.created_at,u.username FROM domain_requests r JOIN users u ON u.id=r.user_id ORDER BY r.created_at DESC LIMIT 300')});
 if(method==='GET'&&path==='/api/admin/tickets')return respond({tickets:await all(db,'SELECT t.*,u.username FROM tickets t LEFT JOIN users u ON u.id=t.user_id ORDER BY t.updated_at DESC LIMIT 500')});
 if(method==='GET'&&path==='/api/admin/audit')return respond({logs:await all(db,'SELECT a.action,a.target,a.created_at,u.username FROM audit a LEFT JOIN users u ON u.id=a.actor ORDER BY a.created_at DESC LIMIT 500')});
 if(method==='GET'&&path==='/api/admin/keys')return respond({keys:await all(db,'SELECT k.id,k.name,k.scopes,k.created_at,k.expires_at,k.last_used,u.username FROM api_keys k JOIN users u ON u.id=k.user_id ORDER BY k.created_at DESC LIMIT 500')});
 if(method==='GET'&&path==='/api/admin/pages')return respond({pages:await pages(db)});
 if(method==='GET'&&path==='/api/admin/settings')return respond({config:await config(db),history:await all(db,'SELECT id,created_at,value FROM theme_history ORDER BY created_at DESC LIMIT 20')});
 if(method==='POST'&&path==='/api/admin/settings'){const c=await saveConfig(db,b);await record(db,user,'settings.update','site');return respond({config:c})}
 if(method==='POST'&&path==='/api/admin/theme-restore'){const row=await first(db,'SELECT value FROM theme_history WHERE id=?',b.id);if(!row)return fail('Không tìm thấy phiên bản.',404,'notFound');const previous=JSON.parse(row.value);const c=await saveConfig(db,{...previous,themeProfiles:allProfiles(previous)});await record(db,user,'theme.restore',b.id);return respond({config:c})}
 if(method==='POST'&&path==='/api/admin/domains'){
  const name=normalize(b.name);if(!domainValid(name))return fail('Tên miền không hợp lệ.',400,'invalid');
  // Native routing needs separate Cloudflare setup; default to disabled awaiting confirmation.
  if(!await first(db,"INSERT INTO domains(name,enabled,kind,ingress) VALUES(?,0,'official','native') ON CONFLICT(name) DO NOTHING RETURNING id",name))return fail('Domain đã tồn tại.',409,'conflict');
  await record(db,user,'domain.add',name);return respond({ok:true},201)
 }
 const dm=path.match(/^\/api\/admin\/domains\/([0-9]+)\/(toggle|health)$/);
 if(method==='POST'&&dm){const d=await first(db,'SELECT * FROM domains WHERE id=?',Number(dm[1]));if(!d)return fail('Không tìm thấy domain.',404,'notFound');
  if(dm[2]==='health'){if(!await limit(req,env,'admin-dns',60,HOUR,user))return fail('Thử lại sau.',429,'rate');return respond(await refreshHealth(db,d.name))}
  if(typeof b.enabled!=='boolean')return fail('Dữ liệu không hợp lệ.',400,'invalid');
  await run(db,'UPDATE domains SET enabled=? WHERE id=?',b.enabled?1:0,d.id);await record(db,user,b.enabled?'domain.enable':'domain.disable',d.name);return respond({ok:true});
 }
 const dr=path.match(/^\/api\/admin\/domain-requests\/([a-f0-9-]{36})$/);
 if(method==='POST'&&dr&&typeof b.approve==='boolean')return approveDomain(db,user,dr[1],b.approve,b.reason);
 const ur=path.match(/^\/api\/admin\/users\/([a-f0-9-]{36})$/);
 if(method==='POST'&&ur){
  if(ur[1]===user.id)return fail('Không thể thay đổi quyền hoặc khóa chính mình.',409,'self');
  const u=await first(db,'SELECT id,username,role,disabled FROM users WHERE id=?',ur[1]);if(!u)return fail('Không tìm thấy tài khoản.',404,'notFound');
  const role=['member','admin'].includes(b.role)?b.role:u.role,disabled=typeof b.disabled==='boolean'?(b.disabled?1:0):u.disabled;
  await run(db,'UPDATE users SET role=?,disabled=? WHERE id=?',role,disabled,u.id);
  if(disabled){await run(db,'DELETE FROM sessions WHERE user_id=?',u.id);await run(db,'DELETE FROM api_keys WHERE user_id=?',u.id)}
  await record(db,user,'user.update',u.username||u.id);return respond({ok:true})
 }
 const mb=path.match(/^\/api\/admin\/mailboxes\/([a-f0-9-]{36})$/);
 if(method==='DELETE'&&mb){await run(db,'DELETE FROM mailboxes WHERE id=?',mb[1]);await record(db,user,'mailbox.release',mb[1]);return respond({ok:true})}
 const tr=path.match(/^\/api\/admin\/tickets\/([a-f0-9-]{36})$/);
 if(method==='POST'&&tr){if(!['open','reviewing','resolved'].includes(b.status))return fail('Trạng thái không hợp lệ.',400,'invalid');await run(db,'UPDATE tickets SET status=?,admin_note=?,updated_at=? WHERE id=?',b.status,clip(b.note,2000),now(),tr[1]);await record(db,user,'ticket.update',tr[1]);return respond({ok:true})}
 const kr=path.match(/^\/api\/admin\/keys\/([a-f0-9-]{36})$/);
 if(method==='DELETE'&&kr){await run(db,'DELETE FROM api_keys WHERE id=?',kr[1]);await record(db,user,'api.revoke',kr[1]);return respond({ok:true})}
 const pg=path.match(/^\/api\/admin\/pages\/([a-z-]+)$/);
 if(method==='POST'&&pg&&CONTENT[pg[1]]){const f=['title_vi','title_en','body_vi','body_en'].map((k,i)=>clip(b[k],i<2?120:10000).trim());if(f.some(x=>!x))return fail('Nhập nội dung cả hai ngôn ngữ.',400,'invalid');await run(db,'INSERT INTO pages VALUES(?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET title_vi=excluded.title_vi,title_en=excluded.title_en,body_vi=excluded.body_vi,body_en=excluded.body_en,updated_at=excluded.updated_at',pg[1],...f,now());await record(db,user,'page.update',pg[1]);return respond({ok:true})}
 if(method==='GET'&&path==='/api/admin/security')return respond({blocks:await all(db,'SELECT ip_hash,reason,created_at FROM blocked_ips ORDER BY created_at DESC LIMIT 200'),limits:{create:'40/hour',login:'20/hour/IP; 10/15 min/account',register:'5/hour/IP',api:'300/hour/key',domain:'5/day/account'}});
 if(method==='POST'&&path==='/api/admin/security/block'){
  const ip=clip(b.ip,100).trim();if(!/^[0-9a-f:.]+$/i.test(ip)||ip===req.headers.get('CF-Connecting-IP'))return fail('IP không hợp lệ hoặc là IP hiện tại.',400,'invalid');
  const h=await digest(env.RATE_SECRET+'|block|'+ip);await run(db,'INSERT INTO blocked_ips VALUES(?,?,?) ON CONFLICT(ip_hash) DO UPDATE SET reason=excluded.reason',h,clip(b.reason,200),now());await record(db,user,'security.block',h.slice(0,12));return respond({ok:true})
 }
 const bl=path.match(/^\/api\/admin\/security\/block\/([a-f0-9]{64})$/);
 if(method==='DELETE'&&bl){await run(db,'DELETE FROM blocked_ips WHERE ip_hash=?',bl[1]);await record(db,user,'security.unblock',bl[1].slice(0,12));return respond({ok:true})}
 return fail('Không tìm thấy.',404,'notFound');
}
