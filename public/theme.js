import {WORKSPACE_PALETTES,setWorkspacePalette} from './workspace-palette.js?v=3.1';
import {$,t,ls,esc} from './util.js?v=3.1';
import {themeProfile} from './theme-profiles.js';
import {nextHoliday,countdownUnits} from './holidays.js';
import {syncMusic} from './music.js';
export const themes=[['tet','Tết Nguyên đán','Lunar New Year','🏮'],['classic','Classic Green','Classic Green','✉'],['dark','Midnight Dark','Midnight Dark','☾'],['blue','Modern Blue','Modern Blue','◆'],['midautumn','Trung Thu','Mid-Autumn','🌕'],['christmas','Giáng sinh','Christmas','❄']].map(([id,vi,en,symbol])=>[id,vi,en,WORKSPACE_PALETTES[id].primary,WORKSPACE_PALETTES[id].accent,symbol]);
export function themeCards(current){return '<div class="theme-grid">'+themes.map(([id,vi,en,c,a,s])=>'<button type="button" class="theme-card '+(current===id?'active':'')+'" data-theme-choice="'+id+'"><span class="sample" style="background:'+c+';border-bottom:6px solid '+a+'">'+s+'</span><strong>'+esc(t(vi,en))+'</strong></button>').join('')+'</div>'}
export function activeTheme(c){const local=ls('dcm_theme');return c.allowPersonalTheme&&themes.some(x=>x[0]===local)?local:c.theme||'tet'}
export function motion(c){const p=themeProfile(c,activeTheme(c));return p.animation==='off'?'off':ls('dcm_motion',p.animation||'full')}
export function applyTheme(c){
 const theme=activeTheme(c),p=themeProfile(c,theme),m=motion(c),root=document.documentElement;root.dataset.theme=theme;root.dataset.motion=m;
 const palette=setWorkspacePalette(root,theme,p);
 // Keep navigation and generic action buttons on the same theme. In the
 // mailbox itself, semantic text colors use dedicated contrast-safe tokens.
 for(const [name,color] of Object.entries({'--primary':palette.primary,'--primary2':palette.deep,'--accent':palette.accent,'--onprimary':palette.on}))root.style.setProperty(name,color);
 const decor=$('#decor');decor.replaceChildren();
 if(p.particles&&m!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const total=m==='light'?8:theme==='christmas'?28:18;
  for(let i=0;i<total;i++){const particle=document.createElement('span');particle.className=theme==='christmas'?'snowflake':theme==='midautumn'?'moon-spark':'petal '+(i%3===0?'pink':'');particle.style.setProperty('--x',((i*19.3)%100)+'vw');particle.style.setProperty('--delay',(-i*1.27)+'s');particle.style.setProperty('--size',(.45+(i%5)*.15));particle.style.setProperty('--dur',(7+i%6)+'s');decor.append(particle)}
 }
 syncMusic(theme,p);
}
const festive={
 tet:{vi:'Tết Nguyên đán',en:'Lunar New Year',subVi:'An khang thịnh vượng · Vạn sự như ý',subEn:'Wishing you prosperity and good fortune',image:'/assets/goat.svg'},
 midautumn:{vi:'Tết Trung thu',en:'Mid-Autumn Festival',subVi:'Trăng tròn sum vầy · Đêm hội đèn lồng',subEn:'Moonlit reunions · A festival of lanterns',image:'/assets/midautumn.svg'},
 christmas:{vi:'Giáng sinh',en:'Christmas',subVi:'Bình an · Yêu thương · Hạnh phúc',subEn:'Peace · Love · Joy',image:'/assets/christmas.svg'}
};
export function banner(c){
 const id=activeTheme(c),p=themeProfile(c,id),spec=festive[id],holiday=spec&&nextHoliday(id),title=themes.find(x=>x[0]===id);
 const seasonal=!!spec,year=holiday?.year;
 let kicker=seasonal?t(id==='tet'&&year===2027?'Xuân Đinh Mùi':spec.vi,spec.en)+(year?' · '+year:''):t(title?.[1]||'Daicanau Mail',title?.[2]||'Daicanau Mail');
 const countdownHtml=seasonal&&p.countdown&&holiday?'<div class="holiday-count"><div id="holiday-date" class="holiday-date"></div><div id="countdown" class="countdown" data-holiday="'+id+'" aria-label="'+t('Đếm ngược ngày lễ','Holiday countdown')+'"></div></div>':'';
 const artwork=seasonal&&id==='tet'&&year!==2027?'<span class="season-symbol" aria-hidden="true">🧧</span>':seasonal?'<img class="mascot" src="'+spec.image+'" alt="">':'';
 return '<section class="festive-banner season-'+id+(seasonal?'':' neutral-banner')+'"><div class="festive-copy"><div id="season-kicker" class="banner-kicker">'+esc(kicker)+'</div><h2>'+esc(t(p.bannerVi,p.bannerEn))+'</h2>'+(seasonal?'<p>'+esc(t(spec.subVi,spec.subEn))+'</p>':'')+'</div>'+countdownHtml+artwork+(seasonal&&p.lanterns?'<span class="lantern"></span><span class="lantern second"></span>':'')+'</section>';
}
export function countdown(){
 const node=$('#countdown');if(!node)return;const id=node.dataset.holiday,holiday=nextHoliday(id);if(!holiday){node.closest('.holiday-count')?.remove();return}
 const spec=festive[id],labels=[t('Ngày','Days'),t('Giờ','Hours'),t('Phút','Min'),t('Giây','Sec')];
 const units=countdownUnits(holiday.remaining);
 node.innerHTML=units.map((v,i)=>'<span class="count-unit"><b>'+String(v).padStart(2,'0')+'</b><small>'+labels[i]+'</small></span>').join('');
 const dateNode=$('#holiday-date');if(dateNode)dateNode.textContent=holiday.today?t('Hôm nay!','Today!'):t('Đến ngày ','Until ')+new Intl.DateTimeFormat(t('vi-VN','en-GB'),{dateStyle:'medium',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(holiday.stamp));
 const kicker=$('#season-kicker');if(kicker)kicker.textContent=t(id==='tet'&&holiday.year===2027?'Xuân Đinh Mùi':spec.vi,spec.en)+' · '+holiday.year;
}
export function celebrate(c,kind='mail'){
 const id=activeTheme(c);if(!festive[id]||motion(c)==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const icons=id==='christmas'?['❄','🎁','✨']:id==='midautumn'?['🌕','🏮','✨']:kind==='register'?['✨','🎆','🌸']:['🧧','✨','🌸'];
 for(let i=0;i<8;i++){const p=document.createElement('span');p.className='party';p.textContent=icons[i%3];p.style.setProperty('--x',20+i*8+'vw');p.style.setProperty('--y',55+(i%3)*5+'vh');document.body.append(p);setTimeout(()=>p.remove(),1450)}
}
