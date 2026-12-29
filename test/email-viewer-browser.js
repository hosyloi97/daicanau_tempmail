import {buildEmailDocument,makeEmailFrame} from '../public/email-viewer.js';
const output=document.querySelector('#results');
try{
 const email='<!doctype html><html><head><title>Excluded title</title><style>body{background-color:#fdf7ee}.button{background-color:#191919;color:white;padding:12px;border-radius:8px} @media(max-width:500px){.button{display:block}} .evil{background-image:url(https://example.invalid/pixel)}</style><meta http-equiv="refresh" content="0;url=https://example.invalid"></head><body><table width="500"><tr><td><h2>Account sign-in</h2><a class="button" href="https://example.test/sign-in?token=fake&amp;next=account" onclick="window.evil=true">Sign in</a><p>Use the link to sign in.</p><img src="https://example.invalid/pixel" onerror="alert(1)" alt="Logo"><script>window.evil=true</script><svg onload="alert(1)"><a href="javascript:alert(1)">SVG</a></svg><form action="https://example.invalid"><input name="password"></form><a href="javascript:alert(1)">Bad URL</a><iframe src="https://example.invalid"></iframe><style>@import "https://example.invalid/track";</style><img src="data:image/svg+xml;base64,AAAA" alt="Blocked SVG"></td></tr></table></body></html>';
 const doc=buildEmailDocument(email);
 const assert=(condition,message)=>{if(!condition)throw Error(message)};
 assert(doc.includes('Account sign-in'),'visible copy missing');
 assert(doc.includes('https://example.test/sign-in?token=fake&amp;next=account'),'valid URL lost');
 assert(doc.includes('background-color:rgb(25, 25, 25)')||doc.includes('background-color:#191919'),'CSS lost');
 assert(doc.includes('target="_blank"'),'link target absent');
 assert(doc.includes('rel="noopener noreferrer"'),'link safety missing');
 assert(!doc.includes('example.invalid'),'external resource survived');
 assert(!doc.includes('onclick=')&&!doc.includes('onerror=')&&!doc.includes('javascript:')&&!doc.includes('<script>')&&!doc.includes('<form')&&!doc.includes('<svg'),'unsafe markup survived');
 assert(doc.includes('Logo'),'remote image alt missing');
 const frame=makeEmailFrame(doc,'Sanitized email');
 assert(frame.sandbox.contains('allow-popups')&&!frame.sandbox.contains('allow-scripts')&&!frame.sandbox.contains('allow-same-origin'),'sandbox incorrect');
 frame.style.width='100%';frame.style.height='500px';
 frame.onload=()=>{try{let isolated=false;try{isolated=frame.contentDocument===null}catch{isolated=true}assert(isolated,'frame origin is not isolated');output.textContent='PASS: sanitized markup, link, styling, image blocking, sandbox, isolated frame load.';}catch(e){output.textContent='FAIL: '+e.message}};
 document.querySelector('#frame').append(frame);
}catch(e){output.textContent='FAIL: '+e.message}
