# Aloft Flight Tracker
Standalone Swedish passenger PWA. Serve public/ at a dedicated HTTPS path. No backend or tracking. Open once online and wait for Offlineklar in the installed app. On iOS use Safari → Share → Add to Home Screen. Keep the app visible for live position. Flight paths are great-circle references, not operational routes. Simulation is illustrative. Map detail is country level. No native Aloft bridge yet.

Run locally with `python -m http.server 8000` and open http://localhost:8000/public/. Run `node test.mjs` and `python smoke.py` with Playwright and Chromium installed. Bump the worker cache version for manual deployments.

GitHub Actions tests pushes and PRs. Main publishes a versioned ZIP to Releases. For web deployment select GitHub Actions under Settings → Pages, set repository variable PAGES_ENABLED=true and run Flight Tracker manually once. Subsequent main updates deploy automatically.

Data: [OurAirports](https://ourairports.com/data/) scheduled airports with IATA codes and [Natural Earth](https://www.naturalearthdata.com/) 1:50m country polygons, public domain. Leaflet 1.9.4 license in public/LICENSE.
