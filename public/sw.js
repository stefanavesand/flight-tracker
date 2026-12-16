const nameCache='flight-tracker-v1'
const files=['./','app.mjs','geo.mjs','manifest.webmanifest','192.png','512.png','world.json','airports.json','towns.json','leaflet.css','leaflet.js']
self.oninstall=e=>e.waitUntil(caches.open(nameCache).then(c=>c.addAll(files.map(f=>new Request(f,{cache:'reload'})))))
self.onactivate=e=>e.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('flight-tracker-')&&k!==nameCache).map(k=>caches.delete(k))))]))
self.onfetch=e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
  e.respondWith(caches.open(nameCache).then(c=>c.match(e.request.mode==='navigate'?'./':e.request)).then(r=>r||fetch(e.request)))
}
