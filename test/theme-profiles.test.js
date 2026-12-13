import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {allProfiles,defaultMusic,validMusicUrl,defaultProfile,THEME_IDS} from '../public/theme-profiles.js';
import {nextHoliday,countdownUnits} from '../public/holidays.js';
import {config,sanitizeConfig,saveConfig} from '../src/config.js';
import {DEFAULT_CONFIG} from '../src/defaults.js';
const date=s=>Date.parse(s+'T00:00:00+07:00');
test('six independent profiles and V2 legacy Tet banner preserve admin values',()=>{
 const old={...DEFAULT_CONFIG,theme:'christmas',bannerVi:'Tết của tôi',bannerEn:'My New Year',primary:'#123456',animation:'light'};
 const p=allProfiles(old);assert.equal(Object.keys(p).length,6);assert.equal(p.tet.bannerVi,'Tết của tôi');assert.equal(p.christmas.bannerVi,'Giáng sinh an lành!');assert.equal(p.christmas.bannerEn,'Merry Christmas!');assert.equal(p.christmas.primary,'#123456');
 assert.equal(p.midautumn.countdown,true);assert.equal(p.christmas.particles,true);assert.equal(p.classic.countdown,false);assert.ok(THEME_IDS.every(id=>p[id].musicEnabled&&p[id].volume===28));
 const changed=sanitizeConfig({...old,themeProfiles:p},{theme:'midautumn',themeProfiles:{christmas:{bannerVi:'Giáng sinh của tôi!',musicUrl:'https://example.com/audio.mp3',volume:36}}});
 const after=allProfiles(changed);assert.equal(after.tet.bannerVi,'Tết của tôi');assert.equal(after.christmas.bannerVi,'Giáng sinh của tôi!');assert.equal(after.midautumn.bannerVi,'Trung thu đoàn viên!');assert.equal(after.christmas.volume,36);assert.equal(after.christmas.musicUrl,'https://example.com/audio.mp3');
});
test('invalid profile data and non-HTTPS custom music are rejected, valid audio paths accepted',()=>{
 for(const v of ['http://example.com/a.mp3','javascript:alert(1)','data:audio/wav,foo','//example.com/a.mp3','/api/mine','/audio/../secret.mp3','https://user:pass@host/a.mp3','https://a.com/a#hash'])assert.equal(validMusicUrl(v),null,v);
 assert.equal(validMusicUrl('/audio/custom/song.mp3'),'/audio/custom/song.mp3');assert.equal(validMusicUrl('https://example.com/a.ogg?key=1'),'https://example.com/a.ogg?key=1');assert.equal(validMusicUrl(''),'');
 const result=sanitizeConfig(DEFAULT_CONFIG,{themeProfiles:{christmas:{volume:999,primary:'url(x)',musicUrl:'javascript:evil',bannerEn:'',countdown:'false'},unknown:{volume:0}}});
 const p=result.themeProfiles;assert.equal(p.christmas.volume,100);assert.equal(p.christmas.primary,'');assert.equal(p.christmas.musicUrl,'');assert.equal(p.christmas.bannerEn,'Merry Christmas!');assert.equal(p.christmas.countdown,true);assert.equal(p.unknown,undefined);assert.equal(defaultMusic('dark'),'/audio/dark.mp3');
});
test('Christmas countdown uses Vietnam time and rolls to next year after holiday',()=>{
 assert.equal(nextHoliday('christmas',date('2026-12-14')).date,'2026-12-25');
 assert.equal(nextHoliday('christmas',date('2026-12-25')).remaining,0);
 assert.equal(nextHoliday('christmas',date('2026-12-25')+86399999).today,true);
 assert.equal(nextHoliday('christmas',date('2026-12-26')).date,'2027-12-25');
 assert.deepEqual(countdownUnits(90061000),[1,1,1,1]);
});
test('Vietnamese lunar holiday countdown rolls across years, including different dates from China',()=>{
 assert.equal(nextHoliday('midautumn',date('2026-12-14')).date,'2027-09-15');
 assert.equal(nextHoliday('midautumn',date('2027-09-16')).date,'2028-10-03');
 assert.equal(nextHoliday('midautumn',date('2034-01-01')).date,'2034-09-26');
 assert.equal(nextHoliday('tet',date('2026-12-14')).date,'2027-02-06');
 assert.equal(nextHoliday('tet',date('2027-02-07')).date,'2028-01-26');
 assert.equal(nextHoliday('midautumn',date('2045-10-01')),null);
 assert.equal(nextHoliday('classic',date('2026-12-14')),null);
});
test('D1 settings JSON persists independent profiles, scheduling and legacy history without migration',async()=>{
 const sqlite=new DatabaseSync(':memory:');sqlite.exec("CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);CREATE TABLE theme_history(id TEXT PRIMARY KEY,value TEXT,created_at INTEGER);");
 sqlite.prepare('INSERT INTO settings VALUES (?,?)').run('site',JSON.stringify({theme:'christmas',bannerVi:'Tết cũ',bannerEn:'Old new year',brand:'My mail'}));
 const db={prepare(sql){return {bind(...args){return {async first(){return sqlite.prepare(sql).get(...args)||null},async run(){return sqlite.prepare(sql).run(...args)}}}}}};
 const previous=await config(db);assert.equal(previous.themeProfiles.tet.bannerVi,'Tết cũ');assert.equal(previous.themeProfiles.christmas.bannerEn,'Merry Christmas!');
 const result=await saveConfig(db,{theme:'christmas',themeProfiles:{christmas:{bannerEn:'My Christmas',volume:22},midautumn:{bannerVi:'Trăng sáng'}}});
 assert.equal(result.brand,'My mail');assert.equal(result.themeProfiles.christmas.bannerEn,'My Christmas');assert.equal(result.themeProfiles.midautumn.bannerVi,'Trăng sáng');
 const scheduled=await saveConfig(db,{scheduleTheme:'midautumn',scheduleAt:Date.now()-1000});assert.equal(scheduled.theme,'midautumn');assert.equal(scheduled.themeProfiles.christmas.volume,22);assert.equal(scheduled.themeProfiles.tet.bannerVi,'Tết cũ');
 assert.equal(sqlite.prepare('SELECT count(*) n FROM theme_history').get().n,2);
});
