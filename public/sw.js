const nameCache='flight-tracker-v1'
const files=['./','app.mjs','geo.mjs','window.mjs','lakes.json','atlas.mjs','atlas.bin','trip.mjs','coming.mjs','guide.mjs','sights.json','manifest.webmanifest','192.png','512.png','world.json','airports.json','towns.json','leaflet.css','leaflet.js']
self.oninstall=e=>e.waitUntil(caches.open(nameCache).then(c=>c.addAll(files.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(activate())
async function activate(){
  await self.clients.claim()
  const keys=await caches.keys()
  await Promise.all(keys.filter(k=>k.startsWith('flight-tracker-')&&k!==nameCache).map(k=>caches.delete(k)))
  for(const tab of await self.clients.matchAll({type:'window'})){
    if(tab.url.startsWith(self.registration.scope)&&new URL(tab.url).searchParams.get('update')==='1'){
      tab.navigate(self.registration.scope).catch(()=>{})
    }
  }
}
self.onfetch=e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
  e.respondWith(caches.open(nameCache).then(c=>c.match(e.request.mode==='navigate'?'./':e.request)).then(r=>r||fetch(e.request)))
}
