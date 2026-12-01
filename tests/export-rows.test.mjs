import test from "node:test";
import assert from "node:assert/strict";
import "../docs/js/export-rows.js";

const { EXPORT_COLUMNS, FACEBOOK_LINK_LABEL, listingExportRow, toCsv, exportSheetModel } = globalThis.ExportRows;

const score = { overall: 66.1, band: "medium", completeness: 0.6 };

function facebookListing() {
  return {
    id: "facebook-group:29852165064389703",
    source: "Facebook group",
    source_id: "facebook-group",
    title: 'ที่ดิน "ติดถนน" วังสามัคคี',
    province: "Roi Et",
    district: "โพนทอง",
    subdistrict: "วังสามัคคี",
    source_url: "https://www.facebook.com/groups/7178095908889941/posts/29852165064389703/",
    price_thb: { value: 3600000, status: "verified" },
    lease_price_thb: { value: null, status: "unavailable" },
    price_per_rai: { value: 615595, status: "calculated" },
    lease_price_per_rai: { value: null, status: "unavailable" },
    area_rai: { value: 5.848, status: "calculated" },
    frontage_m: { value: 40, status: "verified" },
    road: {
      name: { value: "ทางหลวง 2136", status: "verified" },
      highway: { value: null, status: "unavailable" },
    },
    traffic_potential: { band: null, status: "unavailable" },
    competitors: { km1: { count: 0 }, km3: { count: 2 }, km5: { count: 6 }, km10: { count: 10 } },
    coordinates: { value: { lat: 16.292855, lon: 103.944147 }, status: "estimated" },
    seller_name: { value: null, status: "unavailable" },
  };
}

function col(row, name) {
  return row[EXPORT_COLUMNS.indexOf(name)];
}

function legacyCsvLine(rec, listingType, flags, rowScore = score) {
  const val = (field) => (field && field.value != null ? field.value : null);
  const statusOf = (field) => (field && field.status) || (field && field.value != null ? "verified" : "unavailable");
  const c = val(rec.coordinates);
  const coords = c && c.lat != null ? c : null;
  return [
    rec.id, listingType, rec.title, rec.province, rec.district, rec.subdistrict,
    rowScore.overall, rowScore.band, rowScore.completeness,
    val(rec.price_thb), val(rec.lease_price_thb), val(rec.price_per_rai), val(rec.lease_price_per_rai),
    val(rec.area_rai), val(rec.frontage_m),
    val(rec.road?.name), val(rec.road?.highway), rec.traffic_potential?.band,
    rec.competitors?.km1?.count, rec.competitors?.km3?.count, rec.competitors?.km5?.count, rec.competitors?.km10?.count,
    coords ? coords.lat : "", coords ? coords.lon : "", statusOf(rec.coordinates), rec.source, rec.source_url,
    flags.join("|"), val(rec.seller_name),
  ].map((x) => `"${String(x ?? "").replace(/"/g, '""')}"`).join(",");
}

test("export columns match the shortlist CSV header", () => {
  assert.deepEqual(EXPORT_COLUMNS, [
    "id", "listing_type", "title", "province", "district", "subdistrict", "score", "band", "completeness",
    "price_thb", "lease_price_thb", "price_per_rai", "lease_price_per_rai", "area_rai", "frontage_m",
    "road", "road_type", "traffic_band", "comp_1km", "comp_3km", "comp_5km", "comp_10km",
    "lat", "lon", "coord_status", "source", "source_url", "quality_flags", "seller",
  ]);
  assert.equal(toCsv([]).split("\n")[0], EXPORT_COLUMNS.join(","));
});

test("listingExportRow keeps Thai text, numbers, and a Facebook hyperlink", () => {
  const rec = facebookListing();
  const flags = ["no_asking_price"];
  const row = listingExportRow(rec, { score, listingType: "sale", qualityFlags: flags });

  assert.equal(row.length, EXPORT_COLUMNS.length);
  assert.equal(col(row, "title"), 'ที่ดิน "ติดถนน" วังสามัคคี');
  assert.equal(col(row, "district"), "โพนทอง");
  assert.equal(col(row, "subdistrict"), "วังสามัคคี");
  assert.equal(col(row, "road"), "ทางหลวง 2136");
  assert.equal(col(row, "road_type"), "");
  assert.equal(col(row, "traffic_band"), "");
  assert.equal(col(row, "price_thb"), 3600000);
  assert.equal(typeof col(row, "price_thb"), "number");
  assert.equal(col(row, "lease_price_thb"), null);
  assert.equal(col(row, "area_rai"), 5.848);
  assert.equal(col(row, "frontage_m"), 40);
  assert.equal(col(row, "score"), 66.1);
  assert.equal(col(row, "completeness"), 0.6);
  assert.equal(col(row, "comp_1km"), 0);
  assert.equal(col(row, "comp_10km"), 10);
  assert.equal(col(row, "lat"), 16.292855);
  assert.equal(col(row, "lon"), 103.944147);
  assert.equal(col(row, "coord_status"), "estimated");
  assert.equal(col(row, "quality_flags"), "no_asking_price");
  assert.equal(col(row, "seller"), "");
  assert.deepEqual(col(row, "source_url"), {
    text: FACEBOOK_LINK_LABEL,
    href: rec.source_url,
    tooltip: rec.source_url,
  });

  const csvLine = toCsv([row]).split("\n")[1];
  assert.equal(csvLine, legacyCsvLine(rec, "sale", flags));
  assert.match(csvLine, /ที่ดิน ""ติดถนน"" วังสามัคคี/);
  assert.match(csvLine, /โพนทอง/);
  assert.match(csvLine, /ทางหลวง 2136/);
});

test("ordinary listing URLs stay clickable and missing pins stay blank", () => {
  const rec = {
    id: "dotproperty:1",
    source: "DotProperty",
    title: "Land, Samut Sakhon",
    province: "Samut Sakhon",
    source_url: "https://www.dotproperty.co.th/en/ads/land-for-sale",
    price_thb: { value: 1000 },
    coordinates: { value: null, status: "unavailable" },
  };
  const rowScore = { overall: 0, band: "low", completeness: 0 };
  const row = listingExportRow(rec, { score: rowScore, listingType: "lease" });
  assert.deepEqual(col(row, "source_url"), { text: rec.source_url, href: rec.source_url });
  assert.equal(col(row, "lat"), null);
  assert.equal(col(row, "lon"), null);
  assert.equal(col(row, "coord_status"), "unavailable");
  assert.equal(col(row, "comp_3km"), null);
  assert.equal(toCsv([row]).split("\n")[1], legacyCsvLine(rec, "lease", [], rowScore));
});

test("sheet model uses numbers, hyperlinks, and bounded column widths", () => {
  const rec = facebookListing();
  const row = listingExportRow(rec, { score, listingType: "sale", qualityFlags: ["stale", "no_gps"] });
  const model = exportSheetModel([row]);
  const urlCol = EXPORT_COLUMNS.indexOf("source_url");
  const priceCol = EXPORT_COLUMNS.indexOf("price_thb");
  const titleCol = EXPORT_COLUMNS.indexOf("title");
  const scoreCol = EXPORT_COLUMNS.indexOf("score");

  assert.deepEqual(model.aoa[0], EXPORT_COLUMNS);
  assert.equal(model.aoa[1][titleCol], 'ที่ดิน "ติดถนน" วังสามัคคี');
  assert.equal(model.aoa[1][priceCol], 3600000);
  assert.equal(typeof model.aoa[1][priceCol], "number");
  assert.equal(model.aoa[1][EXPORT_COLUMNS.indexOf("comp_1km")], 0);
  assert.equal(model.aoa[1][EXPORT_COLUMNS.indexOf("lease_price_thb")], "");
  assert.equal(model.aoa[1][urlCol], FACEBOOK_LINK_LABEL);
  assert.deepEqual(model.links, [{
    r: 1,
    c: urlCol,
    target: rec.source_url,
    tooltip: rec.source_url,
  }]);
  assert.equal(model.cols.length, EXPORT_COLUMNS.length);
  assert.ok(model.cols.every((colDef) => colDef.wch >= 8 && colDef.wch <= 48));
  assert.ok(model.cols[titleCol].wch > model.cols[scoreCol].wch);
  assert.ok(model.cols[urlCol].wch >= 24);
});
