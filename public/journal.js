const archive=films.slice(),signature=r=>JSON.stringify([r[1],r[2],r[3],r[4]]),original=new Map(),byTitle=new Map();
for(let f of archive){
 const row=[f.date,f.club,...f.source];
 original.set(JSON.stringify(row),f);
 byTitle.set(signature(row),f)
}
function mergeJournal(data){
 if(!data?.rows?.length)return;
 const list=data.rows.map(r=>{
  const [date,club,title,dir,year]=r,code=JSON.stringify(r),base=original.get(code)||byTitle.get(signature(r));
  const y=year.match(/^(1\d{3}|20\d{2})/);
  if(base)return {...base,date,originalSample:original.has(code)&&!!base.originalSample,dir:dir.startsWith(base.dir)&&dir.length>base.dir.length?dir:base.dir};
  return {date,club,title,dir,year:y?+y[1]:null,book:['Книжный клуб','Философский клуб'].includes(club),genres:[],countries:[],poster:'',...data.extras?.[code]}
 });
 films.splice(0,films.length,...list);
}
let milestones=[];
function journalUI(data){
 milestones=data?.notes||[];
 events.splice(0,events.length,...films.map(f=>[f.date,f.club]));
 const digits=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
 const last=films.at(-1).date.split('-').reverse().join('.');
 const stats=[new Set(films.map(f=>f.date)).size,films.filter(f=>!f.book&&f.club!=='ТВ-клуб').length,films.filter(f=>f.club==='Книжный клуб').length];
 const word=(n,f)=>f[n%10===1&&n%100!==11?0:n%10>=2&&n%10<=4&&(n%100<10||n%100>=20)?1:2];
 document.querySelector('#teaserText').textContent='С 9 февраля 2013 года клуб собирался '+digits(stats[0])+' '+word(stats[0],['день','дня','дней'])+'. За это время было '+digits(stats[1])+' '+word(stats[1],['кинопоказ','кинопоказа','кинопоказов'])+' и '+digits(stats[2])+' '+word(stats[2],['встреча','встречи','встреч'])+' книжного клуба.';
 document.querySelector('#stats small').textContent='Журнал встреч с 09.02.2013 по '+last;
 const time=data?new Date(data.checked).toLocaleString('ru',{timeZone:'Asia/Almaty',dateStyle:'short',timeStyle:'short'}):'';
 document.querySelector('#checked').textContent=time?'Сверено с журналом '+time:'Сохранённая версия журнала от '+last;
}
const feed=location.hostname.endsWith('.github.io')?'./':'https://eposkz92-beep.github.io/posle-titrov/';
const cacheKey='etv-karaganda:journal:v1';
async function getJson(url){
 const res=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000)});
 if(!res.ok)throw Error('Journal unavailable');
 return res.json()
}
async function loadJournal(){
 let data;
 const candidates=[];
 try{candidates.push(JSON.parse(localStorage.getItem(cacheKey)))}catch{}
 // The site's own copy is already on its way. The Pages copy is only waited for when that one fails.
 const mirror=feed==='./'?Promise.resolve(null):getJson(feed+'journal.json').catch(()=>null);
 const own=await early.journal;
 candidates.push(own||await mirror);
 for(const candidate of candidates.filter(x=>x?.rows?.length>=1100&&Date.parse(x.checked)).sort((a,b)=>Date.parse(b.checked)-Date.parse(a.checked))){
   try{mergeJournal(candidate);data=candidate;break}catch{}
 }
 if(data)try{localStorage.setItem(cacheKey,JSON.stringify(data))}catch{}
 journalUI(data);
 mirror.then(newer=>{
  if(!(newer?.rows?.length>=1100)||!(Date.parse(newer.checked)>(Date.parse(data?.checked)||0)))return
  try{localStorage.setItem(cacheKey,JSON.stringify(newer))}catch{}
  document.getElementById('refresh').hidden=false
 });
 const app=document.createElement('script');app.src='app.js';document.body.append(app);
 setInterval(async()=>{try{const current=await getJson(feed+'status.json');if(!data||current.checked>data.checked)document.getElementById('refresh').hidden=false}catch{}},900000)
}
loadJournal()
