# Aloft Flight Tracker
Standalone Swedish passenger PWA. Serve public/ at a dedicated HTTPS path. No backend or tracking. Open once online and wait for Offlineklar in the installed app. On iOS use Safari → Share → Add to Home Screen. Keep the app visible for live position. Flight paths are great-circle references, not operational routes. Simulation is illustrative. Map detail is country level. No native Aloft bridge yet.

Run locally with `python -m http.server 8000` and open http://localhost:8000/public/. Run `node test.mjs` and `python smoke.py` with Playwright and Chromium installed. Bump the worker cache version for manual deployments.

GitHub Actions tests pushes and PRs. Main publishes a versioned ZIP to Releases. GitHub Pages uses GitHub Actions as source and deploys automatically after each successful main release.

Data: [OurAirports](https://ourairports.com/data/) scheduled airports with IATA codes and [Natural Earth](https://www.naturalearthdata.com/) 1:50m country polygons, public domain. Leaflet 1.9.4 license in public/LICENSE.

Ground mode uses a modified [GeoNames cities1000](https://download.geonames.org/export/dump/) extract under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Populated places sorted by population, with name, country code and coordinates. Straight-line distance only. No turn-by-turn navigation.

Coming Up uses the GeoNames SE country extract (CC BY 4.0), filtered to selected feature codes and reduced to names, Swedish categories and coordinates. Passage estimates assume constant track and speed. Visibility is not guaranteed.

Travel guides are optional. A user-initiated download looks up up to 30 route landmarks by name on Swedish and English Wikipedia, validates geographic proximity and fetches available attributed Commons thumbnails. Guides are kept separately from the service worker cache, keyed by route on the device. Text extracts are CC BY-SA 4.0, images have individual credits. Browser storage eviction may remove downloads.
