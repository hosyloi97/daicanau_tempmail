// One design system for all six mailbox themes. Colors match the approved V3.1
// palette. Custom Admin colors retain their hue but are adjusted where normal
// text otherwise fails contrast. No settings are written by this module.
export const WORKSPACE_PALETTES=Object.freeze({
 tet:Object.freeze({primary:'#8D1A2A',deep:'#6E1421',accent:'#F3CE85',soft:'#FFF2DF',border:'#E8CFB3',ink:'#44232A',base:'#FFFCF6'}),
 classic:Object.freeze({primary:'#115B48',deep:'#0B4335',accent:'#B6E8CB',soft:'#E2F4EB',border:'#BEDDCD',ink:'#17342A',base:'#F8FDFA'}),
 blue:Object.freeze({primary:'#23479B',deep:'#183677',accent:'#BCD8FF',soft:'#E7EFFF',border:'#C6D9FB',ink:'#18315E',base:'#F8FAFF'}),
 dark:Object.freeze({primary:'#343F85',deep:'#242C5F',accent:'#B8C4FF',soft:'#26334A',border:'#475575',ink:'#E9EDFF',base:'#182235'}),
 midautumn:Object.freeze({primary:'#50358C',deep:'#352263',accent:'#F5C46B',soft:'#F1E8FA',border:'#D8C6EE',ink:'#39255B',base:'#FCFAFF'}),
 christmas:Object.freeze({primary:'#20573B',deep:'#123D29',accent:'#F0C380',soft:'#E9F2E6',border:'#CDDCC9',ink:'#223E30',base:'#FFFEF9'})
});
const hex=value=>typeof value==='string'&&/^#[\da-f]{6}$/i.test(value)?value.toUpperCase():null;
const rgb=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
export function mix(a,b,weight){
 const aa=rgb(a),bb=rgb(b);
 return '#'+aa.map((v,i)=>Math.round(v*(1-weight)+bb[i]*weight).toString(16).padStart(2,'0')).join('').toUpperCase();
}
export function luminance(color){
 return rgb(color).map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[0.2126,0.7152,0.0722][i],0);
}
export function contrast(a,b){
 const l=luminance(a),r=luminance(b);return (Math.max(l,r)+0.05)/(Math.min(l,r)+0.05);
}
const black='#000000',white='#FFFFFF';
const against=(color,backgrounds,minimum=4.5)=>backgrounds.every(bg=>contrast(color,bg)>=minimum);
function readableOn(color,backgrounds,minimum=4.5){
 if(against(color,backgrounds,minimum))return color;
 const target=[black,white].sort((a,b)=>Math.min(...backgrounds.map(bg=>contrast(b,bg)))-Math.min(...backgrounds.map(bg=>contrast(a,bg))))[0];
 for(let i=1;i<=100;i++){const c=mix(color,target,i/100);if(against(c,backgrounds,minimum))return c}
 return target;
}
export function workspacePalette(theme,profile={}){
 const preset=WORKSPACE_PALETTES[theme]||WORKSPACE_PALETTES.tet,custom=hex(profile?.primary),customAccent=hex(profile?.accent);
 const primary=readableOn(custom||preset.primary,[white],4.5);
 const deep=custom?mix(primary,black,.25):preset.deep;
 const accent=customAccent||preset.accent;
 const base=preset.base,soft=custom?mix(base,primary,theme==='dark'?.28:.10):preset.soft;
 const border=custom?mix(base,preset.ink,theme==='dark'?.25:.18):preset.border;
 const ink=readableOn(preset.ink,[base,soft]);
 const muted=readableOn(mix(ink,base,.23),[base,soft]);
 const accentInk=readableOn('#242424',[accent]);
 const onMuted=readableOn(mix(white,primary,.10),[primary,deep]);
 const onBorder=readableOn(mix(white,primary,.40),[primary,deep],3);
 const controlBorder=readableOn(border,[base,soft],3);
 const focus=readableOn(theme==='dark'?accent:primary,[base,soft],4.5);
 const actionInk=primary;
 const successFill=theme==='dark'?'#24443A':'#E4F3E9',successInk=readableOn(theme==='dark'?'#8CE3B6':'#146344',[successFill]);
 return {primary,deep,accent,soft,border,ink,base,muted,accentInk,on:white,onMuted,onBorder,controlBorder,focus,actionInk,successFill,successInk};
}
export const paletteVariables=palette=>Object.fromEntries(Object.entries(palette).map(([key,value])=>['--mail-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),value]));
export function setWorkspacePalette(element,theme,profile){
 const palette=workspacePalette(theme,profile);
 for(const [name,value] of Object.entries(paletteVariables(palette)))element.style.setProperty(name,value);
 return palette;
}
