/**
 * Incremental OpenStreetMap enrichment for rows that still have a neutral
 * "not yet computed" traffic proxy. One small query per listing, then stop
 * on the first failure so a nightly run cannot stall on Overpass.
 * Results are Estimated proxies, never official traffic counts.
 */
import { applyOsmLayers, gridIndex, listingNeedsOsmEnrichment } from "./osm-model.js";
import { rescoreEnriched } from "./listing-quality.js";

const USER_AGENT = "ThailandGasStationSiteFinder/1.0 (+https://github.com/jpchotikakul/thailand-gas-station-site-finder-v2)";
const ENDPOINTS = [
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function queryFor(lat, lon) {
  return `[out:json][timeout:25];
(
  way["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link)$"](around:12000,${lat},${lon});
  node["amenity"="fuel"](around:10000,${lat},${lon});
  node["shop"~"^(supermarket|mall|department_store|wholesale|convenience)$"](around:5000,${lat},${lon});
  node["amenity"~"^(hospital|school|university|college|restaurant|fast_food|charging_station)$"](around:5000,${lat},${lon});
  node["tourism"~"^(attraction|hotel)$"](around:10000,${lat},${lon});
  way["landuse"="industrial"](around:10000,${lat},${lon});
  node["place"~"^(city|town)$"](around:10000,${lat},${lon});
);
out tags geom;`;
}

function layersFromElements(elements) {
  const layers = {
    roads: [], fuel: [], ev: [], mall: [], supermarket: [], convenience: [],
    hospital: [], school: [], restaurant: [], attraction: [], hotel: [], industrial: [], town: [],
  };
  for (const el of elements || []) {
    const tags = el.tags || {};
    if (el.type === "way" && tags.highway && Array.isArray(el.geometry) && el.geometry.length > 1) {
      const coords = el.geometry.map((p) => [p.lat, p.lon]);
      const lats = coords.map((c) => c[0]);
      const lons = coords.map((c) => c[1]);
      layers.roads.push({
        name: tags.name || tags.ref || null,
        ref: tags.ref || null,
        highway: tags.highway,
        lanes: null,
        min_lat: Math.min(...lats),
        max_lat: Math.max(...lats),
        min_lon: Math.min(...lons),
        max_lon: Math.max(...lons),
        coords,
      });
      continue;
    }
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (lat == null || lon == null) continue;
    const point = { lat, lon, name: tags.name || tags.brand || null };
    if (tags.amenity === "fuel") layers.fuel.push(point);
    else if (tags.amenity === "charging_station") layers.ev.push(point);
    else if (tags.shop === "supermarket") layers.supermarket.push(point);
    else if (["mall", "department_store", "wholesale"].includes(tags.shop)) layers.mall.push(point);
    else if (tags.shop === "convenience") layers.convenience.push(point);
    else if (tags.amenity === "hospital") layers.hospital.push(point);
    else if (["school", "university", "college"].includes(tags.amenity)) layers.school.push(point);
    else if (["restaurant", "fast_food"].includes(tags.amenity)) layers.restaurant.push(point);
    else if (tags.tourism === "hotel") layers.hotel.push(point);
    else if (tags.tourism === "attraction") layers.attraction.push(point);
    else if (tags.landuse === "industrial") layers.industrial.push(point);
    else if (tags.place === "city" || tags.place === "town") layers.town.push(point);
  }
  return layers;
}

async function fetchOverpass(lat, lon, fetchImpl) {
  const body = new URLSearchParams({ data: queryFor(lat, lon) });
  let lastError = null;
  for (const endpoint of ENDPOINTS) {
    try {
      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) {
        lastError = `HTTP ${res.status}`;
        continue;
      }
      const payload = await res.json();
      return layersFromElements(payload.elements);
    } catch (err) {
      lastError = err.message || String(err);
    }
  }
  throw new Error(lastError || "Overpass unavailable");
}

export async function enrichUnenrichedIncrementally(listings, {
  maxListings = 8,
  delayMs = 2000,
  fetchImpl = fetch,
} = {}) {
  const pending = (listings || []).filter((rec) => listingNeedsOsmEnrichment(rec) && rec.coordinates?.value);
  const ids = [];
  let attempted = 0;
  let error = null;
  for (const rec of pending.slice(0, maxListings)) {
    if (attempted > 0 && delayMs > 0) await sleep(delayMs);
    attempted += 1;
    const coords = rec.coordinates.value;
    try {
      const layers = await fetchOverpass(coords.lat, coords.lon, fetchImpl);
      const index = gridIndex(layers.roads || []);
      if (applyOsmLayers(rec, layers, index)) ids.push(rec.id);
    } catch (err) {
      error = err.message || String(err);
      break;
    }
  }
  if (ids.length) rescoreEnriched(listings, ids);
  return { attempted, enriched: ids.length, remaining: pending.length - ids.length, error };
}
