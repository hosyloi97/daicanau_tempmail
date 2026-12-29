import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {emailFramePolicy} from '../src/email-frame-policy.js';
const origin='http://127.0.0.1:8173';
const files=new Map([
 ['/test/email-viewer-browser.html','../test/email-viewer-browser.html'],['/test/email-viewer-browser.js','../test/email-viewer-browser.js'],
 ['/email-frame.html','../public/email-frame.html'],['/email-viewer.js','../public/email-viewer.js'],
 ['/email-sanitizer.js','../public/email-sanitizer.js'],['/email-frame-runtime.js','../public/email-frame-runtime.js']
]);
createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,origin),file=files.get(url.pathname);if(!file){res.writeHead(404).end();return}
  const headers={'content-type':file.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer'};
  if(url.pathname==='/email-frame.html')headers['content-security-policy']=emailFramePolicy(origin,url.searchParams.get('images')==='1');
  res.writeHead(200,headers).end(await readFile(new URL(file,import.meta.url)));
 }catch{res.writeHead(500).end()}
}).listen(8173,'127.0.0.1',()=>console.log(origin+'/test/email-viewer-browser.html'));
