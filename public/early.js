// Runs in <head>, before the first paint: starts the data requests and, once the hero is parsed,
// repaints the first meeting from the previous visit, so a reload never shows an empty carousel.
const early=(()=>{
 const get=name=>fetch('./'+name,{cache:'no-cache',credentials:'omit',signal:AbortSignal.timeout(6000)})
  .then(r=>r.ok?r.json():null).catch(()=>null)
 const data={journal:get('journal.json'),agenda:get('agenda.json'),season:get('season.json'),slide:'',buttons:''}
 if(!['','#home'].includes(location.hash))return data
 let saved
 try{saved=JSON.parse(localStorage.getItem('etv:firstSlide'))}catch{}
 if(!(saved?.until>Date.now()))return data
 const root=document.documentElement.style
 root.setProperty('--tint',saved.tint);root.setProperty('--on',saved.on)
 // Hold the first paint (the old page stays on screen) until letters and pictures are ready, 500 ms at most.
 const hold=document.createElement('link')
 hold.rel='expect';hold.href='#ready';hold.blocking='render'
 document.head.append(hold)
 const pictures=new Set([...(saved.html+saved.buttons).matchAll(/(?:<img src="|url\(&quot;)([^"&]+)/g)].map(m=>m[1]))
 data.pictures=[...pictures].map(src=>{const image=new Image();image.src=src;return image})
 Promise.race([
  Promise.allSettled([document.fonts.load('16px Os','А'),document.fonts.load('16px Man','А'),...data.pictures.map(image=>image.decode())]),
  new Promise(resolve=>setTimeout(resolve,500))
 ]).then(()=>hold.remove())
 // Mutation callbacks run before the browser paints what it has just parsed.
 new MutationObserver((_,observer)=>{
  if(!document.getElementById('autoSlide'))return
  observer.disconnect()
  const feature=document.getElementById('feature'),tint=document.createElement('div')
  tint.className='tint';tint.style.background=saved.tint
  document.querySelector('.hero').classList.add('bill','hasMeetings')
  document.getElementById('scene').replaceChildren(tint)
  feature.classList.add('still')
  feature.innerHTML=saved.html
  document.getElementById('slides').innerHTML=saved.buttons
  data.slide=saved.html;data.buttons=saved.buttons
 }).observe(document,{childList:true,subtree:true})
 return data
})()
