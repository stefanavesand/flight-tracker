import {bearing,distance} from './geo.mjs'
import {keyFor} from './guide.mjs'

const rad=Math.PI/180
export const delta=(target,heading)=>(target-heading+540)%360-180
export function targets(near,h){
  const front=near.filter(item=>Math.abs(delta(item.angle,h))<=24)
  if(front.length||!near.length)return front
  return [near.reduce((a,b)=>Math.abs(delta(a.angle,h))<=Math.abs(delta(b.angle,h))?a:b)]
}
export function around(bands,origin,radius,books){
  const found=[]
  for(let n=Math.floor(origin[0]-radius/110);n<=origin[0]+radius/110;n++){
    for(const {row,sight,index} of bands.get(n)||[]){
      const [name,type,lat,lon]=row
      const point=[lat,lon]
      const km=distance(origin,point)
      if(km>radius||km<.03)continue
      const item={name,point,km,type:sight?type:'Ort',angle:bearing(origin,point)}
      item.book=books[keyFor(item)]
      item.score=km/radius+(item.book?-2:sight?0:Math.log10(index+1)/12)
      found.push(item)
    }
  }
  return found.sort((a,b)=>a.score-b.score)
}

const icons={'Sjö':'≋','Berg':'▲','Ort':'●','Museum':'▥','Slott':'♜','Park':'♧'}
const compass=['N','NO','Ö','SO','S','SV','V','NV']
const degrees=a=>Math.round((a+360)%360)%360+'°'
export function setupWindow(bands,getBooks,isLand,read,showMap){
  const $=id=>document.getElementById(id)
  const dialog=$('windowView'),video=$('lens'),layer=$('markers')
  let session=0,watch,timer,position,heading,pitch,measured,near=[],gpsMessage
  function stop(){
    session++
    if(watch!=null)navigator.geolocation.clearWatch(watch)
    watch=null
    window.removeEventListener('deviceorientation',orient)
    window.removeEventListener('deviceorientationabsolute',orient)
    clearInterval(timer)
    video.srcObject?.getTracks().forEach(t=>t.stop())
    video.srcObject=null
    layer.replaceChildren()
    if(dialog.open)dialog.close()
  }
  function orient(e){
    if(Number.isFinite(e.webkitCompassHeading)&&!(e.webkitCompassAccuracy<0))heading=e.webkitCompassHeading
    else if(e.absolute&&Number.isFinite(e.alpha))heading=(360-e.alpha)%360
    else return
    measured=Date.now()
    pitch=Number.isFinite(e.beta)?Math.asin(-Math.cos(e.beta*rad)*Math.cos((e.gamma||0)*rad))/rad:0
  }
  function refresh(){
    near=position?around(bands,[position.coords.latitude,position.coords.longitude],+$('radius').value,getBooks()):[]
  }
  function inspect(item){
    if(item.book)return read(item.book)
    $('placeName').textContent=item.name
    $('placeInfo').textContent=item.type+' · '+degrees(item.angle)+' · '+item.km.toFixed(1)+' km. Ingen artikel sparad för platsen i den här reseguiden.'
    $('placeMap').onclick=()=>{$('placeView').close();stop();showMap(item.point,item.name)}
    $('placeView').showModal()
  }
  function paint(){
    const manual=$('manual').checked
    const h=manual?+$('direction').value:Date.now()-measured<3000?heading:null
    const valid=Number.isFinite(h)
    const age=position?Math.floor((Date.now()-position.timestamp)/1000):Infinity
    const usable=age<30||(age<300&&!(position.coords.speed>0.5)&&isLand())
    const fresh=age<30
    $('direction').hidden=!manual
    $('aim').hidden=!!(manual||valid||!usable||!near.length)
    $('azimuth').textContent=valid?compass[Math.round(h/45)%8]+' '+degrees(h):'–'
    $('west').textContent=valid?degrees(h-20):''
    $('east').textContent=valid?degrees(h+20):''
    $('fix').textContent=fresh?'GPS ±'+Math.round(position.coords.accuracy)+' m':position?'Senast för '+age+' s sedan':gpsMessage
    const horizontal=dialog.clientWidth>dialog.clientHeight
    const warning=horizontal?'Håll mobilen stående':!usable?'Väntar på aktuell position':!valid?'Kompass saknas. Välj manuell riktning.':''
    $('nearbyCount').textContent=usable?near.length+' inom '+$('radius').value+' km':'–'
    let hint=near.length?'Tryck på en plats · ungefärligt läge':+$('radius').value<200?'Inga platser i registret här. Öka räckvidden.':'Inga platser inom 200 km.'
    const w=layer.clientWidth,height=layer.clientHeight
    const used=[],visible=new Set()
    const focal=w/(2*Math.tan(24*rad))
    if(!warning&&height>=62)for(const item of targets(near,h)){
      const offset=delta(item.angle,h)
      const outside=Math.abs(offset)>24
      const projected=Math.max(-24,Math.min(24,offset))
      const x=Math.max(77,Math.min(w-77,w/2+Math.tan(projected*rad)*focal))
      const dip=!isLand()&&position.coords.altitude>1000?Math.atan2(position.coords.altitude,item.km*1000)/rad:0
      const tilt=(manual?0:pitch)+dip
      const raw=height/2+Math.tan(Math.max(-85,Math.min(85,tilt))*rad)*focal
      const ideal=outside?height/2:Math.min(height-31,Math.max(31,raw))
      const arrow=outside?(offset<0?'←':'→'):raw<31?'↑':raw>height-31?'↓':''
      if(outside){
        const turn=offset<0?'vänster':'höger'
        hint=manual?'Ställ riktningen på '+degrees(item.angle):'Vrid '+Math.round(Math.abs(offset))+'° åt '+turn
      }else if(!visible.size&&arrow){
        hint=arrow==='↑'?'Rikta kameran uppåt':'Rikta kameran nedåt'
      }
      const y=[0,-64,64,-128,128,-192,192].map(d=>ideal+d).find(v=>v>=31&&v<=height-31&&!used.some(([a,b])=>Math.abs(a-x)<155&&Math.abs(b-v)<61))
      if(y===undefined)continue
      used.push([x,y])
      const key=keyFor(item)
      let button=Array.from(layer.children).find(el=>el.dataset.id===key)
      if(!button){
        button=document.createElement('button')
        button.dataset.id=key
        button.append(document.createElement('b'),document.createElement('small'))
        layer.append(button)
      }
      button.onclick=()=>inspect(item)
      button.classList.toggle('edge',!!arrow)
      button.firstChild.textContent=(arrow||icons[item.type]||'◆')+' '+item.name
      button.lastChild.textContent=(item.km<1?Math.round(item.km*1000)+' m':item.km.toFixed(1)+' km')+(item.book?' · Läs ›':' · '+item.type)
      button.style.left=x+'px'
      button.style.top=y+'px'
      visible.add(key)
      if(visible.size===6)break
    }
    for(const el of Array.from(layer.children))if(!visible.has(el.dataset.id))el.remove()
    $('hint').textContent=warning||(!fresh?'Senast kända position · ':'')+hint
  }
  $('openWindow').disabled=false
  $('openWindow').onclick=async()=>{
    const id=++session
    position=heading=measured=null
    near=[]
    pitch=0
    gpsMessage='Söker position…'
    $('manual').checked=false
    $('radius').value=isLand()?'10':'100'
    $('videoError').hidden=true
    dialog.showModal()
    paint()
    timer=setInterval(paint,100)
    try{
      await window.DeviceOrientationEvent?.requestPermission?.()

    }catch{if(id!==session)return}
    if(id!==session)return
    window.addEventListener('deviceorientation',orient)
    window.addEventListener('deviceorientationabsolute',orient)
    if(navigator.geolocation){
      watch=navigator.geolocation.watchPosition(p=>{
        if(id===session){position=p;refresh()}
      },e=>{
        if(id!==session)return
        if(e.code===1){position=null;near=[]}
        gpsMessage=e.code===1?'Plats nekad':'Position saknas'
      },{maximumAge:0,enableHighAccuracy:true,timeout:60000})
    }else gpsMessage='Plats saknas'
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
      if(id!==session)return stream.getTracks().forEach(t=>t.stop())
      video.srcObject=stream
      await video.play()
    }catch{
      if(id===session)$('videoError').hidden=false
    }
  }
  $('aim').onclick=()=>{
    if(!near.length)return
    $('manual').checked=true
    $('direction').value=Math.round(near[0].angle)%360
    paint()
  }
  $('radius').onchange=refresh
  $('exitWindow').onclick=stop
  dialog.oncancel=e=>{e.preventDefault();stop()}
  window.addEventListener('pagehide',stop)
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open)stop()})
}
