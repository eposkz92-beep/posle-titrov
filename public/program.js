const clubAgenda=(()=>{
 const sheet='https://docs.google.com/spreadsheets/d/14NaAI3hntfdKOO17KJG_jgS72u61d3or6XGkrQeuMfY'
 const instagram='https://www.instagram.com/kinoclub_karaganda/'
 const day=ms=>new Date(ms+18000000).toISOString().slice(0,10)
 const stamp=(date,time='00:00')=>Date.parse(date+'T'+time+':00+05:00')
 const today=()=>day(Date.now())
 const safeURL=(value,poster=false)=>{
  if(!value)return ''
  if(poster&&/^(?:posters(?:\/books)?|gallery)\/[\w.-]+\.(?:webp|jpe?g)$/.test(value))return value
  try{
   const url=new URL(value)
   if(url.protocol==='https:'&&!url.username&&!url.password&&(poster?/^image\.tmdb\.org$/:/^(?:www\.)?(instagram\.com|vk\.(ru|com)|youtu\.be|youtube\.com)$/).test(url.hostname))return url.href
  }catch{}
  return ''
 }
 function csv(text){
  let rows=[],row=[],cell='',q=false
  for(let i=0;i<=text.length;i++){
   let c=text[i]??'\n'
   if(c==='"'){if(q&&text[i+1]==='"'){cell+='"';i++}else q=!q}
   else if(!q&&(c===','||c==='\n')){row.push(cell.trim());cell='';if(c==='\n'){rows.push(row);row=[]}}
   else if(c!=='\r')cell+=c
  }
  if(q||rows[0]?.[0]!=='Дата'||rows[0]?.[10]!=='Статус')throw Error('Нет листа «Афиша»')
  return rows.slice(1)
 }
 function iso(s){
  const date=String(s).replace(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/,(_,d,m,y)=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'))
  return /^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(stamp(date))&&day(stamp(date))===date?date:''
 }
 function normalize([d,t,club,title,year,min,description,poster,link,publish,status,id]){
  const date=iso(d),index=clubInfo.findIndex(c=>c[0]===club)
  if(!date||index<0||!title||status!=='Готово'||(publish&&(!iso(publish)||iso(publish)>today())))return
  const time=String(t||'').replace(/^(\d):/,'0$1:').replace(/^(\d\d:\d\d):00$/,'$1')
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return
  const start=stamp(date,time)
  const match=films.find(f=>f.title.toLowerCase()===title.toLowerCase()&&(!year||+year===f.year)&&!!f.book===[1,7].includes(index))
  const minutes=+min>0&&+min<=1440?Math.round(+min):(match?.min||120)+30
  const key=id||date+'-'+index+'-'+time.replace(':','')
  if(!/^[a-zA-Z0-9_-]{1,60}$/.test(key)||key in Object.prototype)return
  return {id:key,date,time,club,title:title.slice(0,210),year:String(year||match?.year||'').slice(0,4),index,start,end:start+60000*minutes,min:minutes,description:String(description||'').slice(0,700),poster:safeURL(poster,true)||match?.poster||'',link:safeURL(link),estimated:!(+min>0&&+min<=1440)}
 }
 let all=[],loading=true,failed=false,month='',selected='',busy=false,lastChecked=0
 let responses={},counts={},plans=new Set(),member=false
 const upcoming=()=>all.filter(e=>e.end>Date.now())
 const calendarDate=t=>new Date(t).toISOString().replace(/[:-]|\.\d{3}/g,'')
 function calendar(e){
  const quote=s=>s.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&')
  const list=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//eTV//Karaganda//RU','BEGIN:VEVENT','UID:'+e.id+'@kinoclub-etv.web.app','DTSTAMP:'+calendarDate(Date.now()),'DTSTART:'+calendarDate(e.start),'DTEND:'+calendarDate(e.end),'SUMMARY:'+quote(e.title+' · '+e.club),'LOCATION:'+quote('Караганда, ул. Ермекова, 28'),'DESCRIPTION:'+quote('Бывший колледж Кунаева. От входа налево по коридору. '+e.description),'BEGIN:VALARM','TRIGGER:-PT1H','ACTION:DISPLAY','DESCRIPTION:Киноклуб eTV','END:VALARM','END:VEVENT','END:VCALENDAR','']
  const a=document.createElement('a')
  // RFC 5545 folds lines by octets, including multibyte Russian text.
  const encoder=new TextEncoder()
  const lines=list.map(line=>{
   let size=0,out=''
   for(const char of line){
    const bytes=encoder.encode(char).length
    if(size+bytes>75){out+='\r\n ';size=1}
    size+=bytes;out+=char
   }
   return out
  })
  a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}))
  a.download='eTV-'+e.date+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 }
 function control(e){
  const yes=plans.has(e.id),n=counts[e.id]
  return '<button type="button" class="rsvp" data-going="'+e.id+'" aria-pressed="'+yes+'">'+(yes?'✓ Я приду':'Я приду')+(n>0?' <span aria-label="Планируют прийти">· '+n+'</span>':'')+'</button>'
 }
 function card(e){
  const tone=clubInfo[e.index][1]
  const weekday=new Date(e.date+'T12:00:00Z').toLocaleDateString('ru',{weekday:'long',timeZone:'UTC'})
  const shortDate=new Date(e.date+'T12:00:00Z').toLocaleDateString('ru',{day:'numeric',month:'long',timeZone:'UTC'})
  return '<article class="meeting" style="--accent:'+tone+'"><div class="programPoster">'+(e.poster?'<img src="'+esc(e.poster)+'" alt="" loading="lazy">':clubEmblem(e.index))+'</div><div class="programText"><div class="meetingMeta"><time datetime="'+e.date+'T'+e.time+':00+05:00">'+shortDate+', '+weekday+' · '+e.time+'</time><a class="meetingClub" href="#club-'+e.index+'">'+esc(e.club)+'</a></div><h3>'+esc(e.title)+'</h3>'+
  '<p>'+[e.year,e.estimated?'':duration(e.min),e.description].filter(Boolean).map(esc).join(' · ')+'</p><div class="actions">'+control(e)+'<button type="button" class="addCal" data-cal="'+e.id+'">В календарь</button>'+
  (e.link?'<a class="meetingLink" href="'+esc(e.link)+'" target="_blank" rel="noopener">Анонс</a>':'')+'</div></div></article>'
 }
 function empty(){
  return '<div class="noShows"><div><strong>'+(loading?'Загружаем афишу…':failed?'Афиша временно недоступна':'Ближайших встреч пока нет')+'</strong><p>По субботам собирается киноклуб, по воскресеньям — книжный, артхаус и другие направления.</p></div><a class="all" href="'+instagram+'" target="_blank" rel="noopener">Анонсы в Instagram</a></div>'
 }
 function grid(){
  const first=new Date(month+'-01T12:00:00Z')
  const n=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()
  const active=new Set(upcoming().map(e=>e.date))
  const label=first.toLocaleDateString('ru',{month:'long',year:'numeric',timeZone:'UTC'}).replace(/\s*г\.?$/i,'')
  let cells='<span></span>'.repeat((first.getUTCDay()+6)%7)
  for(let d=1;d<=n;d++){
   const key=month+'-'+String(d).padStart(2,'0')
   cells+='<button type="button" aria-label="'+dateText(key)+'" data-day="'+key+'" '+(active.has(key)?'':'disabled')+' aria-pressed="'+(selected===key)+'">'+d+'</button>'
  }
  $('dates').innerHTML='<div class="row"><button type="button" data-month="-1" aria-label="Предыдущий месяц">‹</button><b>'+label+'</b><button type="button" data-month="1" aria-label="Следующий месяц">›</button></div><div class="week">'+['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=>'<span>'+x+'</span>').join('')+cells+'</div>'+(selected?'<button type="button" data-day="" class="all resetDate">Показать все встречи</button>':'')
 }
 function render(){
  const events=upcoming(),now=Date.now()
  if(!month)month=(events[0]?.date||today()).slice(0,7)
  const sorted=events.filter(e=>!selected||e.date.startsWith(selected))
  const fri=new Date(today()+'T12:00Z').getUTCDay()
  const sun=day(stamp(today())+((7-fri)%7)*86400000)
  const weekend=events.filter(e=>e.date<=sun&&e.start>=stamp(sun)-86400000)
  $('nextMeet').querySelector('h2').textContent=weekend.length?'На этих выходных':'Ближайшие встречи'
  $('nextTimer').hidden=!events.length
  const nearest=weekend.length?weekend:events.slice(0,2)
  $('nextList').innerHTML=nearest.length?nearest.map(card).join(''):empty()
  if(!loading&&typeof showMeetings==='function')showMeetings(nearest.slice(0,3))
  $('program').innerHTML=sorted.length?sorted.map(card).join(''):events.length?'<p class="noDateMatch">На выбранные даты встреч пока нет. <button type="button" data-day="" class="all">Показать все</button></p>':empty()
  grid()
  const alerts=[]
  for(const e of all.filter(e=>plans.has(e.id))){
   if(e.end>now){
    alerts.push((now>=e.start?'Уже идёт':e.date===today()?'Сегодня':e.date===day(now+86400000)?'Завтра':dateText(e.date))+' · '+e.time+' — '+esc(e.title))
   }else{
    const work=films.find(f=>f.date===e.date&&f.club===e.club&&clean(f.title)===clean(e.title))
    const done=Object.hasOwn(responses,e.id)
    if(!done)alerts.push('Были на встрече «'+esc(e.title)+'»? <button class="all" data-answer="'+e.id+'">Подтвердить и оценить</button> <button data-skip="'+e.id+'">Не был(а)</button>')
    else if(!work)alerts.push('«'+esc(e.title)+'» · Посещение подтверждено. После сверки журнала здесь можно будет добавить отметку в коллекцию. <button class="all" data-undo="'+e.id+'">Отменить</button>')
    else if(!window.etvAccount?.attended(work.idx)||responses[e.id]&&!window.etvAccount?.marks(work.idx)?.score)alerts.push('«'+esc(e.title)+'» · <button class="all" data-transfer="'+e.id+'" data-index="'+work.idx+'">Перенести в коллекцию</button>')

   }
  }
  $('notices').innerHTML=alerts.length?'<small>Мои встречи</small>'+alerts.map(x=>'<p>'+x+'</p>').join(''):''
  $('programReminder').innerHTML=alerts.length?'<a href="#agenda">Мои встречи · '+alerts.length+'</a><p>'+alerts[0]+'</p>':''
  renderClubDates();countdown()
 }
 async function loadAgendaJson(read){
  const host=typeof location!=='undefined'?location.hostname:''
  const bases=host&&!host.endsWith('.github.io')&&!/^(localhost|127\.0\.0\.1)$/.test(host)?['https://eposkz92-beep.github.io/posle-titrov/','./']:['./']
  let best=null
  await Promise.all(bases.map(async b=>{
   try{
    const r=await read(b+'agenda.json')
    if(!r.ok)return
    const data=JSON.parse(await r.text())
    if(!Array.isArray(data?.rows))return
    if(!best||(data.checked||'')>(best.checked||''))best=data
   }catch{}
  }))
  return best?.rows||null
 }
 async function refresh(){
  if(busy)return
  busy=true
  try{
   const url=sheet+'/gviz/tq?tqx=out:csv&gid=261213&headers=1&range=A1:L500'
   const read=src=>fetch(src,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)})
   let sheetRows=null,sheetOk=false
   const [sheetResult,vkRows]=await Promise.all([
    (async()=>{
     try{
      // A missing gid may return the first tab. Validate its header before reading any rows.
      if(!lastChecked)csv(await (await read(url.replace('L500','L1'))).text())
      const response=await read(url)
      if(!response.ok)throw Error('sheet')
      return csv(await response.text())
     }catch{return null}
    })(),
    loadAgendaJson(read)
   ])
   if(sheetResult!==null){sheetRows=sheetResult;sheetOk=true}
   const vkOk=vkRows!==null
   if(!sheetOk&&!vkOk)throw Error('agenda')
   lastChecked=Date.now()
   const map=new Map(),bySlot=new Map(),canceled=new Set()
   const cutoff=Date.now()-45*86400000
   for(const row of vkRows||[]){
    const e=normalize(row)
    if(e&&e.end>cutoff){map.set(e.id,e);bySlot.set(e.date+'|'+e.index,e.id)}
   }
   for(const row of sheetRows||[]){
    const date=iso(row[0]),idx=clubInfo.findIndex(c=>c[0]===row[2])
    if(date&&idx>=0&&row[10]==='Отмена')canceled.add(date+'|'+idx)
    const e=normalize(row)
    if(e&&e.end>cutoff){
     const prevId=bySlot.get(e.date+'|'+e.index)
     if(prevId&&prevId!==e.id)map.delete(prevId)
     map.set(e.id,e);bySlot.set(e.date+'|'+e.index,e.id)
    }
   }
   for(const slot of canceled){
    const prevId=bySlot.get(slot)
    if(prevId&&prevId.startsWith('vk-'))map.delete(prevId)
   }
   const next=[...map.values()].sort((a,b)=>a.start-b.start)
   if(loading||failed||JSON.stringify(next)!==JSON.stringify(all)){
    if(!all.length&&!selected)month=''
    all=next;failed=false;loading=false;render();window.etvAccount?.watchProgram?.(all)
   }
  }catch{
   if(!failed){failed=true;loading=false;render()}
  }finally{busy=false}
 }
 function countdown(){
  const item=upcoming()[0]
  if(!item){$('nextTimer').hidden=true;return}
  const mins=Math.ceil((item.start-Date.now())/60000)
  if(mins>7*1440){$('nextTimer').hidden=true;return}
  $('nextTimer').hidden=false
  const parts=[Math.floor(mins/1440)+' дн.',Math.floor(mins%1440/60)+' ч',mins%60+' мин'].filter(x=>x[0]!=='0')
  $('nextTimer').textContent=mins<=0?'Встреча уже идёт':'До начала — '+parts.join(' ')
 }
 function init(){
  render();refresh()
  let clock=''
  setInterval(()=>{
   if(document.hidden)return
   const next=all.map(e=>+(e.start<=Date.now())+(e.end<=Date.now())).join('')+today()
   if(clock!==next){clock=next;render()}else countdown()
  },30000)
  setInterval(()=>{if(!document.hidden)refresh()},120000)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();if(Date.now()-lastChecked>30000)refresh()}})
  $('detail').addEventListener('close',render)
 }
 document.addEventListener('click',async ev=>{
  const answer=ev.target.closest('[data-answer],[data-undo],[data-skip],[data-transfer],[data-confirm-event]')
  if(answer&&member){
   const d=answer.dataset
   const e=all.find(x=>x.id===(d.answer||d.undo||d.skip||d.transfer||d.confirmEvent))
   if(!e||e.end>Date.now())return
   if(d.answer){
    dialog('<h2>'+esc(e.title)+'</h2><p>'+dateText(e.date)+' · '+esc(e.club)+'</p><label>Оценка <select id="answerScore"><option value="0">Без оценки</option>'+Array.from({length:10},(_,i)=>'<option value="'+(10-i)+'">'+((10-i)/2).toLocaleString('ru')+' из 5</option>').join('')+'</select></label><p>Организаторам видно только число подтверждений. Перенести посещение и оценку в коллекцию можно после появления встречи в журнале.</p><button class="btn" data-confirm-event="'+e.id+'">Подтвердить посещение</button>')
    return
   }
   answer.disabled=true
   try{
    if(d.transfer)await window.etvAccount.transfer(e.id,+d.index)
    else if(d.skip)await window.etvAccount.togglePlan(e,true)
    else await window.etvAccount.respond(e,d.undo?null:+$('answerScore').value)
    if(d.confirmEvent)$('detail').close()
   }catch{answer.textContent='Повторить сохранение'}
   finally{answer.disabled=false}
   return
  }
  const b=ev.target.closest('[data-month],[data-day],[data-going],[data-cal]')
  if(!b)return
  const d=b.dataset
  if(d.month){
   const m=new Date(month+'-01T12:00:00Z');m.setUTCMonth(m.getUTCMonth()+Number(d.month))
   month=m.toISOString().slice(0,7);selected=month;render();return
  }
  if('day' in d){selected=d.day;if(!selected)month=(upcoming()[0]?.date||today()).slice(0,7);render();return}
  const e=all.find(x=>x.id===(d.going||d.cal))
  if(!e)return
  if(d.cal){calendar(e);return}
  if(!member){
   if(!window.etvAccount?.openForProgram){navigate('profile');return}
   window.etvAccount.openForProgram();return
  }
  b.disabled=true
  try{await window.etvAccount.togglePlan(e,plans.has(e.id))}
  catch{b.closest('.actions').querySelector('.planError')?.remove();b.insertAdjacentHTML('afterend','<span class="planError" role="alert">Не удалось сохранить. Попробуйте снова.</span>')}
  finally{b.disabled=false}
 })
 return {sheet,init,render,refresh,upcoming,card,connected:()=>!failed&&!loading,events:()=>all,today,
  update(session,ids,numbers,feedback={}){responses=feedback;member=session;plans=new Set(ids);counts=numbers;render()}}
})()
