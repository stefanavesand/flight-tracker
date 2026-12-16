import {distance,bearing,route} from './geo.mjs'
const $=id=>document.getElementById(id)
const say=text=>$('state').textContent=text
const metric=(n,u)=>Number.isFinite(n)?Math.round(n)+' '+u:'–'
const fields=[$('from'),$('to')]
const map=L.map('map',{preferCanvas:true,zoomControl:false,minZoom:1,maxZoom:10}).setView([50,10],3)
L.control.zoom({position:'bottomright'}).addTo(map)
const layers=L.layerGroup().addTo(map)
const track=L.polyline([],{color:'#ffdc85',weight:4}).addTo(map)
const plane=L.marker([0,0],{icon:L.divIcon({className:'plane',html:'<div>✈</div>',iconSize:[36,36]})})
let airports,path=[],timer,watch,session=0

function reset(){
  session++
  clearInterval(timer)
  if(watch!=null)navigator.geolocation.clearWatch(watch)
  watch=null
  $('stop').hidden=true
  $('actions').hidden=false
  track.setLatLngs([])
  plane.remove()
  layers.clearLayers()
  $('speed').textContent=$('alt').textContent=$('left').textContent='–'
  const codes=fields.map(f=>f.value.trim().toUpperCase())
  const points=codes.map((code,i)=>{
    const port=airports[code]
    fields[i].nextElementSibling.textContent=port?.[2]||'Okänd kod'
    return port?.slice(0,2)
  })
  path=[]
  if(points.includes(undefined)||codes[0]===codes[1])return say('Välj två olika flygplatser')
  path=route(...points)
  const line=L.polyline(path,{dashArray:'5 7',color:'#87f3de'}).addTo(layers)
  map.fitBounds(line.getBounds(),{padding:[48,55],maxZoom:7})
  codes.forEach((code,i)=>L.circleMarker(path[i*120],{radius:5,color:'white',fillOpacity:1})
    .bindTooltip(code,{permanent:true,direction:'top'}).addTo(layers))
  $('left').textContent=metric(distance(...points),'km')
  say('Planerad rutt')
  $('info').textContent='Välj live för telefonens position eller simulera resan på en minut.'
  try{localStorage.setItem('aloft-route',codes.join(','))}catch{}
}
function update(p,heading,speed,alt){
  const prev=track.getLatLngs().at(-1)?.lng??path[0][1]
  p=[p[0],p[1]+360*Math.round((prev-p[1])/360)]
  track.addLatLng(p)
  plane.setLatLng(p).addTo(map)
  const icon=plane.getElement().firstChild
  icon.textContent=Number.isFinite(heading)?'✈':'●'
  icon.style.transform='rotate('+((heading??90)-90)+'deg)'
  if(!map.getBounds().contains(p))map.panTo(p)
  $('left').textContent=metric(distance(p,path.at(-1)),'km')
  $('speed').textContent=metric(speed,'km/h')
  $('alt').textContent=metric(alt,'m')
}
function start(live){
  reset()
  if(!path.length)return
  $('stop').hidden=false
  $('actions').hidden=true
  const id=session
  if(!live){
    let i=0
    $('info').textContent='Simulerad fart och höjd. Den gula linjen visar den avverkade sträckan.'
    say('Simulering')
    timer=setInterval(()=>{
      const k=Math.min(1,i/15,(120-i)/15)
      update(path[i],bearing(path[Math.min(i,119)],path[Math.min(120,i+1)]),850*k,10800*k)
      if(i++===120){clearInterval(timer);say('Simulering klar')}
    },500)
    return
  }
  say('Söker position…')
  $('info').textContent='Håll sidan öppen. Streck betyder att värde saknas. Positionen skickas inte vidare.'
  if(!navigator.geolocation)return say('Plats saknas')
  let last
  timer=setInterval(()=>{if(Date.now()-last>30000)say('Senast kända position · över 30 s')},1000)
  watch=navigator.geolocation.watchPosition(({coords:c,timestamp})=>{
    if(id!==session)return
    last=timestamp
    say('Live · ±'+metric(c.accuracy,'m'))
    update([c.latitude,c.longitude],c.heading,c.speed==null?null:c.speed*3.6,c.altitude)
  },e=>{if(id===session)say(e.code===1?'Platsåtkomst nekad':'Ingen ny position')},
  {enableHighAccuracy:true,maximumAge:0,timeout:300000})
}
async function init(){
  const [data,world]=await Promise.all(['airports.json','world.json'].map(async url=>(await fetch(url)).json()))
  airports=data
  L.geoJSON(world,{interactive:false,style:{color:'#528293',weight:.8,fillColor:'#235264',fillOpacity:1}}).addTo(map)
  const codes=Object.keys(data).sort()
  fields.forEach((field,i)=>{
    try{field.value=localStorage.getItem('aloft-route')?.split(',')[i]||field.value}catch{}
    field.onfocus=()=>field.select()
    field.oninput=()=>{
      const q=field.value.toUpperCase()
      $('ports').replaceChildren(...codes.filter(c=>c.startsWith(q)||data[c][2].toUpperCase().startsWith(q)).slice(0,20).map(c=>new Option(data[c][2],c)))
      reset()
    }
  })
  $('swap').onclick=()=>{[fields[0].value,fields[1].value]=[fields[1].value,fields[0].value];reset()}
  $('plan').onsubmit=e=>e.preventDefault()
  $('gps').onclick=()=>start(true)
  $('demo').onclick=()=>start(false)
  $('stop').onclick=reset
  reset()
}
init().catch(e=>{console.error(e);say('Kunde inte läsa kartan. Ladda om online.')})
async function cacheApp(){
  await navigator.serviceWorker.register('./sw.js')
  await navigator.serviceWorker.ready
  $('offline').textContent='✓ Offlineklar'
}
cacheApp().catch(()=>$('offline').textContent='Offline ej klart')
