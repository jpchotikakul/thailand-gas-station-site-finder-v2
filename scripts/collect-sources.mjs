import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import "../docs/js/stations.js";
import {
  buildProvinceNormalizer,
  collectDotPropertyRent,
  collectThaihometown,
  collectThailandProperty,
  enrichCollectedListing,
  evaluateCollectSanity,
  formatCollectSummary,
  mergeAndDeduplicateListings,
  recomputeMeta,
} from "../lib/source-collectors.js";
import { repairDataset, stampQualityFlags } from "../lib/listing-quality.js";
import { geocodeMissingListings, loadGeocodeCache, saveGeocodeCache } from "../lib/geocode-listings.js";
import { enrichUnenrichedIncrementally } from "../lib/osm-overpass.js";
import { collectKrungthaiNpa, collectSamNpa } from "../lib/npa-collectors.js";

const StationCatalog = globalThis.StationCatalog;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const LISTINGS_PATH = path.join(ROOT, "docs", "data", "listings.json");
const LISTINGS_GZ_PATH = path.join(ROOT, "docs", "data", "listings.json.gz");
const REPORT_PATH = path.join(ROOT, "collect-report.json");

const SOURCE_RUNS = [
  {
    name: "DotProperty Rent",
    run: () => collectDotPropertyRent({ maxPages: 12, delayMs: 450 }),
  },
  {
    name: "Thailand-Property",
    run: () => collectThailandProperty({ maxPages: 2, maxDetailsPerMode: 25, delayMs: 400 }),
  },
  {
    name: "Thaihometown",
    run: () => collectThaihometown({ maxPages: 2, maxDetails: 30, delayMs: 400 }),
  },
  {
    name: "Krungthai NPA",
    run: () => collectKrungthaiNpa({ delayMs: 1100, rowsPerPage: 50, maxPages: 30 }),
  },
  {
    name: "SAM NPA",
    run: () => collectSamNpa({ delayMs: 1100, limit: 100, maxPages: 20 }),
  },
];

function writeReport(report) {
  const withSummary = { ...report, summary: formatCollectSummary(report) };
  fs.writeFileSync(REPORT_PATH, JSON.stringify(withSummary, null, 2));
  console.log(withSummary.summary);
  return withSummary;
}

function loadExisting() {
  if (!fs.existsSync(LISTINGS_PATH) && fs.existsSync(LISTINGS_GZ_PATH)) {
    fs.writeFileSync(LISTINGS_PATH, zlib.gunzipSync(fs.readFileSync(LISTINGS_GZ_PATH)));
  }
  if (!fs.existsSync(LISTINGS_PATH)) {
    return { meta: {}, listings: [] };
  }
  const rawData = JSON.parse(fs.readFileSync(LISTINGS_PATH, "utf8"));
  return {
    meta: rawData.meta || {},
    listings: Array.isArray(rawData.listings) ? rawData.listings : [],
  };
}

async function main() {
  const { meta: existingMeta, listings: existingListings } = loadExisting();
  const knownStations = StationCatalog.collectKnownStations(existingListings);
  const provinceNormalizer = buildProvinceNormalizer(existingListings);
  const previousCount = existingListings.length;

  console.log(`Loaded ${previousCount} existing listings and ${knownStations.length} known fuel stations.`);

  const settled = await Promise.allSettled(SOURCE_RUNS.map((source) => source.run()));
  const sourceReports = settled.map((result, index) => {
    const name = SOURCE_RUNS[index].name;
    if (result.status === "rejected") {
      const message = result.reason?.message || String(result.reason);
      return { name, count: 0, error: message, items: [] };
    }
    const items = Array.isArray(result.value?.items) ? result.value.items : [];
    const error = items.length === 0
      ? (result.value?.error || `${name} returned no listings`)
      : null;
    return { name, count: items.length, error, items };
  });

  for (const source of sourceReports) {
    console.log(`${source.name}: ${source.count}${source.error ? ` (${source.error})` : ""}`);
  }

  const enriched = sourceReports
    .flatMap((source) => source.items)
    .map((item) => enrichCollectedListing(item, { provinceNormalizer, knownStations }));

  const merged = mergeAndDeduplicateListings(existingListings, enriched);
  const repaired = repairDataset(merged.listings);
  const listings = repaired.listings;
  const added = merged.added;
  const deduplicated = merged.deduplicated + repaired.rowsRemoved;
  let geocoded = 0;
  try {
    const cachePath = path.join(ROOT, "pipeline", "cache", "nominatim.json");
    const cache = loadGeocodeCache(cachePath);
    const geo = await geocodeMissingListings(listings, { cache, delayMs: 1100, maxQueries: 40 });
    saveGeocodeCache(cachePath, geo.cache);
    geocoded = geo.geocoded;
    if (geocoded) console.log(`Geocoded ${geocoded} listing(s) from district and province (${geo.queries} Nominatim queries).`);
  } catch (err) {
    console.warn(`Geocoding skipped: ${err.message}`);
  }
  try {
    const osm = await enrichUnenrichedIncrementally(listings, { maxListings: 8, delayMs: 2000 });
    if (osm.error) console.warn(`OSM enrichment stopped after ${osm.enriched} listing(s): ${osm.error}`);
    else if (osm.enriched) console.log(`OSM enrichment added ${osm.enriched} listing(s); ${osm.remaining} still unenriched.`);
  } catch (err) {
    console.warn(`OSM enrichment skipped: ${err.message}`);
  }
  const meta = recomputeMeta(existingMeta, listings);
  meta.quality_flags = stampQualityFlags(listings);
  meta.source_notes = {
    ...(meta.source_notes || {}),
    DotProperty: "Public land-for-sale and land-for-rent pages (schema.org ItemList with seller pins).",
    "Thailand-Property": "Public land-for-sale and land-for-rent listings (Product JSON-LD + GPS coordinates).",
    Thaihometown: "Public Thai-language land listings with area, price, and Google Maps coordinates.",
    "Krungthai NPA": "Public Krungthai NPA search for vacant, agricultural, industrial, and development land (searchAll JSON, with the property detail link).",
    "SAM NPA": "Public SAM NPA search form for vacant land and petrol stations (list plus map layout).",
  };

  const sanity = evaluateCollectSanity({
    previousCount,
    newCount: listings.length,
    sources: sourceReports.map(({ name, count, error }) => ({ name, count, error })),
  });

  const report = {
    ok: sanity.ok,
    written: false,
    warnings: sanity.warnings,
    failures: sanity.failures,
    previousCount,
    newCount: listings.length,
    added,
    deduplicated,
    sources: sourceReports.map(({ name, count, error }) => ({ name, count, error })),
    datasetSources: meta.sources,
    generatedAt: new Date().toISOString(),
  };

  for (const warning of sanity.warnings) {
    console.warn(`WARNING: ${warning.name} failed: ${warning.reason}. Existing listings from this source were kept.`);
  }

  if (!sanity.ok) {
    writeReport(report);
    console.error("Sanity check failed; docs/data/listings.json.gz was not changed.");
    process.exit(1);
  }

  const payload = JSON.stringify({ meta, listings });
  const gz = zlib.gzipSync(Buffer.from(payload), { level: 9 });
  const plainTmp = `${LISTINGS_PATH}.tmp`;
  const gzTmp = `${LISTINGS_GZ_PATH}.tmp`;
  fs.writeFileSync(plainTmp, payload);
  fs.renameSync(plainTmp, LISTINGS_PATH);
  fs.writeFileSync(gzTmp, gz);
  fs.renameSync(gzTmp, LISTINGS_GZ_PATH);

  report.written = true;
  writeReport(report);
  console.log(`Merged: +${added} new, ${deduplicated} deduplicated. Total listings: ${listings.length}`);
}

main().catch((err) => {
  const report = {
    ok: false,
    written: false,
    failures: [err?.message || String(err)],
    previousCount: null,
    newCount: null,
    added: 0,
    deduplicated: 0,
    sources: [],
  };
  try {
    writeReport(report);
  } catch (writeErr) {
    console.error("Could not write collect-report.json:", writeErr);
  }
  console.error("Collection failed:", err);
  process.exit(1);
});
