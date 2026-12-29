/* Trusted DOM sanitizer. Builds inert HTML nodes, never runs untrusted scripts. */
(()=>{
 'use strict';
 const tags=new Set('a abbr b blockquote br center cite code dd del div dl dt em font h1 h2 h3 h4 h5 h6 hr i img ins kbd li ol p pre s small span strike strong sub sup table tbody td tfoot th thead tr u ul'.split(' '));
 const discard=new Set('script style head title meta link base iframe frame frameset object embed applet svg math template noscript form input button textarea select option video audio source track canvas portal'.split(' '));
 const attrs=new Set('align valign width height bgcolor border cellpadding cellspacing colspan rowspan dir lang title alt class id color face size'.split(' '));
 const styles=[
  'background-color','background-position','background-size','background-repeat','background-origin','background-clip',
  'color','font-family','font-size','font-weight','font-style','line-height','letter-spacing','word-spacing','text-align','text-decoration','text-transform','text-wrap','white-space','word-break','overflow-wrap','vertical-align','direction',
  'display','visibility','opacity','overflow','overflow-x','overflow-y','box-sizing',
  'width','min-width','max-width','height','min-height','max-height',
  'margin','margin-top','margin-right','margin-bottom','margin-left','padding','padding-top','padding-right','padding-bottom','padding-left',
  'border','border-top','border-right','border-bottom','border-left','border-color','border-style','border-width','border-radius','border-collapse','border-spacing','box-shadow',
  'table-layout','list-style-type','float','clear','outline','-webkit-text-size-adjust'
 ];
 const namespace='http://www.w3.org/1999/xhtml';
 function safeLink(value){
  try{const u=new URL(String(value));return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}
 }
 function safeImage(value,remote=false){
  const s=String(value||'').trim();
  if(s.length<350000&&/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(s))return s;
  if(!remote||s.length>8192||/[\x00-\x20\\<>"']/.test(s))return null;
  try{const u=new URL(s);const ownOrigin=typeof location!=='undefined'?location.origin:null;return u.protocol==='https:'&&!u.username&&!u.password&&u.origin!==ownOrigin?u.href:null}catch{return null}
 }
 // CSSOM supplies a normalized CSS background-image value. Only explicit URL
 // layers and none are supported, not arbitrary CSS functions or escaped URLs.
 function backgroundLayers(value,remote=false){
  const input=String(value||'').trim();
  if(!input||input.toLowerCase()==='none')return {value:'',blocked:0};
  const parts=[];let at=0,blocked=0,allowed=0;
  while(at<input.length){
   const m=input.slice(at).match(/^\s*(?:url\(\s*(?:"([^"\\]*)"|'([^'\\]*)'|([^'"()\s\\]+))\s*\)|(none))\s*(,|$)/i);
   if(!m||!m[0].length)return {value:'',blocked:1};
   at+=m[0].length;
   if(m[4])parts.push('none');
   else{
    const url=safeImage(m[1]??m[2]??m[3],remote);
    if(url){parts.push('url("'+url.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/</g,'%3C').replace(/>/g,'%3E')+'")');allowed++}
    else{parts.push('none');blocked++}
   }
   if(m[5]===','&&at===input.length)return {value:'',blocked:1};
  }
  return {value:allowed?parts.join(', '):'',blocked};
 }
 function pixelDimension(value){
  const s=String(value??'').trim();return /^\d+(?:\.\d+)?(?:px)?$/i.test(s)?Number.parseFloat(s):null;
 }
 function isTrackingPixel(node){
  const w=pixelDimension(node.style?.width)??pixelDimension(node.getAttribute('width'));
  const h=pixelDimension(node.style?.height)??pixelDimension(node.getAttribute('height'));
  return w!==null&&h!==null&&w<=2&&h<=2;
 }
 function safeStyle(decl,remote){
  const result=[];if(!decl)return {text:'',blocked:0};
  for(const prop of styles){
   const value=decl.getPropertyValue(prop);
   if(!value||/[<>]/.test(value)||/(?:url|image-set|expression|var|attr)\s*\(/i.test(value))continue;
   result.push(prop+':'+value+(decl.getPropertyPriority(prop)==='important'?' !important':''));
  }
  const bg=backgroundLayers(decl.getPropertyValue('background-image'),remote);
  if(bg.value)result.push('background-image:'+bg.value+(decl.getPropertyPriority('background-image')==='important'?' !important':''));
  return {text:result.join(';'),blocked:bg.blocked,hasBackground:!!bg.value};
 }
 function safeSheet(css,remote){
  try{
   const sheet=new CSSStyleSheet();sheet.replaceSync(css);let count=0;
   function rules(list,depth=0){
    if(depth>3)return '';
    let out='';
    for(const rule of list){
     if(++count>1200)break;
     if(rule.type===1&&rule.selectorText&&!/[<>]/.test(rule.selectorText)){
      const style=safeStyle(rule.style,remote).text;if(style)out+=rule.selectorText+'{'+style+'}\n';
     }else if(rule.type===4&&!/[<>]/.test(rule.conditionText)){
      const inner=rules(rule.cssRules,depth+1);if(inner)out+='@media '+rule.conditionText+'{'+inner+'}\n';
     }
    }return out;
   }return rules(sheet.cssRules);
  }catch{return ''}
 }
 function renderEmail(raw,{remote=false}={}){
  const inert=document.createElement('template');inert.innerHTML=String(raw||'');
  const outputDoc=inert.content.ownerDocument;
  const result=outputDoc.createDocumentFragment();let count=0,blockedImages=0;
  const css=[...inert.content.querySelectorAll('style')].map(n=>safeSheet(n.textContent,remote)).join('\n');
  // Assemble only fresh HTML nodes. A removed, image-only branch is pruned all
  // the way through its empty table wrappers so its vertical padding disappears.
  function append(parent,node,depth){
   if(++count>25000||depth>100)return {visible:false,blocked:false};
   if(node.nodeType===3){parent.append(outputDoc.createTextNode(node.nodeValue||''));return {visible:!!node.nodeValue?.trim(),blocked:false}}
   if(node.nodeType!==1||node.namespaceURI!==namespace)return {visible:false,blocked:false};
   const tag=node.localName;
   if(discard.has(tag))return {visible:false,blocked:false};
   if(!tags.has(tag)){
    let blocked=false,visible=false;
    for(const child of node.childNodes){const r=append(parent,child,depth+1);blocked||=r.blocked;visible||=r.visible}
    return {blocked,visible};
   }
   if(tag==='img'){
    if(isTrackingPixel(node)){blockedImages++;return {visible:false,blocked:true}}
    const src=safeImage(node.getAttribute('src'),remote);
    if(!src){
     blockedImages++;const alt=node.getAttribute('alt');
     if(alt){
      const placeholder=outputDoc.createElement('span');
      placeholder.textContent=alt;
      placeholder.setAttribute('style','display:inline-block;font-size:13px;line-height:1.35;color:#737373;max-width:100%;overflow-wrap:anywhere');
      parent.append(placeholder);return {visible:true,blocked:true};
     }
     return {visible:false,blocked:true};
    }
   }
   const fresh=outputDoc.createElement(tag);
   for(const {name,value} of node.attributes)if(attrs.has(name))fresh.setAttribute(name,value);
   const style=safeStyle(node.style,remote);
   if(style.text)fresh.setAttribute('style',style.text);
   if(node.hasAttribute('hidden'))fresh.setAttribute('hidden','');
   let blocked=style.blocked>0,visible=tag==='hr'||tag==='img'||!!style.hasBackground;
   blockedImages+=style.blocked||0;
   if(tag==='img'){
    fresh.setAttribute('referrerpolicy','no-referrer');
    fresh.setAttribute('decoding','async');
    fresh.setAttribute('src',safeImage(node.getAttribute('src'),remote));
   }
   if(tag==='a'){
    const href=safeLink(node.getAttribute('href'));
    if(href){fresh.setAttribute('href',href);fresh.setAttribute('target','_blank');fresh.setAttribute('rel','noopener noreferrer');fresh.setAttribute('title',href)}
   }
   for(const child of node.childNodes){
    const r=append(fresh,child,depth+1);blocked||=r.blocked;visible||=r.visible;
   }
   if(blocked&&!visible)return {blocked:true,visible:false};
   parent.append(fresh);return {blocked,visible};
  }
  for(const node of inert.content.childNodes)append(result,node,0);
  const visible=!!result.textContent?.trim()||!!result.querySelector('img,[style*="background-image:"]');
  return {fragment:result,css,blockedImages,visible};
 }
 globalThis.DcmEmailSanitizer=Object.freeze({safeLink,safeImage,backgroundLayers,isTrackingPixel,renderEmail});
})();
