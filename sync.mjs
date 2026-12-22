import fs from 'node:fs';
import {findCover} from './openlibrary.mjs';
import {mergeVkIntoJournal} from './vk-sync.mjs';
const source='https://docs.google.com/spreadsheets/d/'+process.env.SHEET_ID+'/export?format=csv&gid=0&range=A:F';
const clubs=['Киноклуб','Книжный клуб','Артхаус-клуб','Аниме-клуб','Хоррор-клуб','ТВ-клуб','Мульт-клуб','Философский клуб','Ностальжи-клуб'];
function csv(text){
 let rows=[],row=[],s='',quoted=false;
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n';
  if(c==='"'){if(quoted&&text[i+1]==='"'){s+='"';i++}else quoted=!quoted}
  else if(!quoted&&(c===','||c==='\n')){row.push(s.trim());s='';if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}}
  else if(c!=='\r')s+=c
 }
 if(quoted)throw Error('csv');
 return rows
}
function parse(text,day){
 const data=csv(text),head=data.shift();
 if(head?.length!==6||head[5]!=='Примечание'||head[0]!=='Дата'||!head[1].startsWith('Название')||head[4]!=='Клуб')throw Error('header');
 const notes=new Map();
 let rows=[],seen=new Set(),skipped=0;
 for(const [date,title,author,year,club,note] of data){
  if(!title||!date||!club)continue;
  let m=date.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if(!m||!clubs.includes(club)){skipped++;continue}
  const iso=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
  if(iso>day||iso<'2013-02-09'||!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso)continue;
  if(note){
   const label=note.replace(/,\s*инициатор.*$/iu,'')
    .replace(/^у Коли был юбилей.*/i,'Отмечали 25-летие участника клуба')
    .replace(/^Отмечали день рождения Сергея.*/i,'Отмечали день рождения участника клуба')
    .replace(/^Отмечали день рождение киноклуба.*/i,'Праздновали два дня рождения — киноклуба и одной из участниц')
    .replace(/^С января 2026 по июнь 2026.*/,'На первое полугодие 2026 года у журнала сменился редактор')
    .replace(/^Алексей принес фильмоскоп.*/,'Принесли фильмоскоп и смотрели диафильмы')
    .replace(/^(смотрели два фильма в один день|в один день смотрели два фильма)$/i,'Два фильма за один день')
    .replace('100-ая прочитанная книга в Книжном клубе','Сотая книга Книжного клуба')
    .replace('Отмечали 1000-ую встречу в Клубе!','Тысячная встреча клуба')
    .replace('2025.10.11 умерла Дайан Китон','Памяти Дайан Китон (11.10.2025)')
    .replace('Умер Дэвид Линч','Памяти Дэвида Линча')
    .replace('ДР Киноклуба','день рождения Киноклуба')
    .replace('кинотератр','кинотеатр').slice(0,600);
   if(!notes.has(iso))notes.set(iso,{lines:new Set(),titles:[]});
   notes.get(iso).titles.push(title);
   notes.get(iso).lines.add(label[0].toUpperCase()+label.slice(1))
  }
  let row=[iso,club,title,author,year],id=JSON.stringify(row);
  if(!seen.has(id)){rows.push(row);seen.add(id)}
 }
 if(rows.length<1100||!rows.some(r=>r[0]==='2013-02-09'&&r[2]==='Седьмая печать'))throw Error('partial');
 return {notes:[...notes].sort(([a],[b])=>a.localeCompare(b)).map(([date,{lines,titles}])=>({date,lines:[...lines],titles})),rows:rows.sort((a,b)=>a[0].localeCompare(b[0])),skipped}
}
const norm=x=>x.toLowerCase().replaceAll('ё','е').replace(/[^\p{L}\p{N}]/gu,'');
async function extra(r,secret){
 const [,club,title,,year]=r,typ=club==='ТВ-клуб'?'tv':'movie';
 if(/Книжный|Философский/.test(club)){const hit=await findCover(title,r[3]);return hit?{cover:hit.cover}:{}}
 if(!secret)throw Error("Missing TMDB secret");if(!/^(\d{4})/.test(year)||/^Фестивал/.test(title))return {};
 async function api(path,query={}){
  let url=new URL('https://api.themoviedb.org/3/'+path);url.search=new URLSearchParams({api_key:secret,language:'ru-RU',...query});
  const res=await fetch(url,{signal:AbortSignal.timeout(6500)});if(!res.ok)throw Error('enrichment');return res.json()
 }
 const found=(await api('search/'+typ,{query:title})).results.filter(x=>[x.title,x.name,x.original_title,x.original_name].some(n=>n&&norm(n)===norm(title))&&(x.release_date||x.first_air_date||'').slice(0,4)===year.slice(0,4));
 if(found.length!==1)return {};
 let m=await api(typ+'/'+found[0].id,{append_to_response:'credits'});
 return {tm:m.id,tv:typ==='tv',summary:(m.overview||'').slice(0,390),actors:(m.credits?.cast||[]).slice(0,5).map(x=>x.name),min:m.runtime||null,genres:m.genres.map(x=>x.name),countries:(m.production_countries||[]).map(x=>x.name),poster:/^\/[\w.-]+\.jpg$/.test(m.poster_path)?'https://image.tmdb.org/t/p/w500'+m.poster_path:''}
}
async function refresh(env,previous){
 const res=await fetch(source,{redirect:'follow',signal:AbortSignal.timeout(22000),headers:{'Cache-Control':'no-cache'}});
 if(!res.ok)throw Error('source');
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Almaty'}).format(new Date());
 let {rows,notes,skipped}=parse(await res.text(),day);
 let vkExtras={};
 if(fs.existsSync('vk-journal.json')){
  try{
   const vk=JSON.parse(fs.readFileSync('vk-journal.json','utf8'));
   const merged=mergeVkIntoJournal({rows,extras:{}},vk.entries,day);
   rows=merged.rows;vkExtras=merged.extras;
  }catch{}
 }
 if(previous&&rows.length<previous.rows.length-4)throw Error('unexpected deletion');
 let extras={},budget=10;
 for(let r of rows){
  if(r[0]<='2026-12-06'&&!vkExtras[JSON.stringify(r)])continue;
  const k=JSON.stringify(r);
  const fallback=vkExtras[k]||{};
  if(previous?.extras[k]&&Object.keys(previous.extras[k]).length&&(previous.extras[k].tm||!env.TMDB_API_KEY||/Книжный|Философский/.test(r[1]))){
   extras[k]={...fallback,...previous.extras[k]};
  }else if(budget-->0){
   let enriched={};
   try{enriched=await extra(r,env.TMDB_API_KEY)}catch{}
   extras[k]={...fallback,...enriched};
  }else if(Object.keys(fallback).length){
   extras[k]=fallback;
  }
 }
 const result={checked:new Date().toISOString(),through:day,rows,notes,extras,skipped};
 return result
}
const stamp=r=>({checked:r.checked,count:r.rows.length,last:r.rows.at(-1)[0],skipped:r.skipped});
const file='public/journal.json';
const previous=JSON.parse(fs.readFileSync(file,'utf8'));
if(!/^[A-Za-z0-9_-]{20,100}$/.test(process.env.SHEET_ID||''))throw Error('Missing sheet identifier');
const result=await refresh(process.env,previous);
if(result.skipped) throw Error('Invalid club or date in '+result.skipped+' entries');
fs.writeFileSync(file,JSON.stringify(result));
fs.writeFileSync('public/status.json',JSON.stringify(stamp(result)));
console.log(stamp(result));
