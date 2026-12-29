/* The only trusted code that may run in the opaque-origin viewer. */
(()=>{
 'use strict';
 if(window.parent===window)return;
 const channel=location.hash.slice(1);
 if(!/^[a-f0-9-]{36}$/.test(channel))return;
 const parentOrigin=new URL(location.href).origin;
 const remote=new URL(location.href).searchParams.get('images')==='1';
 const root=document.getElementById('mail-root');
 let initialized=false,lastHeight=0;
 const send=(type,extra={})=>parent.postMessage({type,channel,...extra},parentOrigin);
 // The child receives exactly one message from the embedding app, never from
 // another website or another frame. No app cookies/storage are accessible.
 window.addEventListener('message',e=>{
  if(initialized||e.source!==parent||e.origin!==parentOrigin||e.data?.type!=='dcm-mail-render'||e.data.channel!==channel||typeof e.data.html!=='string'||e.data.html.length>350000)return;
  initialized=true;
  try{
   const content=DcmEmailSanitizer.renderEmail(e.data.html,{remote});
   if(!content.visible){send('dcm-mail-error');return}
   const style=document.createElement('style');style.textContent=content.css;document.head.append(style);
   root.replaceChildren(content.fragment);
   const resize=()=>{
    const h=Math.max(80,Math.ceil(root.getBoundingClientRect().bottom+window.scrollY));
    if(Number.isFinite(h)&&h!==lastHeight){lastHeight=h;send('dcm-mail-size',{height:h})}
   };
   new ResizeObserver(resize).observe(root);
   root.addEventListener('load',resize,true);root.addEventListener('error',resize,true);
   window.addEventListener('resize',resize);
   requestAnimationFrame(resize);
   send('dcm-mail-rendered',{blockedImages:content.blockedImages});
  }catch{send('dcm-mail-error')}
 });
 send('dcm-mail-ready');
})();
