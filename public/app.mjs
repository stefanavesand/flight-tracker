import {setupWindow} from './window.mjs'
import {attachAtlas} from './atlas.mjs'
import {keyFor,stops,download} from './guide.mjs'
import {ahead,indexPlaces} from './coming.mjs'
import {progress,remainingMinutes,phase,verticalRate} from './trip.mjs'
import {distance,bearing,route} from './geo.mjs'
const $=id=>document.getElementById(id)
const say=text=>$('state').textContent=text
const metric=(n,u)=>Number.isFinite(n)?Math.round(n)+' '+u:'–'
const fields=[$('from'),$('to')]
const map=L.map('map',{preferCanvas:true,zoomControl:false,minZoom:1,maxZoom:12}).setView([50,10],3)
L.control.zoom({position:'bottomright'}).addTo(map)
const layers=L.layerGroup().addTo(map)
const track=L.polyline([],{color:'#ffdc85',weight:4}).addTo(map)
const plane=L.marker([0,0],{icon:L.divIcon({className:'plane',html:'<div>✈</div>',iconSize:[36,36]})})
let airports,path=[],timer,watch,session=0


let land=false, towns, names, selected=[]
const normalize=s=>s.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
const closeChoices=()=>$('choices').replaceChildren()
function chooseMode(useLand){
  land=useLand
  closeChoices()
  $('plan').classList.toggle('land',land)
  $('land').setAttribute('aria-pressed',String(land))
  $('flight').setAttribute('aria-pressed',String(!land))
  let values
  try{values=localStorage.getItem('aloft-route')?.split(',')}catch{}
  let saved
  try{saved=JSON.parse(localStorage.getItem('aloft-towns'))}catch{}
  selected=['Stockholm','Uppsala'].map((name,i)=>{
    const row=saved?.[i]
    return (row&&towns.find(t=>t.every((v,k)=>v===row[k])))||towns.find(t=>t[0]===name&&t[1]==='SE')
  })
  fields.forEach((f,i)=>{
    f.maxLength=land?100:3
    if(land)f.removeAttribute('list')
    else f.setAttribute('list','ports')
    f.value=land?selected[i][0]:values?.[i]||['ARN','BCN'][i]
  })
  reset()
}
function searchTown(f,i){
  const q=normalize(f.value)
  closeChoices()
  selected[i]=null
  if(q){
    const hits=[]
    for(let k=0;k<names.length;k++)if(names[k].startsWith(q))hits.push(towns[k])
    const exact=hits.filter(t=>t[0].toLowerCase()===f.value.trim().toLowerCase())
    if(exact.length===1)selected[i]=exact[0]
    const results=[...new Set([...exact,...hits])].slice(0,6)
    for(const town of results){
      const button=document.createElement('button')
      button.textContent=town[0]+' · '+town[1]+'   ('+town[2].toFixed(2)+', '+town[3].toFixed(2)+')'
      button.onclick=()=>{
        selected[i]=town
        f.value=town[0]
        closeChoices()
        reset()
      }
      $('choices').append(button)
    }
  }
  reset()
}
const nearby=L.layerGroup().addTo(map)
function drawTowns(){
  nearby.clearLayers()
  if(!path.length||map.getZoom()<7)return
  const bounds=map.getBounds()
  const pixels=[path[0],path.at(-1)].map(p=>map.latLngToContainerPoint(p))
  for(const [name,,lat,lon] of towns){
    if(lat<bounds.getSouth()||lat>bounds.getNorth()||lon<bounds.getWest()||lon>bounds.getEast())continue
    const px=map.latLngToContainerPoint([lat,lon])
    if(px.y<55||pixels.some(p=>Math.abs(p.x-px.x)<105&&Math.abs(p.y-px.y)<50))continue
    pixels.push(px)
    L.circleMarker([lat,lon],{radius:2,color:'#9ec6d8',interactive:false})
      .bindTooltip(Object.assign(document.createElement('span'),{textContent:name}),
        {permanent:true,direction:'top',className:'town'}).addTo(nearby)
    if(pixels.length>=20)break
  }
}
map.on('moveend',drawTowns)
let guideKey,books={},busy=false
const guideURL=new URL('./saved-guide',location.href).href
const guideCache=()=>caches.open('aloft-guides-1')
const report=text=>$('guideStatus').textContent=text
const articles=L.layerGroup().addTo(map)
function articlePosition(key){
  const [,lat,lon]=JSON.parse(key)
  return [lat,lon+360*Math.round((path[0][1]-lon)/360)]
}
function locate(point,name){
  if($('windowView').open)$('exitWindow').click()
  $('reader').close()
  map.panTo(point,{animate:false})
  clearTimeout(focusTimer)
  focusLayer.clearLayers()
  L.circleMarker(point,{radius:15,color:'#ffdb88',fillOpacity:.2,interactive:false})
    .bindTooltip(Object.assign(document.createElement('span'),{textContent:name}),
      {permanent:true,direction:'top',className:'selected-place'}).addTo(focusLayer)
  focusTimer=setTimeout(()=>focusLayer.clearLayers(),6000)
  $('map').scrollIntoView({block:'center'})
}
function drawArticles(){
  articles.clearLayers()
  const groups=[]
  for(const [key,book] of Object.entries(books)){
    const point=articlePosition(key)
    const pixel=map.latLngToLayerPoint(point)
    const group=groups.find(g=>g.pixel.distanceTo(pixel)<40)
    if(group)group.items.push(book)
    else groups.push({pixel,point,items:[book]})
  }
  for(const {point,items} of groups){
    const single=items.length===1
    const title=single?'Läs om '+items[0].name:items.length+' artiklar i området'
    const icon=L.divIcon({className:'article-pin',iconSize:[40,40],
      html:single?'<span>W</span>':'<span>'+items.length+'</span>'})
    const marker=L.marker(point,{icon,title,zIndexOffset:800}).addTo(articles)
    marker.getElement().setAttribute('aria-label',title)
    marker.on('click',()=>single?openGuide(items[0]):openGuide(null,items))
  }
}
map.on('zoomend',drawArticles)

function showBooks(){
  drawArticles()
  const rows=Object.values(books)
  $('readGuide').hidden=!rows.length
  $("pinHint").hidden=!rows.length
  $('saveGuide').disabled=busy
  $('saveGuide').textContent=rows.length?'Uppdatera':'Spara reseguide'
  report(rows.length?rows.length+' artiklar · '+rows.filter(b=>b.image).length+' bilder sparade offline':'Spara upp till 30 platser före avresa.')
}
async function loadBooks(){
  const key=guideKey
  try{
    const cached=await (await guideCache()).match(key)
    if(key!==guideKey||!cached)return
    const saved=await cached.json()
    if(key!==guideKey||busy)return
    books=saved
    showBooks()
    if(frame)showFeed(...frame)
  }catch{report('Lokal lagring är inte tillgänglig.')}
}
function link(text,href){
  const a=document.createElement('a')
  a.href=href
  a.target='_blank'
  a.rel='noopener noreferrer'
  a.textContent=text
  return a
}
function openGuide(book,items=Object.values(books)){
  const body=$('pages')
  body.replaceChildren()
  if(book){
    const back=document.createElement('button')
    back.textContent='‹ Alla artiklar'
    back.onclick=()=>openGuide()
    const title=document.createElement('h2')
    title.textContent=book.title
    const key=Object.keys(books).find(k=>books[k]===book)
    const show=document.createElement('button')
    show.textContent='Visa på kartan'
    const point=articlePosition(key)
    show.onclick=()=>locate(point,book.name)
    body.append(back,title,show)
    if(book.image){
      const img=new Image()
      img.src=book.image
      img.alt=book.title
      const c=book.credit
      const credit=document.createElement('small')
      credit.append(link(c.artist,c.url),' · ',c.terms?link(c.license,c.terms):c.license)
      body.append(img,credit)
    }
    const p=document.createElement('p')
    p.textContent=book.text
    body.append(p,link('Wikipedia ('+book.lang+') · författare och historik',book.url+'&action=history'),' · ',
      link('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'),' · utdrag')
  }else{
    for(const b of items){
      const button=document.createElement('button')
      button.textContent=b.name+' · '+b.lang.toUpperCase()
      button.onclick=()=>openGuide(b)
      body.append(button)
    }
  }
  if(!$('reader').open)$('reader').showModal()
  $('reader').scrollTop=0
}
$('readGuide').onclick=()=>openGuide()
$('saveGuide').onclick=async()=>{
  const key=guideKey
  if(!key||busy)return
  busy=true
  $('saveGuide').disabled=true
  try{
    const list=stops(path,bands,land)
    if(!list.length)throw Error('Inga platser längs rutten.')
    const saved=await download(list,books,text=>{if(key===guideKey)report(text)})
    await (await guideCache()).put(key,new Response(JSON.stringify(saved)))
    if(key===guideKey){
      books=saved
      showBooks()
      if(frame)showFeed(...frame)
    }
  }catch(e){if(key===guideKey)report(e.name==='QuotaExceededError'?'Otillräckligt lagringsutrymme.':e.message)}
  finally{
    busy=false
    $('saveGuide').disabled=false
    if(key!==guideKey&&guideKey)loadBooks()
  }
}

const pins=L.layerGroup().addTo(map)
const focusLayer=L.layerGroup().addTo(map)
let bands,frame,focusTimer
const sides={left:'← Vänster',right:'Höger →',center:'Rakt fram'}
function clearFeed(){
  focusLayer.clearLayers()
  frame=null
  pins.clearLayers()
  $('upcoming').hidden=true
}
function showFeed(p,heading,speed,step,waiting=false){
  frame=[p,heading,speed,step,waiting]
  pins.clearLayers()
  const list=$('places')
  list.replaceChildren()
  $('upcoming').hidden=false
  const end=path.at(-1)
  const left=distance(p,end)
  const planned=!Number.isFinite(heading)
  const course=planned?bearing(p,end):heading
  const demo=step!==undefined
  $('basis').textContent=waiting?'Senaste position · riktning mot målet':planned?'Riktning mot målet':demo?'Simulerad kurs · tid i demonstrationen':'Aktuell kurs · tid vid oförändrad fart'
  const hits=ahead(bands,p,course,land,left,$('side').value)
  if(!hits.length)list.textContent=left<.05?'Vid målet':'Inga platser framför dig i detta urval.'
  for(const hit of hits){
    const point=[hit.point[0],hit.point[1]+360*Math.round((p[1]-hit.point[1])/360)]
    const book=books[keyFor(hit)]
    if(!book)L.circleMarker(point,{radius:6,color:'#ffdb88',weight:2,fillColor:'#102c43',fillOpacity:1})
      .bindTooltip(Object.assign(document.createElement('span'),{textContent:hit.name}))
      .on('click',()=>locate(point,hit.name)).addTo(pins)
    const row=document.createElement('button')
    const title=document.createElement('span')
    const detail=document.createElement('small')
    const side=document.createElement('b')
    title.textContent=hit.name
    side.textContent=sides[hit.side]
    const seconds=demo?hit.along/left*(120-step)/2:speed>=1&&!planned?hit.along*3600/speed:null
    const eta=seconds==null?'':seconds<60?' · ~'+Math.ceil(seconds)+' s':' · ~'+Math.round(seconds/60)+' min'
    detail.textContent=hit.label+' · '+(hit.along<1?Math.round(hit.along*1000)+' m':hit.along.toFixed(1)+' km')+eta
    row.append(title,side,detail)
    if(book){
      const read=document.createElement('span')
      read.className='read'
      read.textContent='Läs artikel ›'
      row.append(read)
      row.onclick=()=>openGuide(book)
    }else{
      row.onclick=()=>locate(point,hit.name)
    }
    list.append(row)
  }
}
$('side').onchange=()=>{if(frame)showFeed(...frame)}

let follow=false
map.on('dragstart',()=>{follow=false})
function reset(){
  follow=false
  clearFeed()
  guideKey=null
  books={}
  articles.clearLayers()
  $('guide').hidden=true
  session++
  document.body.classList.remove('active')
  $('routeTitle').hidden=true
  $('phase').textContent='Planering'
  $('progress').value=0
  $('pct').textContent='0 %'
  $('rateLabel').textContent=land?'Till målet':'Vertikalfart'
  $('arrivalLabel').textContent='Ankomst ≈'
  for(const key of ['rate','course','eta'])$(key).textContent='–'
  clearInterval(timer)
  if(watch!=null)navigator.geolocation.clearWatch(watch)
  watch=null
  $('stop').hidden=true
  map.invalidateSize()
  $('actions').hidden=false
  track.setLatLngs([])
  plane.remove()
  layers.clearLayers()
  nearby.clearLayers()
  $('speed').textContent=$('alt').textContent=$('left').textContent='–'
  const codes=fields.map(f=>land?f.value:f.value.trim().toUpperCase())
  const points=codes.map((code,i)=>{
    if(land){
      fields[i].nextElementSibling.textContent=selected[i]?.[1]||'Välj ort'
      return selected[i]?.slice(2)
    }
    const port=airports[code]
    fields[i].nextElementSibling.textContent=port?.[2]||'Okänd kod'
    return port?.slice(0,2)
  })
  path=[]
  $('info').textContent=land?'Ange två orter. Den streckade linjen visar fågelvägen.':'Ange två flygplatskoder.'
  if(points.includes(undefined)||distance(...points)<0.001)return say(land?'Välj två olika orter':'Välj två olika flygplatser')
  path=route(...points)
  guideKey=guideURL+'?route='+encodeURIComponent(JSON.stringify([land,...points]))
  $('guide').hidden=false
  showBooks()
  loadBooks()
  showFeed(path[0],null,null)
  const line=L.polyline(path,{dashArray:'5 7',color:'#87f3de'}).addTo(layers)
  map.fitBounds(line.getBounds(),{padding:[48,55],maxZoom:land?10:7})
  codes.forEach((code,i)=>L.circleMarker(path[i*120],{radius:5,color:'white',fillOpacity:1})
    .bindTooltip(Object.assign(document.createElement('span'),{textContent:code}),{permanent:true,direction:'top'}).addTo(layers))
  $('left').textContent=metric(distance(...points),'km')
  if(land){
    drawTowns()
    say('Fågelvägen')
    try{
      localStorage.setItem('aloft-towns',JSON.stringify(selected))
      localStorage.setItem('aloft-mode','land')
    }catch{}
    return
  }
  try{localStorage.setItem('aloft-mode','flight')}catch{}
  say('Planerad rutt')
  $('info').textContent='Välj live för telefonens position eller simulera resan på en minut.'
  try{localStorage.setItem('aloft-route',codes.join(','))}catch{}
}
function update(p,heading,speed,alt,rate,step){
  const end=path.at(-1)
  const left=distance(p,end)
  const total=distance(path[0],end)
  const percent=step===120?100:progress(total,left)
  $('progress').value=percent
  $('pct').textContent=percent+' %'
  $('course').textContent=Number.isFinite(heading)&&speed!==0?Math.round(heading)%360+'°':'–'
  $('rate').textContent=land?(left<0.01?'–':Math.round(bearing(p,end))%360+'°'):metric(rate,'m/min')
  $('phase').textContent=phase(land,speed,alt,rate)
  const mins=remainingMinutes(left,speed)
  if(step!==undefined){
    $('phase').textContent=step===120?(land?'Framme':'Landat'):$('phase').textContent
    $('arrivalLabel').textContent='Demo kvar'
    $('eta').textContent=Math.ceil((120-step)/2)+' s'
  }else{
    $('eta').textContent=mins===null?'–':new Date(Date.now()+mins*60000).toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit'})
  }
  showFeed(p,speed>=1||step!==undefined?heading:null,speed,step)
  const prev=track.getLatLngs().at(-1)?.lng??path[0][1]
  p=[p[0],p[1]+360*Math.round((prev-p[1])/360)]
  track.addLatLng(p)
  plane.setLatLng(p).addTo(map)
  const icon=plane.getElement().firstChild
  icon.textContent=land?'●':Number.isFinite(heading)?'✈':'●'
  icon.style.transform='rotate('+((heading??90)-90)+'deg)'
  if(!focusLayer.getLayers().length){
    if(follow&&!map.getBounds().pad(-.22).contains(p))map.panTo(p,{animate:false})
    else if(!map.getBounds().contains(p))map.panTo(p)
  }
  $('left').textContent=distance(p,path.at(-1))<1?metric(distance(p,path.at(-1))*1000,'m'):metric(distance(p,path.at(-1)),'km')
  $('speed').textContent=metric(speed,'km/h')
  $('alt').textContent=metric(alt,'m')
}
function start(live){
  const wasDetailed=follow
  reset()
  if(wasDetailed&&path.length){
    follow=true
    map.setView(path[0],10,{animate:false})
  }
  if(!path.length)return
  document.body.classList.add('active')
  $('routeTitle').textContent=fields.map(f=>f.value).join('   →   ')
  $('routeTitle').hidden=false
  map.invalidateSize()
  $('phase').textContent='Väntar på position'
  $('stop').hidden=false
  $('actions').hidden=true
  const id=session
  if(!live){
    let i=0
    $('info').textContent='Simulerad fart och höjd. Den gula linjen visar den avverkade sträckan.'
    if(land)$('info').textContent='Simulerad resa i 60 km/h, uppspelad på en minut längs fågelvägen.'
    say(land?'Simulering · land':'Simulering')
    timer=setInterval(()=>{
      const k=Math.min(1,i/15,(120-i)/15)
      update(path[i],bearing(path[Math.min(i,119)],path[Math.min(120,i+1)]),land?(i===120?0:60):850*k,land?null:10800*k,land?null:i>0&&i<15?720:i>105&&i<120?-720:0,i)
      if(i++===120){clearInterval(timer);say('Simulering klar')}
    },500)
    return
  }
  say('Söker position…')
  $('info').textContent='Håll sidan öppen. Ankomst i telefonens lokala tid beräknas från fågelvägen och aktuell fart. Streck betyder att värde saknas.'
  if(!navigator.geolocation)return say('Plats saknas')
  const samples=[]
  function stale(){
    if(frame&&!frame[4])showFeed(frame[0],null,null,undefined,true)
    $('phase').textContent='Väntar på position'
    for(const key of ['speed','alt','course','rate','eta'])$(key).textContent='–'
  }
  let last
  timer=setInterval(()=>{if(Date.now()-last>30000){stale();say('Senast kända position · över 30 s')}},1000)
  watch=navigator.geolocation.watchPosition(({coords:c,timestamp})=>{
    if(id!==session)return
    last=timestamp
    say('Live · ±'+metric(c.accuracy,'m'))
    update([c.latitude,c.longitude],c.heading,c.speed==null?null:c.speed*3.6,c.altitude,verticalRate(samples,timestamp,c.altitude))
  },e=>{if(id===session){stale();say(e.code===1?'Platsåtkomst nekad':'Ingen ny position')}},
  {enableHighAccuracy:true,maximumAge:0,timeout:300000})
}
async function init(){
  const [data,world,places,sights]=await Promise.all(['airports.json','world.json','towns.json','sights.json'].map(async url=>(await fetch(url)).json()))
  airports=data
  towns=places
  bands=indexPlaces(towns,sights)
  const cameraBands=new Map(bands)
  fetch('lakes.json').then(r=>r.json()).then(lakes=>{
    for(const [n,rows] of indexPlaces([],lakes))cameraBands.set(n,[...rows,...(bands.get(n)||[])])
  }).catch(()=>{})
  setupWindow(cameraBands,()=>books,()=>land,openGuide,locate)
  names=towns.map(t=>normalize(t[0]))
  $('land').onclick=()=>chooseMode(true)
  $('flight').onclick=()=>chooseMode(false)
  document.addEventListener('click',e=>{if(!fields.includes(e.target))closeChoices()})
  map.createPane('overview').style.zIndex=300
  L.geoJSON(world,{pane:'overview',interactive:false,style:{color:'#528293',weight:.8,fillColor:'#235264',fillOpacity:1}}).addTo(map)
  fetch('atlas.bin').then(r=>r.arrayBuffer()).then(buf=>attachAtlas(map,buf))
    .catch(()=>{$('detail').textContent='Detaljkartan saknas. Öppna online igen.'})
  const codes=Object.keys(data).sort()
  fields.forEach((field,i)=>{
    try{field.value=localStorage.getItem('aloft-route')?.split(',')[i]||field.value}catch{}
    field.onfocus=()=>{closeChoices();field.select()}
    field.oninput=()=>{
      if(land)return searchTown(field,i)
      const q=field.value.toUpperCase()
      $('ports').replaceChildren(...codes.filter(c=>c.startsWith(q)||data[c][2].toUpperCase().startsWith(q)).slice(0,20).map(c=>new Option(data[c][2],c)))
      reset()
    }
  })
  $('detail').onclick=()=>{
    if(!path.length)return
    const mid=map.hasLayer(plane)?plane.getLatLng():path[60]
    follow=map.getZoom()<9
    if(!follow)map.fitBounds(L.latLngBounds(path),{padding:[40,45],maxZoom:8})
    else map.setView(mid,10,{animate:false})
  }
  map.on('zoomend',()=>{$('detail').textContent=map.getZoom()>=9?'Hela rutten':'Detaljkarta'})
  $('swap').onclick=()=>{selected.reverse();[fields[0].value,fields[1].value]=[fields[1].value,fields[0].value];reset()}
  $('plan').onsubmit=e=>{e.preventDefault();closeChoices();document.activeElement.blur()}
  $('gps').onclick=()=>start(true)
  $('demo').onclick=()=>start(false)
  $('stop').onclick=reset
  let savedLand=false
  try{savedLand=localStorage.getItem('aloft-mode')==='land'}catch{}
  chooseMode(savedLand)
}
init().catch(e=>{console.error(e);say('Kunde inte läsa kartan. Ladda om online.')})
async function cacheApp(){
  const sw=navigator.serviceWorker
  const hadController=!!sw.controller
  const button=$('refresh')
  let reload=false
  sw.addEventListener('controllerchange',()=>{
    if(!hadController)return
    if(reload)location.reload()
    else button.textContent='Öppna ny version'
  })
  const reg=await sw.register('./sw.js',{updateViaCache:'none'})
  button.onclick=async()=>{
    if(button.textContent==='Öppna ny version')return location.reload()
    if(!$('stop').hidden&&!confirm('Avsluta spårningen om en uppdatering hittas?'))return
    button.disabled=true
    button.textContent='Kontrollerar…'
    try{
      reload=true
      await reg.update()
      const worker=reg.installing||reg.waiting
      if(worker){
        button.textContent='Hämtar…'
        worker.onstatechange=()=>{
          if(worker.state==='redundant'){
            button.disabled=false
            reload=false
            button.textContent='Försök igen'
          }
        }
        return
      }
      button.textContent='Senaste versionen'
    }catch{button.textContent='Kontrollera nätet'}
    reload=false
    button.disabled=false
  }
  await navigator.serviceWorker.ready
  $('offline').textContent='✓ Offlineklar'
}
cacheApp().catch(()=>$('offline').textContent='Offline ej klart')
