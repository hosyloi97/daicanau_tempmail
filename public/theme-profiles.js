// Shared schema for the browser and Worker. All persisted values are JSON data.
export const THEME_IDS=['tet','classic','dark','blue','midautumn','christmas'];
const base={primary:'',accent:'',animation:'full',countdown:false,particles:false,lanterns:false,musicEnabled:true,musicUrl:'',volume:28};
const names={
 tet:['Chúc mừng năm mới!','Happy Lunar New Year!',true,true,true],
 classic:['Hộp thư của bạn, thật đơn giản.','Your inbox, made simple.',false,false,false],
 dark:['Yên tĩnh, riêng tư và tức thì.','Quiet, private and instant.',false,false,false],
 blue:['Kết nối theo cách của bạn.','Stay connected, your way.',false,false,false],
 midautumn:['Trung thu đoàn viên!','Happy Mid-Autumn Festival!',true,true,true],
 christmas:['Giáng sinh an lành!','Merry Christmas!',true,true,false]
};
export const defaultProfile=theme=>{const [bannerVi,bannerEn,countdown,particles,lanterns]=names[theme]||names.tet;return {...base,bannerVi,bannerEn,countdown,particles,lanterns}};
export function defaultMusic(theme){return '/audio/'+(THEME_IDS.includes(theme)?theme:'tet')+'.mp3'}
export function validMusicUrl(input){
 if(typeof input!=='string')return null;
 const value=input.trim();if(!value)return '';
 if(value.length>1024||/[\s\\\u0000-\u001f]/u.test(value))return null;
 // Same-origin files must live in the static audio folder; remote audio uses HTTPS.
 if(/^\/audio\/[a-zA-Z0-9_/-]+\.(mp3|ogg|oga|wav|m4a|aac|flac|opus)$/i.test(value)&&!value.includes('..'))return value;
 try{const u=new URL(value);if(u.protocol!=='https:'||!u.hostname||u.username||u.password||u.hash||u.href.length>1024)return null;return u.href}catch{return null}
}
export function cleanProfile(old,patch){
 const p={...old};if(!patch||typeof patch!=='object'||Array.isArray(patch))return p;
 for(const k of ['bannerVi','bannerEn'])if(typeof patch[k]==='string'&&patch[k].trim())p[k]=patch[k].trim().slice(0,160);
 for(const k of ['countdown','particles','lanterns','musicEnabled'])if(typeof patch[k]==='boolean')p[k]=patch[k];
 for(const k of ['primary','accent'])if(typeof patch[k]==='string'&&(/^#[0-9a-f]{6}$/i.test(patch[k])||patch[k]===''))p[k]=patch[k];
 if(['full','light','off'].includes(patch.animation))p.animation=patch.animation;
 if(Number.isFinite(patch.volume))p.volume=Math.max(0,Math.min(100,Math.round(patch.volume)));
 if(typeof patch.musicUrl==='string'){const u=validMusicUrl(patch.musicUrl);if(u!==null)p.musicUrl=u}
 return p
}
export function allProfiles(config={}){
 const out=Object.fromEntries(THEME_IDS.map(k=>[k,defaultProfile(k)]));
 // Legacy banner/holiday switches were Tet-only, even when another theme was selected.
 const legacy={bannerVi:config.bannerVi,bannerEn:config.bannerEn,countdown:config.countdown,particles:config.petals,lanterns:config.lanterns};
 out.tet=cleanProfile(out.tet,legacy);
 const active=THEME_IDS.includes(config.theme)?config.theme:'tet';
 out[active]=cleanProfile(out[active],{primary:config.primary,accent:config.accent,animation:config.animation});
 for(const k of THEME_IDS)out[k]=cleanProfile(out[k],config.themeProfiles?.[k]);
 return out
}
export function themeProfile(config,theme){return allProfiles(config)[theme]||defaultProfile('tet')}
