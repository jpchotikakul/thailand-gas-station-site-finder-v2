/**
 * Title-based area repairs, placeholder prices, same-pin dedupe,
 * and deal-breaker flags. Nothing is invented: a figure is changed only
 * when the listing title states a unit the stored value contradicts.
 */
import "../docs/js/score.js";
import "../docs/js/listing-helpers.js";
import {
  formatAreaDisplay,
  isPlaceholderPrice,
  parseAreaFromText,
  parseFrontageFromText,
} from "./source-collectors.js";
import { applyFactorScores, scoreLandSize, scorePrice, provincialMedians } from "./osm-model.js";

const SiteScore = globalThis.SiteScore;
const ListingHelpers = globalThis.ListingHelpers;

function num(field) {
  if (field == null || typeof field !== "object" || !("value" in field) || field.value == null || field.value === "") return null;
  const n = Number(field.value);
  return Number.isFinite(n) ? n : null;
}

function areaIsSpecific(parsed) {
  const raw = String(parsed?.raw || "");
  return /(?:-|ngan|งาน|wah|วา|sqm|sq\.?\s*m|m²|ตร\.?\s*ม|ตารางเมตร)/i.test(raw);
}

export function repairListingEconomics(listing) {
  const rec = listing;
  const changes = [];
  const title = String(rec.title || "");
  const parsed = parseAreaFromText(title);
  const storedSqm = num(rec.area_sqm);
  const storedRai = num(rec.area_rai);
  if (parsed && parsed.sqm > 0 && (storedSqm == null || areaIsSpecific(parsed))) {
    const differs = storedSqm == null || Math.abs(storedSqm - parsed.sqm) / Math.max(parsed.sqm, 1) > 0.02;
    if (differs) {
      rec.area_sqm = {
        value: parsed.sqm,
        status: "verified",
        note: `Re-read from the listing title (“${parsed.raw}”). 1 rai = 1,600 sqm = 400 sq wah.`,
      };
      rec.area_rai = {
        value: parsed.rai,
        status: "calculated",
        note: "Converted from the title area (1 rai = 1,600 sqm).",
      };
      rec.area_display = formatAreaDisplay(parsed.sqm);
      changes.push({
        kind: "area",
        from_rai: storedRai,
        to_rai: parsed.rai,
        evidence: parsed.raw,
      });
    }
  }

  let priceCleared = false;
  if (isPlaceholderPrice(num(rec.price_thb))) {
    changes.push({ kind: "placeholder_price", field: "price_thb", from: num(rec.price_thb) });
    rec.price_thb = {
      value: null,
      status: "unavailable",
      note: "Placeholder asking price under ฿1,000 was removed. It is not a usable land price.",
    };
    priceCleared = true;
  }
  if (isPlaceholderPrice(num(rec.lease_price_thb))) {
    changes.push({ kind: "placeholder_price", field: "lease_price_thb", from: num(rec.lease_price_thb) });
    rec.lease_price_thb = {
      value: null,
      status: "unavailable",
      note: "Placeholder lease price under ฿1,000 was removed.",
    };
    priceCleared = true;
  }

  const sale = num(rec.price_thb);
  const area = num(rec.area_rai);
  const prevPpr = num(rec.price_per_rai);
  const areaChanged = changes.some((c) => c.kind === "area");
  if (sale != null && area != null && area > 0) {
    const ppr = Math.round(sale / area);
    if (prevPpr !== ppr) {
      rec.price_per_rai = {
        value: ppr,
        status: "calculated",
        note: "Asking price divided by land area in rai. Both inputs come from the listing.",
      };
      if (!areaChanged && !priceCleared) changes.push({ kind: "price_per_rai", from: prevPpr, to: ppr });
    }
  } else if (priceCleared || areaChanged) {
    rec.price_per_rai = { value: null, status: "unavailable", note: "Price per rai needs both an asking price and a land area." };
  }

  if (num(rec.lease_price_thb) != null && area != null && area > 0) {
    const leasePer = Math.round(num(rec.lease_price_thb) / area);
    if (num(rec.lease_price_per_rai) !== leasePer) {
      rec.lease_price_per_rai = {
        value: leasePer,
        status: "calculated",
        note: "Monthly lease divided by land area in rai.",
      };
    }
  } else if (priceCleared && rec.lease_price_thb && num(rec.lease_price_thb) == null) {
    rec.lease_price_per_rai = { value: null, status: "unavailable", note: "Monthly lease per rai needs both a lease price and a land area." };
  }

  if (num(rec.frontage_m) == null) {
    const frontage = parseFrontageFromText(`${rec.title || ""}\n${rec.description || ""}`);
    if (frontage != null) {
      rec.frontage_m = { value: frontage, status: "verified", note: "Road frontage parsed from the listing text." };
      changes.push({ kind: "frontage", to: frontage });
    }
  }

  const ppr = num(rec.price_per_rai);
  const unitError = ppr != null && (ppr < 10000 || ppr >= 200000000);
  rec.data_quality = {
    ...(rec.data_quality || {}),
    unit_or_price_error: unitError,
    unit_or_price_note: unitError
      ? "Price per rai is below ฿10,000 or at least ฿200,000,000 after reading the title. The figure was not guessed away."
      : null,
  };
  if (changes.length) {
    rec.data_quality.repairs = changes;
  }
  return { listing: rec, changes };
}

function completeness(rec) {
  let score = 0;
  if (rec.coordinates?.value) score += 3;
  if (num(rec.price_thb) != null) score += 2;
  if (num(rec.area_rai) != null) score += 2;
  if (rec.photos?.length) score += 1;
  if ((rec.description || "").length > 80) score += 1;
  if (rec.listed_date) score += 2;
  if (num(rec.frontage_m) != null) score += 1;
  if (rec.traffic_potential?.status === "estimated") score += 4;
  if (rec.seller_name?.value) score += 1;
  if ((rec.also_listed_at || []).length) score += 1;
  return score;
}

function recency(rec) {
  const ts = Date.parse(rec.listed_date || rec.scraped_at || "");
  return Number.isFinite(ts) ? ts : 0;
}

export function collapseSamePinGroups(listings) {
  const singles = [];
  const groups = new Map();
  for (const rec of listings || []) {
    const coords = rec.coordinates?.value;
    const area = num(rec.area_rai);
    const price = num(rec.price_thb);
    if (!coords || coords.lat == null || coords.lon == null || (area == null && price == null)) {
      singles.push(rec);
      continue;
    }
    const key = [
      Number(coords.lat).toFixed(5),
      Number(coords.lon).toFixed(5),
      area == null ? "na" : Number(area).toFixed(3),
      price == null ? "na" : String(Math.round(price)),
    ].join("|");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(rec);
  }

  const kept = [];
  let groupsMerged = 0;
  let rowsRemoved = 0;
  for (const members of groups.values()) {
    if (members.length === 1) {
      kept.push(members[0]);
      continue;
    }
    members.sort((a, b) => completeness(b) - completeness(a) || recency(b) - recency(a));
    const winner = members[0];
    const urls = new Set(winner.also_listed_at || []);
    const sources = new Set(winner.sources || [winner.source].filter(Boolean));
    for (const other of members.slice(1)) {
      if (other.source_url) urls.add(other.source_url);
      for (const url of other.also_listed_at || []) urls.add(url);
      if (other.source) sources.add(other.source);
      for (const source of other.sources || []) sources.add(source);
      if (!winner.seller_name?.value && other.seller_name?.value) winner.seller_name = other.seller_name;
      if (num(winner.frontage_m) == null && num(other.frontage_m) != null) winner.frontage_m = other.frontage_m;
      if (!winner.listed_date && other.listed_date) winner.listed_date = other.listed_date;
      if (!winner.road_name_listing?.value && other.road_name_listing?.value) winner.road_name_listing = other.road_name_listing;
      rowsRemoved += 1;
    }
    urls.delete(winner.source_url);
    winner.also_listed_at = [...urls];
    winner.sources = [...sources];
    winner.data_quality = { ...(winner.data_quality || {}), likely_duplicate: true, duplicate_count: members.length };
    kept.push(winner);
    groupsMerged += 1;
  }
  return { listings: singles.concat(kept), groupsMerged, rowsRemoved };
}

export function refreshEconomicsScores(listings) {
  const { meds, national } = provincialMedians(listings);
  for (const rec of listings) {
    const changed = (rec.data_quality?.repairs || []).some((item) => item.kind === "area" || item.kind === "placeholder_price" || item.kind === "price_per_rai");
    if (!changed) continue;
    if (!rec.scores) rec.scores = { factors: {} };
    if (!rec.scores.factors) rec.scores.factors = {};
    rec.scores.factors.land_size = { label: "Land size & suitability", weight: 15, ...scoreLandSize(rec) };
    rec.scores.factors.price_value = { label: "Land price / value", weight: 10, ...scorePrice(rec, meds, national) };
    const scored = SiteScore.reweight(rec, SiteScore.DEFAULT_WEIGHTS);
    rec.scores.overall = scored.overall;
    rec.scores.band = scored.band;
    rec.scores.completeness = scored.completeness;
  }
  return { meds, national };
}

export function stampQualityFlags(listings, now = Date.now()) {
  const counts = {};
  for (const rec of listings) {
    const flags = ListingHelpers.qualityFlags(rec, now);
    rec.quality_flags = flags;
    for (const flag of flags) counts[flag] = (counts[flag] || 0) + 1;
  }
  return counts;
}

export function repairDataset(listings, now = Date.now()) {
  const repairs = { area: 0, placeholder_price: 0, frontage: 0 };
  const next = (listings || []).map((rec) => ({ ...rec }));
  for (const rec of next) {
    const { changes } = repairListingEconomics(rec);
    for (const change of changes) {
      if (change.kind === "area") repairs.area += 1;
      if (change.kind === "placeholder_price") repairs.placeholder_price += 1;
      if (change.kind === "frontage") repairs.frontage += 1;
    }
  }
  const collapsed = collapseSamePinGroups(next);
  refreshEconomicsScores(collapsed.listings);
  const flagCounts = stampQualityFlags(collapsed.listings, now);
  return {
    listings: collapsed.listings,
    repairs,
    groupsMerged: collapsed.groupsMerged,
    rowsRemoved: collapsed.rowsRemoved,
    flagCounts,
  };
}

export function rescoreEnriched(listings, ids) {
  const wanted = ids instanceof Set ? ids : new Set(ids || []);
  const { meds, national } = provincialMedians(listings);
  for (const rec of listings) {
    if (!wanted.has(rec.id)) continue;
    applyFactorScores(rec, meds, national);
    const scored = SiteScore.reweight(rec, SiteScore.DEFAULT_WEIGHTS);
    rec.scores.overall = scored.overall;
    rec.scores.band = scored.band;
    rec.scores.completeness = scored.completeness;
    rec.scores.weights_used = SiteScore.DEFAULT_WEIGHTS;
  }
}

export { applyFactorScores };
