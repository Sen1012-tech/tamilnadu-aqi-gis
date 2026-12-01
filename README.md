# Tamil Nadu 38-District Air Quality Web-GIS Portal

A zero-backend, static Web-GIS portal for monitoring **live** and **historical (August 2022–present)** air quality across all **38 districts of Tamil Nadu**, built for direct hosting on **GitHub Pages**.

## Key Features

- **Wall-Clock 15-Minute Auto-Refresh (`Asia/Kolkata`)**: Synchronizes automatically at `:00`, `:15`, `:30`, and `:45` IST wall-clock marks regardless of page load time, with live countdown and target IST slot display.
- **India CPCB National AQI Engine**: Computes India AQI (`0–500`), official CPCB health category (`Good` to `Severe`), sub-indices, and dominant pollutant across PM2.5, PM10, NO₂, SO₂, O₃, and CO (`µg/m³` converted to `mg/m³`).
- **Historical Archive Explorer (`2022-08-01` to Today)**: Switch between live observations and historical daily averages from Open-Meteo's CAMS archive.
- **Interactive Floating 12-Month Map Trend**: Clicking any district triggers a smooth camera glide + centroid radar pulse, opens a floating 12-month trailing trend chart (`India AQI` & `PM2.5`, clamped `≥ 2022-08-01`) directly on the map interface, and animates the trend curve.
- **Label-Free Open-Source Basemap**: Powered by OpenFreeMap (OpenStreetMap + OpenMapTiles via MapLibre GL in Leaflet) with all map text/symbol layers removed.
- **One-Click CSV Downloads**: Export all 38 districts' snapshot data or the selected district's 12-month monthly-averaged trend.

## Files Included for GitHub Upload

```text
.
├── .nojekyll                  # Disables Jekyll processing on GitHub Pages
├── index.html                 # Portal layout, Leaflet/MapLibre/Chart.js CDN imports, attribution modal
├── style.css                  # High-contrast dark GIS styling, responsive layout, animations
├── app.js                     # CPCB AQI engine, 15m wall-clock sync, Open-Meteo client, CSV exports
├── LICENSE                    # MIT License + third-party data attributions
├── README.md                  # Documentation, data provenance, and citation
└── data/
    └── tn_districts_38.geojson  # 38 Tamil Nadu district polygons with dist_name, lat, lon
```

## Deploy to GitHub Pages

1. Create a new repository on GitHub and upload all files above (preserving the `data/` subfolder).
2. Open **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, pick `main` and `/ (root)`, then save.
4. Your portal will be live at `https://<your-username>.github.io/<repo-name>/`.

## Data Sources, Provenance & Citation

- **Atmospheric Composition & Forecast/Archive Data**: Powered by the [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api), serving **Copernicus Atmosphere Monitoring Service (CAMS / ECMWF)** global atmospheric assimilation data (`CC BY 4.0`) sampled at each district centroid (`lat`, `lon`) in `Asia/Kolkata` timezone.
- **India AQI Methodology**: [Central Pollution Control Board (CPCB)](https://cpcb.nic.in/), Ministry of Environment, Forest and Climate Change (MoEFCC), Government of India — *National Air Quality Index* (2014).
- **Basemap**: [OpenFreeMap](https://openfreemap.org/) • [OpenMapTiles](https://www.openmaptiles.org/) • © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (`ODbL`).

### Citation

```bibtex
@software{tn_aqi_webgis_2026,
  title   = {Tamil Nadu 38-District Air Quality Web-GIS Portal},
  year    = {2026},
  note    = {Air quality data via Open-Meteo CAMS Air Quality API (CC BY 4.0); IND-AQI breakpoints per CPCB (2014); OpenFreeMap / OpenStreetMap basemap},
  url     = {https://open-meteo.com/en/docs/air-quality-api}
}
```
