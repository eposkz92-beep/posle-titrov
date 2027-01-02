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
 const savedKey='etv:agenda'
 let all=[],loading=true,failed=false,month='',selected='',busy=false,lastChecked=0
 let responses={},counts={},plans=new Set(),member=false,pending=new Map()
 const upcoming=()=>all.filter(e=>e.end>Date.now())
 const isGoing=id=>pending.has(id)?pending.get(id).yes:plans.has(id)
 const planCount=id=>pending.has(id)?pending.get(id).count:(counts[id]||0)
 // plain: the button as a guest sees it, for the slide saved until the next visit.
 function control(e,plain=false){
  const yes=!plain&&isGoing(e.id),n=plain?0:planCount(e.id),busy=!plain&&pending.has(e.id)
  return '<button type="button" class="rsvp" data-going="'+e.id+'" aria-pressed="'+yes+'"'+(busy?' aria-busy="true"':'')+'>'+(yes?'✓ Я приду':'Я приду')+(n>0?' <span aria-label="Планируют прийти">· '+n+'</span>':'')+'</button>'
 }
 function groupPaired(list){
  const groups=[],byShared=new Map()
  for(const e of list){
   const key=e.poster&&e.link?e.poster+'|'+e.link:''
   if(key&&byShared.has(key)){byShared.get(key).push(e);continue}
   const g=[e]
   groups.push(g)
   if(key)byShared.set(key,g)
  }
  return groups
 }
 function meetingBody(e,withLink=true){
  const tone=clubInfo[e.index][1]
  const weekday=new Date(e.date+'T12:00:00Z').toLocaleDateString('ru',{weekday:'long',timeZone:'UTC'})
  const shortDate=new Date(e.date+'T12:00:00Z').toLocaleDateString('ru',{day:'numeric',month:'long',timeZone:'UTC'})
  return '<div class="programText" style="--accent:'+tone+'"><div class="meetingMeta"><time datetime="'+e.date+'T'+e.time+':00+05:00">'+shortDate+', '+weekday+' · '+e.time+'</time><a class="meetingClub" href="#club-'+e.index+'">'+esc(e.club)+'</a></div><h3>'+esc(e.title)+'</h3>'+
  '<p>'+[e.year,e.estimated?'':duration(e.min),e.description].filter(Boolean).map(esc).join(' · ')+'</p><div class="actions">'+control(e)+
  (withLink&&e.link?'<a class="meetingLink" href="'+esc(e.link)+'" target="_blank" rel="noopener">Анонс</a>':'')+'</div></div>'
 }
 function card(e){
  const tone=clubInfo[e.index][1]
  return '<article class="meeting" style="--accent:'+tone+'"><div class="programPoster">'+(e.poster?'<img src="'+esc(e.poster)+'" alt="" loading="lazy">':clubEmblem(e.index))+'</div>'+meetingBody(e,true)+'</article>'
 }
 function pairedCard(group){
  if(group.length===1)return card(group[0])
  const first=group[0],tone=clubInfo[first.index][1]
  return '<article class="meeting meetingPaired" style="--accent:'+tone+'"><div class="programPoster"><img src="'+esc(first.poster)+'" alt="" loading="lazy"></div><div class="pairedItems">'+
   group.map((e,i)=>meetingBody(e,i===group.length-1)).join('')+'</div></article>'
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
  if(!loading&&typeof showMeetings==='function')showMeetings((weekend.length?weekend:events.slice(0,2)).slice(0,4))
  $('program').innerHTML=sorted.length?groupPaired(sorted).map(pairedCard).join(''):events.length?'<p class="noDateMatch">На выбранные даты встреч пока нет. <button type="button" data-day="" class="all">Показать все</button></p>':empty()
  grid()
  const alerts=[]
  for(const e of all.filter(e=>isGoing(e.id))){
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
  renderClubDates()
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
   try{localStorage.setItem(savedKey,JSON.stringify(all))}catch{}
  }catch{
   if(!failed){failed=true;loading=false;render()}
  }finally{busy=false}
 }
 // Meetings known before the slow sources answer: the last visit's list, else the site's own agenda.json.
 async function openEarly(){
  let list=[]
  try{list=JSON.parse(localStorage.getItem(savedKey))||[]}catch{}
  if(!list.some(e=>e.end>Date.now())){
   const data=await early.agenda
   list=(Array.isArray(data?.rows)?data.rows:[]).map(normalize).filter(Boolean).sort((a,b)=>a.start-b.start)
  }
  if(!loading||!list.length)return
  all=list;loading=false;month='';render()
 }
 function init(){
  render();openEarly();refresh()
  let clock=''
  setInterval(()=>{
   if(document.hidden)return
   const next=all.map(e=>+(e.start<=Date.now())+(e.end<=Date.now())).join('')+today()
   if(clock!==next){clock=next;render()}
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
  const b=ev.target.closest('[data-month],[data-day],[data-going]')
  if(!b)return
  const d=b.dataset
  if(d.month){
   const m=new Date(month+'-01T12:00:00Z');m.setUTCMonth(m.getUTCMonth()+Number(d.month))
   month=m.toISOString().slice(0,7);selected=month;render();return
  }
  if('day' in d){selected=d.day;if(!selected)month=(upcoming()[0]?.date||today()).slice(0,7);render();return}
  const e=all.find(x=>x.id===d.going)
  if(!e)return
  if(!member){
   if(!window.etvAccount?.openForProgram){navigate('profile');return}
   window.etvAccount.openForProgram();return
  }
  if(pending.has(e.id))return
  const remove=plans.has(e.id)
  const targetCount=Math.max(0,(counts[e.id]||0)+(remove?-1:1))
  pending.set(e.id,{yes:!remove,count:targetCount})
  render()
  try{
   await window.etvAccount.togglePlan(e,remove)
   if(plans.has(e.id)===remove){
    if(remove)plans.delete(e.id);else plans.add(e.id)
    counts[e.id]=targetCount
   }
   pending.delete(e.id)
   render()
  }catch{
   pending.delete(e.id)
   render()
   const live=document.querySelector('[data-going="'+e.id+'"]')
   const box=live?.closest('.actions')
   if(box){
    box.querySelector('.planError')?.remove()
    box.insertAdjacentHTML('beforeend','<span class="planError" role="alert">Не удалось сохранить. Попробуйте снова.</span>')
   }
  }
 })
 return {sheet,init,render,refresh,upcoming,card,control,groupPaired,connected:()=>!failed&&!loading,events:()=>all,today,
  update(session,ids,numbers,feedback={}){responses=feedback;member=session;if(!session)pending.clear();plans=new Set(ids);counts=numbers;render()}}
})()
