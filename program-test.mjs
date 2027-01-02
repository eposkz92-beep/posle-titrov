// Static-host tests use only an in-memory feed. No production account or spreadsheet writes.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const elements=new Map()
function $(id){
 if(id==='clubUpcoming')return null
 if(!elements.has(id))elements.set(id,{querySelector:()=>({}),addEventListener(){}})
 return elements.get(id)
}
const fixed=Date.parse('2026-12-18T19:30:00Z')
let clickHandler
const state={
 Date:class extends Date {static now(){return fixed}},
 document:{addEventListener(type,fn){if(type==='click')clickHandler=fn},querySelector:()=>null},$: $,setInterval(){},URL,AbortSignal,films:[],window:{},duration:String,
 dateText:String,esc:s=>String(s).replaceAll('<','&lt;'),fmt:String
}
const source=['club.js','program.js'].map(n=>readFileSync('public/'+n,'utf8')).join('\n')
const app=runInNewContext(source+'\nclubAgenda',state)
const headers=['Дата','Время','Клуб','Название','Год','Минуты','Описание','Постер','Анонс','Публикация','Статус','Код']
const row=['19.12.2026','16:00:00','Киноклуб','Фильм, часть 2','2010','185','Зал "А"\nВход свободный','javascript:bad','javascript:bad','','Готово','screen1']
const change=(i,v)=>row.map((x,j)=>i===j?v:x)
const csv=rows=>rows.map(r=>r.map(x=>'"'+x.replaceAll('"','""')+'"').join(',')).join('\r\n')
function feed(rows){
 state.fetch=async url=>({ok:true,text:async()=>csv(url.endsWith('L1')?rows.slice(0,1):rows)})
}
assert.equal(app.today(),'2026-12-19')
feed([['Дата','Название фильма/книги']])
await app.refresh()
assert.equal(app.connected(),false)
feed([headers,row,row,change(0,'31.02.2027'),change(1,'26:11'),change(9,'20.12.2026'),change(10,'Черновик'),change(10,'Отмена'),change(11,'__proto__')])
await app.refresh()
assert.equal(app.connected(),true)
assert.equal(app.upcoming().length,1)
const meeting=app.upcoming()[0]
assert.equal(meeting.time,'16:00')
assert.equal(meeting.description,row[6])
assert.equal(meeting.title,row[3])
assert.equal(meeting.link,'')
assert.equal(meeting.poster,'')
assert.equal(new Date(meeting.start).toISOString(),'2026-12-19T11:00:00.000Z')
assert.equal(meeting.end-meeting.start,185*60000)
app.update(true,['screen1'],{screen1:1})
assert.match($('notices').innerHTML,/Сегодня/)
feed([headers,change(10,'Отмена')])
await app.refresh()
assert.equal(app.upcoming().length,0)

// VK agenda.json fallback when Google Sheet tab is unavailable
const vkRow=['30.01.2027','13:00','Философский клуб','Общество сториселлинга','','','Бён-Чхоль Хан','posters/vk-3143.jpg','https://vk.ru/wall-49739201_3143','','Готово','vk-2027-01-30-7']
state.fetch=async url=>{
 if(url.endsWith('agenda.json'))return {ok:true,text:async()=>JSON.stringify({checked:'2026-12-21T18:00:00Z',rows:[vkRow]})}
 return {ok:true,text:async()=>csv([['Дата','Название фильма/книги']])}
}
await app.refresh()
assert.equal(app.connected(),true)
assert.equal(app.upcoming().length,1)
assert.equal(app.upcoming()[0].poster,'posters/vk-3143.jpg')
assert.equal(app.upcoming()[0].link,'https://vk.ru/wall-49739201_3143')

// Google Sheet cancellation overrides matching VK slot
state.fetch=async url=>{
 if(url.endsWith('agenda.json'))return {ok:true,text:async()=>JSON.stringify({checked:'2026-12-21T18:00:00Z',rows:[vkRow]})}
 const cancelRow=['30.01.2027','13:00','Философский клуб','Общество сториселлинга','','','','','','','Отмена','cancel1']
 return {ok:true,text:async()=>csv(url.endsWith('L1')?[headers]:[headers,cancelRow])}
}
await app.refresh()
assert.equal(app.upcoming().length,0)

// Paired VK afisha sharing one poster+link renders as ONE paired block (not two duplicate posters)
const pairedSat=['02.01.2027','16:00','Киноклуб','Займемся любовью','1960','','Джордж Кьюкор · Сюжет 1','posters/vk-3149.jpg','https://vk.ru/wall-49739201_3149','','Готово','vk-2027-01-02-0']
const pairedSun=['03.01.2027','16:00','Артхаус-клуб','Непрощенный','1992','','Клинт Иствуд · Сюжет 2','posters/vk-3149.jpg','https://vk.ru/wall-49739201_3149','','Готово','vk-2027-01-03-2']
state.fetch=async url=>{
 if(url.endsWith('agenda.json'))return {ok:true,text:async()=>JSON.stringify({checked:'2027-01-01T17:00:00Z',rows:[pairedSat,pairedSun]})}
 return {ok:true,text:async()=>csv([['Дата','Название фильма/книги']])}
}
await app.refresh()
assert.equal(app.upcoming().length,2)
assert.equal(app.groupPaired(app.upcoming()).length,1)
assert.equal(($('program').innerHTML.match(/posters\/vk-3149\.jpg/g)||[]).length,1)
assert.match($('program').innerHTML,/meetingPaired/)
assert.equal(($('program').innerHTML.match(/data-going=/g)||[]).length,2)

// When a single post replaces one day, each day renders separately with its own poster
const singleSat=['02.01.2027','16:00','Киноклуб','Займемся любовью','1960','','Джордж Кьюкор · Сюжет 1','posters/vk-3150.jpg','https://vk.ru/wall-49739201_3150','','Готово','vk-2027-01-02-0']
state.fetch=async url=>{
 if(url.endsWith('agenda.json'))return {ok:true,text:async()=>JSON.stringify({checked:'2027-01-02T05:00:00Z',rows:[singleSat,pairedSun]})}
 return {ok:true,text:async()=>csv([['Дата','Название фильма/книги']])}
}
await app.refresh()
assert.equal(app.groupPaired(app.upcoming()).length,2)
assert.equal(($('program').innerHTML.match(/meetingPaired/g)||[]).length,0)

// Optimistic RSVP: button flips immediately before Firestore transaction resolves, and rolls back on failure
app.update(true,[],{'vk-2027-01-02-0':2})
let finishTx
state.window.etvAccount={togglePlan:()=>new Promise(resolve=>{finishTx=resolve})}
const clickBtn={dataset:{going:'vk-2027-01-02-0'}}
const clickPromise=clickHandler({target:{closest:sel=>sel.includes('[data-going]')?clickBtn:null}})
assert.match($('program').innerHTML,/data-going="vk-2027-01-02-0" aria-pressed="true" aria-busy="true">✓ Я приду <span[^>]*>· 3<\/span>/)
// Even if a stale snapshot arrives mid-flight, the optimistic state holds without flickering
app.update(true,[],{'vk-2027-01-02-0':2})
assert.match($('program').innerHTML,/data-going="vk-2027-01-02-0" aria-pressed="true" aria-busy="true">✓ Я приду <span[^>]*>· 3<\/span>/)
// When Firestore snapshot commits right before promise resolves, count stays 3 (no double-count)
app.update(true,['vk-2027-01-02-0'],{'vk-2027-01-02-0':3})
finishTx()
await clickPromise
assert.match($('program').innerHTML,/data-going="vk-2027-01-02-0" aria-pressed="true">✓ Я приду <span[^>]*>· 3<\/span>/)
// On error, reverts cleanly back to previous state
state.window.etvAccount={togglePlan:async()=>{throw Error('network')}}
await clickHandler({target:{closest:sel=>sel.includes('[data-going]')?clickBtn:null}})
assert.match($('program').innerHTML,/data-going="vk-2027-01-02-0" aria-pressed="true">✓ Я приду <span[^>]*>· 3<\/span>/)

// Parser checks for nested guillemets, paired posts, and journal merge deduplication
const {extractGuillemets,parseWall,mergeVkIntoJournal}=await import('./vk-sync.mjs')
const nested=extractGuillemets('«Подростковый секс и смерть в лагере «Миазма»» (2026)')
assert.equal(nested.title,'Подростковый секс и смерть в лагере «Миазма»')
assert.equal(nested.year,'2026')
const parsed=parseWall([
 {id:3136,owner_id:-49739201,date:Date.parse('2026-12-11T08:05:00Z')/1000,text:'Киноклуб eTV\nСуббота\n12 декабря, 16:00\n«Фильм А» (2026)\nреж. Реж А\n\n- - - - -\n\nАрт-хаус клуб\nВоскресенье\n13 декабря, 16.00\n«Обет» (1962)\nреж. Анселму Дуарти'},
 {id:3138,owner_id:-49739201,date:Date.parse('2026-12-13T04:24:00Z')/1000,text:'Арт-хаус клуб\nВоскресенье\n13 декабря, 16.00\n«Обет» (1962)\nреж. Анселму Дуарти\nБразилия\n\nСюжет:\nОписание фильма.\n\nПоказ 13 ноября в воскресенье.'}
])
assert.equal(parsed.length,2)
assert.equal(parsed[1].date,'2026-12-13')
assert.equal(parsed[1].postId,3138)
const merged=mergeVkIntoJournal({rows:[['2026-12-19','Философский клуб','Душа и тело','Анри Бергсон','1912']],extras:{}},[
 {row:['2026-12-19','Философский клуб','Душа и тело','Анри Бергсон','1912'],extras:{}},
 {row:['2026-12-19','Киноклуб','Тупик','Роман Полански','1966'],extras:{poster:'posters/vk-3141.jpg'}}
],'2026-12-21')
assert.equal(merged.added,1)
assert.equal(merged.rows.length,2)
const {findMissingSheetRows}=await import('./sync-sheet.mjs')
const sheetSample=[
 ['Дата','Название фильма/книги','Режиссер/писатель','Год выпуска/издания','Клуб','Примечание'],
 ['19.12.2026','Тупик','Роман Полански','1966','Киноклуб',''],
 ['27.12.2026','Карнавальная ночь','Эльдар Рязанов','1956','Киноклуб','']
]
const missingForSheet=findMissingSheetRows(sheetSample,[
 {date:'2026-12-19',club:'Киноклуб',title:'Тупик',author:'Роман Полански',year:'1966'},
 {date:'2026-12-26',club:'Киноклуб',title:'Карнавальная ночь',author:'Эльдар Рязанов',year:'1956'},
 {date:'2026-12-26',club:'Артхаус-клуб',title:'Новый показ',author:'Режиссёр',year:'2025'},
 {date:'2027-01-30',club:'Философский клуб',title:'Общество сториселлинга',author:'Бён-Чхоль Хан',year:''}
],'2026-12-28')
assert.equal(missingForSheet.length,1)
assert.deepEqual(missingForSheet[0].values,['26.12.2026','Новый показ','Режиссёр','2025','Артхаус-клуб'])

// Season album + wall list parsing and automatic removal of already-screened films
const {parseSeasonLine,buildSeasonItems,isScreenedInJournal}=await import('./vk-sync.mjs')
const eddie=parseSeasonLine('«Эдди «Орёл» (2015) Великобритания, реж. Декстер Флетчер;')
assert.equal(eddie.title,'Эдди «Орёл»')
assert.equal(eddie.year,2015)
assert.equal(eddie.dir,'Декстер Флетчер')
assert.deepEqual(eddie.countries,['Великобритания'])

const eddieUnquoted=parseSeasonLine('Эдди «Орёл» (2015), реж.: Декстер Флетчер;')
assert.equal(eddieUnquoted.title,'Эдди «Орёл»')
assert.equal(eddieUnquoted.year,2015)
assert.equal(eddieUnquoted.dir,'Декстер Флетчер')

const seasonBuilt=buildSeasonItems(
 [
  {
   id:3113,owner_id:-49739201,date:Date.parse('2026-11-01T10:00:00Z')/1000,
   text:'Новый список для последующих субботних просмотров в Киноклубе :\n\n«Займемся любовью» (1960) США, реж. Джордж Кьюкор;\n\n«Жан Марк или супружеская жизнь» (1964)\n«Франсуаза, или Супружеская жизнь» (1964) Франция, реж. Андре Кайят;\n\n«Эдди «Орёл» (2015) Великобритания, реж. Декстер Флетчер;\n\n«Тупик» (1966) Великобритания, реж. Роман Полански;\n\n*Новый список стартует 7 ноября.'
  },
  {
   id:3046,owner_id:-49739201,date:Date.parse('2026-06-27T10:00:00Z')/1000,
   text:'Новый список для последующих просмотров в Арт-хаус клубе:\n\n«Крик муравьев» (2006) Иран/Индия, реж. Мохсен Махмальбаф;\n\n«Наука сна» (2006) Франция/Италия, реж. Мишель Гондри.'
  }
 ],
 [
  {id:457245385,owner_id:-49739201,date:Date.parse('2026-08-06T10:00:00Z')/1000,text:'«Тени в раю» (1986) Финляндия, реж. Аки Каурисмяки;',sizes:[{width:600,url:'https://example.test/p.jpg'}]},
  {id:457245615,owner_id:-49739201,date:Date.parse('2026-12-28T10:00:00Z')/1000,text:'Эдди «Орёл» (2015), реж.: Декстер Флетчер;',sizes:[{width:600,url:'https://example.test/e.jpg'}]},
  {id:457245611,owner_id:-49739201,date:Date.parse('2026-12-28T10:00:00Z')/1000,text:'Жан Марк или супружеская жизнь (1964), Франсуаза, или Супружеская жизнь (1964), реж.: Андре Кайят;',sizes:[{width:600,url:'https://example.test/d.jpg'}]},
  {id:457245999,owner_id:-49739201,date:Date.parse('2026-12-27T10:00:00Z')/1000,text:'«Новый фильм» (2025) Франция, реж. Автор;',sizes:[{width:600,url:'https://example.test/n.jpg'}]}
 ],
 [
  ['2017-09-09','Киноклуб','Крик муравьев','Мохсен Махмальбаф','2006'],
  ['2026-09-19','Киноклуб','Тени в раю','Аки Каурисмяки','1986'],
  ['2026-11-22','Артхаус-клуб','Наука сна','Мишель Гондри','2006'],
  ['2026-12-19','Киноклуб','Тупик','Роман Полански','1966']
 ]
)
assert.deepEqual(seasonBuilt.map(x=>x.title),[
 'Займемся любовью',
 'Жан Марк или супружеская жизнь',
 'Франсуаза, или Супружеская жизнь',
 'Эдди «Орёл»',
 'Крик муравьев',
 'Новый фильм'
])
assert.equal(seasonBuilt[1].dir,'Андре Кайят')
assert.deepEqual(seasonBuilt[1].countries,['Франция'])
assert.equal(isScreenedInJournal({title:'Тупик',year:1966,listDate:'2026-11-01'},[['2026-12-19','Киноклуб','Тупик','Роман Полански','1966']]),true)
assert.equal(isScreenedInJournal({title:'Крик муравьев',year:2006,listDate:'2026-06-27'},[['2017-09-09','Киноклуб','Крик муравьев','Мохсен Махмальбаф','2006']]),false)
console.log('Programme tests passed')
