from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    browser=p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],executable_path='/usr/bin/google-chrome' if __import__('os').environ.get('GITHUB_ACTIONS') else '/usr/bin/chromium' if __import__('os').path.isfile('/usr/bin/chromium') else None)
    ctx=browser.new_context(viewport={'width':390,'height':844})
    page=ctx.new_page()
    page.set_default_timeout(10000)
    page.on("pageerror",lambda e: print(e))
    page.on("console",lambda e: print(e.text))
    page.goto(f'http://127.0.0.1:{server.server_port}/public/')
    page.wait_for_selector('text=Offlineklar')
    ctx.set_offline(True)
    page.reload()
    page.wait_for_selector("text=Planerad rutt")
    page.wait_for_selector('#places button')
    page.locator('#places button').first.click()
    page.wait_for_selector('.selected-place')
    page.click('#demo')
    page.wait_for_selector('.plane')
    page.click('#stop')
    page.evaluate('() => {navigator.geolocation.watchPosition=fn=>fn({coords:{latitude:57,longitude:16,accuracy:5,speed:200,altitude:9950},timestamp:Date.now()})}')
    page.click('#gps')
    assert page.inner_text('#speed')=='720 km/h'
    assert page.inner_text('#alt')=='9950 m'
    assert page.inner_text('#eta')!='–'
    assert page.inner_text('#rate')=='–'
    page.click('#stop')
    page.click('#swap')
    assert page.input_value('#from')=='BCN'
    page.click("#land")
    page.wait_for_selector('#legend')
    page.click('#detail')
    page.wait_for_function("document.querySelector('#detail').textContent==='Hela rutten'")
    assert page.evaluate("""() => {
      const canvas=document.querySelector('.leaflet-atlas-pane canvas')
      const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
      return new Set(new Uint32Array(pixels.buffer)).size>10
    }""")
    page.click('#detail')
    page.fill("#from","Malmö")
    page.locator("#choices button").first.click()
    page.fill("#to","Lund")
    page.locator("#choices button").first.click()
    page.click("#demo")
    page.wait_for_selector(".plane")
    assert page.inner_text("#speed")=="60 km/h"
    page.reload()
    page.wait_for_selector("text=Fågelvägen")
    assert page.input_value("#from")=="Malmö"
    # Seed a single offline article using the same route and place identifiers.
    page.evaluate("""async () => {
      const {indexPlaces,ahead}=await import('./coming.mjs')
      const {distance,bearing}=await import('./geo.mjs')
      const {keyFor}=await import('./guide.mjs')
      const [towns,sights]=await Promise.all(['towns','sights'].map(async n=>(await fetch(n+'.json')).json()))
      const [a,b]=JSON.parse(localStorage['aloft-towns']).map(row=>row.slice(2))
      const [hit]=ahead(indexPlaces(towns,sights),a,bearing(a,b),true,distance(a,b))
      const key=new URL('./saved-guide',location.href).href+'?route='+encodeURIComponent(JSON.stringify([true,a,b]))
      const cache=await caches.open('aloft-guides-1')
      await cache.put(key,new Response(JSON.stringify({[keyFor(hit)]:{
        title:hit.name,name:hit.name,lang:'sv',text:'Offlineartikel',url:'https://sv.wikipedia.org/?curid=1'
      }})))
    }""")
    page.reload()
    page.locator('#places button:has(.read)').first.click()
    assert page.inner_text('#pages p')=='Offlineartikel'
    page.locator('#pages').get_by_text('Visa på kartan',exact=True).click()
    page.wait_for_selector('.selected-place')
    page.locator('.article-pin').click()
    assert page.inner_text('#pages p')=='Offlineartikel'
    page.click('#reader header button')
    page.evaluate("""async () => {
      const cache=await caches.open('aloft-guides-1')
      const data=await (await cache.match((await cache.keys())[0])).json()
      const [,lat,lon]=JSON.parse(Object.keys(data)[0])
      navigator.geolocation.watchPosition=ok=>{
        window.fixPosition=age=>ok({coords:{latitude:lat-0.005,longitude:lon,accuracy:4,speed:0},timestamp:Date.now()-age})
        window.fixPosition(0)
        return 12
      }
    }""")
    page.click('#openWindow')
    page.wait_for_function("document.querySelector('#lens').videoWidth>0")
    page.wait_for_selector('#aim')
    assert 'Kompass' in page.inner_text('#hint')
    page.wait_for_selector('#mini')
    page.click('#toggleMap')
    assert not page.is_visible('#mini')
    page.click('#toggleMap')
    page.click('#aim')
    page.wait_for_selector('#markers button')
    page.uncheck('#manual')
    page.evaluate('window.fixPosition(45000)')
    page.evaluate("window.dispatchEvent(Object.assign(new Event('deviceorientation'),{webkitCompassHeading:359,beta:15,gamma:0}))")
    page.wait_for_selector('#markers .edge')
    assert 'Senast kända' in page.inner_text('#hint')
    page.evaluate('window.fixPosition(0)')
    page.evaluate("""() => {
      window.stream=document.querySelector('#lens').srcObject
      window.dispatchEvent(Object.assign(new Event('deviceorientation'),{webkitCompassHeading:359,beta:90,gamma:0}))
    }""")
    page.locator('#markers button').filter(has_text='Läs').first.click()
    assert page.inner_text('#pages p')=='Offlineartikel'
    page.click('#reader header button')
    page.set_viewport_size({'width':844,'height':390})
    def orient(alpha,beta,gamma,compass):
        page.evaluate("""values=>window.dispatchEvent(Object.assign(new Event('deviceorientation'),values))""",
                      dict(alpha=alpha,beta=beta,gamma=gamma,webkitCompassHeading=compass))
    orient(0,0,0,0)
    orient(90,0,-90,203)
    page.wait_for_function("document.querySelector('#azimuth').textContent==='N 0°'")
    page.locator('#markers button').filter(has_text='Läs').first.wait_for()
    assert page.is_visible('#mini')
    assert page.evaluate('''() => {
      const c=document.querySelector('#mini').getContext('2d')
      return c.getImageData(180,180,1,1).data[0]===255 &&
        new Set(new Uint32Array(c.getImageData(0,0,360,360).data.buffer)).size>20
    }''')
    orient(270,0,-90,203)
    page.wait_for_function("document.querySelector('#azimuth').textContent==='S 180°'")
    page.click('#north')
    page.wait_for_function("document.querySelector('#azimuth').textContent==='N 0°'")
    orient(90,0,90,203)
    page.wait_for_function("document.querySelector('#azimuth').textContent==='N 0°'")
    page.set_viewport_size({'width':390,'height':844})
    page.click('#exitWindow')
    assert page.evaluate("window.stream.getTracks()[0].readyState")=='ended'
    page.evaluate("() => {navigator.geolocation.watchPosition=(ok,err)=>err({code:1})}")
    page.click('#openWindow')
    page.wait_for_selector('text=Plats nekad')
    assert not page.is_visible('#mini')
    page.check('#manual')
    page.wait_for_selector('#direction')
    assert page.locator('#markers button').count()==0
    page.click('#exitWindow')
    # East-facing observer: east is up and north is left.
    page.evaluate('''async () => {
      const {miniMap}=await import('./atlas.mjs')
      const canvas=document.createElement('canvas')
      const draw=miniMap(canvas)
      const pixel=(x,y)=>Array.from(canvas.getContext('2d').getImageData(x,y,1,1).data).slice(0,3).join()
      const places=[{angle:90,km:5},{angle:0,km:5}]
      for(const heading of [0,90,180,90]){
        draw({coords:{latitude:59,longitude:18}},10,heading,24,places)
        const x=heading===0?266:94
        if(pixel(x,180)!=='255,220,133')throw Error('Incorrect marker bearing')
        if(heading===90&&pixel(180,94)!=='255,220,133')throw Error('East should be up')
      }
    }''')
    browser.close()
