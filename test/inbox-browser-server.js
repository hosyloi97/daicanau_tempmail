// Isolated in-memory fixture. No D1, real accounts, outbound mail or user data.
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {DEFAULT_CONFIG} from '../src/defaults.js';
const publicDir=fileURLToPath(new URL('../public/',import.meta.url));
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' https:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; worker-src 'self'";
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.zip':'application/zip'};
export function createInboxFixtureServer({member=false}={}){
 let serial=0;const boxes=new Map(),messages=new Map();
 const domains=[{name:'example.test',kind:'official',enabled:1},{name:'other.test',kind:'community',enabled:1},...(member?[{name:'private.test',kind:'private',enabled:1}]:[])];
 const user=member?{id:'demo-user',username:'demo-user',role:'member',avatar:0}:null;
 const add=(local,domain,visibility)=>{
  const id=String(++serial),address=local+'@'+domain,b={id,address,visibility,owned:member,canDelete:member,createdAt:Date.now(),favorite:false};
  boxes.set(id,b);messages.set(id,[
   {id:id+'-1',sender:'Example Service <mail@example.test>',subject:'Confirm your example account',body:'Sign in to your example account. Verification code: 582194',html:'<html><body><table width="540" align="center" style="max-width:100%;margin:20px auto"><tr><td style="text-align:center;padding:24px;background:#fff"><h2>Example account confirmation</h2><p>Use verification code 582194.</p><a href="https://example.invalid/confirm" style="display:inline-block;padding:12px 21px;background:#242424;color:#fff;border-radius:8px;text-decoration:none">Confirm account</a></td></tr></table></body></html>',receivedAt:Date.now(),attachmentCount:0,codes:['582194'],read:0,preview:'Sign in to your example account. Verification code: 582194'},
   {id:id+'-2',sender:'Example Updates <news@example.test>',subject:'Plain text message',body:'This is a synthetic plain text message.',html:'',receivedAt:Date.now()-180000,attachmentCount:0,codes:[],read:0,preview:'This is a synthetic plain text message.'}
  ]);return b;
 };
 return createServer(async(req,res)=>{
  const send=(value,status=200)=>res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify(value));
  try{
   const url=new URL(req.url,'http://127.0.0.1'),path=decodeURIComponent(url.pathname),method=req.method;
   if(path==='/api/me')return send({user});
   if(path==='/api/settings')return send({config:{...DEFAULT_CONFIG,theme:'tet',animation:'off'}});
   if(path==='/api/domains')return send({domains});
   if(path==='/api/mine')return send({mailboxes:[...boxes.values()]});
   if(path==='/api/open'){const b=[...boxes.values()].find(x=>x.address===url.searchParams.get('address'));return b?send({mailbox:b}):send({code:'notFound'},404)}
   if(path==='/api/mailboxes'&&method==='POST'){
    let raw='';for await(const part of req)raw+=part;const f=JSON.parse(raw||'{}');
    if(!domains.some(x=>x.name===f.domain))return send({code:'invalidDomain'},400);
    if(f.visibility==='private'&&!member)return send({code:'loginRequired'},401);
    return send({mailbox:add(f.local||'mail-demo-'+(serial+1),f.domain,f.visibility)},201);
   }
   const route=path.match(/^\/api\/mailboxes\/([^/]+)\/messages(?:\/([^/]+))?(?:\/(read))?$/);
   if(route){const [,id,mid,action]=route,b=boxes.get(id),rows=messages.get(id);if(!b)return send({code:'notFound'},404);
    if(method==='POST'&&action==='read'){const m=rows.find(x=>x.id===mid);if(m)m.read=1;return send({ok:true})}
    if(method==='GET'&&mid){const m=rows.find(x=>x.id===mid);return m?send({message:m}):send({code:'notFound'},404)}
    if(method==='GET'){const q=(url.searchParams.get('q')||'').toLowerCase(),unread=url.searchParams.get('unread')==='1'&&member;return send({messages:rows.filter(x=>(!unread||!x.read)&&(!q||(x.sender+' '+x.subject+' '+x.body).toLowerCase().includes(q))).map(({body,html,...m})=>m),mailbox:b,hasMore:false,page:0})}
   }
   if(path.startsWith('/api/'))return send({code:'notFound'},404);
   let candidate=resolve(publicDir,'.'+path);
   if(!candidate.startsWith(resolve(publicDir)+sep)&&candidate!==resolve(publicDir))return res.writeHead(403).end();
   if(path==='/'||!extname(path)||path.includes('@'))candidate=resolve(publicDir,'index.html');
   const info=await stat(candidate);if(!info.isFile())return res.writeHead(404).end();
   res.writeHead(200,{'content-type':mime[extname(candidate)]||'application/octet-stream','content-security-policy':csp,'cache-control':'no-store','referrer-policy':'no-referrer'}).end(await readFile(candidate));
  }catch{res.writeHead(404).end()}
 });
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 createInboxFixtureServer({member:process.argv.includes('--member')}).listen(8174,'127.0.0.1',()=>console.log('Synthetic inbox preview: http://127.0.0.1:8174'));
}
