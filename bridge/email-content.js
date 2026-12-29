// HTML is retained separately; these helpers produce display/search text, NOT safe HTML.
const encoder = new TextEncoder();
export const MAX_BODY = 120000;
export const MAX_HTML_BYTES = 350000;
const entities = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ensp:' ',emsp:' ',thinsp:' ',middot:'·',bull:'•',ndash:'–',mdash:'—',hellip:'…',copy:'©',reg:'®',trade:'™',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',zwnj:'',zwj:'',shy:''};
export function decodeEntities(value='') {
 return String(value).replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi,(whole,key)=>{
  if(key[0]!=='#')return Object.hasOwn(entities,key.toLowerCase())?entities[key.toLowerCase()]:whole;
  const n=key[1]?.toLowerCase()==='x'?parseInt(key.slice(2),16):parseInt(key.slice(1),10);
  return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):'\ufffd';
 });
}
export function normalizeText(value='') {
 return String(value).replace(/\r\n?/g,'\n').replace(/[\u00a0\u200b\ufeff]/g,' ').replace(/[\t\f\v ]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
export function htmlText(html='') {
 // Remove comments (including Outlook conditional markup), hidden metadata and raw-text elements.
 // This is only for text extraction; the browser renderer independently sanitizes HTML.
 const source=String(html??'').replace(/<!--[\s\S]*?(?:-->|$)/g,' ')
  .replace(/<(head|script|style|title|template|noscript|svg|math|xml)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,' ')
  .replace(/<![^>]*>/g,' ').replace(/<\/?(?:br|p|div|li|tr|table|blockquote|section|article|h[1-6]|hr)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi,'\n')
  .replace(/<\/?(?:td|th)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi,' ')
  .replace(/<\/?[a-z][a-z0-9:_-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi,'');
 return normalizeText(decodeEntities(source));
}
export function boundedHtml(value) {
 return typeof value==='string'&&value.trim()&&encoder.encode(value).length<=MAX_HTML_BYTES?value:'';
}
export function contentParts(data={}) {
 const source=typeof data.html==='string'?data.html:'';
 const plain=normalizeText(typeof data.text==='string'?data.text:'');
 return {text:(plain||htmlText(source)).slice(0,MAX_BODY),html:boundedHtml(source)};
}
export function displayText(value,legacy=false) {
 // Legacy body may contain HTML entities left behind by the V2.1 converter.
 return normalizeText(legacy?decodeEntities(value??''):value??'');
}
export function makePreview(value) {return normalizeText(value).replace(/\s+/gu,' ').slice(0,140);}
