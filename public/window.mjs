import {miniMap} from './atlas.mjs'
import {bearing,distance} from './geo.mjs'
import {keyFor} from './guide.mjs'

const rad=Math.PI/180
export const delta=(target,heading)=>(target-heading+540)%360-180
// Project the rear lens (-Z) onto the horizontal plane after Z-X-Y rotation.
// Screen rotation is around the lens axis and must not be added again.
const wrap=a=>(a%360+360)%360
export function lensYaw(alpha,beta,gamma){
  const east=-Math.sin(gamma*rad)
  const north=Math.sin(beta*rad)*Math.cos(gamma*rad)
  if(Math.hypot(east,north)<0.08)return null
  return wrap(Math.atan2(east,north)/rad-alpha)
}
export function targets(near,h,half=24){
  const front=near.filter(item=>Math.abs(delta(item.angle,h))<=half)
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
  let reference=null,relative=null,calibrated=false,flat=false,needsAnchor=false
  const inset=$('mini'),toggle=$('toggleMap'),renderMini=miniMap(inset)
  let showMapInset=true
  toggle.onclick=()=>{
    showMapInset=!showMapInset
    paint()
  }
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
    const ios=Number.isFinite(e.webkitCompassHeading)&&!(e.webkitCompassAccuracy<0)
    const rotation=[e.alpha,e.beta,e.gamma].every(Number.isFinite)
    if(!rotation&&!ios)return
    const beta=e.beta??90,gamma=e.gamma??0
    pitch=Math.asin(-Math.cos(beta*rad)*Math.cos(gamma*rad))/rad
    relative=rotation?lensYaw(e.alpha,beta,gamma):null
    flat=rotation&&relative===null
    // On iOS alpha is relative. Anchor it to the compass with the screen
    // facing up, where the natural top edge has a well-defined azimuth.
    if(!calibrated&&rotation){
      if(ios&&pitch < -65)reference=wrap(e.webkitCompassHeading+e.alpha)
      else if(!ios&&e.absolute)reference=0
    }
    needsAnchor=rotation&&ios&&reference===null
    if(flat||needsAnchor)heading=null
    else if(relative!==null&&reference!==null)heading=wrap(relative+reference)
    else heading=ios?e.webkitCompassHeading:null
    measured=Date.now()
  }
  $('north').onclick=()=>{
    if(calibrated){
      calibrated=false
      reference=heading=null
    }else if(relative!==null&&Date.now()-measured<3000){
      reference=wrap(-relative)
      calibrated=true
      heading=0
    }
    paint()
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
    $('north').hidden=manual||(!calibrated&&(relative===null||Date.now()-measured>=3000))
    $('north').textContent=calibrated?'Återställ norr':'Sätt vy till norr'
    $('direction').hidden=!manual
    $('aim').hidden=!!(manual||valid||!usable||!near.length)
    $('azimuth').textContent=valid?compass[Math.round(h/45)%8]+' '+degrees(h):'–'
    $('west').textContent=valid?degrees(h-20):''
    $('east').textContent=valid?degrees(h+20):''
    $('fix').textContent=fresh?'GPS ±'+Math.round(position.coords.accuracy)+' m':position?'Senast för '+age+' s sedan':gpsMessage
    const horizontal=dialog.clientWidth>dialog.clientHeight
    const warning=!usable?'Väntar på aktuell position':needsAnchor&&!manual&&!valid?'Håll skärmen plant uppåt en stund eller rikta mot norr och tryck nedan.':flat&&!manual?'Lyft kameran mot horisonten':!valid?'Kompass saknas. Välj manuell riktning.':''
    $('nearbyCount').textContent=usable?near.length+' inom '+$('radius').value+' km':'–'
    let hint=near.length?'Tryck på en plats · ungefärligt läge':+$('radius').value<200?'Inga platser i registret här. Öka räckvidden.':'Inga platser inom 200 km.'
    const w=layer.clientWidth,height=layer.clientHeight
    const used=[],visible=new Set(),shown=[]
    toggle.hidden=!isLand()
    toggle.textContent=showMapInset?'Dölj karta':'Visa karta'
    toggle.setAttribute('aria-pressed',String(showMapInset))
    inset.hidden=!(showMapInset&&isLand()&&usable)
    const insetSize=Math.min(152,Math.floor(w*.4),height-10)
    inset.style.width=Math.max(0,insetSize)+'px'
    const reserve=inset.hidden?0:insetSize+8
    const half=horizontal?32:24
    const focal=w/(2*Math.tan(half*rad))
    if(!warning&&height>=62)for(const item of targets(near,h,half)){
      const offset=delta(item.angle,h)
      const outside=Math.abs(offset)>half
      const projected=Math.max(-half,Math.min(half,offset))
      let x=Math.max(77,Math.min(w-77,w/2+Math.tan(projected*rad)*focal))
      if(reserve&&height-reserve<65)x=Math.max(x,reserve+77)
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
      const y=[0,-64,64,-128,128,-192,192, height-32-ideal].map(d=>ideal+d).find(v=>(!reserve||x>reserve+75||v>reserve+30)&&v>=31&&v<=height-31&&!used.some(([a,b])=>Math.abs(a-x)<155&&Math.abs(b-v)<61))
      if(y===undefined)continue
      used.push([x,y])
      shown.push(item)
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
      button.firstChild.textContent=outside?arrow+' Utanför bild':(arrow||icons[item.type]||'◆')+' '+item.name
      button.lastChild.textContent=outside?item.name+' · '+degrees(item.angle):(item.km<1?Math.round(item.km*1000)+' m':item.km.toFixed(1)+' km')+(item.book?' · Läs ›':' · '+item.type)
      button.style.left=x+'px'
      button.style.top=y+'px'
      visible.add(key)
      if(visible.size===6)break
    }
    if(!inset.hidden&&!renderMini(position,+$('radius').value,h,half,shown))inset.hidden=true
    for(const el of Array.from(layer.children))if(!visible.has(el.dataset.id))el.remove()
    $('hint').textContent=warning||(!fresh?'Senast kända position · ':'')+hint
  }
  $('openWindow').disabled=false
  $('openWindow').onclick=async()=>{
    const id=++session
    reference=relative=null
    calibrated=flat=needsAnchor=false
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
