import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import {
  repairDataset,
  rescoreEnriched,
  stampQualityFlags,
} from "../lib/listing-quality.js";
import { recomputeMeta } from "../lib/source-collectors.js";
import {
  geocodeMissingListings,
  loadGeocodeCache,
  saveGeocodeCache,
} from "../lib/geocode-listings.js";
import { applyOsmLayers, gridIndex, listingNeedsOsmEnrichment } from "../lib/osm-model.js";
import { cleanContactName, cleanRoadName, parseSamNpaDetailCoords } from "../lib/npa-collectors.js";
import { parseFrontageFromText, parseListedDateFromText } from "../lib/source-collectors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const LISTINGS_GZ = path.join(ROOT, "docs", "data", "listings.json.gz");
const USER_AGENT = "ThailandGasStationSiteFinder/1.0 (+https://github.com/jpchotikakul/thailand-gas-station-site-finder-v2)";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadListings() {
  const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(LISTINGS_GZ)).toString("utf8"));
  return { meta: raw.meta || {}, listings: raw.listings || [] };
}

function writeListings(meta, listings) {
  const payload = JSON.stringify({ meta, listings });
  const gz = zlib.gzipSync(Buffer.from(payload), { level: 9 });
  const tmp = `${LISTINGS_GZ}.tmp`;
  fs.writeFileSync(tmp, gz);
  fs.renameSync(tmp, LISTINGS_GZ);
  const plain = path.join(ROOT, "docs", "data", "listings.json");
  if (fs.existsSync(plain)) fs.unlinkSync(plain);
}

function sourceCounts(listings) {
  const counts = {};
  for (const rec of listings) counts[rec.source || "Unknown"] = (counts[rec.source || "Unknown"] || 0) + 1;
  return counts;
}

function enrichmentCoverage(listings) {
  const out = {};
  for (const rec of listings) {
    const src = rec.source || "Unknown";
    if (!out[src]) out[src] = { total: 0, enriched: 0, withCoords: 0 };
    out[src].total += 1;
    if (rec.coordinates?.value?.lat != null) out[src].withCoords += 1;
    if (rec.traffic_potential?.status === "estimated") out[src].enriched += 1;
  }
  return out;
}

async function backfillKrungthai(listings) {
  const byId = new Map(listings.filter((r) => r.source === "Krungthai NPA").map((r) => [r.id, r]));
  let pages = 0;
  let named = 0;
  let roads = 0;
  for (let page = 1; page <= 30; page++) {
    if (page > 1) await sleep(1100);
    const res = await fetch("https://npa.krungthai.com/api/v1/product/searchAll", {
      method: "POST",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
        "Content-Type": "application/json",
        Referer: "https://npa.krungthai.com/search-result?page=property",
      },
      body: JSON.stringify({
        typeProp: ["1", "31", "32", "33"],
        paging: { currentPage: page, rowsPerPage: 50, totalRows: 0 },
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) break;
    const payload = await res.json();
    const rows = Array.isArray(payload?.dataResponse) ? payload.dataResponse : [];
    if (!rows.length) break;
    pages += 1;
    for (const row of rows) {
      const rec = byId.get(`krungthai-npa:${row.collGrpId}`);
      if (!rec) continue;
      const name = cleanContactName(row.contactName);
      if (name && !rec.seller_name?.value) {
        rec.seller_name = { value: name, status: "verified", note: "Contact name published by the Krungthai NPA search API." };
        named += 1;
      }
      const road = cleanRoadName(row.road);
      if (road && !rec.road_name_listing?.value) {
        rec.road_name_listing = { value: road, status: "verified", note: "Fronting road named on the Krungthai NPA listing. Width in metres was not stated." };
        roads += 1;
      }
      if (!rec.listed_date && row.priceStrDt) rec.listed_date = row.priceStrDt;
    }
    const pageCount = Number(payload?.paging?.pageCount) || page;
    if (page >= pageCount) break;
  }
  return { pages, named, roads };
}

async function backfillSamFrontage(listings) {
  const targets = listings.filter((r) => r.source === "SAM NPA" && r.source_url && (r.frontage_m?.value == null));
  let fetched = 0;
  let frontage = 0;
  let failed = 0;
  for (const rec of targets) {
    if (fetched > 0) await sleep(1100);
    fetched += 1;
    try {
      const res = await fetch(rec.source_url, {
        headers: { "User-Agent": USER_AGENT, Accept: "text/html", Referer: "https://sam.or.th/site/npa/" },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) {
        failed += 1;
        if (failed >= 8) break;
        continue;
      }
      const html = await res.text();
      const facts = parseSamNpaDetailCoords(html);
      if (facts?.frontage != null && rec.frontage_m?.value == null) {
        rec.frontage_m = { value: facts.frontage, status: "verified", note: "Road frontage stated on the SAM NPA detail page." };
        frontage += 1;
      }
      failed = 0;
    } catch {
      failed += 1;
      if (failed >= 8) break;
    }
    if (fetched % 50 === 0) console.log(`SAM detail ${fetched}/${targets.length}, frontage ${frontage}`);
  }
  return { fetched, frontage, stopped: failed >= 8 };
}

async function backfillThaihometown(listings) {
  const targets = listings.filter((r) => r.source === "Thaihometown" && r.source_url && !r.listed_date);
  let fetched = 0;
  let dated = 0;
  for (const rec of targets) {
    if (fetched > 0) await sleep(600);
    fetched += 1;
    try {
      const res = await fetch(rec.source_url, {
        headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      const html = new TextDecoder("windows-874").decode(buf);
      const text = html.replace(/<[^>]+>/g, " ");
      const listed = parseListedDateFromText(text);
      if (listed) {
        rec.listed_date = listed;
        dated += 1;
      }
      if (rec.frontage_m?.value == null) {
        const frontage = parseFrontageFromText(text);
        if (frontage != null) {
          rec.frontage_m = { value: frontage, status: "verified", note: "Road frontage parsed from the Thaihometown listing." };
        }
      }
    } catch {
      // The listing keeps "not available" when the page cannot be read.
    }
  }
  return { fetched, dated };
}

function applyOsmCache(listings, layers) {
  const index = gridIndex(layers.roads || []);
  const ids = [];
  let attempted = 0;
  for (const rec of listings) {
    if (!listingNeedsOsmEnrichment(rec)) continue;
    if (!rec.coordinates?.value) continue;
    attempted += 1;
    const ok = applyOsmLayers(rec, layers, index);
    if (ok) ids.push(rec.id);
  }
  if (ids.length) rescoreEnriched(listings, ids);
  return { attempted, enriched: ids.length, roads: (layers.roads || []).length };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const before = loadListings();
  const beforeCounts = sourceCounts(before.listings);
  const beforeEnrichment = enrichmentCoverage(before.listings);
  const beforeTotal = before.listings.length;
  console.log(`Loaded ${beforeTotal} listings`);

  const repaired = repairDataset(before.listings);
  let listings = repaired.listings;
  console.log(`Repairs area=${repaired.repairs.area} placeholder=${repaired.repairs.placeholder_price} frontage=${repaired.repairs.frontage}`);
  console.log(`Deduped groups=${repaired.groupsMerged} removed=${repaired.rowsRemoved} now=${listings.length}`);

  const summary = {
    beforeCounts,
    beforeTotal,
    beforeEnrichment,
    repairs: repaired.repairs,
    duplicates: { groupsMerged: repaired.groupsMerged, rowsRemoved: repaired.rowsRemoved },
  };

  if (args.has("--contacts")) {
    try {
      summary.krungthai = await backfillKrungthai(listings);
      console.log("Krungthai", summary.krungthai);
    } catch (err) {
      summary.krungthai = { error: err.message };
      console.warn("Krungthai backfill failed:", err.message);
    }
  }
  if (args.has("--dates")) {
    try {
      summary.thaihometown = await backfillThaihometown(listings);
      console.log("Thaihometown", summary.thaihometown);
    } catch (err) {
      summary.thaihometown = { error: err.message };
      console.warn("Thaihometown backfill failed:", err.message);
    }
  }
  if (args.has("--sam-frontage")) {
    try {
      summary.sam = await backfillSamFrontage(listings);
      console.log("SAM", summary.sam);
    } catch (err) {
      summary.sam = { error: err.message };
      console.warn("SAM frontage backfill failed:", err.message);
    }
  }
  if (args.has("--geocode")) {
    const cachePath = path.join(ROOT, "pipeline", "cache", "nominatim.json");
    const cache = loadGeocodeCache(cachePath);
    const geo = await geocodeMissingListings(listings, { cache, delayMs: 1100 });
    saveGeocodeCache(cachePath, geo.cache);
    summary.geocode = { queries: geo.queries, geocoded: geo.geocoded };
    console.log("Geocode", summary.geocode);
  }

  const osmPath = process.argv.find((arg) => arg.startsWith("--osm="))?.slice("--osm=".length);
  if (osmPath) {
    console.log(`Applying OSM cache ${osmPath}`);
    const layers = JSON.parse(fs.readFileSync(osmPath, "utf8"));
    summary.osm = applyOsmCache(listings, layers);
    console.log("OSM", summary.osm);
  }

  const flagCounts = stampQualityFlags(listings);
  const meta = recomputeMeta(before.meta, listings);
  meta.quality_flags = flagCounts;
  meta.quality_repairs = {
    area_titles: repaired.repairs.area,
    placeholder_prices: repaired.repairs.placeholder_price,
    frontage_from_text: repaired.repairs.frontage,
    duplicate_groups_merged: repaired.duplicates ? repaired.groupsMerged : repaired.groupsMerged,
    duplicate_rows_removed: repaired.rowsRemoved,
  };
  writeListings(meta, listings);
  summary.afterCounts = sourceCounts(listings);
  summary.afterTotal = listings.length;
  summary.afterEnrichment = enrichmentCoverage(listings);
  summary.flagCounts = flagCounts;
  summary.hiddenByDefaults = hiddenByDefaults(listings);
  const reportPath = path.join(ROOT, "pipeline", "cache", "quality-summary.json");
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

function hiddenByDefaults(listings) {
  let hidden = 0;
  let shown = 0;
  for (const rec of listings) {
    const type = rec.listing_type || "sale";
    const saleOk = type === "sale" || type === "both";
    const area = rec.area_rai?.value;
    const areaOk = area != null && area >= 1;
    if (saleOk && areaOk) shown += 1;
    else hidden += 1;
  }
  return { shown, hidden };
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
