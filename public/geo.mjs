const rad = Math.PI / 180
export function distance([a,b],[c,d]) {
  const h = Math.sin((c-a)*rad/2)**2 + Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)))
}
export function bearing([a,b],[c,d]) {
  const lon=(d-b)*rad
  return (360+Math.atan2(Math.sin(lon)*Math.cos(c*rad),
    Math.cos(a*rad)*Math.sin(c*rad)-Math.sin(a*rad)*Math.cos(c*rad)*Math.cos(lon))/rad)%360
}
export function route(start,end) {
  const [a,b]=start.map(x=>x*rad), course=bearing(start,end)*rad
  let prev=b/rad
  return Array.from({length:121},(_,i)=>{
    const t=distance(start,end)*i/120/6371
    const lat=Math.asin(Math.sin(a)*Math.cos(t)+Math.cos(a)*Math.sin(t)*Math.cos(course))
    let lon=(b+Math.atan2(Math.sin(course)*Math.sin(t)*Math.cos(a),Math.cos(t)-Math.sin(a)*Math.sin(lat)))/rad
    lon+=360*Math.round((prev-lon)/360)
    prev=lon
    return [lat/rad,lon]
  })
}
