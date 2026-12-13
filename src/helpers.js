export const te=new TextEncoder(), HOUR=3600000, DAY=86400000, MAX_BODY=120000, MAX_RAW=2*1024*1024;
export const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
export const token=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export const uid=()=>crypto.randomUUID(), now=()=>Date.now();
export const digest=async v=>hex(await crypto.subtle.digest('SHA-256',te.encode(v)));
export const first=(db,sql,...a)=>db.prepare(sql).bind(...a).first();
export const all=async(db,sql,...a)=>(await db.prepare(sql).bind(...a).all()).results;
export const run=(db,sql,...a)=>db.prepare(sql).bind(...a).run();
export const headers={'cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
export const respond=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,'content-type':'application/json; charset=utf-8',...extra}});
export const fail=(error,status=400,code='')=>respond({error,code},status);
export const cookies=req=>Object.fromEntries((req.headers.get('cookie')||'').split(';').map(s=>s.trim().split(/=(.*)/s).slice(0,2)).filter(x=>x[0]&&x[1]));
export const origin=env=>new URL(env.PUBLIC_ORIGIN).origin;
export const cookieName=(env,name)=>(origin(env).startsWith('https:')?'__Host-':'')+name;
export const cookie=(env,name,value,seconds)=>`${cookieName(env,name)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${origin(env).startsWith('https:')?'; Secure':''}`;
export const normalize=s=>typeof s==='string'?s.trim().toLowerCase():'';
export const localValid=s=>typeof s==='string'&&/^[a-z0-9](?:[a-z0-9._-]{0,46}[a-z0-9])?$/.test(s)&&!s.includes('..');
export const domainValid=s=>typeof s==='string'&&s.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(s);
export const splitAddress=a=>{const p=normalize(a).split('@');return p.length===2&&localValid(p[0])&&domainValid(p[1])?p:null};
export const clip=(v,n)=>String(v??'').slice(0,n);
export const equal=(a,b)=>{a=String(a);b=String(b);let d=a.length^b.length;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^(b.charCodeAt(i)||0);return d===0};
export async function hmac(key,value){const k=await crypto.subtle.importKey('raw',te.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,te.encode(value)))}
export async function limit(req,env,name,max,period,user=null){
 if(!env.RATE_SECRET)throw new Error('RATE_SECRET missing');
 const ip=req.headers.get('CF-Connecting-IP')||'local',bucket=Math.floor(now()/period);
 const key=await digest(env.RATE_SECRET+'|'+name+'|'+(user?user.id:ip)+'|'+bucket);
 return !!(await first(env.DB,'INSERT INTO rate_limits(key,count,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 WHERE count<? RETURNING count',key,(bucket+1)*period,max));
}
export async function body(req,max=16000){
 if(!(req.headers.get('content-type')||'').includes('application/json')||Number(req.headers.get('content-length'))>max)throw Error('bad-body');
 const reader=req.body?.getReader();if(!reader)throw Error('bad-body');let n=0;const chunks=[];for(;;){const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();throw Error('bad-body')}chunks.push(value)}
 const bytes=new Uint8Array(n);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length}
 const t=JSON.parse(new TextDecoder().decode(bytes));if(!t||typeof t!=='object'||Array.isArray(t))throw Error('bad-body');return t;
}
export async function record(db,user,action,target){await run(db,'INSERT INTO audit VALUES(?,?,?,?,?)',uid(),user?.id||null,clip(action,60),clip(target,200),now())}
export const isAdmin=u=>u?.role==='admin'&&!u.api;
export const isMember=u=>!!u;
export function htmlText(html=''){return String(html).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ').replace(/<\/?(?:br|p|div|li|tr|h[1-6])\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,' ').replace(/&nbsp;/gi,' ').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;/gi,'"').replace(/&#39;/gi,"'").replace(/&amp;/gi,'&').trim()}
