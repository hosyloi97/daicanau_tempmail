import {test} from 'node:test';
import assert from 'node:assert/strict';
const store=new Map(),listeners={},instances=[];
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
globalThis.document={hidden:false,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(k,f)=>{listeners[k]=f}};
globalThis.window={addEventListener:(k,f)=>{listeners[k]=f}};
let permit=false;
class FakeAudio{
 constructor(src=''){this.src=src;this.volume=1;this.paused=true;this.events={};instances.push(this)}
 addEventListener(k,f){this.events[k]=f}
 play(){if(!permit)return Promise.reject(Object.assign(new Error('autoplay blocked'),{name:'NotAllowedError'}));this.paused=false;this.events.playing?.();return Promise.resolve()}
 pause(){if(this.paused)return;this.paused=true;this.events.pause?.()}
 removeAttribute(k){if(k==='src')this.src=''}
 load(){}
}
globalThis.Audio=FakeAudio;
const {syncMusic,initMusic,soundPreference,setUserVolume,userVolume,previewTrack,stopPreview}=await import('../public/music.js');
const {defaultProfile}=await import('../public/theme-profiles.js');
const {banner}=await import('../public/theme.js');
const tick=()=>new Promise(r=>setImmediate(r));
const click=(music=false)=>listeners.click({target:{closest:()=>music}});
test('autoplay block, first gesture, persistent mute, switching source and preview isolation',async()=>{
 initMusic();syncMusic('christmas',defaultProfile('christmas'));await tick();
 const a=instances[0];assert.equal(a.src,'/audio/christmas.mp3');assert.equal(a.volume,.28);assert.equal(a.paused,true);assert.equal(soundPreference(),true);
 permit=true;click(false);await tick();assert.equal(a.paused,false);
 click(true);await tick();assert.equal(a.paused,true);assert.equal(soundPreference(),false);
 syncMusic('midautumn',defaultProfile('midautumn'));assert.equal(a.src,'/audio/midautumn.mp3');assert.equal(a.paused,true);
 click(true);await tick();assert.equal(soundPreference(),true);assert.equal(a.paused,false);
 setUserVolume(19);assert.equal(a.volume,.19);assert.equal(userVolume(),19);
 syncMusic('dark',{...defaultProfile('dark'),musicUrl:'https://example.com/custom.mp3'});await tick();assert.equal(a.src,'https://example.com/custom.mp3');assert.equal(a.volume,.19);assert.equal(a.paused,false);
 await previewTrack('/audio/christmas.mp3',42);const p=instances.at(-1);assert.equal(p.paused,false);assert.equal(p.volume,.42);assert.equal(a.paused,true);stopPreview();await tick();assert.equal(p.paused,true);assert.equal(a.paused,false);
 document.hidden=true;listeners.visibilitychange();assert.equal(a.paused,true);document.hidden=false;listeners.visibilitychange();await tick();assert.equal(a.paused,false);
 setUserVolume(null);assert.equal(a.volume,.28);
});
test('banner uses selected theme, language and escaped admin title',()=>{
 store.delete('dcm_theme');store.delete('dcm_lang');
 assert.match(banner({theme:'christmas',allowPersonalTheme:true}),/Giáng sinh an lành!/);
 assert.match(banner({theme:'christmas',allowPersonalTheme:true}),/data-holiday="christmas"/);
 store.set('dcm_lang','en');assert.match(banner({theme:'christmas'}),/Merry Christmas!/);
 store.set('dcm_theme','midautumn');assert.match(banner({theme:'christmas',allowPersonalTheme:true}),/Happy Mid-Autumn Festival!/);
 assert.match(banner({theme:'christmas',allowPersonalTheme:true,themeProfiles:{midautumn:{bannerEn:'<script>bad</script>'}}}),/&lt;script&gt;bad&lt;\/script&gt;/);
});
