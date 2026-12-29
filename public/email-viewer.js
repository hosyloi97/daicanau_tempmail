import './email-sanitizer.js?v=3.1';

// Unlike the previous external iframe page, srcdoc never navigates to a route
// that Cloudflare or the browser may refuse. The email is rebuilt in an inert
// DOM, then put into a separate script-free document.
export const viewerPolicy=remote=>"default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:"+(remote?' https:':'')+"; font-src 'none'; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";
export const viewerSandbox='allow-same-origin allow-popups allow-popups-to-escape-sandbox';
export function buildEmailDocument(html,{remote=false}={}){
 const content=globalThis.DcmEmailSanitizer.renderEmail(html,{remote});
 if(!content.visible)return '';
 // Serialize only rebuilt, allowlisted markup in its inert owner document.
 const holder=content.fragment.ownerDocument.createElement('div');
 holder.append(content.fragment);
 const baseline='html{color-scheme:light;min-width:0;background:#fff}body{margin:0;padding:0;background:#fff;color:#252525;font:14px/1.5 Arial,sans-serif;overflow-wrap:anywhere}#dcm-mail-body{display:flow-root!important;min-width:0!important;width:100%!important;box-sizing:border-box!important}img{max-width:100%;height:auto}table{max-width:100%}a[href]{cursor:pointer}';
 return '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+viewerPolicy(remote)+'"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+baseline+'</style><style>'+content.css+'</style></head><body><main id="dcm-mail-body">'+holder.innerHTML+'</main></body></html>';
}
export function mountEmailFrame(container,html,{remote=false,title='Email content',onError=()=>{}}={}){
 const srcdoc=buildEmailDocument(html,{remote});
 if(!srcdoc)throw Error('Email has no renderable content');
 const frame=document.createElement('iframe');
 frame.className='email-frame';frame.title=title;
 // Same-origin lets the PARENT measure the height; scripts are never permitted
 // in the child. The separate DOM, sanitizer, sandbox and CSP prevent active
 // email content from accessing the mailbox application's credentials.
 frame.setAttribute('sandbox',viewerSandbox);
 frame.setAttribute('scrolling','no');
 frame.referrerPolicy='no-referrer';
 let disposed=false,observer=null,bodyObserver=null,timer=null,probeTimer=null,ready=false,doc=null;
 const dispose=()=>{
  if(disposed)return;disposed=true;clearTimeout(timer);clearInterval(probeTimer);
  observer?.disconnect();bodyObserver?.disconnect();
  frame.removeEventListener('load',loaded);
 };
 const fail=()=>{if(disposed)return;dispose();frame.remove();onError()};
 const loaded=()=>{
  if(disposed||!frame.isConnected)return;
  try{
   const current=frame.contentDocument;
   const root=current?.getElementById('dcm-mail-body');
   if(!root)return; // about:blank may briefly precede the local srcdoc.
   if(ready&&current===doc)return;
   doc=current;ready=true;clearTimeout(timer);clearInterval(probeTimer);
   bodyObserver?.disconnect();
   const resize=()=>{
    if(disposed||!frame.isConnected)return;
    const h=Math.max(100,Math.ceil(root.getBoundingClientRect().bottom+frame.contentWindow.scrollY));
    if(!Number.isFinite(h))return;
    const height=Math.min(40000,h+2);
    if(frame.style.height!==height+'px')frame.style.height=height+'px';
    if(h>40000)frame.setAttribute('scrolling','auto');
   };
   bodyObserver=new ResizeObserver(resize);bodyObserver.observe(root);
   root.addEventListener('load',resize,true);root.addEventListener('error',resize,true);
   resize();
  }catch{fail()}
 };
 frame.addEventListener('load',loaded);
 const mutation=new MutationObserver(()=>{if(!frame.isConnected)dispose()});
 observer=mutation;
 timer=setTimeout(()=>{if(!ready)fail()},6000);
 frame.srcdoc=srcdoc;
 container.append(frame);observer.observe(document.body,{childList:true,subtree:true});
 // Measure as soon as the DOM appears, not after slow remote images finish.
 probeTimer=setInterval(loaded,80);
 return {frame,dispose};
}
