import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {htmlText,contentParts,MAX_HTML_BYTES,makePreview,decodeEntities} from '../src/email-content.js';
import '../public/email-sanitizer.js';
import {emailFramePolicy} from '../src/email-frame-policy.js';
const {safeLink,safeImage,backgroundLayers,isTrackingPixel}=globalThis.DcmEmailSanitizer;
test('extract visible text from HTML comments, attributes and entities',()=>{
 const text=htmlText('<head><style>bad</style><title>bad</title></head><!--[if gte mso 9]><xml><o:PixelsPerInch>96</o:PixelsPerInch></xml><![endif]--><p>Sign <b>in</b> &amp; verify &#160; &#183; &#x1F600;</p><script>bad</script><a title="x > y" href="https://example.test">Go</a>');
 assert.equal(text,'Sign in & verify · 😀\nGo');
 assert.equal(makePreview(text),'Sign in & verify · 😀 Go');
 assert.equal(decodeEntities('&#0; &#xD800; &#999999999;'),'� � �');
});
test('HTML has a byte bound, oversized HTML falls back to text without broken markup',()=>{
 const html='<p>'+('é'.repeat(MAX_HTML_BYTES))+'</p>';
 const parts=contentParts({html,text:'Code: 123456'});
 assert.deepEqual(parts,{text:'Code: 123456',html:''});
 assert.equal(contentParts({html:'<b>hello</b>',text:'  '}).text,'hello');
 assert.equal(contentParts({html:'<b>hello</b>',text:'plain text'}).text,'plain text');
});
test('legacy standalone Bridge helper is synchronized',()=>{
 assert.equal(readFileSync(new URL('../bridge/email-content.js',import.meta.url),'utf8'),readFileSync(new URL('../src/email-content.js',import.meta.url),'utf8'));
});
test('viewer restricts URL protocols and image formats',()=>{
 for(const href of ['javascript:alert(1)','data:text/html,hello','vbscript:x','/api/me','//example.test/path','https://a:b@example.test/'])assert.equal(safeLink(href),null);
 assert.equal(safeLink('https://example.test/login?x=1&y=2'),'https://example.test/login?x=1&y=2');
 for(const img of ['https://example.test/pixel','data:image/svg+xml;base64,AAAA','cid:test','data:text/html;base64,AAAA'])assert.equal(safeImage(img),null);
 assert.equal(safeImage('data:image/png;base64,AAAA'),'data:image/png;base64,AAAA');
 assert.equal(safeImage('https://example.test/logo.png',true),'https://example.test/logo.png');
 for(const img of ['http://example.test/logo.png','https://user:pass@example.test/a','javascript:alert(1)','data:image/svg+xml;base64,AAAA'])assert.equal(safeImage(img,true),null);
 assert.match(emailFramePolicy('https://example.test'),/img-src data:;/);
 assert.match(emailFramePolicy('https://example.test',true),/img-src data: https:;/);
 assert.match(emailFramePolicy('https://example.test'),/script-src https:\/\/example.test\/email-sanitizer.js https:\/\/example.test\/email-frame-runtime.js;/);
 assert.doesNotMatch(emailFramePolicy('https://example.test'),/allow-same-origin|unsafe-eval/);
});

test('layered CSS background URLs respect the remote-image flag',()=>{
 const layers='url("https://example.test/art.png"), url("https://example.test/fallback.png")';
 assert.deepEqual(backgroundLayers(layers),{value:'',blocked:2});
 assert.deepEqual(backgroundLayers(layers,true),{value:layers,blocked:0});
 assert.deepEqual(backgroundLayers('url("https://example.test/a.png"), url("data:image/png;base64,AAAA")'),{value:'none, url("data:image/png;base64,AAAA")',blocked:1});
 for(const bad of ['url(javascript:alert(1))','image-set(url("https://example.test/a.png") 1x)','url("https://example.test/a.png") arbitrary','url("data:image/svg+xml;base64,AAAA")'])assert.equal(backgroundLayers(bad,true).value,'');
});
test('explicit tiny tracking pixels stay blocked independently of the remote-image flag',()=>{
 const node=(attrs,style={})=>({style,getAttribute:n=>attrs[n]??null});
 assert.equal(isTrackingPixel(node({width:'1',height:'1'})),true);
 assert.equal(isTrackingPixel(node({},{width:'1px',height:'1px'})),true);
 assert.equal(isTrackingPixel(node({width:'112',height:'33'})),false);
 assert.equal(isTrackingPixel(node({})),false);
});

test('script-free srcdoc policy allows HTTPS image loads when images are enabled',async()=>{
 const {viewerPolicy,viewerSandbox}=await import('../public/email-viewer.js');
 assert.match(viewerPolicy(false),/img-src data:;/);
 assert.match(viewerPolicy(true),/img-src data: https:;/);
 assert.match(viewerPolicy(true),/script-src 'none'/);
 assert.match(viewerPolicy(true),/connect-src 'none'/);
 assert.match(viewerSandbox,/allow-same-origin/);
 assert.doesNotMatch(viewerSandbox,/allow-scripts|allow-forms|allow-top-navigation/);
});
