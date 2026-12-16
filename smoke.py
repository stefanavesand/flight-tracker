from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/google-chrome' if __import__('os').environ.get('GITHUB_ACTIONS') else '/usr/bin/chromium' if __import__('os').path.isfile('/usr/bin/chromium') else None)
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
    page.get_by_text('Visa på kartan',exact=True).click()
    page.wait_for_selector('.selected-place')
    page.locator('.article-pin').click()
    assert page.inner_text('#pages p')=='Offlineartikel'
    browser.close()
