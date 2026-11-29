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
  mergeAndDeduplicateListings,
  recomputeMeta,
} from "../lib/source-collectors.js";

const StationCatalog = globalThis.StationCatalog;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const LISTINGS_PATH = path.join(ROOT, "docs", "data", "listings.json");
const LISTINGS_GZ_PATH = path.join(ROOT, "docs", "data", "listings.json.gz");

async function main() {
  if (!fs.existsSync(LISTINGS_PATH) && fs.existsSync(LISTINGS_GZ_PATH)) {
    fs.writeFileSync(LISTINGS_PATH, zlib.gunzipSync(fs.readFileSync(LISTINGS_GZ_PATH)));
  }

  const rawData = JSON.parse(fs.readFileSync(LISTINGS_PATH, "utf8"));
  const existingListings = Array.isArray(rawData.listings) ? rawData.listings : [];
  const knownStations = StationCatalog.collectKnownStations(existingListings);
  const provinceNormalizer = buildProvinceNormalizer(existingListings);

  console.log(`Loaded ${existingListings.length} existing listings and ${knownStations.length} known fuel stations.`);

  const [dpRent, tpItems, thtItems] = await Promise.all([
    collectDotPropertyRent({ maxPages: 12, delayMs: 450 }),
    collectThailandProperty({ maxPages: 2, maxDetailsPerMode: 25, delayMs: 400 }),
    collectThaihometown({ maxPages: 2, maxDetails: 30, delayMs: 400 }),
  ]);

  console.log(`Fetched raw items -> DotProperty Rent: ${dpRent.length}, Thailand-Property: ${tpItems.length}, Thaihometown: ${thtItems.length}`);

  const rawCombined = [...dpRent, ...tpItems, ...thtItems];
  const enriched = rawCombined.map((item) =>
    enrichCollectedListing(item, { provinceNormalizer, knownStations })
  );

  const { listings, added, deduplicated } = mergeAndDeduplicateListings(existingListings, enriched);
  const meta = recomputeMeta(rawData.meta || {}, listings);
  meta.source_notes = {
    ...(meta.source_notes || {}),
    DotProperty: "Public land-for-sale and land-for-rent pages (schema.org ItemList with seller pins).",
    "Thailand-Property": "Public land-for-sale and land-for-rent listings (Product JSON-LD + GPS coordinates).",
    Thaihometown: "Public Thai-language land listings with area, price, and Google Maps coordinates.",
  };

  const payload = JSON.stringify({ meta, listings });
  fs.writeFileSync(LISTINGS_PATH, payload);
  fs.writeFileSync(LISTINGS_GZ_PATH, zlib.gzipSync(Buffer.from(payload), { level: 9 }));

  console.log(`Merged: +${added} new, ${deduplicated} deduplicated. Total listings: ${listings.length}`);
  console.log("Sources:", meta.sources);
  console.log("Listing types:", meta.listing_types);
}

main().catch((err) => {
  console.error("Collection failed:", err);
  process.exit(1);
});
