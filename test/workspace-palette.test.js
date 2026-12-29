import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WORKSPACE_PALETTES,workspacePalette,paletteVariables,setWorkspacePalette,contrast} from '../public/workspace-palette.js';
import {THEME_IDS} from '../public/theme-profiles.js';
const sample=[
 ['tet','#8D1A2A','#6E1421','#F3CE85'],['classic','#115B48','#0B4335','#B6E8CB'],
 ['blue','#23479B','#183677','#BCD8FF'],['dark','#343F85','#242C5F','#B8C4FF'],
 ['midautumn','#50358C','#352263','#F5C46B'],['christmas','#20573B','#123D29','#F0C380']
];
function check(p,description){
 for(const [foreground,background,minimum] of [
  ['on','primary',4.5],['on','deep',4.5],['onMuted','primary',4.5],['onMuted','deep',4.5],
  ['accentInk','accent',4.5],['ink','base',4.5],['ink','soft',4.5],['muted','base',4.5],['muted','soft',4.5],
  ['focus','base',4.5],['focus','soft',4.5],['actionInk','on',4.5],['successInk','successFill',4.5],
  ['onBorder','primary',3],['onBorder','deep',3],['controlBorder','base',3],['controlBorder','soft',3]
 ]){
  const ratio=contrast(p[foreground],p[background]);
  assert.ok(ratio>=minimum,description+': '+foreground+' on '+background+' = '+ratio.toFixed(3)+' < '+minimum);
 }
 assert.ok(Object.values(p).every(v=>/^#[0-9A-F]{6}$/.test(v)));
}
test('six approved defaults are distinct and text/control contrast passes',()=>{
 assert.deepEqual(new Set(Object.keys(WORKSPACE_PALETTES)),new Set(THEME_IDS));
 for(const [id,primary,deep,accent] of sample){
  const p=workspacePalette(id);assert.equal(p.primary,primary);assert.equal(p.deep,deep);assert.equal(p.accent,accent);check(p,id);
 }
});
test('custom Admin colors retain accent and adapt light, dark and saturated primaries for readability',()=>{
 const colors=['#FFFFFF','#000000','#FFFF00','#FF0080','#19A9FF','#808080','#FFC2CB','#123456'];
 for(const id of THEME_IDS)for(const primary of colors)for(const accent of colors){
  const profile={primary,accent};const p=workspacePalette(id,profile);
  assert.equal(p.accent,accent);if(contrast(primary,'#FFFFFF')>=4.5)assert.equal(p.primary,primary);
  check(p,id+' '+primary+' '+accent);assert.deepEqual(profile,{primary,accent});
 }
 assert.deepEqual(workspacePalette('tet',{primary:'url(x)',accent:'no'}),workspacePalette('tet'));
});
test('switching themes overwrites every token, with no previous custom color leakage',()=>{
 const map=new Map(),element={style:{setProperty:(key,value)=>map.set(key,value)}};
 setWorkspacePalette(element,'tet',{primary:'#123456',accent:'#FFBBCC'});
 for(const id of THEME_IDS){
  const expected=paletteVariables(workspacePalette(id));const p=setWorkspacePalette(element,id);
  assert.deepEqual(Object.fromEntries(map),expected);
  assert.equal(p.primary,WORKSPACE_PALETTES[id].primary);
 }
});
test('actual theme application uses one palette and respects user/admin theme selection',async()=>{
 const data=new Map(),store=new Map([['dcm_music','off']]);
 globalThis.localStorage={getItem:k=>store.get(k)??null};
 globalThis.Audio=class {constructor(){this.paused=true;this.volume=0}addEventListener(){}pause(){}};
 globalThis.document={documentElement:{dataset:{},style:{setProperty:(k,v)=>data.set(k,v)}},hidden:false,querySelector:q=>q==='#decor'?{replaceChildren(){}}:null,querySelectorAll:()=>[]};
 globalThis.matchMedia=()=>({matches:true});
 const {applyTheme}=await import('../public/theme.js');
 const profiles=Object.fromEntries(THEME_IDS.map(id=>[id,{animation:'off',musicEnabled:false}]));
 for(const id of THEME_IDS){
  store.set('dcm_theme',id);applyTheme({theme:'tet',allowPersonalTheme:true,themeProfiles:profiles});
  assert.equal(document.documentElement.dataset.theme,id);
  for(const [key,value] of Object.entries(paletteVariables(workspacePalette(id))))assert.equal(data.get(key),value);
  assert.equal(data.get('--primary'),workspacePalette(id).primary);
 }
 profiles.christmas={...profiles.christmas,primary:'#FFFFFF',accent:'#000000'};
 applyTheme({theme:'christmas',allowPersonalTheme:false,themeProfiles:profiles});
 assert.equal(document.documentElement.dataset.theme,'christmas');
 assert.equal(data.get('--mail-primary'),workspacePalette('christmas',profiles.christmas).primary);
 assert.equal(data.get('--mail-accent'),'#000000');
});
test('approved mailbox sections and admin preview share semantic theme tokens and protect the reader',()=>{
 const load=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8'),css=load('style.css'),app=load('app.js'),studio=load('admin-ui.js');
 const design=css.slice(css.indexOf('/* V3.1'));
 assert.match(design,/\.mailbox-workspace\.address\s*\{[^}]*linear-gradient\(112deg,var\(--mail-primary\) 0%,var\(--mail-deep\) 100%\)/);
 assert.match(design,/\.inbox \.inbox-head\s*\{[^}]*background:var\(--mail-primary\)/);
 assert.match(design,/\.inbox \.inbox-filter\s*\{[^}]*background:var\(--mail-soft\)/);
 assert.match(design,/\.mailbox-heading,\.mailbox-workspace,\.inbox\{position:relative;z-index:2/);
 assert.match(design,/\.reading-message \.reader-body\{background:#fff;color:#202124;color-scheme:light\}/);
 assert.match(design,/@media\(max-width:760px\)/);
 assert.match(app,/<div class="address-display"><div class="address-main"><div class="address-value">/);
 assert.match(studio,/setWorkspacePalette\(preview,current,p\)/);
 assert.match(studio,/studio-workspace-preview/);
});
