import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {htmlText,contentParts,MAX_HTML_BYTES,makePreview,decodeEntities} from '../src/email-content.js';
import {safeLink,safeImage,FRAME_POLICY} from '../public/email-viewer.js';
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
 assert.match(FRAME_POLICY,/script-src 'none'/);assert.match(FRAME_POLICY,/img-src data:/);
});
