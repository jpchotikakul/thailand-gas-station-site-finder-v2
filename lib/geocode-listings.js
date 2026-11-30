import fs from "node:fs";
import path from "node:path";

const USER_AGENT = "ThailandGasStationSiteFinder/1.0 (+https://github.com/jpchotikakul/thailand-gas-station-site-finder-v2)";
const NOMINATIM = "https://nominatim.openstreetmap.org/search";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function loadGeocodeCache(cachePath) {
  if (!cachePath || !fs.existsSync(cachePath)) return {};
  try {
    return JSON.parse(fs.readFileSync(cachePath, "utf8"));
  } catch {
    return {};
  }
}

export function saveGeocodeCache(cachePath, cache) {
  if (!cachePath) return;
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify(cache));
}

export async function nominatimSearch(query, { fetchImpl = fetch } = {}) {
  const url = `${NOMINATIM}?format=jsonv2&limit=1&countrycodes=th&q=${encodeURIComponent(query)}`;
  const res = await fetchImpl(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const hit = Array.isArray(data) ? data[0] : null;
  if (!hit) return null;
  const lat = Number(hit.lat);
  const lon = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon, display_name: hit.display_name || null };
}

export async function geocodeMissingListings(listings, {
  sources = ["Thailand-Property"],
  delayMs = 1100,
  cache = {},
  fetchImpl = fetch,
  maxQueries = Infinity,
} = {}) {
  const allowed = new Set(sources);
  let queries = 0;
  let geocoded = 0;
  for (const rec of listings || []) {
    if (allowed.size && !allowed.has(rec.source)) continue;
    if (rec.coordinates?.value?.lat != null && rec.coordinates?.value?.lon != null) continue;
    const parts = [rec.subdistrict, rec.district, rec.province].filter(Boolean);
    if (parts.length < 2) continue;
    const query = `${parts.join(", ")}, Thailand`;
    if (!Object.prototype.hasOwnProperty.call(cache, query)) {
      if (queries >= maxQueries) continue;
      if (queries > 0 && delayMs > 0) await sleep(delayMs);
      queries += 1;
      try {
        cache[query] = await nominatimSearch(query, { fetchImpl });
      } catch {
        cache[query] = null;
      }
    }
    const hit = cache[query];
    if (!hit) continue;
    rec.coordinates = {
      value: { lat: hit.lat, lon: hit.lon },
      status: "estimated",
      precision: "locality",
      note: `Approximate location. Nominatim centroid for “${query}”, not a surveyed parcel pin.`,
      geocode_query: query,
    };
    geocoded += 1;
  }
  return { listings, queries, geocoded, cache };
}
