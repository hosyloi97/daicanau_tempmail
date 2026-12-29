import '/email-sanitizer.js';
import {mountEmailFrame} from '/email-viewer.js';
const output=document.querySelector('#results');
const assertion=(ok,message)=>{if(!ok)throw Error(message)};
const email='<!doctype html><html><head><style>.button{background-color:#191919;color:white;padding:12px;border-radius:8px}@media(max-width:500px){.button{display:block}} .evil{background-image:url(https://example.invalid/pixel)}</style><meta http-equiv="refresh" content="0;url=https://example.invalid"></head><body><div><table><tr><td style="font-size:0;padding-top:40px"><img width="112" height="33" src="https://example.invalid/logo.png" alt="Example logo"></td></tr></table></div><div class="hero-section"><table><tr><td style="padding-top:48px"><div style="width:146px;height:146px;margin:0 auto;background:url(https://example.invalid/hero.png) center / contain no-repeat, url(https://example.invalid/fallback.png) center / contain no-repeat"></div></td></tr></table></div><h2>Account confirmation</h2><a class="button" href="https://example.test/confirm?token=fake" onclick="window.evil=true">Confirm</a><p>Open this link to continue.</p><script>window.evil=true</script><svg onload="alert(1)"><a href="javascript:alert(1)">SVG</a></svg><form action="https://example.invalid"><input name="password"></form><a href="javascript:alert(1)">Bad URL</a><iframe src="https://example.invalid"></iframe><img src="https://example.invalid/pixel" width="1" height="1"><img src="data:image/svg+xml;base64,AAAA" alt="Blocked SVG"></body></html>';
try{
 const S=globalThis.DcmEmailSanitizer;
 const off=S.renderEmail(email,{remote:false}),offRoot=document.createElement('div');offRoot.append(off.fragment);
 assertion(!offRoot.querySelector('.hero-section'),'Empty hero section remains');
 assertion(offRoot.textContent.includes('Example logo'),'Logo alternative text lost');
 assertion(offRoot.querySelector('span').style.fontSize==='13px','Alternative text invisible');
 assertion(!offRoot.querySelector('img'),'Remote img loaded with consent off');
 assertion(!offRoot.innerHTML.includes('example.invalid'),'Remote URL survived');
 assertion(!off.css.includes('example.invalid'),'Remote CSS URL survived');
 const a=offRoot.querySelector('a[href]');assertion(a?.target==='_blank'&&a.rel.includes('noopener'),'Safe link lost');
 assertion(!offRoot.querySelector('script,svg,form,iframe,[onclick]'),'Executable elements survived');
 // Parsing with consent on can initiate requests: use only a synthetic data image
 // for this visual test. The pure test suite exercises HTTPS URL layering.
 const tiny='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aTtUAAAAASUVORK5CYII=';
 const synthetic=email.replaceAll(/https:\/\/example\.invalid\/[^"\s);]+/g,tiny);
 const on=S.renderEmail(synthetic,{remote:true}),onRoot=document.createElement('div');onRoot.append(on.fragment);
 assertion(onRoot.querySelector('.hero-section'),'Allowed hero missing');
 assertion(onRoot.querySelector('.hero-section div').style.backgroundImage.includes('url('),'Background layers missing');
 assertion(!onRoot.querySelector('img[width="1"]'),'Tiny tracking pixel survived');
 let done=false;
 const {frame}=mountEmailFrame(document.querySelector('#frame'),email,{onError:()=>{done=true;output.textContent='FAIL: iframe failed to load'}});
 assertion(!frame.sandbox.contains('allow-scripts')&&frame.sandbox.contains('allow-same-origin'),'Frame must remain script-free');
 const poll=setInterval(()=>{
  if(done){clearInterval(poll);return}
  if(frame.style.height){
   done=true;clearInterval(poll);
   try{assertion(!!frame.contentDocument?.getElementById('dcm-mail-body'),'srcdoc did not render');assertion(!frame.contentDocument.querySelector('script,svg,form,iframe,[onclick]'),'Unsafe content rendered');assertion(parseInt(frame.style.height)>80,'Height is not useful');output.textContent='PASS: script-free srcdoc, image pruning, safe links, CSS, pixel blocking and automatic height verified.'}catch(e){output.textContent='FAIL: '+e.message}
  }
 },100);
 setTimeout(()=>{if(!done){done=true;output.textContent='FAIL: no autosize signal';clearInterval(poll)}},9000);
}catch(e){output.textContent='FAIL: '+e.message}
