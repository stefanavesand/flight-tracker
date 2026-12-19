# Aloft Flight Tracker
Standalone Swedish passenger PWA. Serve public/ at a dedicated HTTPS path. No backend or tracking. Open once online and wait for Offlineklar in the installed app. On iOS use Safari → Share → Add to Home Screen. Keep the app visible for live position. Flight paths are great-circle references, not operational routes. Simulation is illustrative. Map detail is country level. No native Aloft bridge yet.

Run locally with `python -m http.server 8000` and open http://localhost:8000/public/. Run `node test.mjs` and `python smoke.py` with Playwright and Chromium installed. Bump the worker cache version for manual deployments.

GitHub Actions tests pushes and PRs. Main publishes a versioned ZIP to Releases. GitHub Pages uses GitHub Actions as source and deploys automatically after each successful main release.

Data: [OurAirports](https://ourairports.com/data/) scheduled airports with IATA codes and [Natural Earth](https://www.naturalearthdata.com/) 1:50m country polygons, public domain. Leaflet 1.9.4 license in public/LICENSE.

Ground mode uses a modified [GeoNames cities1000](https://download.geonames.org/export/dump/) extract under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Populated places sorted by population, with name, country code and coordinates. Straight-line distance only. No turn-by-turn navigation.

Coming Up uses the GeoNames SE country extract (CC BY 4.0), filtered to selected feature codes and reduced to names, Swedish categories and coordinates. Passage estimates assume constant track and speed. Visibility is not guaranteed.

Travel guides are optional. A user-initiated download looks up up to 30 route landmarks by name on Swedish and English Wikipedia, validates geographic proximity and fetches available attributed Commons thumbnails. Guides are kept separately from the service worker cache, keyed by route on the device. Text extracts are CC BY-SA 4.0, images have individual credits. Browser storage eviction may remove downloads.

## Regional map
The offline shell includes a 10.4 MB worldwide vector pack. Zoom 7–12 renders visible cells at Natural Earth 1:10m regional resolution, not street or navigation accuracy. To rebuild with Python, numpy, pyshp and Shapely 2, put the original [Natural Earth](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/) public-domain ZIPs in a directory named by layer (roads.zip, railroads.zip, urban_areas.zip, land.zip, lakes.zip, rivers_lake_centerlines.zip). Run `python tools/build_atlas.py DIRECTORY`. The output is a little-endian stream of 5-degree cells, each with a signed 16-bit x/y pair and unsigned 32-bit byte length. Features contain unsigned 16-bit layer and ring counts followed by a uint32 vertex count per ring and uint16 coordinate pairs relative to the cell origin.

Window View uses camera, orientation and geolocation in portrait and landscape, including during simulated trips. It projects approximate bearings with a nominal 48° portrait or 64° landscape horizontal field of view, offsets overlapping labels, and approximates the angle below the horizon from flight altitude. Manual direction assumes a level phone. It does not account for terrain, buildings, magnetic declination or camera calibration. The camera view uses a local Natural Earth 10m lakes extract with representative points. Camera frames remain on the device. Offline browser tests use simulated video, compass and position.

When iOS reports relative orientation, hold the screen face up briefly to anchor yaw to the compass. Alternatively aim the rear camera at known north and select Sätt vy till norr. This calibration lasts until Window View closes or is reset.
