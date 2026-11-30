/**
 * OpenStreetMap traffic, road, demand and pin-quality model.
 * Same inputs and weights as the DotProperty enrichment: road class, lanes
 * when tagged, distance, nearby major ways, and OSM demand places.
 * Official vehicle counts are never invented.
 */
import { haversineMeters } from "./google-station-matcher.js";

const EARTH_KM = 6371.0088;

export const ROAD_CLASSES = new Set([
  "motorway", "motorway_link", "trunk", "trunk_link",
  "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link",
]);

const CARRIAGEWAY_BUFFER_M = {
  motorway: 14, motorway_link: 14,
  trunk: 12, trunk_link: 12,
  primary: 10, primary_link: 10,
  secondary: 8, secondary_link: 8,
  tertiary: 6, tertiary_link: 6,
};
const ON_CARRIAGEWAY_ALWAYS_M = 8;
const JUNCTION_RADIUS_M = 25;
const PIN_SEARCH_RADIUS_M = 40;
const REDUCED_CONFIDENCE_NOTE = "Confidence is reduced: the listing pin appears to sit on or next to an OSM road or junction, so distances and nearby counts may not reflect the actual parcel.";
const SUSPECT_PIN_NOTE = "Pin may be inaccurate: it sits on or next to an OpenStreetMap road or junction, which often means a seller dropped the pin on the carriageway rather than on the parcel.";

export function haversineKm(lat1, lon1, lat2, lon2) {
  return haversineMeters(lat1, lon1, lat2, lon2) / 1000;
}

export function pointToSegmentM(lat, lon, aLat, aLon, bLat, bLon) {
  const latr = (lat * Math.PI) / 180;
  const x = (lon - aLon) * Math.cos(latr) * 111320;
  const y = (lat - aLat) * 110540;
  const x2 = (bLon - aLon) * Math.cos(latr) * 111320;
  const y2 = (bLat - aLat) * 110540;
  const dx = x2;
  const dy = y2;
  if (dx === 0 && dy === 0) return Math.hypot(x, y);
  const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - t * dx, y - t * dy);
}

export function highwayGroup(hw) {
  if (!hw) return null;
  if (hw.startsWith("motorway")) return "motorway";
  if (hw.startsWith("trunk")) return "trunk";
  if (hw.startsWith("primary")) return "primary";
  if (hw.startsWith("secondary")) return "secondary";
  if (hw.startsWith("tertiary")) return "tertiary";
  return "other";
}

export function gridIndex(roads, cell = 0.15) {
  const buckets = new Map();
  roads.forEach((road, i) => {
    const r0 = Math.floor(road.min_lat / cell);
    const r1 = Math.floor(road.max_lat / cell);
    const c0 = Math.floor(road.min_lon / cell);
    const c1 = Math.floor(road.max_lon / cell);
    for (let rr = r0; rr <= r1; rr++) {
      for (let cc = c0; cc <= c1; cc++) {
        const key = `${rr}|${cc}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(i);
      }
    }
  });
  return { cell, buckets };
}

function cellsNear(lat, lon, index, radiusM) {
  const cell = index.cell;
  const ddeg = (radiusM / 1000) / 80;
  return {
    r0: Math.floor((lat - ddeg) / cell),
    r1: Math.floor((lat + ddeg) / cell),
    c0: Math.floor((lon - ddeg) / cell),
    c1: Math.floor((lon + ddeg) / cell),
    ddeg,
  };
}

export function nearestRoad(lat, lon, roads, index, searchKm = 12) {
  if (!roads?.length || !index) return null;
  const cell = index.cell;
  const ddeg = searchKm / 100;
  const r0 = Math.floor((lat - ddeg) / cell);
  const r1 = Math.floor((lat + ddeg) / cell);
  const c0 = Math.floor((lon - ddeg) / cell);
  const c1 = Math.floor((lon + ddeg) / cell);
  const seen = new Set();
  let best = null;
  let bestD = searchKm * 1000;
  for (let rr = r0; rr <= r1; rr++) {
    for (let cc = c0; cc <= c1; cc++) {
      const idxs = index.buckets.get(`${rr}|${cc}`) || [];
      for (const idx of idxs) {
        if (seen.has(idx)) continue;
        seen.add(idx);
        const road = roads[idx];
        if (road.max_lat + ddeg < lat || road.min_lat - ddeg > lat) continue;
        if (road.max_lon + ddeg < lon || road.min_lon - ddeg > lon) continue;
        const coords = road.coords;
        for (let i = 0; i < coords.length - 1; i++) {
          const d = pointToSegmentM(lat, lon, coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1]);
          if (d < bestD) {
            bestD = d;
            best = road;
          }
        }
      }
    }
  }
  if (!best) return null;
  return {
    name: best.name || null,
    ref: best.ref || null,
    highway: best.highway,
    lanes: best.lanes ?? null,
    distance_m: Math.round(bestD * 10) / 10,
  };
}

export function intersectionsNear(lat, lon, roads, index, radiusM = 800) {
  if (!roads?.length || !index) return 0;
  const { r0, r1, c0, c1 } = cellsNear(lat, lon, index, radiusM);
  const seen = new Set();
  let count = 0;
  const major = new Set(["motorway", "trunk", "primary", "secondary", "motorway_link", "trunk_link", "primary_link"]);
  for (let rr = r0; rr <= r1; rr++) {
    for (let cc = c0; cc <= c1; cc++) {
      for (const idx of index.buckets.get(`${rr}|${cc}`) || []) {
        if (seen.has(idx)) continue;
        seen.add(idx);
        const road = roads[idx];
        if (!major.has(road.highway)) continue;
        const coords = road.coords;
        for (let i = 0; i < coords.length - 1; i++) {
          const d = pointToSegmentM(lat, lon, coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1]);
          if (d <= radiusM) {
            count += 1;
            break;
          }
        }
      }
    }
  }
  return count;
}

export function pointsWithin(lat, lon, points, radiusKm) {
  const hits = [];
  const ddeg = radiusKm / 100;
  for (const p of points || []) {
    if (!Number.isFinite(p?.lat) || !Number.isFinite(p?.lon)) continue;
    if (Math.abs(p.lat - lat) > ddeg || Math.abs(p.lon - lon) > ddeg) continue;
    const d = haversineKm(lat, lon, p.lat, p.lon);
    if (d <= radiusKm) hits.push({ ...p, distance_km: Math.round(d * 100) / 100 });
  }
  hits.sort((a, b) => a.distance_km - b.distance_km);
  return hits;
}

function packPlaces(lat, lon, points, radiusKm, limit, label) {
  const hits = pointsWithin(lat, lon, points, radiusKm);
  return {
    count: Math.min(hits.length, limit),
    items: hits.slice(0, Math.min(4, limit)).map((p) => ({
      name: p.name || label,
      brand: p.brand || null,
      distance_km: p.distance_km,
    })),
  };
}

export function buildTrafficProxy(rec) {
  const components = {};
  const road = rec.road || {};
  const hw = road.highway?.value;
  const lanes = road.lanes?.value;
  const dist = road.distance_m?.value;
  const inter = rec.intersection_proxy?.major_roads_within_800m;
  const gen = rec.generators || {};
  const classScore = { motorway: 98, trunk: 90, primary: 78, secondary: 62, tertiary: 44, other: 30 }[hw];
  components.road_class = classScore ?? null;
  if (lanes) {
    if (lanes >= 6) components.lanes = 90;
    else if (lanes >= 4) components.lanes = 80;
    else if (lanes >= 3) components.lanes = 70;
    else if (lanes === 2) components.lanes = 55;
    else components.lanes = 35;
  } else components.lanes = null;
  if (dist != null) {
    if (dist <= 30) components.proximity = 95;
    else if (dist <= 80) components.proximity = 80;
    else if (dist <= 200) components.proximity = 60;
    else if (dist <= 500) components.proximity = 40;
    else if (dist <= 2000) components.proximity = 22;
    else components.proximity = 8;
  } else components.proximity = null;
  components.intersections = inter != null ? Math.min(90, 30 + inter * 15) : null;
  const c = (key) => gen[key]?.count || 0;
  let activity = 0;
  activity += Math.min(25, c("industrial_10km") * 8);
  activity += Math.min(15, c("malls_5km") * 6);
  activity += Math.min(10, c("supermarkets_5km") * 3);
  activity += Math.min(8, Math.min(c("convenience_3km"), 8));
  activity += Math.min(8, Math.min(c("restaurants_3km"), 10) * 0.6);
  activity += Math.min(10, c("attractions_10km") * 4 + c("hotels_5km") * 1.5);
  activity += Math.min(8, c("schools_5km") * 1.2 + c("hospitals_5km") * 3);
  activity += Math.min(8, c("towns_10km") * 3);
  components.activity = Math.min(90, 10 + activity);
  if ((classScore == null && components.proximity == null)) {
    return {
      score: null, band: null, status: "unavailable",
      note: "Not enough location or road data to build a traffic proxy.",
      components,
    };
  }
  const weights = { road_class: 0.4, lanes: 0.1, proximity: 0.15, intersections: 0.1, activity: 0.25 };
  let num = 0;
  let den = 0;
  for (const [key, weight] of Object.entries(weights)) {
    if (components[key] != null) {
      num += components[key] * weight;
      den += weight;
    }
  }
  const score = den ? Math.round((num / den) * 10) / 10 : null;
  const band = score == null ? null : score >= 70 ? "high" : score >= 45 ? "medium" : "low";
  return {
    score,
    band,
    status: "estimated",
    note: "Proxy index from OpenStreetMap road class, lanes (if tagged), distance to a major road, nearby major roads, and nearby industrial / commercial / institutional activity. This is not an official traffic count.",
    components,
  };
}

export function scoreRoad(rec) {
  const coords = rec.coordinates?.value;
  if (!coords) {
    return { score: 35, status: "imputed_penalty", note: "No coordinates and no stated road access. Factor scored 35 (penalty)." };
  }
  const hw = rec.road?.highway?.value;
  const dist = rec.road?.distance_m?.value;
  const lanes = rec.road?.lanes?.value;
  const frontage = rec.frontage_m?.value;
  if (hw == null && dist == null) {
    if (frontage != null) {
      const score = Math.min(85, 55 + Math.round(frontage / 3));
      return { score, status: "computed", note: `Stated road frontage ${frontage} m.` };
    }
    return { score: 35, status: "imputed_penalty", note: "No major road was found near the coordinates. Factor scored 35 (penalty)." };
  }
  const classS = { motorway: 80, trunk: 92, primary: 84, secondary: 68, tertiary: 48, other: 32 }[hw] ?? 50;
  let prox = 50;
  if (dist != null) {
    if (dist <= 25) prox = 96;
    else if (dist <= 60) prox = 85;
    else if (dist <= 150) prox = 70;
    else if (dist <= 400) prox = 50;
    else if (dist <= 1500) prox = 28;
    else prox = 12;
  }
  const parts = [classS * 0.55, prox * 0.35];
  let den = 0.9;
  const bits = [`nearest OSM road class=${hw || "unknown"}`, `distance=${dist != null ? dist : "n/a"} m`];
  if (lanes) {
    const laneS = lanes >= 4 ? 90 : lanes >= 3 ? 75 : lanes === 2 ? 60 : 40;
    parts.push(laneS * 0.05);
    den += 0.05;
    bits.push(`lanes=${lanes}`);
  }
  if (frontage) {
    const frontS = frontage >= 40 ? 95 : frontage >= 25 ? 80 : frontage >= 15 ? 65 : 45;
    parts.push(frontS * 0.1);
    den += 0.1;
    bits.push(`frontage=${frontage} m (from listing)`);
  }
  const score = Math.round((parts.reduce((a, b) => a + b, 0) / den) * 10) / 10;
  return { score, status: "computed", note: `Road access from OSM (and listing frontage when stated). ${bits.join("; ")}.` };
}

export function scoreDemand(rec) {
  const coords = rec.coordinates?.value;
  const gen = rec.generators || {};
  if (!coords || gen.status === "unavailable") {
    return { score: 35, status: "imputed_penalty", note: "Demand generators cannot be measured without coordinates. Factor scored 35 (penalty)." };
  }
  const c = (key) => gen[key]?.count || 0;
  let raw = 0;
  raw += Math.min(28, c("industrial_10km") * 9);
  raw += Math.min(16, c("malls_5km") * 7);
  raw += Math.min(10, c("supermarkets_5km") * 3);
  raw += Math.min(8, Math.min(c("convenience_3km"), 10) * 0.8);
  raw += Math.min(8, Math.min(c("restaurants_3km"), 15) * 0.5);
  raw += Math.min(8, c("ev_chargers_5km") * 3);
  raw += Math.min(10, c("schools_5km") * 1.1 + c("hospitals_5km") * 3);
  raw += Math.min(12, c("attractions_10km") * 4 + c("hotels_5km") * 1.2);
  raw += Math.min(10, c("towns_10km") * 3);
  const score = Math.round(Math.min(92, 18 + raw) * 10) / 10;
  const note = `OSM nearby: industrial ${c("industrial_10km")} (10 km), malls ${c("malls_5km")}, towns ${c("towns_10km")}, schools ${c("schools_5km")}, hospitals ${c("hospitals_5km")}, attractions ${c("attractions_10km")}.`;
  return { score, status: "computed", note };
}

export function scoreLandSize(rec) {
  let area = rec.area_rai?.value;
  if (area == null && rec.area_sqm?.value) area = rec.area_sqm.value / 1600;
  if (area == null) return { score: 50, status: "imputed_neutral", note: "Land area was not stated, so this factor is scored as neutral (50)." };
  let score;
  let why;
  if (area < 0.25) { score = 18; why = "Under 0.25 rai — usually too small for a standard station."; }
  else if (area < 0.5) { score = 42; why = "0.25–0.5 rai — tight for a standard station, possible for a small plot."; }
  else if (area < 1) { score = 72; why = "0.5–1 rai — workable for a compact station."; }
  else if (area <= 4) { score = 95; why = "1–4 rai — a typical size for a petrol / service station."; }
  else if (area <= 10) { score = 88; why = "4–10 rai — suitable for a larger service plaza."; }
  else if (area <= 25) { score = 74; why = "10–25 rai — usable, though larger than a typical station (may allow extra retail)."; }
  else if (area <= 80) { score = 55; why = "25–80 rai — a large holding; only part of the plot may be needed."; }
  else { score = 42; why = "Over 80 rai — very large / likely agricultural; treat as a land bank, not a single station plot."; }
  return { score, status: "computed", note: why };
}

export function scoreCompetition(rec) {
  const comp = rec.competitors || {};
  const coords = rec.coordinates?.value;
  if (!coords || comp.status === "unavailable") {
    return { score: 35, status: "imputed_penalty", note: "Competition cannot be measured without coordinates. Factor scored 35 (penalty)." };
  }
  const n1 = comp.km1?.count;
  const n3 = comp.km3?.count;
  const n5 = comp.km5?.count;
  const n10 = comp.km10?.count;
  if (n1 == null) return { score: 35, status: "imputed_penalty", note: "Competitor counts are unavailable. Factor scored 35 (penalty)." };
  let score;
  let why;
  if (n1 >= 4) { score = 18; why = `${n1} stations already within 1 km — heavy immediate competition.`; }
  else if (n1 === 3) { score = 28; why = "3 stations within 1 km — crowded."; }
  else if (n1 === 2) { score = 40; why = "2 stations within 1 km — notable competition."; }
  else if (n1 === 1) { score = 58; why = "1 station within 1 km — some competition on the doorstep."; }
  else if ((n3 || 0) === 0 && (n5 || 0) === 0) { score = 48; why = "No OSM fuel stations within 5 km. That can mean a gap or a very quiet location — check demand generators."; }
  else if ((n3 || 0) === 0) { score = 80; why = "No station within 3 km, some within 5–10 km — a possible local gap."; }
  else if (n3 <= 2) { score = 86; why = `No station within 1 km and only ${n3} within 3 km — relatively open.`; }
  else if (n3 <= 4) { score = 70; why = `No station within 1 km, ${n3} within 3 km — moderate.`; }
  else { score = 52; why = `No station within 1 km, but ${n3} within 3 km — the corridor is already served.`; }
  if ((n10 || 0) >= 15 && score > 40) {
    score -= 8;
    why += ` (${n10} stations within 10 km.)`;
  }
  return { score: Math.max(10, Math.min(95, score)), status: "computed", note: `${why} Counts are from OpenStreetMap and may be incomplete.` };
}

export function provincialMedians(listings) {
  const buckets = new Map();
  const all = [];
  for (const rec of listings || []) {
    const ppr = Number(rec.price_per_rai?.value);
    if (!Number.isFinite(ppr) || ppr <= 0) continue;
    all.push(ppr);
    const prov = rec.province || "_unknown";
    if (!buckets.has(prov)) buckets.set(prov, []);
    buckets.get(prov).push(ppr);
  }
  const median = (vals) => {
    const sorted = vals.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const meds = new Map();
  for (const [prov, vals] of buckets) {
    if (vals.length >= 3) meds.set(prov, median(vals));
  }
  return { meds, national: all.length >= 5 ? median(all) : null };
}

export function scorePrice(rec, meds, national) {
  const ppr = Number(rec.price_per_rai?.value);
  if (!Number.isFinite(ppr) || ppr <= 0) {
    return { score: 50, status: "imputed_neutral", note: "Price per rai is unknown, so this factor is scored as neutral (50)." };
  }
  let baseline = rec.province ? meds.get(rec.province) : null;
  let source = `the median asking price per rai in ${rec.province} in this dataset`;
  if (baseline == null) {
    baseline = national;
    source = "the national median asking price per rai in this dataset";
  }
  if (!baseline) return { score: 50, status: "imputed_neutral", note: "Not enough priced listings to compare value. Neutral 50." };
  const ratio = ppr / baseline;
  let score = 22;
  if (ratio <= 0.4) score = 90;
  else if (ratio <= 0.7) score = 82;
  else if (ratio <= 0.9) score = 72;
  else if (ratio <= 1.1) score = 60;
  else if (ratio <= 1.4) score = 48;
  else if (ratio <= 2) score = 35;
  const note = `Asking ${Math.round(ppr).toLocaleString("en-US")} THB/rai vs ${source} (${Math.round(baseline).toLocaleString("en-US")} THB/rai), ratio ${ratio.toFixed(2)}. Lower asking prices score higher on value; they are not automatically better sites.`;
  return { score, status: "computed", note };
}

export function listingNeedsOsmEnrichment(rec) {
  const note = `${rec?.traffic_potential?.note || ""} ${rec?.scores?.factors?.traffic?.note || ""}`;
  if (/not yet computed|not yet matched|not yet fetched|pending/i.test(note)) return true;
  const traffic = rec?.scores?.factors?.traffic;
  const demand = rec?.scores?.factors?.demand;
  return traffic?.status === "imputed_neutral" && demand?.status === "imputed_neutral" && rec?.coordinates?.value;
}

function bucketStations(stations, radiusKm, limit) {
  const inside = stations.filter((s) => s.distance_km <= radiusKm + 1e-9);
  return {
    count: inside.length,
    stations: inside.slice(0, limit).map((s) => ({
      name: s.name || "Fuel station",
      brand: s.brand || null,
      distance_km: s.distance_km,
      lat: s.lat,
      lon: s.lon,
    })),
  };
}

export function applyOsmLayers(rec, layers, index) {
  const coords = rec.coordinates?.value;
  if (!coords) return false;
  const lat = Number(coords.lat);
  const lon = Number(coords.lon);
  const road = nearestRoad(lat, lon, layers.roads || [], index, 12);
  const listingRoad = rec.road_name_listing?.value || null;
  if (road) {
    const named = listingRoad || road.name || road.ref;
    rec.road = {
      name: {
        value: named || null,
        status: listingRoad ? "verified" : named ? "estimated" : "unavailable",
        note: listingRoad
          ? "Road name taken from the listing text."
          : named
            ? "Nearest OpenStreetMap highway to the published/estimated coordinates."
            : "The nearest OSM highway has no name tag.",
      },
      highway: {
        value: highwayGroup(road.highway),
        osm_value: road.highway,
        status: "estimated",
        note: "OpenStreetMap highway class of the nearest major road.",
      },
      lanes: {
        value: road.lanes ?? null,
        status: road.lanes ? "estimated" : "unavailable",
        note: road.lanes
          ? "OpenStreetMap lanes tag on the nearest major road."
          : "OpenStreetMap has no lanes tag on the nearest major road.",
      },
      distance_m: {
        value: road.distance_m,
        status: "estimated",
        note: "Straight-line distance from the site coordinates to the nearest mapped major road (not a driveway survey).",
      },
      ref: road.ref || null,
    };
  } else {
    rec.road = {
      name: rec.road_name_listing?.value
        ? { value: rec.road_name_listing.value, status: "verified", note: "Road name taken from the listing text." }
        : { value: null, status: "unavailable", note: "Data not available." },
      highway: { value: null, status: "unavailable", note: "No major OSM road was found within 12 km." },
      lanes: { value: null, status: "unavailable", note: "Data not available." },
      distance_m: { value: null, status: "unavailable", note: "Data not available." },
    };
  }
  const fuel = pointsWithin(lat, lon, layers.fuel || [], 10);
  rec.competitors = {
    status: "estimated",
    note: "Existing stations from OpenStreetMap (amenity=fuel). Counts depend on OSM completeness and may miss or include outdated sites.",
    km1: bucketStations(fuel, 1, 10),
    km3: bucketStations(fuel, 3, 12),
    km5: bucketStations(fuel, 5, 15),
    km10: bucketStations(fuel, 10, 15),
  };
  rec.generators = {
    status: "estimated",
    note: "Nearby places from OpenStreetMap. Completeness varies by area. © OpenStreetMap contributors, ODbL.",
    industrial_10km: packPlaces(lat, lon, layers.industrial, 10, 8, "Industrial area"),
    malls_5km: packPlaces(lat, lon, layers.mall, 5, 8, "Mall"),
    supermarkets_5km: packPlaces(lat, lon, layers.supermarket, 5, 8, "Supermarket"),
    convenience_3km: packPlaces(lat, lon, layers.convenience, 3, 8, "Convenience store"),
    restaurants_3km: packPlaces(lat, lon, layers.restaurant, 3, 8, "Restaurant"),
    ev_chargers_5km: packPlaces(lat, lon, layers.ev, 5, 8, "EV charger"),
    schools_5km: packPlaces(lat, lon, layers.school, 5, 8, "School"),
    hospitals_5km: packPlaces(lat, lon, layers.hospital, 5, 6, "Hospital"),
    attractions_10km: packPlaces(lat, lon, layers.attraction, 10, 8, "Attraction"),
    hotels_5km: packPlaces(lat, lon, layers.hotel, 5, 8, "Hotel"),
    towns_10km: packPlaces(lat, lon, layers.town, 10, 6, "Town"),
  };
  const inter = intersectionsNear(lat, lon, layers.roads || [], index, 800);
  rec.intersection_proxy = {
    major_roads_within_800m: inter,
    status: "estimated",
    note: "Count of distinct major OSM ways (motorway/trunk/primary/secondary) within 800 m — a proxy for intersections and access, not a surveyed junction or U-turn inventory.",
  };
  rec.traffic_proxy = buildTrafficProxy(rec);
  rec.osm = {
    status: "estimated",
    note: "OpenStreetMap overlay computed around the site coordinates. © OpenStreetMap contributors, ODbL.",
    retrieved_at: new Date().toISOString(),
  };
  const quality = assessPinQuality(lat, lon, layers.roads || [], index);
  rec.pin_quality = quality;
  if (quality.suspect) {
    rec.coordinates.suspect_pin = true;
    rec.coordinates.suspect_reason = quality.reasons.join(" ");
    for (const field of [rec.competitors, rec.generators, rec.road?.distance_m, rec.road?.highway]) {
      if (field && typeof field === "object") {
        if (!String(field.note || "").includes(REDUCED_CONFIDENCE_NOTE)) {
          field.note = `${field.note || ""} ${REDUCED_CONFIDENCE_NOTE}`.trim();
        }
        if (field.status === "estimated") field.confidence = "reduced";
      }
    }
  }
  return true;
}

export function assessPinQuality(lat, lon, roads, index) {
  const nearby = roadsWithin(lat, lon, roads, index, PIN_SEARCH_RADIUS_M);
  if (!nearby.length) return { status: "ok", suspect: false, reasons: [], flags: [], nearest_road_m: null };
  const nearest = nearby[0];
  const dist = nearest.distance_m;
  const hw = nearest.road.highway;
  const buffer = CARRIAGEWAY_BUFFER_M[hw] ?? ON_CARRIAGEWAY_ALWAYS_M;
  const flags = [];
  const reasons = [];
  if (dist <= ON_CARRIAGEWAY_ALWAYS_M || dist <= buffer) {
    const label = nearest.road.name || nearest.road.ref || hw || "road";
    flags.push("on_roadway");
    reasons.push(`Pin is ${dist.toFixed(1)} m from an OSM ${hw || "road"} centre-line (${label}).`);
  }
  const close = nearby.filter((x) => x.distance_m <= JUNCTION_RADIUS_M);
  const names = new Set();
  const groups = new Set();
  for (const x of close) {
    const n = String(x.road.name || x.road.ref || "").trim().toLowerCase();
    if (n) names.add(n);
    const g = String(x.road.highway || "").replace("_link", "");
    if (g) groups.add(g);
  }
  if (names.size >= 2 || (groups.size >= 2 && close.length >= 2)) {
    flags.push("on_junction");
    const bits = [];
    if (names.size) bits.push(`roads: ${[...names].sort().slice(0, 4).join(", ")}`);
    if (groups.size) bits.push(`classes: ${[...groups].sort().join(", ")}`);
    reasons.push(`${close.length} OSM ways lie within ${JUNCTION_RADIUS_M} m (${bits.join("; ")}), consistent with a junction or interchange.`);
  }
  return {
    status: flags.length ? "suspect" : "ok",
    suspect: flags.length > 0,
    flags,
    reasons,
    nearest_road_m: dist,
    nearest_highway: hw,
  };
}

function roadsWithin(lat, lon, roads, index, radiusM) {
  if (!roads?.length || !index) return [];
  const { r0, r1, c0, c1, ddeg } = cellsNear(lat, lon, index, radiusM);
  const seen = new Set();
  const out = [];
  for (let rr = r0; rr <= r1; rr++) {
    for (let cc = c0; cc <= c1; cc++) {
      for (const idx of index.buckets.get(`${rr}|${cc}`) || []) {
        if (seen.has(idx)) continue;
        seen.add(idx);
        const road = roads[idx];
        if (road.max_lat + ddeg < lat || road.min_lat - ddeg > lat) continue;
        if (road.max_lon + ddeg < lon || road.min_lon - ddeg > lon) continue;
        let best = null;
        const coords = road.coords;
        for (let i = 0; i < coords.length - 1; i++) {
          const d = pointToSegmentM(lat, lon, coords[i][0], coords[i][1], coords[i + 1][0], coords[i + 1][1]);
          if (best == null || d < best) best = d;
        }
        if (best != null && best <= radiusM) out.push({ road, distance_m: Math.round(best * 10) / 10 });
      }
    }
  }
  out.sort((a, b) => a.distance_m - b.distance_m);
  return out;
}

export function advantagesAndRisks(rec) {
  const adv = [];
  const risks = [];
  const coords = rec.coordinates || {};
  if (!coords.value) risks.push("Location is not mapped — coordinates were not published and could not be geocoded precisely.");
  else if (coords.precision === "area_centroid") risks.push("Coordinates look like an area centroid (several listings share this point), not a surveyed parcel.");
  else if (coords.precision === "locality" || coords.precision === "locality_geocode") risks.push("Coordinates are a locality geocode (estimated), not a surveyed parcel location.");
  const hw = rec.road?.highway?.value;
  const dist = rec.road?.distance_m?.value;
  if (["trunk", "primary", "motorway"].includes(hw) && dist != null && dist <= 80) adv.push(`Close to a ${hw} road (${Math.round(dist)} m, from OpenStreetMap).`);
  else if (["trunk", "primary"].includes(hw) && dist != null && dist <= 250) adv.push(`Near a ${hw} road (${Math.round(dist)} m, from OpenStreetMap).`);
  if (dist != null && dist > 2000) risks.push(`About ${(dist / 1000).toFixed(1)} km from the nearest mapped major road — access may be poor for a high-traffic station.`);
  if (rec.frontage_m?.value) adv.push(`Listing states road frontage of ${rec.frontage_m.value} m.`);
  if (rec.road_name_listing?.value) adv.push(`Listing names ${rec.road_name_listing.value}.`);
  const n1 = rec.competitors?.km1?.count;
  const n3 = rec.competitors?.km3?.count;
  if (n1 === 0 && n3 != null && n3 <= 2 && coords.value) adv.push("No competing OSM fuel station within 1 km, and few within 3 km.");
  if (typeof n1 === "number" && n1 >= 3) risks.push(`${n1} OSM fuel stations already within 1 km.`);
  else if (typeof n1 === "number" && n1 >= 1) risks.push(`${n1} OSM fuel station(s) within 1 km.`);
  const area = rec.area_rai?.value;
  if (area != null && area < 0.5) risks.push(`Plot is only ${area.toFixed(2)} rai — may be tight for a standard station.`);
  else if (area != null && area >= 1 && area <= 10) adv.push(`Plot size (${area.toFixed(2)} rai) is in a typical range for a station or small service plaza.`);
  else if (area != null && area > 80) risks.push(`Very large plot (${Math.round(area)} rai) — confirm that a station is the intended use.`);
  const pv = rec.scores?.factors?.price_value;
  if (rec.price_per_rai?.value && pv?.status === "computed" && (pv.score || 0) >= 75) adv.push("Asking price per rai is below the typical level in this dataset.");
  if (rec.price_per_rai?.value && pv?.status === "computed" && (pv.score || 0) <= 30) risks.push("Asking price per rai is high relative to this dataset.");
  if (rec.traffic_proxy?.band === "high" || rec.traffic_potential?.band === "high") adv.push("Traffic-potential proxy is high (road class and nearby activity — not an official count).");
  if (rec.traffic_proxy?.band === "low" || rec.traffic_potential?.band === "low") risks.push("Traffic-potential proxy is low. There is no official traffic count for this site.");
  if (rec.pin_quality?.suspect) risks.push(SUSPECT_PIN_NOTE);
  risks.push("Zoning / city-plan (ผังเมือง) was not available; confirm land use with the local authority and a title deed (chanote).");
  const uniq = (items) => [...new Set(items)];
  return { advantages: uniq(adv), risks: uniq(risks) };
}

export function applyFactorScores(rec, meds, national) {
  const factors = {
    traffic: { label: "Traffic potential", weight: 30, ...(rec.traffic_proxy?.score != null
      ? { score: rec.traffic_proxy.score, status: "computed", note: rec.traffic_proxy.note }
      : { score: rec.coordinates?.value ? 35 : 35, status: "imputed_penalty", note: rec.traffic_proxy?.note || "A traffic proxy could not be built. Factor scored 35 (penalty)." }) },
    road_access: { label: "Road access & visibility", weight: 20, ...scoreRoad(rec) },
    land_size: { label: "Land size & suitability", weight: 15, ...scoreLandSize(rec) },
    competition: { label: "Competition", weight: 15, ...scoreCompetition(rec) },
    demand: { label: "Surrounding demand generators", weight: 10, ...scoreDemand(rec) },
    price_value: { label: "Land price / value", weight: 10, ...scorePrice(rec, meds, national) },
  };
  rec.scores = rec.scores || {};
  rec.scores.factors = factors;
  rec.traffic_potential = {
    band: rec.traffic_proxy?.band ?? null,
    score: rec.traffic_proxy?.score ?? null,
    status: rec.traffic_proxy?.status || "unavailable",
    note: rec.traffic_proxy?.note || "Data not available.",
  };
  if (rec.pin_quality?.suspect && rec.traffic_potential.note && !rec.traffic_potential.note.includes(REDUCED_CONFIDENCE_NOTE)) {
    rec.traffic_potential.note = `${rec.traffic_potential.note} ${REDUCED_CONFIDENCE_NOTE}`;
    rec.traffic_potential.confidence = "reduced";
  }
  const text = advantagesAndRisks(rec);
  rec.advantages = text.advantages;
  rec.risks = text.risks;
  return rec;
}

export { EARTH_KM };
