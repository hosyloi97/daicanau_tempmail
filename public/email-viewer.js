// Never insert the original email into the app DOM. Parse it in an inert template,
// rebuild only known HTML elements, and render that result in an opaque-origin frame.
const tags=new Set('a abbr b blockquote br center cite code dd del div dl dt em font h1 h2 h3 h4 h5 h6 hr i img ins kbd li ol p pre s small span strike strong sub sup table tbody td tfoot th thead tr u ul'.split(' '));
const discard=new Set('script style head title meta link base iframe frame frameset object embed applet svg math template noscript form input button textarea select option video audio source track canvas portal'.split(' '));
const attrs=new Set('align valign width height bgcolor border cellpadding cellspacing colspan rowspan dir lang title alt class id color face size'.split(' '));
const styles=[
 'background-color','color','font-family','font-size','font-weight','font-style','line-height','letter-spacing','text-align','text-decoration','text-transform','white-space','word-break','overflow-wrap','vertical-align',
 'display','visibility','opacity','overflow','overflow-x','overflow-y','box-sizing',
 'width','min-width','max-width','height','min-height','max-height',
 'margin','margin-top','margin-right','margin-bottom','margin-left','padding','padding-top','padding-right','padding-bottom','padding-left',
 'border','border-top','border-right','border-bottom','border-left','border-color','border-style','border-width','border-radius','border-collapse','border-spacing','box-shadow',
 'table-layout','list-style-type','float','clear','mso-hide'
];
const namespace='http://www.w3.org/1999/xhtml';
export const FRAME_POLICY="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'none'; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";
export function safeLink(value){
 try{const u=new URL(String(value));return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null}catch{return null}
}
export function safeImage(value){
 // No tracking requests, SVG/data HTML, srcset or CID with no stored attachment.
 const s=String(value||'');
 return s.length<350000&&/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(s)?s:null;
}
function safeStyle(decl){
 if(!decl)return '';
 const result=[];
 for(const prop of styles){
  const value=decl.getPropertyValue(prop);
  if(!value||/[<>]/.test(value)||/(?:url|image-set|expression|var|attr)\s*\(/i.test(value))continue;
  result.push(prop+':'+value+(decl.getPropertyPriority(prop)==='important'?' !important':''));
 }
 return result.join(';');
}
function safeSheet(css){
 // Constructed stylesheets are not adopted; @import does not load.
 try{
  const sheet=new CSSStyleSheet();sheet.replaceSync(css);let count=0;
  function rules(list,depth=0){
   if(depth>3)return '';
   let out='';
   for(const rule of list){
    if(++count>1200)break;
    if(rule.type===1&&rule.selectorText&&!/[<>]/.test(rule.selectorText)){
     const style=safeStyle(rule.style);if(style)out+=rule.selectorText+'{'+style+'}\n';
    }else if(rule.type===4&&!/[<>]/.test(rule.conditionText)){
     const nested=rules(rule.cssRules,depth+1);if(nested)out+='@media '+rule.conditionText+'{'+nested+'}\n';
    }
   }return out;
  }return rules(sheet.cssRules);
 }catch{return ''}
}
export function buildEmailDocument(raw){
 const inert=document.createElement('template');inert.innerHTML=String(raw||'');
 const result=document.createElement('div');let count=0;
 // Preserve table-based layout and safe media-query styling. Discard executable or
 // navigational elements and all attributes except an explicit allowlist.
 const css=[...inert.content.querySelectorAll('style')].map(n=>safeSheet(n.textContent)).join('\n');
 function append(parent,node,depth){
  if(++count>25000||depth>100)return;
  if(node.nodeType===3){parent.append(document.createTextNode(node.nodeValue||''));return}
  if(node.nodeType!==1||node.namespaceURI!==namespace)return;
  const tag=node.localName;
  if(discard.has(tag))return;
  if(!tags.has(tag)){for(const child of node.childNodes)append(parent,child,depth+1);return}
  if(tag==='img'){
   const src=safeImage(node.getAttribute('src'));
   if(!src){
    const alt=node.getAttribute('alt');if(alt){const placeholder=document.createElement('span');placeholder.textContent=alt;parent.append(placeholder)}
    return;
   }
  }
  const fresh=document.createElement(tag);
  for(const {name,value} of node.attributes)if(attrs.has(name))fresh.setAttribute(name,value);
  const style=safeStyle(node.style);if(style)fresh.setAttribute('style',style);
  if(node.hasAttribute('hidden'))fresh.setAttribute('hidden','');
  if(tag==='img'){fresh.setAttribute('src',safeImage(node.getAttribute('src')));fresh.setAttribute('referrerpolicy','no-referrer')}
  if(tag==='a'){
   const href=safeLink(node.getAttribute('href'));
   if(href){fresh.setAttribute('href',href);fresh.setAttribute('target','_blank');fresh.setAttribute('rel','noopener noreferrer');fresh.setAttribute('title',href)}
  }
  for(const child of node.childNodes)append(fresh,child,depth+1);
  parent.append(fresh);
 }
 for(const node of inert.content.childNodes)append(result,node,0);
 if(!result.textContent.trim()&&!result.querySelector('img'))return '';
 // Only serialized fresh DOM, not source HTML, is included below. CSS selectors and
 // values containing angle brackets were excluded so the style element cannot break out.
 return '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+FRAME_POLICY+'"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html{color-scheme:light}body{margin:0;padding:12px;font:14px/1.5 Arial,sans-serif;color:#252525;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}a[href]{cursor:pointer}</style><style>'+css+'</style></head><body>'+result.innerHTML+'</body></html>';
}
export function makeEmailFrame(srcdoc,title){
 const frame=document.createElement('iframe');
 frame.className='email-frame';frame.title=title;
 // No scripts, forms, top navigation, same origin or automatic downloads. Only
 // a user-selected HTTP(S) link may open an isolated external tab.
 frame.setAttribute('sandbox','allow-popups allow-popups-to-escape-sandbox');
 frame.referrerPolicy='no-referrer';
 frame.srcdoc=srcdoc;
 return frame;
}
