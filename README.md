# Sightings archive map

A static, keyless web map of UFO/UAP, paranormal, cryptid, and fireball sightings. One pin per record. Tap a pin to compare the raw witness report with the official or AI explanation.

No build step, no API keys, and no backend. All asset paths are relative, so the same files work at a domain root or under a GitHub Pages project path such as `/repo-name/`.

## Open it locally

From this folder:

```bash
python3 -m http.server 8080
```

Then open [http://localhost:8080](http://localhost:8080). The page must be served over HTTP so the browser can load `data/sightings.json`.

## Update only `data/sightings.json`

Replace `data/sightings.json` with a newer file of the same shape. Leave `index.html`, `css/`, `js/`, and `vendor/` unchanged.

- Top-level object with a `sightings` array
- Each record needs `id`, `title`, `category`, `date`, `location`, `lat`, `lng`, `description`, `sources`, `media`, `verification_status`, and `verification_notes`
- Optional fields: `report_date`, `coordinate_note`, `correlation_notes`
- `media` items may be URL strings or objects with `type`, `label`, and `url`
- `date` may be `YYYY-MM-DD`, `YYYY-MM`, `YYYY`, or `unknown`

Reload the page after replacing the file. The map reads the JSON at runtime, so records are never hardcoded in HTML or JavaScript.

If the site is already on GitHub Pages, commit the new `data/sightings.json` and push. Pages republishes the static files; no rebuild is required.

## Categories and filters

Filter chips: **UFO/UAP**, **Paranormal**, **Cryptid**, **Fireball**.

If a future record already has `category: "Fireball"`, that label is kept. Until the archive uses that category, a UFO/UAP record is shown as Fireball when its title or witness report mentions fireball, meteor, or bolide. Cryptid and paranormal records stay in their own categories even if a witness mentions watching meteors.

Date filters use the incident `date`:

- A full date is used as written
- A partial date such as `2026-12` or `1987` is treated as the start of that period (`2026-12-01` or `1987-01-01`)
- An `unknown` date stays visible until a from/to range is set, then it is hidden. The detail panel notes that the incident date is unknown

## Deploy to GitHub Pages

This is a static site. Host it from the repository root.

1. Push the repository to GitHub.
2. Open **Settings → Pages**.
3. Set **Source** to **Deploy from a branch**.
4. Choose the branch to publish, and set the folder to **/ (root)**.
5. Save. GitHub Pages will serve `index.html` from the root.

The empty `.nojekyll` file tells GitHub Pages to publish the files as-is, including `vendor/` and `data/`.

If you prefer to publish from `/docs` instead, copy `index.html`, `css/`, `js/`, `data/`, `vendor/`, and `.nojekyll` into `docs/` and set the Pages folder to **/docs**. Keep the same relative paths.

Project sites are served at `https://<user>.github.io/<repo>/`. Relative links in this repo keep CSS, JavaScript, Leaflet, and `data/sightings.json` working there.

## Other static hosts

The same folder can be uploaded to Netlify or any other static host. Keep these paths together:

- `index.html`
- `css/app.css`
- `js/app.js`
- `data/sightings.json`
- `vendor/leaflet/`

Map tiles come from OpenStreetMap’s keyless public tile service at `tile.openstreetmap.de`. The page darkens those tiles in CSS so the map stays readable on a car screen.

## Tags

Each sighting can include a `tags` array of specific entity or phenomenon labels, for example `"tags": ["Orb", "Lights Formation"]`. The map builds its tag filter from the tags present in the data; counts show the total across the archive. Selecting multiple tags shows sightings matching any of them. Tag filters combine with category and date filters. Records without tags remain visible when no tag is selected.
