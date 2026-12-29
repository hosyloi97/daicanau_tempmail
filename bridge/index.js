// Deploy in the contributor's own Cloudflare account, not in the main account.
// Secret BRIDGE_SECRET is shown once when creating a domain request.
import PostalMime from 'postal-mime';
import {contentParts} from './email-content.js';
const enc=new TextEncoder(),hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');

export default {
 async fetch(){return new Response('Not found',{status:404})},
 async email(message,env){
  const to=String(message.to).toLowerCase(),domain=String(env.DOMAIN).toLowerCase();
  if(!to.endsWith('@'+domain)){message.setReject('Recipient unavailable');return}
  if(message.rawSize>2*1024*1024){message.setReject('Message too large');return}
  if(!/^[a-f0-9]{64}$/.test(env.BRIDGE_SECRET||''))throw Error('Bridge secret missing');
  const parsed=await PostalMime.parse(message.raw);
  const {text,html}=contentParts(parsed);
  const payload={to,from:String(message.from).slice(0,320),sender:String(parsed.from?.address||message.from).slice(0,320),senderName:String(parsed.from?.name||'').slice(0,150),subject:String(parsed.subject||'').slice(0,1000),text,html,attachmentCount:parsed.attachments?.length||0,rawSize:message.rawSize};
  let raw=JSON.stringify(payload);
  // JSON escaping can inflate the payload. Retain the text if HTML exceeds the ingress limit.
  if(enc.encode(raw).length>1024*1024){delete payload.html;raw=JSON.stringify(payload)}
  const derived=hex(await crypto.subtle.digest('SHA-256',enc.encode(env.BRIDGE_SECRET))),key=await crypto.subtle.importKey('raw',enc.encode(derived),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const stamp=String(Date.now()),nonce=crypto.randomUUID(),signature=hex(await crypto.subtle.sign('HMAC',key,enc.encode(domain+'\n'+stamp+'\n'+nonce+'\n'+raw)));
  const r=await fetch(new URL('/api/ingress',env.SERVICE_ORIGIN),{method:'POST',headers:{'content-type':'application/json','x-dcm-domain':domain,'x-dcm-time':stamp,'x-dcm-nonce':nonce,'x-dcm-signature':signature},body:raw});
  if(r.ok)return;
  if([400,403,404,413].includes(r.status)){message.setReject('Recipient unavailable or domain pending');return}
  throw Error('Bridge delivery temporarily failed: '+r.status);
 }
};
