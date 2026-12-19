// Each 5° cell holds clipped polygons and lines in 0.0001° local units.
export function readAtlas(buffer){
  const view=new DataView(buffer)
  const cells=new Map()
  for(let offset=0;offset<view.byteLength;){
    const x=view.getInt16(offset,true), y=view.getInt16(offset+2,true)
    const length=view.getUint32(offset+4,true)
    offset+=8
    if(length%4||offset+length>view.byteLength)throw Error('Ogiltig kartdata')
    cells.set(x+'_'+y,new Uint16Array(buffer,offset,length/2))
    offset+=length
  }
  return cells
}

const colors=['#20485a','#516373','#09263f','#4394b3','#9bb0ba','#daac72']
function paint(ctx,cell,x,y,zoom,origin){
  const scale=256*2**zoom
  const toX=lon=>(lon+180)*scale/360-origin.x
  const toY=lat=>(1-Math.asinh(Math.tan(Math.max(-85.05113,Math.min(85.05113,lat))*Math.PI/180))/Math.PI)*scale/2-origin.y
  const west=x*5,south=y*5
  ctx.fillStyle=colors[2]
  ctx.fillRect(toX(west),toY(south+5),scale/72,toY(south)-toY(south+5))
  let i=0
  while(i<cell.length){
    const kind=cell[i++], rings=cell[i++]
    ctx.beginPath()
    for(let r=0;r<rings;r++){
      const count=cell[i]+65536*cell[i+1]
      i+=2
      for(let j=0;j<count;j++){
        const px=toX(west+cell[i++]/10000)
        const py=toY(south+cell[i++]/10000)
        if(j===0)ctx.moveTo(px,py)
        else ctx.lineTo(px,py)
      }
    }
    if(kind<3){
      ctx.fillStyle=colors[kind]
      ctx.fill('evenodd')
    }else{
      ctx.lineWidth=(kind===5?1.5:1)*Math.min(1.5,zoom/10)
      ctx.setLineDash(kind===4?[4,3]:[])
      ctx.strokeStyle=colors[kind]
      ctx.stroke()
    }
  }
}

let atlasCells
export function attachAtlas(map,buffer){
  const cells=readAtlas(buffer)
  atlasCells=cells
  const pane=map.createPane('atlas')
  pane.style.zIndex=350
  pane.style.pointerEvents='none'
  const canvas=L.DomUtil.create('canvas','leaflet-zoom-hide',pane)
  const ctx=canvas.getContext('2d')
  function render(){
    const z=map.getZoom()
    const active=z>=7
    canvas.hidden=!active
    document.getElementById('legend').hidden=!active
    if(!active)return
    const size=map.getSize(),dpr=Math.min(devicePixelRatio,2)
    const margin=80
    const origin=map.getPixelBounds().min.subtract([margin,margin])
    L.DomUtil.setPosition(canvas,map.containerPointToLayerPoint([-margin,-margin]))
    canvas.width=(size.x+2*margin)*dpr
    canvas.height=(size.y+2*margin)*dpr
    canvas.style.width=canvas.width/dpr+'px'
    canvas.style.height=canvas.height/dpr+'px'
    ctx.scale(dpr,dpr)
    const nw=map.unproject(origin,z)
    const se=map.unproject(origin.add(size).add([2*margin,2*margin]),z)
    for(let x=Math.floor(nw.lng/5);x<=Math.floor(se.lng/5);x++){
      const wrapped=((x+36)%72+72)%72-36
      for(let y=Math.floor(se.lat/5);y<=Math.floor(nw.lat/5);y++){
        const cell=cells.get(wrapped+'_'+y)
        if(cell)paint(ctx,cell,x,y,z,origin)
      }
    }
  }
  map.on('moveend resize',render)
  render()
}

// Share the regional map's decoded cells. Repaint the terrain only after
// movement or a range change, independently of compass updates.
export function miniMap(canvas){
  const base=document.createElement('canvas')
  const size=360,center=size/2
  canvas.width=canvas.height=base.width=base.height=size
  const ctx=canvas.getContext('2d')
  const terrain=base.getContext('2d')
  let previous
  return (position,radius,heading,half,places)=>{
    const {latitude:lat,longitude:lon}=position.coords
    if(!atlasCells||Math.abs(lat)>85)return false
    const key=[lat.toFixed(4),lon.toFixed(4),radius].join('/')
    if(key!==previous){
      previous=key
      const zoom=Math.log2(40075*Math.cos(lat*Math.PI/180)*center/(radius*256))
      const origin=L.CRS.EPSG3857.latLngToPoint(L.latLng(lat,lon),zoom).subtract([center,center])
      const [nw,se]=[origin,origin.add([size,size])].map(p=>L.CRS.EPSG3857.pointToLatLng(p,zoom))
      terrain.fillStyle=colors[2]
      terrain.fillRect(0,0,size,size)
      for(let x=Math.floor(nw.lng/5);x<=Math.floor(se.lng/5);x++){
        for(let y=Math.floor(se.lat/5);y<=Math.floor(nw.lat/5);y++){
          const cell=atlasCells.get(((x+36)%72+72)%72-36+'_'+y)
          if(cell)paint(terrain,cell,x,y,zoom,origin)
        }
      }
    }
    // Rotate terrain, bearings and sector together around the observer.
    const rotation=Number.isFinite(heading)?-heading*Math.PI/180:0
    ctx.clearRect(0,0,size,size)
    ctx.save()
    ctx.translate(center,center)
    ctx.rotate(rotation)
    ctx.translate(-center,-center)
    ctx.drawImage(base,0,0)
    const angle=deg=>(deg-90)*Math.PI/180
    if(Number.isFinite(heading)){
      ctx.beginPath()
      ctx.moveTo(center,center)
      ctx.arc(center,center,center,angle(heading-half),angle(heading+half))
      ctx.closePath()
      ctx.fillStyle='#73efd643'
      ctx.fill()
      ctx.strokeStyle='#78ffdc'
      ctx.lineWidth=3
      ctx.stroke()
    }
    function dot(x,y,r,color){
      ctx.beginPath()
      ctx.arc(x,y,r,0,2*Math.PI)
      ctx.fillStyle=color
      ctx.fill()
      ctx.strokeStyle='#061727'
      ctx.lineWidth=3
      ctx.stroke()
    }
    for(const place of places){
      const a=angle(place.angle), d=(center-8)*place.km/radius
      dot(center+d*Math.cos(a),center+d*Math.sin(a),8,'#ffdc85')
    }
    dot(center,center,11,'white')
    ctx.restore()
    const northX=center+(center-24)*Math.sin(rotation)
    const northY=center-(center-24)*Math.cos(rotation)
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.strokeStyle='#061727'
    ctx.lineWidth=5
    ctx.font='bold 32px system-ui'
    ctx.strokeText('N',northX,northY)
    ctx.fillStyle='white'
    ctx.fillText('N',northX,northY)
    return true
  }
}
