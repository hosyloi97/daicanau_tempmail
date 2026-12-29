// Presentation and preference helpers, independent of the backend API.
export const chooseDomain=(domains,preferred='',signedIn=false)=>{
 const eligible=(domains||[]).filter(d=>d?.name&&d.enabled!==0&&d.enabled!==false&&(!['private','members'].includes(d.kind)||signedIn));
 return eligible.find(d=>d.name===preferred)?.name||eligible.find(d=>d.kind==='official')?.name||eligible[0]?.name||'';
};
export const validLocal=value=>typeof value==='string'&&/^[a-z0-9](?:[a-z0-9._-]{0,46}[a-z0-9])?$/.test(value)&&!value.includes('..');
export function parseSender(value){
 const full=String(value||'').trim(),match=full.match(/^(.*?)\s*<([^<>]+)>$/);
 return {name:match?(match[1].trim().replace(/^"|"$/g,'')||match[2]):full||'—',address:match?match[2]:full};
}
export function recentMailboxes(publicHistory=[],privateHistory=[],active='',limit=5){
 const seen=new Set();
 const list=x=>Array.isArray(x)?x:[];
 const validAddress=x=>{if(typeof x!=='string')return false;const [local,domain,...rest]=x.split('@');return !rest.length&&validLocal(local)&&typeof domain==='string'&&domain.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)};
 return [...list(publicHistory).filter(x=>x?.visibility==='public'),...list(privateHistory).filter(x=>x?.visibility==='private')].filter(x=>x&&validAddress(x.address)).sort((a,b)=>(b.time||0)-(a.time||0)).filter(x=>{
  if(x.address===active||seen.has(x.address))return false;seen.add(x.address);return true;
 }).slice(0,limit);
}
export const imagePreference=value=>value!=='off';
export const unreadMessage=(message,signedIn,localRead)=>!(signedIn?message.read:localRead);
