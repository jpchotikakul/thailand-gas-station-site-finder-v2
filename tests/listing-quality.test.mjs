import test from "node:test";
import assert from "node:assert/strict";
import "../docs/js/listing-helpers.js";
import { parseAreaFromText, parseFrontageFromText, parseListedDateFromText } from "../lib/source-collectors.js";
import { collapseSamePinGroups, repairDataset, repairListingEconomics } from "../lib/listing-quality.js";

const { matchesAreaFilter, matchesSources, qualityFlags } = globalThis.ListingHelpers;

test("square wah and rai-ngan-wah titles are not stored as the trailing number", () => {
  const wah = parseAreaFromText("Land for sale for building a house, 421 square wah, with a surrounding fence.");
  assert.ok(Math.abs(wah.sqm - 421 * 4) < 0.2);
  assert.ok(Math.abs(wah.rai - 1.0525) < 0.002);

  const triple = parseAreaFromText("Land for sale 83-3-2 rai, Phutthamonthon sai 4 rd.");
  assert.equal(triple.sqm, 83 * 1600 + 3 * 400 + 2 * 4);

  const decimal = parseAreaFromText("measuring 8-2-14.70 rai.");
  assert.equal(decimal.sqm, 8 * 1600 + 2 * 400 + 14.7 * 4);

  const both = parseAreaFromText("Vacant land, 6 rai and 384 square wah");
  assert.equal(both.sqm, 6 * 1600 + 384 * 4);

  assert.equal(parseAreaFromText("Sale by owner, Land 255-509 Rai."), null);
  assert.equal(parseFrontageFromText("หน้ากว้างติดถนน : 55 เมตร"), 55);
  assert.equal(parseListedDateFromText("วันที่โพสต์ วันพฤหัสบดี 26 พฤศจิกายน 2569"), "2026-11-26");
});

test("repair rewrites a title area, drops a ฿1 price, and recomputes price per rai", () => {
  const listing = {
    id: "dotproperty:bad",
    source: "DotProperty",
    source_url: "https://www.dotproperty.co.th/en/ads/bad",
    title: "Land for sale 83-3-2 rai, Phutthamonthon sai 4 rd.",
    description: "",
    listing_type: "sale",
    price_thb: { value: 950000000, status: "verified" },
    area_rai: { value: 2, status: "calculated" },
    area_sqm: { value: 3200, status: "verified" },
    price_per_rai: { value: 475000000, status: "calculated" },
    coordinates: { value: { lat: 13.7, lon: 100.3 }, status: "listing_pin" },
    scores: { factors: { traffic: { score: 50, status: "imputed_neutral" }, road_access: { score: 50, status: "imputed_neutral" }, land_size: { score: 50, status: "imputed_neutral" }, competition: { score: 50, status: "imputed_neutral" }, demand: { score: 50, status: "imputed_neutral" }, price_value: { score: 50, status: "imputed_neutral" } } },
  };
  const tiny = {
    ...listing,
    id: "dotproperty:tiny",
    title: "Land for rent, 1 rai",
    price_thb: { value: 1, status: "verified" },
    area_rai: { value: 1, status: "calculated" },
    area_sqm: { value: 1600, status: "verified" },
    price_per_rai: { value: 1, status: "calculated" },
    coordinates: { value: { lat: 14, lon: 100 }, status: "listing_pin" },
  };
  const { listings, repairs } = repairDataset([listing, tiny]);
  const fixed = listings.find((row) => row.id === "dotproperty:bad");
  assert.equal(fixed.area_rai.value, 83.755);
  assert.ok(fixed.price_per_rai.value < 20000000);
  assert.equal(fixed.data_quality.unit_or_price_error, false);
  const cleared = listings.find((row) => row.id === "dotproperty:tiny");
  assert.equal(cleared.price_thb.value, null);
  assert.equal(cleared.price_thb.status, "unavailable");
  assert.equal(cleared.price_per_rai.value, null);
  assert.ok(qualityFlags(cleared).includes("no_asking_price"));
  assert.equal(repairs.area, 1);
  assert.equal(repairs.placeholder_price, 1);
});

test("same pin, area and price collapse to the newest complete row", () => {
  const pin = { value: { lat: 13.8, lon: 100.5 }, status: "listing_pin" };
  const older = {
    id: "a", source: "DotProperty", source_url: "https://example.com/a", title: "2 rai",
    listing_type: "sale", listed_date: "2024-01-01", coordinates: pin,
    price_thb: { value: 2000000 }, area_rai: { value: 2 }, photos: [], description: "short",
  };
  const newer = {
    id: "b", source: "DotProperty", source_url: "https://example.com/b", title: "2 rai filled",
    listing_type: "sale", listed_date: "2026-06-01", coordinates: { value: { lat: 13.8, lon: 100.5 } },
    price_thb: { value: 2000000 }, area_rai: { value: 2 }, photos: ["p.jpg"], description: "x".repeat(100),
    traffic_potential: { status: "estimated" },
  };
  const { listings, groupsMerged, rowsRemoved } = collapseSamePinGroups([older, newer]);
  assert.equal(groupsMerged, 1);
  assert.equal(rowsRemoved, 1);
  assert.equal(listings.length, 1);
  assert.equal(listings[0].id, "b");
  assert.ok(listings[0].also_listed_at.includes("https://example.com/a"));
  assert.ok(qualityFlags(listings[0]).includes("likely_duplicate"));
});

test("source and area filters default to sale-sized mapped land and can show nothing", () => {
  const rec = { source: "SAM NPA", sources: ["SAM NPA"], area_rai: { value: 0.4 }, listing_type: "sale" };
  assert.equal(matchesSources(rec, new Set(["DotProperty"])), false);
  assert.equal(matchesSources(rec, new Set(["SAM NPA"])), true);
  assert.equal(matchesSources(rec, new Set()), false);
  assert.equal(matchesAreaFilter(rec, { areaMin: 1, areaMode: "hide" }), false);
  assert.equal(matchesAreaFilter({ area_rai: { value: null } }, { areaMin: 1, areaMode: "hide" }), false);
  assert.equal(matchesAreaFilter({ area_rai: { value: null } }, { areaMin: 1, areaMode: "include-unknown" }), true);
  assert.equal(matchesAreaFilter(rec, { areaMin: 1, areaMode: "all" }), true);
  const repaired = repairListingEconomics({
    title: "421 square wah",
    price_thb: { value: 6315000, status: "verified" },
    area_rai: { value: 15787.5, status: "calculated" },
    area_sqm: { value: 15787.5 * 1600, status: "verified" },
    price_per_rai: { value: 400, status: "calculated" },
    listing_type: "sale",
  });
  assert.ok(Math.abs(repaired.listing.area_rai.value - 1.0525) < 0.01);
  assert.ok(repaired.listing.price_per_rai.value > 1000000);
});
