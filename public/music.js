import {$,t,ls,save,icon} from './util.js?v=3.1';
import {defaultMusic,validMusicUrl} from './theme-profiles.js';
export const soundPreference=()=>ls('dcm_music','on')!=='off';
export const userVolume=()=>{const raw=ls('dcm_music_volume','');const v=Number(raw);return raw!==''&&Number.isFinite(v)?Math.max(0,Math.min(100,v)):null};
let audio=null,theme='',profile=null,source='',started=false,pending=false,blocked=false,fallback=false,previewing=false,generation=0;
function player(){
 if(audio)return audio;
 audio=new Audio();audio.loop=true;audio.preload='none';
 audio.addEventListener('playing',()=>{started=true;pending=false;blocked=false;draw()});
 audio.addEventListener('pause',()=>{started=false;draw()});
 audio.addEventListener('error',()=>{
  pending=false;started=false;
  if(profile&&profile.musicUrl&&!fallback&&source!==defaultMusic(theme)){fallback=true;setSource(defaultMusic(theme));tryPlay()}
  else {blocked=true;draw()}
 });
 return audio
}
function setSource(url){generation++;source=url;started=false;pending=false;blocked=false;const a=player();a.pause();a.src=url;draw()}
function shouldPlay(){return profile?.musicEnabled&&soundPreference()&&!previewing&&!document.hidden}
function tryPlay(){
 if(!shouldPlay()||pending||started)return;
 const a=player(),job=generation;pending=true;draw();
 let result;try{result=a.play()}catch{pending=false;blocked=true;draw();return}
 Promise.resolve(result).then(()=>{if(job!==generation)return;pending=false;if(!shouldPlay())a.pause();else{started=true;blocked=false}draw()}).catch(()=>{if(job!==generation)return;pending=false;started=false;blocked=true;draw()});
}
export function syncMusic(id,p){
 const previous=theme,oldSource=profile?.musicUrl;theme=id;profile=p;
 const a=player();a.volume=(userVolume()??p.volume)/100;
 const desired=validMusicUrl(p.musicUrl)||defaultMusic(id);
 if(previous!==id||oldSource!==p.musicUrl||!source){fallback=false;setSource(desired)}
 if(shouldPlay())tryPlay();else{generation++;pending=false;a.pause();draw()}
}
function setEnabled(value){save('dcm_music',value?'on':'off');if(value){if(profile)tryPlay()}else{generation++;pending=false;started=false;player().pause()}draw()}
export function setUserVolume(value){if(value===null)save('dcm_music_volume','');else save('dcm_music_volume',String(Math.max(0,Math.min(100,Number(value)||0))));if(profile)player().volume=(userVolume()??profile.volume)/100;draw()}
export function musicButton(){return '<button class="iconbtn music-toggle" type="button" data-music-toggle aria-label="'+t('Nhạc nền','Background music')+'" title="'+t('Nhạc nền','Background music')+'">'+icon('music')+'</button>'}
export function draw(){
 const text= !profile?.musicEnabled?t('Nhạc nền đã tắt bởi Admin','Music disabled by admin'):!soundPreference()?t('Bật nhạc nền','Enable music'):started?t('Tắt nhạc nền','Mute music'):blocked?t('Bấm để phát nhạc','Click to play music'):t('Nhạc nền đang chờ phát','Music waiting to play');
 document.querySelectorAll('[data-music-toggle]').forEach(b=>{b.disabled=!profile?.musicEnabled;b.setAttribute('aria-label',text);b.setAttribute('aria-pressed',String(started));b.title=text;b.innerHTML=icon(started?'volume':'volume-off');b.classList.toggle('active',started)});
 const toggle=$('#music-setting');if(toggle){toggle.checked=soundPreference();toggle.disabled=!profile?.musicEnabled}
 const volume=$('#music-volume');if(volume){volume.value=String(userVolume()??profile?.volume??28);const v=$('#music-volume-label');if(v)v.textContent=volume.value+'%'}
}
export function bindMusicSettings(){
 const toggle=$('#music-setting'),volume=$('#music-volume'),reset=$('#music-reset');
 if(toggle)toggle.onchange=()=>setEnabled(toggle.checked);
 if(volume)volume.oninput=()=>setUserVolume(volume.value);
 if(reset)reset.onclick=()=>setUserVolume(null);
 draw()
}
export function pauseForPreview(paused){previewing=paused;if(!profile)return;if(paused){generation++;pending=false;started=false;player().pause()}else if(shouldPlay())tryPlay();draw()}
export function initMusic(){
 document.addEventListener('click',e=>{
  if(e.target.closest('[data-music-toggle]')){
   if(!profile?.musicEnabled)return;
   if(previewing){stopPreview();setEnabled(false);return}
   // If autoplay is blocked, a deliberate click starts playback. Clicking during
   // pending/playing pauses; an explicit off choice persists across visits.
   if(!soundPreference())setEnabled(true);
   else if(started||pending)setEnabled(false);
   else tryPlay();
   draw();return;
  }
  if(shouldPlay()&&(!started&&!pending))tryPlay()
 });
 document.addEventListener('keydown',e=>{if(!e.repeat&&shouldPlay()&&!started&&!pending)tryPlay()});
 document.addEventListener('visibilitychange',()=>{if(!profile)return;if(document.hidden){if(previewing)stopPreview();generation++;pending=false;started=false;player().pause()}else tryPlay()});
 window.addEventListener('storage',e=>{if(['dcm_music','dcm_music_volume'].includes(e.key)&&profile)syncMusic(theme,profile)});
}
let previewPlayer=null,previewJob=0;
export function stopPreview(){
 const a=previewPlayer;previewPlayer=null;previewJob++;
 if(a){a.pause();a.removeAttribute('src');a.load()}
 if(previewing)pauseForPreview(false);
}
export async function previewTrack(url,volume){
 stopPreview();const job=++previewJob;pauseForPreview(true);
 const a=new Audio(url);previewPlayer=a;a.volume=Math.max(0,Math.min(100,volume))/100;a.loop=true;
 try{await a.play();if(job!==previewJob)a.pause();return job===previewJob}
 catch(e){if(job===previewJob)stopPreview();throw e}
}
