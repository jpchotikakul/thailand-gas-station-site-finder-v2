# Thailand Gas Station Site Finder

A **site-selection and investment-screening** tool for land in Thailand that may suit a high-traffic petrol or service station. It is not a complete national property search, and it is not investment, legal or engineering advice.

**Live site:** https://jpchotikakul.github.io/thailand-gas-station-site-finder-v2/

**Repository:** https://github.com/jpchotikakul/thailand-gas-station-site-finder-v2

Open the [About / methodology](https://piyaster11.github.io/thailand-gas-station-site-finder/about.html) page on the site for the full scoring rules, badge meanings and source audit. A short version is below.

## What the site does

- Collects **public land-for-sale listings** from Thai property sites that allow crawling
- Converts land area (rai / ngan / square wah / sqm) and calculates price per rai only when both price and area are known
- Places each listing on an interactive map of Thailand (Leaflet), with a satellite layer
- Enriches mapped sites with **OpenStreetMap**: nearest major road, lane tags, competing `amenity=fuel` stations within 1 / 3 / 5 / 10 km, and nearby industrial, retail, EV, school, hospital and tourism features
- Scores every site **0–100** with configurable weights (defaults: traffic 30, road access 20, land size 15, competition 15, demand generators 10, price/value 10)
- Lets you filter, shortlist, compare up to four sites, and export a CSV
- Marks every field **Verified**, **Calculated**, **Estimated** or **Data not available** — it does not invent traffic counts, zoning, dimensions or prices

## Repository layout

```
pipeline/               Python data pipeline (standard library only)
  collect.py            Polite collectors for DotProperty and FazWaz
  enrich.py             Nominatim (when precise enough) + Overpass / OSM
  score.py              Suitability model and advantage / risk text
  run.py                Orchestrator — writes docs/data/listings.json
docs/                   GitHub Pages site (no build step)
  index.html            Map, filters, scores, compare
  about.html            Methodology and provenance
  data/listings.json    Published dataset (meta + listings)
.github/workflows/update-data.yml   Weekly + manual refresh
```

## How to run the pipeline

Python 3.11 or newer. No third-party packages.

```bash
python -m pipeline.run --max-pages 3 --delay 1.25
```

- `--max-pages` caps how many search pages are fetched per province (and the national list)
- `--delay` is the minimum pause between HTTP requests (plus a little jitter)
- `--skip-collect` reuses `pipeline/cache/raw_listings.json` and only re-enriches and rescores
- `--skip-geocode` skips Nominatim

The pipeline identifies itself as `ThailandGasStationSiteFinder/1.0`, follows robots.txt for the paths it uses, retries 429/5xx, and **stops** if a site returns a captcha or access block. It does not log in, and it does not call FazWaz `/api/` or `/graphql` (those paths are disallowed).

Cache files under `pipeline/cache/` (raw harvests, Overpass extracts, Nominatim answers) are gitignored. The published file is `docs/data/listings.json`.

To run it the way AI Studio does (`server.js` serves `docs/` and the live API):

```bash
npm install
npm start
```

Then open http://127.0.0.1:3000/ . Copy `.env.example` to `.env` and fill in the keys only if you want the Google Maps and MEA checks. Do not commit `.env`.

To preview the GitHub Pages build (static files only, no API):

```bash
python -m http.server 8080
```

Then open http://127.0.0.1:8080/ . The repository root page loads the app from `docs/`. Listings come from `docs/data/listings.json` when that file exists, otherwise the browser unpacks `docs/data/listings.json.gz`.

## Data sources

| Source | Role in this project |
| --- | --- |
| [DotProperty](https://www.dotproperty.co.th/en/land-for-sale) | Primary. Public land pages include schema.org ItemList records with coordinates, price, photos and address. |
| [FazWaz](https://www.fazwaz.com/land-for-sale/thailand) | Supplementary cards (price, area, address, photo). Public HTML has no GPS; a pin is added only when subdistrict + district + province can be geocoded, and that pin is labelled Estimated. |
| OpenStreetMap (Overpass, or a [Geofabrik](https://www.geofabrik.de/) Thailand shapefile extract if Overpass is unreachable) | Roads, fuel stations, demand generators. © OSM contributors, ODbL. |
| Facebook groups [ขาย-ซื้อ : ปั๊มน้ำมัน ทั่วไทย](https://www.facebook.com/groups/7178095908889941/) and [ผู้ประกอบการ ปั๊มน้ำมันไทย](https://www.facebook.com/groups/211553329541456/) | One-off manual snapshot (`docs/data/facebook-listings.json`), not scraped. See below. |
| Nominatim | Locality geocoding, used only when the listing names a subdistrict, district and province. |
| [DPT city-plan viewer](https://onedpt.dpt.go.th/) | Linked for zoning. Zoning is never guessed. |

Tried and **not** collected in the first harvest (blocks or disallowed paths — no captcha bypass): DDproperty (Cloudflare challenge), Hipflat (HTTP 401), Baania (Cloudflare IP block), Livinginsider sitemap (CloudFront 403), Kaidee / home.co.th search and API paths (disallowed in robots.txt).

The published file always states how many listings were actually collected and from which sources. It is a screening sample, not every plot for sale in Thailand. DotProperty and FazWaz share inventory; records are deduplicated.

## Facebook group snapshot (source "Facebook group")

`docs/data/facebook-listings.json` holds sale, lease and takeover (เซ้ง) posts read by hand, read only, from the public groups *ขาย-ซื้อ : ปั๊มน้ำมัน ทั่วไทย* and *ผู้ประกอบการ ปั๊มน้ำมันไทย* (posts dated 1–30 Nov 2026). It is a one-off snapshot: no workflow contacts Facebook. `scripts/collect-sources.mjs` re-merges the file on every run (replacing last run's Facebook rows), so the nightly job keeps it and scores it with the same model and Thailand-bounds guard as every other source.

- Reposts are collapsed into one listing. The newest post is the "View post on Facebook" link; the other copies are kept in `repost_urls`, and a changed price is kept in `price_history`.
- Land size (rai / ngan / sq wah) is converted to rai and sqm. A per-rai price is turned into a total only when the size is stated, and that total is labelled Estimated.
- No poster names, phone numbers, LINE IDs, emails, profile links or photos are stored; post text is passed through a phone / LINE / email redactor.
- Location is approximate: a Nominatim centroid of the district or subdistrict named in the post (labelled Estimated). A post that names only the province, or only a road, gets no pin, like other sources.

To rebuild it from new capture files (kept out of git, they hold the raw text):

```bash
node scripts/build-facebook-listings.mjs capture-1.json capture-2.json --geocode-cache /tmp/fb-geocode.json
```

## This harvest (10 Nov 2026, Asia/Bangkok)

- **5,429** land-for-sale listings from **DotProperty**, covering **all 77 provinces**
- Every listing in this file has published coordinates (4,193 seller-placed listing pins, labelled “Listing pin (seller-placed, approximate)” — not Verified; 1,236 flagged as area centroids because several listings share the exact point). **520** pins are flagged “Pin may be inaccurate” because they sit on or next to an OSM road or junction (506 on a carriageway buffer, 292 at a junction; some are both).
- **545** score 70 or above with the default weights
- FazWaz was tried in the same run but returned **HTTP 403**, so it is not in this file. The collector is still in `pipeline/collect.py` for a later refresh.
- Nearby roads and fuel stations come from a Geofabrik OSM extract (Overpass was unreachable from the machine that built this file)

## Scoring, traffic and zoning

- **Traffic potential** is an Estimated 0–100 *proxy* from OSM road class, lanes (when tagged), distance to a major road, nearby major roads, and nearby activity. Official Department of Highways traffic counts were not matched to individual sites and are shown as Data not available — they are not invented.
- **Competition** uses OSM `amenity=fuel` counts at 1 / 3 / 5 / 10 km (Estimated; OSM coverage varies).
- **Missing factors:** location-dependent factors without coordinates are scored 35 (penalty). Missing price or area is scored 50 (neutral). Data completeness is the share of weight that came from computed factors, not these imputations.
- **Marker colours:** green 70+, yellow 45–69, red below 45.
- **Listing pins** are seller-placed and approximate, never Verified. Pins that sit on or next to an OSM road / junction are flagged “Pin may be inaccurate”; derived road, competitor and traffic figures then carry a reduced-confidence note. Use the “Hide listings with suspect pins” filter to exclude them.
- Weights can be changed in the UI; factor scores stay as computed by the pipeline and are only re-averaged in the browser.

## GitHub Pages

The repository’s Pages setting publishes the **root** of `main`. A root `.nojekyll` file stops Jekyll from rendering this README as the homepage, and `index.html` loads the app in `docs/` at that same URL. No Pages setting has to change for that.

`docs/data/listings.json` is about 38 MB, so the copy that is committed is `docs/data/listings.json.gz` (about 4 MB). The page requests the plain JSON first and, if it is missing, decompresses the `.gz` file in the browser. `server.js` still gunzips it for local and AI Studio runs.

Map, scores, filters, competition from the published OpenStreetMap counts, shortlist, compare and CSV export all work on Pages. These calls need `server.js` and stay disabled on the static site, with a short note instead of a failed request:

- `POST /api/verify-fuel-stations`
- `POST /api/site-maps-grounding`
- `POST /api/nearby-ev-chargers`
- `GET /api/mea-open-data`

To turn those on for visitors, host this repo with Node (`npm start`) somewhere that can store `GEMINI_API_KEY` and `GOOGLE_MAPS_API_KEY`, and use that host as the public URL. It already serves the same `docs/` app and the API on one origin. To keep GitHub Pages as the website and call that host from the browser, set `<meta name="site-finder-api" content="https://your-node-host">` on the page (this overrides the empty default in `docs/js/app.js`) and set `CORS_ORIGIN` on the server to `https://jpchotikakul.github.io`. See `.env.example`. Do not commit either key.

The workflow `.github/workflows/update-data.yml` is still the scheduled refresh. It expects `python -m pipeline.run` to rewrite `docs/data/listings.json`. This checkout has the Node collector (`npm run collect`) and the gzipped dataset, not the `pipeline/` package that workflow calls.

## Disclaimer

Verify the title deed (chanote), access, zoning and on-the-ground conditions with a surveyor and the local authorities before making a decision. Listing text and photos remain the property of their publishers; this independent tool links back to the original listing.
