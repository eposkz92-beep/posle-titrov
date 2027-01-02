archive.forEach((f,i)=>f.idx=-i-1);
const $=id=>document.getElementById(id),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),clean=s=>s.toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]/g,''),dateText=s=>new Date(s+'T12:00').toLocaleDateString('ru',{day:'numeric',month:'long',year:'numeric'}),duration=n=>n?(Math.floor(n/60)?Math.floor(n/60)+' ч ':'')+(n%60?n%60+' мин':''):'',fmt=n=>n.toLocaleString('ru'),uniq=a=>[...new Set(a)],dec=f=>f.year?Math.floor(f.year/10)*10+'-е':'',byId=id=>films.find(f=>f.id===id)||archive.find(f=>f.id===id);
const groups=new Map();
films.forEach((f,i)=>{f.idx=i;f.key=(f.id&&(!f.tv||!f.title.match(/сезон|Коломбо|Королевство|зеркало/i))?f.id:null)||[clean(f.title),f.year,clean(f.dir),f.year?'':i].join('|');if(!groups.has(f.key))groups.set(f.key,[]);groups.get(f.key).push(f)});
const latest=films.findLast(f=>!f.book&&!f.tv&&f.club!=='ТВ-клуб'&&f.year&&!/^Фестивал/i.test(f.title))
const firstFilm=byId(425)
const photoCount=photoAlbums.reduce((n,a)=>n+a.pics.length,0)
const highlights=[
 {title:'Киноклуб eTV',tag:'Караганда, с 2013 года',img:'gallery/n2-0.webp',photo:true,
 text:'По субботам и воскресеньям собираемся в Караганде: смотрим кино, читаем книги и потом долго обсуждаем.',
 actions:'<a href="#films" class="btn">Открыть каталог</a><a class="btn secondary" href="#agenda">Афиша</a><button class="btn secondary" data-site="show"><i class="play"></i>Презентация</button>'},
 {title:'Фотохроника',tag:fmt(photoCount)+' фото с 2013 года',img:'gallery/n8-0.webp',photo:true,
 text:'Показы, выезды и дни рождения клуба. Альбомы разложены по годам.',
 actions:'<a href="#photos" class="btn">Смотреть альбомы</a>'},
 {title:'Статистика',tag:'Всё, что смотрели с 2013 года',img:'show/b38.jpg',
 text:'Сколько фильмов было за год, каких режиссёров смотрели чаще всего, из каких стран кино. И все памятные даты клуба по порядку.',
 actions:'<button class="btn" data-site="overview">К графикам</button><button class="btn secondary" data-site="life">Линия жизни</button>'},
 {title:latest.title,tag:'Последний показ: '+dateText(latest.date),img:latest.poster||'bg27.webp',film:latest,poster:!!latest.poster,
 text:[latest.dir,latest.club].filter(Boolean).join(' · ')},
 {title:firstFilm.title,tag:'Первый показ: '+dateText(firstFilm.date),img:'bg0.webp',film:firstFilm,
 text:'Рыцарь играет в шахматы со Смертью. С этого фильма Бергмана клуб и начался.'}
]
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)')
let keyboardAction=false,sceneRequest=0
document.addEventListener('keydown',()=>{keyboardAction=true},true)
document.addEventListener('pointerdown',()=>{keyboardAction=false},true)
document.addEventListener('click',e=>{keyboardAction=e.detail===0},true)
function allowMotion(){return !keyboardAction&&!motionPreference.matches}
const hero=document.querySelector('.hero'),autoSlide=$('autoSlide')
let paused=motionPreference.matches,inView=false,clockId,slideIndex=0,shownSlide=null
function cue(){
 clearTimeout(clockId)
 autoSlide.title=paused?'Запустить слайд-шоу':'Приостановить слайд-шоу'
 autoSlide.setAttribute('aria-label',autoSlide.title)
 autoSlide.classList.toggle('paused',paused)
 hero.classList.remove('playing')
 if(!shownSlide||paused||!inView||document.hidden||$('home').hidden||!$('theater').hidden||document.querySelector('dialog[open]')||$('feature').contains(document.activeElement))return
 void hero.offsetWidth
 hero.classList.add('playing')
 clockId=setTimeout(()=>feature(meetingsNext?0:(slideIndex+1)%highlights.length),8000)
}
autoSlide.onclick=()=>{paused=!paused;cue()}
motionPreference.addEventListener('change',()=>{paused=motionPreference.matches;cue()})
new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;cue()}).observe(hero)
new MutationObserver(cue).observe($('theater'),{attributes:true,attributeFilter:['hidden']})
document.addEventListener('visibilitychange',cue)
document.addEventListener('toggle',e=>{if(e.target.matches?.('dialog'))cue()},true)
$('feature').addEventListener('focusin',cue)
$('feature').addEventListener('focusout',()=>queueMicrotask(cue))
function slideButtons(){
 const list=document.createElement('div')
 list.append(...highlights.map((item,j)=>{
  const button=document.createElement('button')
  button.title=item.title
  button.setAttribute('aria-label',button.title)
  button.dataset.site='feature';button.dataset.num=j
  button.style.backgroundImage='url("'+(item.photo?item.img.replace('.webp','-cover.webp'):item.img)+'")'
  return button
 }))
 selectButton(list,0)
 return list
}
function drawSlideButtons(){
 const list=slideButtons()
 // early.js may have drawn the same buttons already.
 if(list.innerHTML!==early.buttons)$('slides').replaceChildren(...list.childNodes)
 early.buttons=''
}
// Upcoming meetings open the carousel, one slide each, on the main colour of the club's own poster.
let meetingCount=0,meetingKey='',meetingsNext=false,slideChosen=false
const meetingSlides=new Map()
async function loadImage(src){
 const shown=$('feature').querySelector('.sheet img')
 const image=shown?.getAttribute('src')===src?shown:new Image()
 if(image!==shown)image.src=src
 await image.decode()
 return image
}
function posterColor(image){
 const canvas=document.createElement('canvas'),w=canvas.width=54,h=canvas.height=66
 const context=canvas.getContext('2d')
 context.drawImage(image,0,0,w,h)
 const data=context.getImageData(0,0,w,h).data,bins=new Map()
 for(let i=0;i<data.length;i+=4){
  const rgb=[data[i],data[i+1],data[i+2]],max=Math.max(...rgb)
  if(max<70)continue
  const code=rgb.map(x=>x>>5).join(),bin=bins.get(code)||{n:0,saturation:0,sum:[0,0,0]}
  bin.n++;bin.saturation+=(max-Math.min(...rgb))/max
  rgb.forEach((x,k)=>{bin.sum[k]+=x})
  bins.set(code,bin)
 }
 const weight=b=>b.saturation*b.saturation/b.n
 const best=[...bins.values()].sort((a,b)=>weight(b)-weight(a))[0]
 // Black and white posters have no colour of their own.
 return best&&best.saturation/best.n>.25?best.sum.map(x=>Math.round(x/best.n)):null
}
async function meetingSlide(e){
 const [,tone]=clubInfo[e.index],badge='club-badge-'+e.index+'.png'
 let img=e.poster||badge,rgb=null
 try{
  const image=await loadImage(img)
  // Remote posters cannot be read from a canvas, so they keep the club colour.
  if(e.poster&&new URL(img,location.href).origin===location.origin)rgb=posterColor(image)
 }catch{img=badge}
 rgb||=[1,3,5].map(i=>parseInt(tone.slice(i,i+2),16))
 const light=rgb.map(x=>(x/=255)<=.03928?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0)
 const day=new Date(e.date+'T12:00:00Z').toLocaleDateString('ru',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})
 const author=e.description.includes(' · ')?e.description.split(' · ')[0]:''
 return {meeting:true,until:e.end,title:e.title,tag:day[0].toUpperCase()+day.slice(1)+', '+e.time,img,
  tint:'rgb('+rgb+')',on:light>.18?'#0b0805':'#fff',text:[author,e.club].filter(Boolean).join('. '),
  actions:plain=>clubAgenda.control(e,plain)+(e.link?'<a class="btn secondary" href="'+esc(e.link)+'" target="_blank" rel="noopener">Анонс</a>':'')}
}
async function pairedMeetingSlide(group){
 if(group.length===1)return meetingSlide(group[0])
 const first=group[0],[,tone]=clubInfo[first.index],badge='club-badge-'+first.index+'.png'
 let img=first.poster||badge,rgb=null
 try{
  const image=await loadImage(img)
  if(first.poster&&new URL(img,location.href).origin===location.origin)rgb=posterColor(image)
 }catch{img=badge}
 rgb||=[1,3,5].map(i=>parseInt(tone.slice(i,i+2),16))
 const light=rgb.map(x=>(x/=255)<=.03928?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0)
 const fmtDate=e=>new Date(e.date+'T12:00:00Z').toLocaleDateString('ru',{day:'numeric',month:'long',timeZone:'UTC'})
 const fmtWeekday=e=>{const w=new Date(e.date+'T12:00:00Z').toLocaleDateString('ru',{weekday:'long',timeZone:'UTC'});return w[0].toUpperCase()+w.slice(1)}
 const sameMonth=group.every(e=>e.date.slice(0,7)===first.date.slice(0,7))
 const sameTime=group.every(e=>e.time===first.time)
 const tag=sameMonth&&sameTime
  ?group.map(e=>Number(e.date.slice(8))).join(' и ')+' '+fmtDate(first).replace(/^\d+\s+/,'')+', '+first.time
  :group.map(e=>fmtDate(e)+', '+e.time).join(' · ')
 const text=group.map(e=>fmtWeekday(e)+', '+e.time+' — '+e.club).join('. ')
 return {meeting:true,until:Math.max(...group.map(e=>e.end)),title:group.map(e=>e.title).join(' · '),tag,img,
  tint:'rgb('+rgb+')',on:light>.18?'#0b0805':'#fff',text,
  actions:()=>'<a class="btn" href="#agenda">Афиша и запись</a>'+(first.link?'<a class="btn secondary" href="'+esc(first.link)+'" target="_blank" rel="noopener">Анонс</a>':'')}
}
// Keeps «Я приду» on the open slide in step with the member's plans.
function refreshGoing(list){
 const button=$('feature').querySelector('[data-going]')
 const e=button&&list.find(e=>e.id===button.dataset.going)
 if(!e||button.outerHTML===clubAgenda.control(e))return
 const focused=button===document.activeElement
 button.outerHTML=clubAgenda.control(e)
 if(focused)$('feature').querySelector('[data-going]').focus({preventScroll:true})
}
async function showMeetings(list){
 refreshGoing(list)
 const grouped=typeof clubAgenda.groupPaired==='function'?clubAgenda.groupPaired(list):list.map(e=>[e])
 const keys=grouped.map(g=>JSON.stringify(g.map(e=>[e.id,e.date,e.time,e.end,e.title,e.poster,e.description,e.link]))),key=keys.join()
 if(key===meetingKey&&shownSlide)return
 meetingKey=key
 const next=await Promise.all(grouped.map((g,i)=>{
  // An unchanged meeting (or paired weekend afisha) keeps its slide without redrawing.
  if(!meetingSlides.has(keys[i]))meetingSlides.set(keys[i],pairedMeetingSlide(g))
  return meetingSlides.get(keys[i])
 }))
 if(key!==meetingKey)return
 const late=shownSlide&&!meetingCount&&next.length&&!slideChosen
 highlights.splice(0,meetingCount,...next)
 meetingCount=next.length
 hero.classList.toggle('hasMeetings',!!meetingCount)
 drawSlideButtons()
 const same=highlights.indexOf(shownSlide)
 if(same<0)feature(0,false,true)
 else{
  // Meetings that arrive late wait for their turn instead of replacing a slide being read.
  if(late)meetingsNext=true
  slideIndex=same;selectButton($('slides'),same);cue()
 }
 refreshGoing(list)
 saveFirstSlide()
}
// early.js paints this copy on the next visit, before the data and scripts arrive.
function saveFirstSlide(){
 const item=highlights[0]
 try{
  if(!item.meeting){localStorage.removeItem('etv:firstSlide');return}
  localStorage.setItem('etv:firstSlide',JSON.stringify({until:item.until,tint:item.tint,on:item.on,html:slideHTML(item,true),buttons:slideButtons().innerHTML}))
 }catch{}
}
function slideHTML(item,plain=false){
 const f=item.film
 const info=f?'<div class="info">'+[f.year,duration(f.min),...f.genres.slice(0,2)].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>':''
 const actions=typeof item.actions==='function'?item.actions(plain):item.actions||'<button class="btn" data-site="details" data-num="'+f.idx+'">О фильме</button><a class="btn secondary" href="#films">Все фильмы</a>'
 return '<div class="enter"><div class="tag">'+esc(item.tag)+'</div><h1 class="'+(item.title.length>(item.meeting?26:16)?'long':'')+'">'+esc(item.title)+'</h1>'+info+'<p>'+esc(item.text)+'</p><div class="actions">'+actions+'</div></div>'+(item.meeting?'<div class="sheet"><img src="'+esc(item.img)+'" alt=""></div>':'')
}
function slideImage(item){
 const image=new Image()
 image.alt=''
 if(item.photo){
  image.sizes='100vw'
  image.srcset=item.img.replace('.webp','-cover.webp')+' 660w, '+item.img+' 1440w'
 }
 image.src=item.img
 return image
}
async function feature(i,manual=false,force=false){
 if(manual)paused=slideChosen=true
 clearTimeout(clockId)
 const request=++sceneRequest,item=highlights[i],scene=$('scene')
 const next=item.meeting?document.createElement('div'):slideImage(item)
 if(item.meeting){next.className='tint';next.style.background=item.tint}
 else next.fetchPriority='high'
 if(item.photo)next.className='clubphoto'
 selectButton($('slides'),i)
 if(scene.firstElementChild){
  if(shownSlide===item){cue();return}
  if(!item.meeting)try{await next.decode()}catch{next.removeAttribute('srcset');next.src='gallery/n2-0.webp'}
  if(request!==sceneRequest)return
  if(!manual&&!force&&(paused||$('feature').contains(document.activeElement))){selectButton($('slides'),slideIndex);cue();return}
 }
 // The meetings may have changed while the picture was loading.
 i=highlights.indexOf(item)
 if(i<0)return
 const painted=!shownSlide&&item.meeting&&slideHTML(item,true)===early.slide
 slideIndex=i
 shownSlide=item
 if(i<meetingCount)meetingsNext=false
 // early.js has already drawn exactly this slide.
 if(painted){cue();return}
 hero.classList.toggle('bill',!!item.meeting)
 if(item.meeting){const root=document.documentElement.style;root.setProperty('--tint',item.tint);root.setProperty('--on',item.on)}
 const animate=allowMotion()
 scene.classList.toggle('still',!animate)
 $('feature').classList.toggle('still',!animate)
 const old=scene.firstElementChild
 scene.replaceChildren(next)
 if(item.poster){next.className='blurred';const cover=next.cloneNode();cover.className='oneSheet';scene.append(cover)}
 if(old&&animate){old.alt='';scene.append(old);const fade=old.animate([{opacity:1},{opacity:0}],{duration:650,fill:'both'});fade.onfinish=()=>old.remove()}
 $('feature').innerHTML=slideHTML(item)
 cue()
}
// Swipe the carousel with a finger or pen. Vertical moves stay with the page (touch-action in program.css).
let swipe=null
function neighbour(step){return (slideIndex+step+highlights.length)%highlights.length}
function endSwipe(){
 swipe=null
 $('feature').style.transform=$('feature').style.opacity=''
}
hero.addEventListener('pointerdown',e=>{
 if(e.pointerType==='mouse'||!shownSlide)return
 if(!e.isPrimary){if(swipe){endSwipe();cue()}return}
 swipe={id:e.pointerId,x:e.clientX,y:e.clientY,at:e.timeStamp,dx:0,active:false}
})
hero.addEventListener('pointermove',e=>{
 if(e.pointerId!==swipe?.id)return
 const dx=e.clientX-swipe.x
 if(!swipe.active){
  if(Math.abs(dx)<10||Math.abs(dx)<Math.abs(e.clientY-swipe.y))return
  swipe.active=true
  hero.setPointerCapture(e.pointerId)
  clearTimeout(clockId)
  for(const step of [-1,1])slideImage(highlights[neighbour(step)])
 }
 swipe.dx=dx
 $('feature').style.transform='translateX('+dx+'px)'
 $('feature').style.opacity=Math.max(.25,1-Math.abs(dx)/hero.clientWidth)
})
hero.addEventListener('pointerup',async e=>{
 if(e.pointerId!==swipe?.id)return
 if(!swipe.active){swipe=null;return}
 const fast=Math.abs(swipe.dx)/(e.timeStamp-swipe.at)>.4
 const box=$('feature'),opacity=box.style.opacity,dx=swipe.dx,step=dx<0?1:-1
 const ease={duration:260,easing:'cubic-bezier(.22,1,.36,1)'}
 if(Math.abs(dx)<(fast?24:hero.clientWidth*.2)){
  endSwipe()
  if(allowMotion())box.animate([{transform:'translateX('+dx+'px)',opacity},{transform:'none',opacity:1}],ease)
  cue();return
 }
 swipe=null
 // The old slide stays where the finger left it until the next picture is ready.
 await feature(neighbour(step),true)
 if(swipe)return
 endSwipe()
 if(!allowMotion())return
 box.classList.add('still')
 box.animate([{transform:'translateX('+step*90+'px)',opacity:0},{transform:'none',opacity:1}],ease)
})
hero.addEventListener('pointercancel',e=>{
 if(e.pointerId!==swipe?.id)return
 const active=swipe.active
 endSwipe()
 if(active)cue()
})
function selectButton(group,index){
 Array.from(group.children).forEach((button,j)=>{
  button.classList.toggle('active',index===j)
  button.setAttribute('aria-pressed',String(index===j))
 })
}
function art(f,size){if(f.book){const cover=typeof bookCover==='function'&&bookCover(f,size);return '<span class="art coverbook"><small>'+esc(f.club)+'</small><strong>'+esc(f.title.slice(0,65))+'</strong><em>'+esc(f.dir)+'</em>'+(cover?'<img class="bookcover" loading="lazy" width="300" height="450" alt="" src="'+cover+'">':'')+'</span>'}return '<span class="art">'+(f.poster?'<img loading="lazy" width="300" height="450" alt="" src="'+f.poster+'">':'<span class="fallback">'+esc(f.title)+'</span>')+'</span>'}
function kpurl(f){return f.id?'https://www.kinopoisk.ru/'+(f.tv?'series':'film')+'/'+f.id+'/':'https://www.kinopoisk.ru/index.php?kp_query='+encodeURIComponent(f.title+' '+(f.year||''))}
function rating(f,full=false){
 if(f.book)return '';
 let list=[['kp','КП',kpurl(f)],['imdb','IMDb','https://www.imdb.com/title/'+f.imdbId+'/'],['rt','RT','https://www.rottentomatoes.com/'+f.rtLink]];
 return '<span class="scores">'+list.filter(([k])=>full||f[k]!=null).map(([k,label,url])=>{let v=f[k]==null?'—':k==='rt'?f[k]+'%':Number(f[k]).toFixed(1);let body='<span class="'+k+'">'+(full&&k==='rt'?'Rotten Tomatoes':label)+' <strong>'+v+'</strong></span>';return full&&f[k]!=null&&(k!=='imdb'||f.imdbId)?'<a target="_blank" rel="noopener" href="'+esc(url)+'">'+body+'</a>':body}).join('')+'</span>'}
function planLabel(f,m){
 if(f.book)return m?.views?'Хочу перечитать':'Хочу прочитать'
 return m?.views?'Хочу пересмотреть':'Хочу посмотреть'
}
function posterTools(f){
 const m=window.etvAccount?.marks?.(f.idx)
 function icon(field,label,path){
  const name=esc(label+' · '+f.title)
  return '<button type="button" data-mark="'+field+'" data-index="'+f.idx+'" aria-label="'+name+'" title="'+name+'" aria-pressed="'+!!m?.[field]+'"><svg aria-hidden="true" viewBox="0 0 24 24">'+path+'</svg></button>'
 }
 return '<div class="quick">'+icon('views',f.book?'Прочитано':'Просмотрено','<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>')+icon('wish',planLabel(f,m),'<path d="M6 4Q6 3 7 3H17Q18 3 18 4V21L12 17L6 21Z"/>')+icon('favorite','Любимые','<path d="M12 21 3.8 13C-2 6.7 6 0 12 6.5 18 0 26 6.7 20.2 13Z"/>')+'</div>'
}
function visitEvents(f,count,home){
 const all=groups.get(f.key)||[f]
 if(home)return all
 if(count===1)return [f]
 return all.filter(event=>matches.includes(event))
}
function attendance(f,count,home){
 const events=visitEvents(f,count,home)
 const selected=events.some(x=>window.etvAccount?.attended?.(x.idx))
 const multiple=events.length>1
 const label=esc('Посещал · '+f.title+' · '+(multiple?'Выбрать даты':dateText(f.date)+' · '+f.club))
 return '<div class="ticketLayer"><button type="button" class="ticket" data-events="'+events.map(x=>x.idx).join(',')+'" data-index="'+f.idx+'" aria-pressed="'+selected+'" aria-label="'+label+'" title="'+label+'" '+(multiple?'aria-haspopup="dialog"':'')+'>'+
  '<span><svg viewBox="0 0 24 24" aria-hidden="true"><path class="stub" d="M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6zM15 6v2m0 3v2m0 3v2"/><path class="tick" d="m4 12 5 5L20 6"/></svg>Посещал'+
  (multiple?'<svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>':'')+'</span></button></div>'
}
function card(f,i,count=1,home=false,tools=true){return '<article class="film"><button type="button" class="filmOpen" data-site="details" data-num="'+f.idx+'">'+art(f)+rating(f)+'<b>'+esc(f.title)+'</b><em>'+[f.year,home?f.genres[0]:f.dir].filter(Boolean).map(esc).join(' · ')+'</em>'+(home?'':'<em>'+(count>1?'Показов в выборке: '+count:dateText(f.date))+'</em>')+'</button>'+(tools&&f.idx>=0?posterTools(f)+attendance(f,count,home):'')+'</article>'}
// The carousel opens with the meetings (see showMeetings), or with the club slide if they are slow.
setTimeout(()=>{if(!shownSlide){drawSlideButtons();feature(0,false,true)}},early.slide?8000:2500)
{const seen=new Set,top=[];for(let i=films.length-1;i>=0&&top.length<16;i--){const f=films[i],k=f.id??f.title+'|'+f.year;if(f.book||!f.poster||seen.has(k))continue;seen.add(k);top.push(f)}$('featured').innerHTML=top.map((f,i)=>card(f,i,1,true)).join('');rail($('featured'))}
function rail(list){
 const row=list.closest('section')?.querySelector('.row')||list.previousElementSibling
 if(!row)return
 row.querySelector('.railNav')?.remove()
 const name=row.querySelector('h2').textContent,nav=document.createElement('div'),b=[-1,1].map(d=>{const x=document.createElement('button');x.type='button';x.textContent=d<0?'‹':'›';x.setAttribute('aria-label',name+(d<0?': назад':': вперёд'));x.onclick=()=>{if(x.getAttribute('aria-disabled')==='true')return;const step=list.children[1]?.offsetLeft-list.firstElementChild.offsetLeft;if(!step)return;const size=Math.max(1,Math.floor(list.clientWidth/step)-1);list.scrollTo({left:(Math.round(list.scrollLeft/step)+d*size)*step,behavior:allowMotion()?'smooth':'instant'})};return x})
 nav.className='railNav';nav.append(...b);row.append(nav)
 const update=()=>{const max=list.scrollWidth-list.clientWidth;nav.hidden=max<=1;b[0].setAttribute('aria-disabled',String(list.scrollLeft<=1));b[1].setAttribute('aria-disabled',String(list.scrollLeft>=max-1))}
 list.onscroll=update;if(list._railObs)list._railObs.disconnect();list._railObs=new ResizeObserver(update);list._railObs.observe(list);update()
}
let seasonFilms=[]
const seasonCacheKey='etv:season:v1'
function isScreenedInCatalog(item){
 const target=clean(item?.title||'')
 if(!target)return true
 const y=item?.year?Number(String(item.year).slice(0,4)):null
 const cutoff=item?.listDate&&/^\d{4}-\d{2}-\d{2}$/.test(item.listDate)?new Date(Date.parse(item.listDate+'T00:00:00Z')-7*86400000).toISOString().slice(0,10):''
 return films.some(f=>{
  if(cutoff&&f.date&&f.date<cutoff)return false
  const k=clean(f.title||'')
  if(!k)return false
  const fy=f.year?Number(f.year):null
  const close=!y||!fy||Math.abs(fy-y)<=1
  if(k===target&&close)return true
  if(y&&fy&&Math.abs(fy-y)<=1&&k.length>=5&&target.length>=5&&(k.includes(target)||target.includes(k)))return true
  return false
 })
}
function safeSeasonLink(url){
 try{const u=new URL(url);if(u.protocol==='https:'&&/^(?:www\.)?vk\.(?:ru|com)$/.test(u.hostname))return u.href}catch{}
 return ''
}
function seasonCard(f,i){
 return '<article class="film"><button type="button" class="filmOpen" data-site="seasonDetails" data-num="'+i+'">'+art(f)+rating(f)+'<b>'+esc(f.title)+'</b><em>'+[f.year,f.dir].filter(Boolean).map(esc).join(' · ')+'</em>'+(f.club?'<em>'+esc(f.club)+'</em>':'')+'</button></article>'
}
function renderSeason(items){
 const safePoster=p=>typeof p==='string'&&/^(?:posters(?:\/books)?|gallery)\/[\w.-]+\.(?:webp|jpe?g)$/.test(p)?p:''
 seasonFilms=(Array.isArray(items)?items:[]).filter(item=>item?.title&&!isScreenedInCatalog(item)).map(item=>({...item,poster:safePoster(item.poster)}))
 const html=seasonFilms.map(seasonCard).join('')
 for(const [secId,listId] of [['homeSeason','homeSeasonList'],['agendaSeason','agendaSeasonList']]){
  const sec=$(secId),list=$(listId)
  if(!sec||!list)continue
  sec.hidden=!seasonFilms.length
  if(!seasonFilms.length){list.innerHTML='';continue}
  list.innerHTML=html
  rail(list)
 }
}
function seasonDetails(i){
 const f=seasonFilms[i]
 if(!f)return
 const url=kpurl(f),vk=safeSeasonLink(f.link)
 dialog('<div class="detail"><div>'+art(f,'L')+'<a class="kpout" href="'+esc(url)+'" target="_blank" rel="noopener">'+(f.id?'Открыть на Кинопоиске':'Найти на Кинопоиске')+'</a></div><div><small>Фильм сезона · '+esc(f.club||'Киноклуб')+'</small><h2>'+esc(f.title)+'</h2>'+[f.year,duration(f.min),...(f.countries||[])].filter(Boolean).map(esc).join(' · ')+rating(f,true)+'<p>'+esc(f.dir||'')+(f.genres?.length?'<br>'+f.genres.map(esc).join(', '):'')+'</p>'+(f.summary?'<p>'+esc(f.summary)+'</p>':'')+(f.actors?.length?'<h3>В ролях</h3><p>'+f.actors.map(esc).join(', ')+'</p>':'')+'<h3>В программе клуба</h3><p>Фильм в списке сезона — дата показа появится в афише.'+(vk?' <a href="'+esc(vk)+'" target="_blank" rel="noopener">Список во ВКонтакте</a>':'')+'</p></div></div>')
 $('detail').scrollTop=0
}
(async function loadSeason(){
 let best=null
 try{
  const cached=JSON.parse(localStorage.getItem(seasonCacheKey))
  if(Array.isArray(cached?.items)){best=cached;renderSeason(cached.items)}
 }catch{}
 const own=await early.season
 const host=location.hostname
 const mirror=host&&!host.endsWith('.github.io')&&!/^(localhost|127\.0\.0\.1)$/.test(host)?getJson(feed+'season.json').catch(()=>null):Promise.resolve(null)
 const pick=cand=>{
  if(!Array.isArray(cand?.items))return
  if(!best||(cand.checked||'')>=(best.checked||'')){
   best=cand;renderSeason(cand.items)
   try{localStorage.setItem(seasonCacheKey,JSON.stringify(cand))}catch{}
  }
 }
 pick(own)
 pick(await mirror)
})()
function dialog(body){
 const box=$('detail'),opener=document.activeElement
 const index=opener?.dataset.num||opener?.dataset.v
 box.onclose=()=>{
  if(box.open||opener?.isConnected||location.hash!=='#profile')return
  if(document.activeElement!==document.body&&!box.contains(document.activeElement))return
  const back=Array.from(document.querySelectorAll('#personal .filmOpen,#personal [data-cmd="work"]')).find(b=>(b.dataset.num||b.dataset.v)===index)
  ;(back||document.querySelector('#personal .listChoices .on,#memberUI .tabs .on'))?.focus({preventScroll:true})
 }
 box.innerHTML='<div class="dialogBar"><span aria-hidden="true"></span><button class="close" aria-label="Закрыть" data-site="close">×</button></div>'+body
 const title=box.querySelector('h2')
 title.id='detailTitle'
 box.querySelector('.dialogBar span').textContent=title.textContent
 box.onscroll=()=>box.classList.toggle('scrolled',box.scrollTop>60)
 box.classList.toggle('motionOpen',allowMotion())
 box.showModal();box.scrollTop=0;box.onscroll()
}
function closeDialog(box){
 if(!box)return
 if(box.id!=='detail'||!allowMotion()||!box.animate){box.close();return}
 if(box.dataset.leaving)return
 box.dataset.leaving='true'
 const exit=box.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(3px)'}],
  {duration:120,easing:'cubic-bezier(.4,0,1,1)'})
 const finish=()=>{
  delete box.dataset.leaving
  motionPreference.removeEventListener('change',finish)
  box.removeEventListener('close',finish)
  exit.cancel()
  if(box.open)box.close()
 }
 box.addEventListener('close',finish,{once:true})
 motionPreference.addEventListener('change',finish,{once:true})
 exit.onfinish=finish
}
function details(i){
 const f=i<0?archive[-i-1]:films[i],url=kpurl(f);
 const awards=f.oscars?'<h3>Премия «Оскар»</h3><p>Номинаций: '+f.oscars[0]+' · Побед: '+f.oscars[1].length+(f.oscars[1].length?'<br>'+f.oscars[1].map(esc).join(' · '):'')+'</p>':'';
 dialog('<div class="detail"><div>'+art(f,'L')+(!f.book?'<a class="kpout" href="'+url+'" target="_blank" rel="noopener">'+(f.id?'Открыть на Кинопоиске':'Найти на Кинопоиске')+'</a>':'')+'</div><div><small>'+esc(f.club)+'</small><h2>'+esc(f.title)+'</h2>'+[f.year,duration(f.min),...f.countries].filter(Boolean).map(esc).join(' · ')+rating(f,true)+'<p>'+esc(f.dir)+'<br>'+f.genres.map(esc).join(', ')+'</p>'+(f.summary?'<p>'+esc(f.summary)+'</p>':'')+(f.actors?.length?'<h3>В ролях</h3><p>'+f.actors.map(esc).join(', ')+'</p>':'')+awards+'<h3>В программе клуба</h3><p>'+(groups.get(f.key)||[f]).map(x=>dateText(x.date)+' · '+esc(x.club)).join('<br>')+'</p>'+(f.dir&&i>=0?'<button class="btn" data-site="director" data-num="'+i+'">'+(f.book?'Книги автора':'Работы режиссёра')+'</button>':'')+'</div></div>');$('detail').scrollTop=0;if(i>=0)window.etvAccount?.item(i)}
function director(i){$('detail').close();reset();$('query').value=films[i].dir;catalog(true);navigate('films')}
const filters=['club','date','decade','genres','countries'],years=uniq(events.map(e=>e[0].slice(0,4))).reverse();
function options(id,name,vals){$(id).innerHTML='<option value="">'+name+'</option>'+vals.map(v=>'<option>'+esc(v)+'</option>').join('')}
options('date','Год показа',years);options('period','Все годы',years);options('decade','Год выпуска',uniq(films.map(dec).filter(Boolean)).sort().reverse());
for(const [k,v] of [['club','Все клубы'],['genres','Все жанры'],['countries','Все страны']])options(k,v,uniq(films.flatMap(f=>f[k])).sort((a,b)=>a.localeCompare(b,'ru')));
// Guest preferences remain local. A signed-in profile supplies its own view store.
let memberViews=null
function readView(key){
 if(memberViews)return memberViews.read(key)
 try{
  const name='etv:'+key
  const value=localStorage.getItem(name)??sessionStorage.getItem(name)
  if(value!==null){localStorage.setItem(name,value);sessionStorage.removeItem(name)}
  return JSON.parse(value)||{}
 }catch{return {}}
}
function saveView(key,state){
 if(memberViews){memberViews.write(key,state);return}
 try{localStorage.setItem('etv:'+key,JSON.stringify(state))}catch{}
}
function useViews(store){
 memberViews=store
 for(const key of ['catalog','stats','photos'])applyView(key)
}
function applyView(key){
 const data=readView(key)
 if(key==='catalog'){
  restoreCatalog(data)
  if(!$('films').hidden)catalog()
 }else if(key==='stats'){
  restoreStats(data)
  if(!$('stats').hidden)stats()
 }else if(key==='photos'&&typeof restorePhotos==='function')restorePhotos(data)
}
function restoreOption(id,value){
 if(typeof value==='string'&&Array.from($(id).options).some(o=>o.value===value))$(id).value=value
}
const catalogFields=[...filters,'sort','query'],drillFields=['date','club','query','genres','countries','decade']
let drillFilter=null
function restoreCatalog(data){
 for(const id of [...filters,'sort']){
  $(id).selectedIndex=0
  restoreOption(id,data[id])
 }
 $('query').value=typeof data.query==='string'?data.query:''
 $('unique').checked=data.unique!==false
 drillFilter=Number.isInteger(data.drill)&&drillFields[data.drill]&&$(drillFields[data.drill]).value?data.drill:null
}
restoreCatalog(readView('catalog'))
function inSample(f,t){
 return t===null||t===1||(!f.book&&f.club!=='ТВ-клуб'&&(t!==3||f.genres?.length)&&(t!==4||f.countries?.length)&&(t!==2||f.dir===$('query').value))
}
let limit=24,results=[],matches,counts;
$('filterToggle').addEventListener('click',()=>{
 const toggle=$('filterToggle')
 toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'))
})
function reset(){drillFilter=null;for(let id of [...filters,'query'])$(id).value='';$('sort').value='new';$('unique').checked=true;catalog(true)}
function catalog(changed=false){const q=clean($('query').value),v=k=>$(k).value;
if(changed)saveView('catalog',{...Object.fromEntries(catalogFields.map(id=>[id,v(id)])),unique:$('unique').checked,drill:drillFilter})
matches=films.filter(f=>inSample(f,drillFilter)&&(!q||clean(f.title+' '+f.dir+' '+(f.actors||[]).join(' ')).includes(q))&&f.date.startsWith(v('date'))&&(!v('club')||f.club===v('club'))&&(!v('decade')||dec(f)===v('decade'))&&['genres','countries'].every(k=>!v(k)||f[k].includes(v(k))));
counts=new Map();let combined=new Map();for(let f of matches){counts.set(f.key,(counts.get(f.key)||0)+1);if(v('sort')!=='old'||!combined.has(f.key))combined.set(f.key,f)}
results=$('unique').checked?[...combined.values()]:[...matches];let sort=v('sort');
results.sort((a,b)=>{let rev=b.date.localeCompare(a.date);switch(sort){case 'club':return a.club.localeCompare(b.club,'ru')||rev;case 'awards':return (b.oscars?.[1].length??-1)-(a.oscars?.[1].length??-1)||rev;case 'kp':case 'imdb':case 'rt':return (b[sort]??-1)-(a[sort]??-1)||rev;case 'old':return -rev;case 'year':case 'min':return b[sort]-a[sort]||rev;case 'early':return (a.year||9999)-(b.year||9999)||rev;case 'short':return (a.min||9999)-(b.min||9999)||rev;case 'count':return counts.get(b.key)-counts.get(a.key)||rev;case 'title':case 'dir':return (a[sort]||'яяя').localeCompare(b[sort]||'яяя','ru')||rev;default:return rev}});
const activeFilters=filters.filter(id=>v(id)).length
$('filterToggle').textContent='Фильтры'+(activeFilters?' · '+activeFilters:'')
$('filterToggle').classList.toggle('filtered',!!activeFilters)
$('result').textContent='Записей: '+fmt(matches.length)+($('unique').checked?' · Произведений: '+fmt(results.length):'')
limit=0
 if(!results.length)$('cards').innerHTML='<div class="empty">Ничего не найдено. Попробуйте убрать один из фильтров.</div>'
 expand()
}
// Keep matching elements and their decoded images when filtering or reordering.
function reconcileRows(parent,rows,key,render){
 const existing=new Map(Array.from(parent.children,node=>[node.dataset.rowKey,node]))
 const wanted=rows.map((row,i)=>{
  const id=key(row),old=existing.get(id)
  if(old)return old
  const template=document.createElement('template')
  template.innerHTML=render(row,i)
  const node=template.content.firstElementChild
  node.dataset.rowKey=id
  return node
 })
 const keep=new Set(wanted)
 for(const node of existing.values())if(!keep.has(node))node.remove()
 wanted.forEach((node,i)=>{if(node!==parent.children[i])parent.insertBefore(node,parent.children[i]||null)})
}
const catalogLoader='IntersectionObserver' in window?new IntersectionObserver(entries=>{
 if(entries.some(e=>e.isIntersecting)&&location.hash==='#films'&&limit<results.length)expand()
},{rootMargin:'0px 0px 650px 0px'}):null
function expand(){
 catalogLoader?.disconnect()
 const slice=results.slice(limit,limit+24)
 const count=f=>$('unique').checked?counts.get(f.key):1
 const render=(f,i)=>card(f,i,count(f))
 const key=f=>visitEvents(f,count(f),false).map(x=>x.idx).join(',')
 if(!limit&&slice.length)reconcileRows($('cards'),slice,key,render)
 else if(slice.length){
  const batch=document.createElement('template')
  batch.innerHTML=slice.map(render).join('')
  Array.from(batch.content.children).forEach((node,i)=>{
   node.dataset.rowKey=key(slice[i])
   if(allowMotion())node.classList.add('newBatch')
  })
  $('cards').append(batch.content)
 }
 limit+=slice.length
 const hasNext=limit<results.length
 $('catalogProgress').textContent=results.length>24?'Показано '+fmt(limit)+' из '+fmt(results.length):''
 $('more').hidden=!!catalogLoader||!hasNext
 if(hasNext&&catalogLoader&&location.hash==='#films')catalogLoader.observe($('catalogEnd'))
}
for(let id of filters.concat(['sort','unique','query']))$(id).addEventListener('input',()=>{drillFilter=null;catalog(true)});
const categories=['По годам','Направления','Режиссёры','Жанры','Страны','Десятилетия','Линия жизни'];
let tab=0,items=[]
function restoreStats(data){
 $('period').value=''
 restoreOption('period',data.year)
 tab=Number.isInteger(data.tab)&&categories[data.tab]?data.tab:0
}
restoreStats(readView('stats'))
let metricFrame=0,metricYear=null
function finishMetrics(){
 cancelAnimationFrame(metricFrame)
 for(const el of $('metrics').querySelectorAll('strong'))el.textContent=fmt(+el.dataset.n)
}
motionPreference.addEventListener('change',finishMetrics)
function animateMetrics(){
 cancelAnimationFrame(metricFrame)
 if(!allowMotion())return
 const nodes=$('metrics').querySelectorAll('strong'),start=performance.now()
 function tick(now){
  const progress=Math.max(0,Math.min(1,(now-start)/640))
  for(const el of nodes)el.textContent=fmt(Math.round(+el.dataset.n*(1-(1-progress)**3)))
  if(progress<1)metricFrame=requestAnimationFrame(tick)
 }
 metricFrame=requestAnimationFrame(tick)
}
function stats(index=tab,changed=false){tab=index;let year=$('period').value;if(year&&tab===0)tab=1;if(changed)saveView('stats',{tab,year});
const ev=events.filter(e=>e[0].startsWith(year)),all=films.filter(f=>f.date.startsWith(year)),subset=all.filter(f=>!f.book&&f.club!=='ТВ-клуб'),timed=subset.filter(f=>f.min>0),withGenres=subset.filter(f=>f.genres?.length),withCountries=subset.filter(f=>f.countries?.length);
if(metricYear!==year){
 metricYear=year
 $('metrics').innerHTML=[[uniq(ev.map(e=>e[0])).length,'Дней встреч'],[ev.length,'Записей в журнале'],[subset.length,'Кинопрограмм'],[Math.floor(timed.reduce((n,f)=>n+f.min,0)/60),'Часов кино <span>по данным о '+timed.length+' '+(timed.length%10===1&&timed.length%100!==11?'показе':'показах')+'</span>']].map(([n,s])=>'<div><strong data-n="'+n+'">'+fmt(n)+'</strong>'+s+'</div>').join('');
 animateMetrics()
}else finishMetrics()
if(!$('tabs').childElementCount)$('tabs').innerHTML=categories.map((c,i)=>'<button data-site="switchTab" data-num="'+i+'">'+c+'</button>').join('')
selectButton($('tabs'),tab)
lifeObserver?.disconnect()
$('charts').classList.toggle('story',tab===6)
if(tab===6){chartResize?.disconnect();renderLife(year);return}
let field=['date','club','dir','genres','countries','decade'][tab],freq=new Map();
for(let f of (tab===1?all:tab===3?withGenres:tab===4?withCountries:subset)){let values=tab===0?[f.date.slice(0,4)]:tab===5?[dec(f)]:[f[field]].flat();for(let s of values)if(s)freq.set(s,(freq.get(s)||0)+1)}
items=[...freq].sort((a,b)=>tab===0||tab===5?a[0].localeCompare(b[0]):b[1]-a[1]);if(tab===2)items=items.slice(0,15);
let max=Math.max(...items.map(x=>x[1])),bars=tab===0||tab===5;
let chart=$('charts');chart.innerHTML='<h2>'+['Кинопоказы и программы по годам','Все направления клуба','Режиссёры по числу показов','Жанры фильмов','Страны производства','Когда выходили фильмы'][tab]+'</h2><p>'+(['','', 'Первые 15 позиций по числу показов. ','Показов с данными: '+withGenres.length+'. ','Показов с данными: '+withCountries.length+'. ','Только записи с одним годом выпуска. '][tab])+'Нажмите на столбец или строку, чтобы открыть подборку.</p><div class="'+(bars?'bars':'')+'">'+items.map(([s,n],i)=>'<button class="'+(bars?'':'line')+'" data-site="drill" data-num="'+i+'">'+(bars?n+'<i style="height:'+Math.max(3,n/max*226)+'px"></i>'+s:'<span>'+esc(s)+'</span><i style="width:'+100*n/max+'%"></i><b>'+n+'</b>')+'</button>').join('')+'</div>'
 configureChart(chart,bars)
 if(allowMotion()&&changed)chart.lastElementChild.classList.add('chartReveal')
}
let lifeObserver
function renderLife(period){
 const chart=$('charts'),list=milestones.filter(m=>m.date.startsWith(period))
 const years=uniq(list.map(m=>m.date.slice(0,4)))
 chart.innerHTML='<h2>Линия жизни</h2><p>'+(list.length?'Даты из примечаний к журналу встреч · '+list.length:period?'За этот год нет примечаний.':'В этой версии журнала нет примечаний.')+'</p>'+
 '<div class="yearRail">'+(period?'<button data-year="">Все годы</button>':'')+years.map(y=>'<button data-year="'+y+'">'+y+'</button>').join('')+'</div>'+
 years.map(y=>'<section class="chapter" id="life-'+y+'"><h3>'+y+'</h3>'+list.filter(m=>m.date.startsWith(y)).map(momentCard).join('')+'</section>').join('')
 if(!motionPreference.matches){
  lifeObserver=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){
    entry.target.classList.add('lit')
    lifeObserver.unobserve(entry.target)
   }
  },{rootMargin:'0px 0px -4%'})
  chart.querySelectorAll('.moment').forEach(el=>lifeObserver.observe(el))
 }
}
function momentCard({date,lines,titles}){
 const works=films.filter(f=>f.date===date&&titles.includes(f.title))
 const album=photoAlbums.find(a=>a.date===date)
 const poster=works.find(f=>f.poster)
 const image=album?'<button class="memoryPhoto" data-memory="'+esc(album.id)+'" aria-label="Открыть альбом за '+dateText(date)+'"><img loading="lazy" src="gallery/'+esc(album.cover)+'-cover.webp" alt=""><span>'+album.pics.length+' фото ↗</span></button>':
 poster?'<button class="memoryPoster" data-site="details" data-num="'+poster.idx+'" aria-label="'+esc(poster.title)+'"><img loading="lazy" src="'+esc(poster.poster)+'" alt=""></button>':''
 return '<article class="moment"><div><time datetime="'+date+'">'+dateText(date)+'</time><h4>'+lines.map(esc).join('<br>')+'</h4><div class="works">'+works.map(f=>'<button data-site="details" data-num="'+f.idx+'">'+esc(f.title)+' ↗</button>').join('')+'</div></div>'+image+'</article>'
}
$('charts').addEventListener('click',e=>{
 const target=e.target.closest('[data-year],[data-memory]')
 if(!target)return
 if(target.dataset.memory){window.openAlbum?.(target.dataset.memory);return}
 const year=target.dataset.year
 for(const btn of $('charts').querySelectorAll('[data-year]'))btn.removeAttribute('aria-current')
 target.setAttribute('aria-current','true')
 if(!year){$('period').value='';stats(6,true)}
 const section=year?$('life-'+year):$('charts')
 focusSection(section)
 const top=section.getBoundingClientRect().top+scrollY-78
 if(!allowMotion())scrollTo({top,behavior:'instant'})
 else{
  const start=scrollY,now=performance.now()
  const jump=t=>{
   const x=Math.min(1,Math.max(0,(t-now)/480))
   scrollTo({top:start+(top-start)*(1-(1-x)**3),behavior:'instant'})
   if(x<1&&document.activeElement===section)requestAnimationFrame(jump)
  }
  requestAnimationFrame(jump)
 }
})
let chartResize
function configureChart(chart,bars){
 chartResize?.disconnect()
 const plot=chart.lastElementChild
 if(!items.length){plot.textContent='За этот период нет данных.';return}
 const peak=items.reduce((a,b)=>b[1]>a[1]?b:a)
 plot.setAttribute('role','group')
 plot.setAttribute('aria-label',chart.querySelector('h2').textContent+'. Максимум: '+peak[0]+' — '+peak[1])
 if(!bars)return
 for(const [i,button] of Array.from(plot.children).entries())button.setAttribute('aria-label',items[i].join(' · '))
 const controls=document.createElement('div')
 controls.className='chartSteps'
 controls.innerHTML='<button type="button">← Раньше</button><span></span><button type="button">Позже</button>'
 plot.before(controls)
 const [prev,next]=controls.querySelectorAll('button')
 const label=controls.querySelector('span')
 label.setAttribute('aria-live','polite')
 const range=items.map(row=>row[0])
 const render=()=>{
  const max=plot.scrollWidth-plot.clientWidth
  controls.hidden=max<=1
  if(controls.hidden)return
  const left=plot.getBoundingClientRect().left
  const visible=Array.from(plot.children).filter(b=>{
   const r=b.getBoundingClientRect()
   return r.left>=left-1&&r.right<=left+plot.clientWidth+1
  })
  const year=b=>range[Number(b.dataset.num)]
  if(visible.length){
   const text=year(visible[0])+'–'+year(visible.at(-1))
   if(label.textContent!==text)label.textContent=text
  }
  prev.setAttribute('aria-disabled',String(plot.scrollLeft<=1))
  next.setAttribute('aria-disabled',String(plot.scrollLeft>=max-1))
 }
 function move(dir){
  const step=plot.children[1]?.offsetLeft-plot.firstElementChild.offsetLeft
  if(!step)return
  const size=Math.max(1,Math.floor(plot.clientWidth/step)-1)
  plot.scrollTo({left:(Math.round(plot.scrollLeft/step)+dir*size)*step,behavior:allowMotion()?'smooth':'instant'})
 }
 prev.onclick=()=>move(-1);next.onclick=()=>move(1)
 plot.onscroll=render
 function fit(){
  const available=plot.clientWidth-10
  if(available<=0)return
  const columns=Math.min(range.length,Math.max(1,Math.floor((available+8)/56)))
  plot.style.setProperty('--bar-width',((available+8)/columns-8)+'px')
  render()
 }
 chartResize=new ResizeObserver(fit);chartResize.observe(plot);fit()
}
function openStats(index){
 $('period').value=''
 tab=index
 saveView('stats',{tab,year:''})
 navigate('stats')
}
function switchTab(i){if(!i)$('period').value='';stats(i,true)}
function drill(i){reset();drillFilter=tab;$('date').value=$('period').value;$(drillFields[tab]).value=items[i][0];$('unique').checked=false;catalog(true);navigate('films')}
$('period').onchange=()=>stats(tab,true);
function navigate(s){if(location.hash==='#'+s)route();else location.hash=s}
const skipMain=document.querySelector('.skipMain')
function focusSection(section){
 section.tabIndex=-1
 section.focus({preventScroll:true})
}
skipMain.onclick=e=>{
 e.preventDefault()
 const section=location.hash==='#contacts'?$('contacts'):document.querySelector('main:not([hidden])')
 focusSection(section);section.scrollIntoView({block:'start'})
}
drawClubs()
clubAgenda.init()
function route(event){
 let page=location.hash.slice(1)
 const section=page==='welcome'?page:null
 const direction=page.match(/^club-([0-8])$/)
 if(direction)page='direction'
 if(!['home','films','stats','photos','profile','contacts','agenda','clubs','direction'].includes(page))page='home'
 if(page!=='films')catalogLoader?.disconnect()
 if(page!=='stats')finishMetrics()
 for(const a of document.querySelectorAll('#mainNav a,#profileLink')){
  const active=a.hash==='#'+(section||(direction?'clubs':page))
  a.classList.toggle('active',active)
  if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
 }
 if(page==='contacts'){focusSection($('contacts'));$('contacts').scrollIntoView();return}
 for(const el of document.querySelectorAll('main'))el.hidden=el.id!==page
 if(section){focusSection($(section));$(section).scrollIntoView();return}
 if(direction)clubPage(+direction[1])
 if(page==='agenda')clubAgenda.render()
 if(page==='profile')window.etvAccount?.page()
 if(page==='films')catalog()
 if(page==='stats')stats()
 scrollTo(0,0)
 if(event&&!$('detail').open)focusSection($(page))
}
// Open Library may be unreachable: the text cover underneath stays visible.
document.addEventListener('error',e=>{if(e.target.classList?.contains('bookcover'))e.target.remove()},true);
// The cover stays hidden over the text cover until it has really loaded.
document.addEventListener('load',e=>{const i=e.target;if(i.classList?.contains('bookcover')){if(i.naturalWidth<60)i.remove();else i.classList.add('loaded')}},true);
onhashchange=route;route();const galleryScript=document.createElement('script');galleryScript.src='gallery.js';document.body.append(galleryScript);const memberScript=document.createElement('script');memberScript.src='members.js';document.body.append(memberScript);
const audio=document.querySelector('audio'),tracks=['«Голубой Дунай» · Космическая одиссея','«Полёт валькирий» · Апокалипсис сегодня'],albums=[['Интерстеллар · Ханс Циммер','album/3B61kSKTxlY36cYgzvf3cP'],['Звёздные войны · Джон Уильямс','album/1HD2YLgCkCFOSeQRKWXifG'],['The Ecstasy of Gold · Эннио Морриконе','track/1CZ8dooVCpnWqlrLTac4eX']];
let track=0;audio.volume=.35;
function music(){$('player').showModal()}
function hideMusic(){$('player').close()}
function clearStream(){$('embed').innerHTML='';$('dock').hidden=true}
function stopStream(){clearStream();if(!$('theater').hidden)soundStart(false)}

$('tracks').innerHTML=tracks.map((s,i)=>'<button data-site="play" data-num="'+i+'">'+s+'</button>').join('');
$('spotify').innerHTML=albums.map(([s],i)=>'<button data-site="spotify" data-num="'+i+'">'+s+'</button>').join('');
function spotify(i){audio.pause();hideMusic();$('dock').hidden=false;let [s,path]=albums[i];$('embed').innerHTML='<iframe title="'+s+'" height="152" src="https://open.spotify.com/embed/'+path+'?theme=0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe><a href="https://open.spotify.com/'+path+'" target="_blank" rel="noopener">Открыть в Spotify</a>'}
function play(i){clearStream();track=i;audio.src='score'+i+'.mp3';audio.play().catch(()=>{});document.querySelectorAll('#tracks button').forEach((el,j)=>el.classList.toggle('active',j===track))}
audio.onended=()=>play((track+1)%2);audio.onplay=()=>{clearStream();document.body.classList.add('playing')};audio.onpause=()=>document.body.classList.remove('playing');
function soundStart(muted){if(!$('dock').hidden)return;audio.muted=muted;if(!audio.src)play(0);else audio.play().catch(()=>{})}
function soundMute(m){audio.muted=m;if(!$('dock').hidden&&m)clearStream();if(!m&&audio.paused)soundStart(false)}
function full(){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{})}
function show(){let el=$('theater');el.hidden=false;document.body.style.overflow='hidden';let frame=document.createElement('iframe');frame.title='Презентация клуба';frame.src='show.html';frame.allow='autoplay; fullscreen';frame.onload=()=>frame.focus();el.append(frame)}
function closeShow(){if(document.fullscreenElement)document.exitFullscreen();$('theater').hidden=true;$('theater').querySelector('iframe')?.remove();document.body.style.overflow='';audio.pause();audio.muted=false}
function about(){dialog('<h2>Об архиве</h2><p>Журнал клуба eTV, Караганда. В каталоге '+films.length+' записей по девяти направлениям. Сверка с журналом по пятницам в 20:00 по Караганде. Юбилейная презентация отражает архив на 6 декабря 2026 года. Длинные подписи в исходном PDF местами обрезаны. Повторы объединяем по идентификатору фильма или по названию, году и режиссёру.</p><p>Хронометраж, жанры и страны — <a href="https://huggingface.co/datasets/opex792/kinopoisk">каталог Кинопоиска</a>, а также данные TMDB. Оценки Кинопоиска и IMDb взяты из выгрузки Кинопоиска, оценки критиков RT из <a href="https://www.kaggle.com/datasets/stefanoleone992/rotten-tomatoes-movies-and-critic-reviews-dataset">архива Rotten Tomatoes</a>. Это архивные оценки, они могут отличаться от сегодняшних. Прочерк означает, что подтверждённой оценки нет. Номинации и победы взяты из <a href="https://www.kaggle.com/datasets/unanimad/the-oscar-award">базы «Оскара»</a> по IMDb ID. Другие премии в эти числа не входят. Постеры и описания — Кинопоиск и TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Кадры — <a href="https://www.themoviedb.org/">TMDB</a>. Фотографии — <a href="https://vk.ru/albums-49739201">альбомы клуба</a>.</p><h3>Оркестровые записи</h3><p>Иоганн Штраус II, «На прекрасном голубом Дунае». <a href="https://commons.wikimedia.org/wiki/File:%22An_der_sch%C3%B6nen%2C_blauen_Donau%22_performed_by_the_U.S._Marine_Band.flac">U.S. Marine Band, Albert F. Schoepper</a>. Рихард Вагнер, «Полёт валькирий». <a href="https://www.youtube.com/watch?v=uNkRW_9pHRQ">Philip Milman, Ludwig и Jschlatt</a>, <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>. Записи перекодированы в MP3. Это отдельные исполнения произведений, звучащих в фильмах.</p>')}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('theater').hidden)closeShow()});

document.addEventListener('click',event=>{
 if(event.target.closest('[data-mark],[data-events]')&&!window.etvAccount){navigate('profile');return}
 const b=event.target.closest('[data-site]');if(!b)return
 const ops={show,music,reset,expand,about,hideMusic,stopStream,closeShow,details,seasonDetails,feature:i=>feature(i,true),overview:()=>openStats(0),life:()=>openStats(6),director,switchTab,drill,play,spotify,close:()=>closeDialog(b.closest('dialog')),refresh:()=>location.reload()}
 if(Object.hasOwn(ops,b.dataset.site))ops[b.dataset.site](Number(b.dataset.num))
})
