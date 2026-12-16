import {bearing,distance} from './geo.mjs'

// Latitude buckets keep live searches local, including across the date line.
export function indexPlaces(towns,sights){
  const bands=new Map()
  function add(row,index,sight){
    const band=Math.floor(row[2])
    if(!bands.has(band))bands.set(band,[])
    bands.get(band).push({row,index,sight})
  }
  sights.forEach((row,i)=>add(row,i,true))
  towns.forEach((row,i)=>add(row,i,false))
  return bands
}

export function ahead(bands,p,heading,land,limit,filter='all'){
  const range=land?20:300
  const spread=land?4:45
  const hits=[]
  const latSpan=range/110
  const lonSpan=latSpan/Math.cos(Math.min(90,Math.abs(p[0])+latSpan)*Math.PI/180)
  for(let n=Math.floor(p[0]-latSpan);n<=Math.floor(p[0]+latSpan);n++){
    for(const {row,index,sight} of bands.get(n)||[]){
      const [name,type,lat,lon]=row
      if(Math.abs((lon-p[1]+900)%360-180)>lonSpan)continue
      const point=[lat,lon]
      const km=distance(p,point)
      if(km>range||km<(land?.05:1))continue
      const angle=(bearing(p,point)-heading)*Math.PI/180
      const along=km*Math.cos(angle)
      const cross=km*Math.sin(angle)
      if(along<.01||along>=limit-.02||Math.abs(cross)>spread)continue
      const side=Math.abs(cross)<(land?.05:.5)?'center':cross<0?'left':'right'
      if(filter!=='all'&&side!==filter)continue
      const priority=sight?0:Math.log10(index+1)/6
      hits.push({name,point,side,label:sight?type:'Ort · '+type,along,cross,
        score:along/range+Math.abs(cross)/spread*.25+priority})
    }
  }
  hits.sort((a,b)=>a.score-b.score)
  const result=[]
  for(const hit of hits){
    if(result.some(other=>other.name===hit.name||distance(other.point,hit.point)<(land?.4:12)))continue
    result.push(hit)
    if(result.length===5)break
  }
  return result.sort((a,b)=>a.along-b.along)
}
