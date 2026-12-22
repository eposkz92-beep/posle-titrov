// Runs right after the hero markup, before the large scripts: starts the data requests
// and repaints the first meeting from the previous visit, so a reload never shows an empty carousel.
const early=(()=>{
 const get=name=>fetch('./'+name,{cache:'no-cache',credentials:'omit',signal:AbortSignal.timeout(6000)})
  .then(r=>r.ok?r.json():null).catch(()=>null)
 const data={journal:get('journal.json'),agenda:get('agenda.json'),slide:''}
 if(!['','#home'].includes(location.hash))return data
 try{
  const saved=JSON.parse(localStorage.getItem('etv:firstSlide'))
  if(!(saved?.until>Date.now()))return data
  const root=document.documentElement.style,feature=document.getElementById('feature')
  const tint=document.createElement('div')
  tint.className='tint';tint.style.background=saved.tint
  root.setProperty('--tint',saved.tint);root.setProperty('--on',saved.on)
  document.querySelector('.hero').classList.add('bill','hasMeetings')
  document.getElementById('scene').replaceChildren(tint)
  feature.classList.add('still')
  feature.innerHTML=saved.html
  document.getElementById('slides').innerHTML=saved.buttons
  data.slide=saved.html
 }catch{}
 return data
})()
