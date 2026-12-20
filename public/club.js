// Club emblems share the same frame and are also used by the poster editor.
const clubInfo=[
 ['Киноклуб','#ffca62','Классика и современное кино по субботам. Фильм выбирают участники, а первым делится впечатлениями тот, кто его предложил.','M4 9h24v17H4z M4 9l-1-5 24-2 1 5 M10 4l4 4m5-5 4 4 M13 14l8 4-8 4z','bg0.webp'],
 ['Книжный клуб','#f68e98','Раз в месяц обсуждаем прочитанную книгу. Прочитайте её заранее и захватите цитату или вопрос, с которого хочется начать разговор.','M16 9Q10 4 3 6v19q7-2 13 3 6-5 13-3V6q-7-2-13 3v19M7 12l5 1m-5 4 5 1m8-5 5-1m-5 6 5-1','gallery/n2-0.webp'],
 ['Артхаус-клуб','#d8bded','Авторское кино и эксперименты с формой. Здесь можно поспорить о финале или разобрать один кадр, который не выходит из головы.','M2 16Q16-4 30 16 16 36 2 16z M21 16a5 5 0 1 1-10 0 5 5 0 1 1 10 0M16 2v4m0 20v4','show/b38.jpg'],
 ['Аниме-клуб','#ffabc9','Японская анимация. Обсуждаем, как рисунок, музыка и движение помогают рассказать историю.','M16 16C2 3 24-3 16 16 28 1 38 22 16 16 35 22 17 37 16 16 15 37-3 22 16 16-6 22 4 1 16 16z','bg12.webp'],
 ['Хоррор-клуб','#ff7966','Кино о страхе. После просмотра разбираемся, что сработало сильнее — монтаж, звук или то, что осталось за кадром.','M5 11Q5 2 16 2t11 9v7q-2 10-11 12Q7 28 5 18z M9 12l4 2-3 2z M23 12l-4 2 3 2z M16 6v2m-4 12 1 1m7-1-1 1m-3 2v2','bg10.webp'],
 ['ТВ-клуб','#85c7fa','Сериалы и телевизионные истории. В архиве можно найти отдельные эпизоды и сезоны, которые смотрели вместе.','M3 9h26v17H3z M10 3l6 6 6-6 M7 13h14v9H7z M25 14v1m0 4v1 M9 26v3m14-3v3','space.webp'],
 ['Мульт-клуб','#ffae64','Анимация разных стран и эпох, от короткометражек до большого кино. Для тех, кому любопытно, как оживает рисунок.','M3 22Q2 7 16 6t13 11q-1 11-15 9L6 30l2-6z M11 13v2m9-2v2m-8 4q4 4 8 0','gallery/n8-0.webp'],
 ['Философский клуб','#90d9b1','Раз в месяц читаем выбранный текст и встречаемся, чтобы обсудить аргументы автора. К встрече важно прочитать книгу заранее.','M3 12l13-9 13 9H3z M6 16h20M9 16v9m7-9v9m7-9v9M5 25h22M3 29h26','gallery/n2-0.webp'],
 ['Ностальжи-клуб','#62ded4','Фильмы и диафильмы из прошлого. Вспоминаем, где впервые их увидели, и сравниваем впечатления спустя годы.','M2 6h28v20H2z M10 12h12a3 3 0 0 1 0 6H10a3 3 0 1 1 0-6z M10 14v2m12-2v2 M7 26l3-5h12l3 5','show/b38.jpg']
]
// Club images from the club's Instagram posts; clubs without one keep the drawn emblem.
const clubBadges=[0,1,2,3,4,5,6,7,8]
const clubEmblem=i=>clubBadges.includes(i)?'<img class="clubBadge" src="club-badge-'+i+'.png" alt="" loading="lazy">':'<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+clubInfo[i][3]+'"/></svg>'
const socialClub='https://www.instagram.com/kinoclub_karaganda/'
function clubPage(index){
 const [name,tone,intro,,bg]=clubInfo[index],list=films.filter(f=>f.club===name)
 const last=list.at(-1),first=list[0],recent=[...new Set(list.slice().reverse().map(f=>f.key))].slice(0,8)
 const byWork=new Map(list.map(f=>[f.key,f]))
 const box=$('direction')
 box.style.setProperty('--accent',tone)
 box.innerHTML='<a class="all" href="#clubs">← Все направления</a><div class="clubIntro" style="--club-bg:url('+bg+')">'+clubEmblem(index)+'<h1>'+name+'</h1><p>'+intro+'</p><div class="clubFacts">'+
 (first?'<span>Первая встреча<b>'+dateText(first.date)+'</b></span><span>Последняя в архиве<b>'+dateText(last.date)+'</b></span>':'')+
 '<span>Дней встреч<b>'+fmt(new Set(list.map(f=>f.date)).size)+'</b></span><span>Разных работ<b>'+fmt(new Set(list.map(f=>f.key)).size)+'</b></span></div></div><div id="clubUpcoming"></div>'+
 '<div class="row"><h2>Из архива</h2><button class="all" data-archive="'+index+'">Весь каталог →</button></div><div class="grid">'+recent.map((k,i)=>card(byWork.get(k),i,1,true)).join('')+'</div>'
 box.dataset.index=index
 renderClubDates()
}
function drawClubs(){
 $('clubGrid').innerHTML=clubInfo.map(([name,tone],i)=>{
  const list=films.filter(f=>f.club===name)
  return '<a style="--accent:'+tone+'" href="#club-'+i+'">'+clubEmblem(i)+'<span><b>'+name+'</b><em id="clubNote'+i+'">'+list.length+' в архиве</em></span><span aria-hidden="true">↗</span></a>'
 }).join('')
}
function renderClubDates(){
 const upcoming=clubAgenda.upcoming()
 clubInfo.forEach(([name],i)=>{
  const next=upcoming.find(x=>x.club===name)
  const last=films.findLast(f=>f.club===name)
  $('clubNote'+i).textContent=next?'Скоро · '+dateText(next.date):last?'Последняя встреча · '+dateText(last.date):'Пока нет записей'
 })
 const box=$('clubUpcoming')
 if(!box)return
 const name=clubInfo[+$('direction').dataset.index][0]
 const next=upcoming.filter(x=>x.club===name)
 box.innerHTML=next.length?next.map(clubAgenda.card).join(''):'<p>Новых встреч в афише пока нет. <a class="all" target="_blank" rel="noopener" href="'+socialClub+'">Анонсы в Instagram ↗</a></p>'
}
document.addEventListener('click',e=>{
 const a=e.target.closest('[data-archive]')
 if(!a)return
 reset();$('club').value=clubInfo[+a.dataset.archive][0];catalog(true);navigate('films')
})
