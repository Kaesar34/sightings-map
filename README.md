# Sightings archive map

A static, keyless web map of UFO/UAP, paranormal, cryptid, and fireball sightings. One pin per record. Tap a pin to compare the raw witness report with the official or AI explanation.

No build step, no API keys, and no backend.

## Open it locally

From this folder:

```bash
python3 -m http.server 8080
```

Then open [http://localhost:8080](http://localhost:8080). The page must be served over HTTP so the browser can load `data/sightings.json`.

## Update the data

Replace `data/sightings.json` with a newer file of the same shape:

- Top-level object with a `sightings` array
- Each record needs `id`, `title`, `category`, `date`, `location`, `lat`, `lng`, `description`, `sources`, `media`, `verification_status`, and `verification_notes`
- Optional fields: `report_date`, `coordinate_note`, `correlation_notes`
- `media` items may be URL strings or objects with `type`, `label`, and `url`
- `date` may be `YYYY-MM-DD`, `YYYY-MM`, or `YYYY`

Reload the page after replacing the file. The map reads the JSON at runtime, so records are never hardcoded in HTML or JavaScript.

## Categories and filters

Filter chips: **UFO/UAP**, **Paranormal**, **Cryptid**, **Fireball**.

If a future record already has `category: "Fireball"`, that label is kept. Until the archive uses that category, a UFO/UAP record is shown as Fireball when its title or witness report mentions fireball, meteor, or bolide. Cryptid and paranormal records stay in their own categories even if a witness mentions watching meteors.

Date filters use the incident `date`. Partial dates stay visible when their month or year overlaps the chosen range.

## Hosting

Upload the whole folder to any static host, including GitHub Pages or Netlify. Keep these paths together:

- `index.html`
- `css/app.css`
- `js/app.js`
- `data/sightings.json`
- `vendor/leaflet/`

Map tiles come from OpenStreetMap’s keyless public tile service at `tile.openstreetmap.de`. The page darkens those tiles in CSS so the map stays readable on a car screen.
