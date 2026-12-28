import fs from 'node:fs';
import {findCover} from './openlibrary.mjs';
import {mergeVkIntoJournal,isScreenedInJournal} from './vk-sync.mjs';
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
const wdHeaders={'User-Agent':'Karaganda-eTV/1.0 (https://kinoclub-etv.web.app/#contacts)'};
const regionRu=new Intl.DisplayNames(['ru'],{type:'region'});
const countryOverrides={US:'США',GB:'Великобритания',KR:'Корея Южная',KP:'КНДР',SU:'СССР',CZ:'Чехия',TW:'Тайвань',HK:'Гонконг',IR:'Иран',TR:'Турция',AE:'ОАЭ',ZA:'ЮАР'};
const enCountryCode={'United States':'US','United States of America':'US','United Kingdom':'GB','Romania':'RO','Norway':'NO','France':'FR','Finland':'FI','Denmark':'DK','Sweden':'SE','Brazil':'BR','Germany':'DE','Italy':'IT','Spain':'ES','Japan':'JP','South Korea':'KR','Canada':'CA','Poland':'PL','Russia':'RU','Soviet Union':'SU','Australia':'AU','New Zealand':'NZ','Iran':'IR','Mexico':'MX','Argentina':'AR','Belgium':'BE','Netherlands':'NL','Austria':'AT','Switzerland':'CH','Ireland':'IE','Czech Republic':'CZ','India':'IN','China':'CN','Hong Kong':'HK','Taiwan':'TW','Turkey':'TR','Greece':'GR','Hungary':'HU','Portugal':'PT','Israel':'IL','Kazakhstan':'KZ'};
function ruCountry(code,name){
 const iso=code&&/^[A-Z]{2}$/.test(code)?code:enCountryCode[name];
 if(iso&&countryOverrides[iso])return countryOverrides[iso];
 if(iso)try{return regionRu.of(iso)||name}catch{}
 return name||''
}
function clip(text,max=520){
 const s=String(text||'').replace(/\s+/g,' ').trim();
 if(s.length<=max)return s;
 const cut=s.slice(0,max-1);
 const sent=cut.match(/^(.+[.!?])\s+[^.!?]*$/);
 if(sent&&sent[1].length>=max*0.55)return sent[1];
 return cut.replace(/\s+\S*$/,'').replace(/[,:;—–-]+$/,'')+'…'
}
async function mirrorTmdbPoster(posterUrlOrPath,tmdbId){
 if(!tmdbId)return '';
 const file='public/posters/tm-'+tmdbId+'.jpg';
 if(fs.existsSync(file))return 'posters/tm-'+tmdbId+'.jpg';
 const url=/^https:\/\//.test(posterUrlOrPath)?posterUrlOrPath:/^\/[\w.-]+\.jpg$/.test(posterUrlOrPath)?'https://image.tmdb.org/t/p/w500'+posterUrlOrPath:'';
 if(!url)return '';
 try{
  const res=await fetch(url,{signal:AbortSignal.timeout(15000)});
  if(!res.ok)return '';
  const buf=Buffer.from(await res.arrayBuffer());
  if(buf.length<2000||buf.length>600000||buf[0]!==0xff||buf[1]!==0xd8||buf[2]!==0xff)return '';
  fs.mkdirSync('public/posters',{recursive:true});
  fs.writeFileSync(file,buf);
  return 'posters/tm-'+tmdbId+'.jpg'
 }catch{return ''}
}
const roundScore=v=>{const n=Number(v);return n>0&&n<=10?Math.round(n*10)/10:null};
async function fetchRatings(tmdbId,typ,ext={}){
 let imdbId=/^tt\d{5,12}$/.test(ext.imdb_id||'')?ext.imdb_id:null;
 let kpId=null;
 try{
  const prop=typ==='tv'?'P4983':'P4947';
  const where=imdbId?`{ ?item wdt:P345 "${imdbId}" } UNION { ?item wdt:${prop} "${tmdbId}" }`:`?item wdt:${prop} "${tmdbId}"`;
  const q=`SELECT ?kp ?imdb WHERE { ${where} . OPTIONAL { ?item wdt:P2603 ?kp } OPTIONAL { ?item wdt:P345 ?imdb } } LIMIT 4`;
  const r=await fetch('https://query.wikidata.org/sparql?format=json&query='+encodeURIComponent(q),{headers:wdHeaders,signal:AbortSignal.timeout(6000)});
  if(r.ok){
   const rows=(await r.json()).results?.bindings||[];
   const kpRow=rows.find(x=>/^[1-9]\d{0,9}$/.test(x.kp?.value||''));
   const imRow=rows.find(x=>/^tt\d{5,12}$/.test(x.imdb?.value||''));
   if(kpRow)kpId=kpRow.kp.value;
   if(!imdbId&&imRow)imdbId=imRow.imdb.value;
  }
 }catch{}
 let kp=null,imdb=null;
 if(kpId){
  try{
   const r=await fetch('https://rating.kinopoisk.ru/'+kpId+'.xml',{signal:AbortSignal.timeout(5000)});
   if(r.ok){
    const xml=await r.text();
    kp=roundScore(xml.match(/<kp_rating\b[^>]*>([\d.]+)<\/kp_rating>/)?.[1]);
    imdb=roundScore(xml.match(/<imdb_rating\b[^>]*>([\d.]+)<\/imdb_rating>/)?.[1]);
   }
  }catch{}
 }
 if(!imdb&&imdbId){
  try{
   const r=await fetch('https://v3-cinemeta.strem.io/meta/'+(typ==='tv'?'series':'movie')+'/'+imdbId+'.json',{signal:AbortSignal.timeout(5000)});
   if(r.ok){
    const meta=(await r.json()).meta;
    if(meta?.imdb_id===imdbId)imdb=roundScore(meta.imdbRating);
   }
  }catch{}
 }
 const out={};
 if(kpId)out.id=Number(kpId);
 if(kp!=null)out.kp=kp;
 if(imdb!=null)out.imdb=imdb;
 if(imdbId)out.imdbId=imdbId;
 return out
}
function loadArchiveSigs(){
 const sigs=new Set();
 try{
  const src=fs.readFileSync('public/data.js','utf8');
  const start=src.indexOf('const films=')+12,end=src.indexOf(';const events=');
  if(start>=12&&end>start){
   for(const f of JSON.parse(src.slice(start,end))){
    if(f.source?.length===3)sigs.add(JSON.stringify([f.club,...f.source]));
   }
  }
 }catch{}
 return sigs
}
async function extra(r,secret,knownTm=null){
 const [,club,title,,year]=r,typ=club==='ТВ-клуб'?'tv':'movie';
 if(/Книжный|Философский/.test(club)){const hit=await findCover(title,r[3]);return hit?{cover:hit.cover}:{}}
 if(!secret)throw Error("Missing TMDB secret");if(!knownTm&&(!/^(\d{4})/.test(year)||/^Фестивал/.test(title)))return {};
 async function api(path,query={}){
  let url=new URL('https://api.themoviedb.org/3/'+path);url.search=new URLSearchParams({api_key:secret,language:'ru-RU',...query});
  const res=await fetch(url,{signal:AbortSignal.timeout(6500)});if(!res.ok)throw Error('enrichment');return res.json()
 }
 let hitId=knownTm||null;
 if(!hitId){
  const candidates=[title];
  const noQuotes=title.replace(/[«»"„“”]/g,'').replace(/\s+/g,' ').trim();
  if(noQuotes&&noQuotes!==title)candidates.push(noQuotes);
  const stripped=title.replace(/\s*\([^)]*\)\s*/g,' ').replace(/\s+/g,' ').trim();
  if(stripped&&!candidates.includes(stripped))candidates.push(stripped);
  const paren=title.match(/\(([^)]{2,60})\)/)?.[1]?.trim();
  if(paren&&!/^\d{4}$/.test(paren)&&!candidates.includes(paren))candidates.push(paren);
  const targetYear=Number(year.slice(0,4));
  for(const q of candidates){
   const list=(await api('search/'+typ,{query:q})).results||[];
   const byName=list.filter(x=>[x.title,x.name,x.original_title,x.original_name].some(n=>n&&norm(n)===norm(q)));
   const exact=byName.filter(x=>Number((x.release_date||x.first_air_date||'').slice(0,4))===targetYear);
   if(exact.length===1){hitId=exact[0].id;break}
   const near=byName.filter(x=>{const y=Number((x.release_date||x.first_air_date||'').slice(0,4));return y&&Math.abs(y-targetYear)<=1});
   if(near.length===1){hitId=near[0].id;break}
  }
 }
 if(!hitId)return {};
 let m=await api(typ+'/'+hitId,{append_to_response:'credits,external_ids'});
 const poster=await mirrorTmdbPoster(m.poster_path,m.id);
 const scores=await fetchRatings(m.id,typ,m.external_ids||{});
 return {tm:m.id,tv:typ==='tv',summary:clip(m.overview||''),actors:(m.credits?.cast||[]).slice(0,5).map(x=>x.name),min:m.runtime||null,genres:m.genres.map(x=>x.name),countries:(m.production_countries||[]).map(x=>ruCountry(x.iso_3166_1,x.name)).filter(Boolean),...(poster?{poster}:{}),...scores}
}
async function refreshSeason(env,rows){
 const seasonFile='public/season.json';
 if(!fs.existsSync(seasonFile))return null;
 let data;
 try{data=JSON.parse(fs.readFileSync(seasonFile,'utf8'))}catch{return null}
 if(!Array.isArray(data?.items))return null;
 const kept=data.items.filter(item=>!isScreenedInJournal(item,rows));
 const out=[];
 for(const item of kept){
  const next={...item};
  const needsPoster=!next.poster||/^https:\/\/image\.tmdb\.org\//.test(next.poster);
  const needsEnrich=!next.tm||needsPoster||(next.kp==null&&next.imdb==null);
  if(needsEnrich&&env.TMDB_API_KEY&&(next.year||next.tm)){
   try{
    const enriched=await extra(['',next.club||'Киноклуб',next.title,next.dir||'',String(next.year||'')],env.TMDB_API_KEY,next.tm||null);
    if(Object.keys(enriched).length){
     Object.assign(next,{
      ...enriched,
      dir:next.dir||'',
      summary:enriched.summary||next.summary||'',
      countries:enriched.countries?.length?enriched.countries:(next.countries||[]),
      poster:enriched.poster||next.poster||''
     });
    }
   }catch{}
  }
  if(next.countries?.length)next.countries=next.countries.map(c=>ruCountry('',c));
  out.push(next);
 }
 const updated={...data,checked:new Date().toISOString(),items:out};
 fs.writeFileSync(seasonFile,JSON.stringify(updated,null,2)+'\n');
 return out.length;
}
async function refresh(env,previous){
 const res=await fetch(source,{redirect:'follow',signal:AbortSignal.timeout(22000),headers:{'Cache-Control':'no-cache'}});
 if(!res.ok)throw Error('source');
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Almaty'}).format(new Date());
 let {rows,notes,skipped}=parse(await res.text(),day);
 let vkExtras={},vkBySlot={};
 if(fs.existsSync('vk-journal.json')){
  try{
   const vk=JSON.parse(fs.readFileSync('vk-journal.json','utf8'));
   for(const e of vk.entries||[])if(e.row?.length===5&&e.extras)vkBySlot[e.row[0]+'|'+e.row[1]]=e.extras;
   const merged=mergeVkIntoJournal({rows,extras:{}},vk.entries,day);
   rows=merged.rows;vkExtras=merged.extras;
  }catch{}
 }
 if(previous&&rows.length<previous.rows.length-4)throw Error('unexpected deletion');
 const archiveSigs=loadArchiveSigs();
 let extras={},budget=25;
 for(let r of rows){
  const k=JSON.stringify(r),slot=r[0]+'|'+r[1],sig=JSON.stringify([r[1],r[2],r[3],r[4]]);
  const fallback=vkExtras[k]||vkBySlot[slot]||{};
  if(archiveSigs.has(sig)&&!vkExtras[k])continue;
  const prev=previous?.extras[k];
  const needsRepair=prev&&( /^https:\/\/image\.tmdb\.org\//.test(prev.poster||'') || (prev.countries||[]).some(c=>enCountryCode[c]) || (prev.tm&&prev.kp==null&&prev.imdb==null) );
  if(prev&&Object.keys(prev).length&&!needsRepair&&(prev.tm||!env.TMDB_API_KEY||/Книжный|Философский/.test(r[1]))){
   extras[k]={...fallback,...prev};
  }else if(needsRepair&&prev.tm){
   const fixed={...fallback,...prev};
   if(/^https:\/\/image\.tmdb\.org\//.test(fixed.poster||'')){
    const local=await mirrorTmdbPoster(fixed.poster,fixed.tm);
    if(local)fixed.poster=local;
   }
   if(fixed.countries?.length)fixed.countries=fixed.countries.map(c=>ruCountry('',c));
   if(fixed.kp==null&&fixed.imdb==null)Object.assign(fixed,await fetchRatings(fixed.tm,fixed.tv?'tv':'movie',{imdb_id:fixed.imdbId}));
   extras[k]=fixed;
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
const seasonCount=await refreshSeason(process.env,result.rows);
console.log({...stamp(result),...(seasonCount!=null?{season:seasonCount}:{})});
