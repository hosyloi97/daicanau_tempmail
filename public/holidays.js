// Vietnamese local civil dates, UTC+7; table 2026–2045.
// Sources: https://amlichvn.net/en/festivals/tet-nguyen-dan/
// https://amlichvn.net/en/festivals/mid-autumn-festival/
// Source checked 2026-12-14. Extend these factual dates before 2045 ends.
const LUNAR_DATES={
 tet:['02-17','02-06','01-26','02-13','02-02','01-23','02-11','01-31','02-19','02-08','01-28','02-15','02-04','01-24','02-12','02-01','01-22','02-10','01-30','02-17'],
 midautumn:['09-25','09-15','10-03','09-22','09-12','10-01','09-19','09-08','09-26','09-16','10-04','09-24','09-13','10-02','09-20','09-09','09-28','09-17','10-05','09-25']
};
const DAY=86400000,TZ=7*3600000;
export function nextHoliday(theme,at=Date.now()){
 if(!['tet','midautumn','christmas'].includes(theme)||!Number.isFinite(at))return null;
 const year=new Date(at+TZ).getUTCFullYear();
 for(let y=year;y<=year+1;y++){
  const day=theme==='christmas'?'12-25':LUNAR_DATES[theme]?.[y-2026];
  if(!day)continue;
  const iso=y+'-'+day,stamp=Date.parse(iso+'T00:00:00+07:00');
  // On the local holiday, keep the greeting/countdown at zero. Roll forward at next midnight.
  if(at<stamp+DAY)return {date:iso,year:y,stamp,today:at>=stamp,remaining:Math.max(0,stamp-at)};
 }
 return null;
}
export function countdownUnits(remaining){const n=Math.floor(Math.max(0,remaining)/1000);return [Math.floor(n/86400),Math.floor(n/3600)%24,Math.floor(n/60)%60,n%60]}
