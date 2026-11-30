import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  FACEBOOK_SOURCE,
  buildFacebookListings,
  canonicalFacebookPermalink,
  containsPersonalData,
  facebookPostId,
  facebookRecordToCollectorItem,
  finalizeFacebookListing,
  groupReposts,
  parseFacebookDealType,
  parseFacebookLandSize,
  parseFacebookPrice,
  priceHistory,
  redactPersonalData,
  repostTarget,
  withoutFacebookListings,
} from "../lib/facebook-listings.js";
import {
  THAILAND_COORD_BOUNDS,
  buildProvinceNormalizer,
  coordinatePlotIssue,
  enrichCollectedListing,
  mergeAndDeduplicateListings,
} from "../lib/source-collectors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT_PATH = path.join(__dirname, "..", "docs", "data", "facebook-listings.json");
const G = "7178095908889941";
const url = (id) => `https://www.facebook.com/groups/${G}/posts/${id}/`;

/* ---------- parsing ---------- */

test("parseFacebookLandSize converts rai / ngan / sq wah to rai and sqm", () => {
  const a = parseFacebookLandSize("1 ไร่ 2 งาน 45 ตร.วา");
  assert.equal(a.sqm, 1600 + 800 + 180);
  assert.ok(Math.abs(a.rai - 1.6125) < 0.001);
  assert.equal(a.approximate, false);

  assert.equal(parseFacebookLandSize("4-1-62 ไร่").sqm, 4 * 1600 + 400 + 62 * 4);
  assert.equal(parseFacebookLandSize("8 rai").rai, 8);
  assert.equal(parseFacebookLandSize("719 ตร.วา").sqm, 719 * 4);
  assert.equal(parseFacebookLandSize("4 ไร่ 160 ตร.วา").rai, 4.4);
  assert.equal(parseFacebookLandSize("2 ไร่ 2 งาน").rai, 2.5);

  const approx = parseFacebookLandSize("~7.5 ไร่");
  assert.equal(approx.rai, 7.5);
  assert.equal(approx.approximate, true);
  assert.equal(parseFacebookLandSize("ประมาณ 2 ไร่").approximate, true);

  assert.equal(parseFacebookLandSize(""), null);
  assert.equal(parseFacebookLandSize("negotiable"), null);
});

test("parseFacebookPrice reads totals, per-rai prices, rent and 'M' / ล้าน multipliers", () => {
  assert.deepEqual(parseFacebookPrice("13,500,000 THB"), { total: 13500000, perRai: null, leaseMonthly: null, negotiable: false });
  assert.equal(parseFacebookPrice("68,000,000 THB (negotiable)").negotiable, true);
  assert.equal(parseFacebookPrice("499,900 THB/rai").perRai, 499900);
  assert.equal(parseFacebookPrice("499,900 THB/rai").total, null);
  assert.equal(parseFacebookPrice("3.2M THB/rai").perRai, 3200000);
  assert.equal(parseFacebookPrice("ไร่ละ 1.6 ล้าน").perRai, 1600000);

  const both = parseFacebookPrice("sale 19,000,000 THB; rent 70,000 THB/month");
  assert.equal(both.total, 19000000);
  assert.equal(both.leaseMonthly, 70000);

  // Rental income in a parenthetical is not a monthly lease or the asking price.
  const leased = parseFacebookPrice("55,000,000 THB (rental income 2M+/yr, 21-yr PT lease remaining)");
  assert.equal(leased.total, 55000000);
  assert.equal(leased.leaseMonthly, null);

  const none = parseFacebookPrice("owner invites offers");
  assert.equal(none.total, null);
  assert.equal(none.perRai, null);
  assert.equal(none.negotiable, true);
});

test("parseFacebookDealType maps sale, sale-or-lease, lease and takeover (เซ้ง)", () => {
  assert.deepEqual(parseFacebookDealType("sale"), { dealType: "sale", listingType: "sale" });
  assert.deepEqual(parseFacebookDealType("sale (implied)"), { dealType: "sale", listingType: "sale" });
  assert.deepEqual(parseFacebookDealType("sale or lease"), { dealType: "both", listingType: "both" });
  assert.deepEqual(parseFacebookDealType("lease"), { dealType: "lease", listingType: "lease" });
  assert.deepEqual(parseFacebookDealType("takeover (เซ้ง) of gas station structure"), { dealType: "takeover", listingType: "sale" });
  assert.equal(parseFacebookDealType("", "เซ้งโครงสร้างรวม").dealType, "takeover");
});

test("permalink helpers canonicalise posts and read repost notes", () => {
  assert.equal(facebookPostId(url("123456789")), "123456789");
  assert.equal(canonicalFacebookPermalink(`${url("42")}?__cft__=abc#x`), url("42"));
  assert.equal(repostTarget(`repost of ${url("99")} (Surat Thani pump 13.5M)`, G), url("99"));
  assert.equal(repostTarget("repost of 29810897591849784", G), url("29810897591849784"));
  assert.equal(repostTarget("repost", G), null);
  assert.equal(repostTarget("", G), null);
});

/* ---------- privacy ---------- */

test("redactPersonalData removes Thai phone numbers, LINE IDs, emails and profile links", () => {
  const raw = "ขายปั๊ม 13,500,000 บาท 1 ไร่ 2 งาน โทร 081-234-5678 หรือ 0812345678 / +66 81 234 5678 / 02-123-4567 "
    + "Line: pump_owner99 ไลน์ @shop99 ID line abc.def อีเมล owner@example.com https://www.facebook.com/some.person https://line.me/ti/p/xyz";
  const out = redactPersonalData(raw);
  for (const leaked of ["081-234-5678", "0812345678", "81 234 5678", "02-123-4567", "pump_owner99", "@shop99", "abc.def", "owner@example.com", "some.person", "line.me"]) {
    assert.ok(!out.includes(leaked), `${leaked} should be redacted: ${out}`);
  }
  // Prices, areas and group links survive.
  assert.ok(out.includes("13,500,000 บาท"));
  assert.ok(out.includes("1 ไร่ 2 งาน"));
  assert.equal(redactPersonalData(`ดูที่ ${url("1")}`), `ดูที่ ${url("1")}`);
  assert.equal(redactPersonalData("ยอดขาย 400,000 ลิตร/เดือน ทางหลวงหมายเลข 24"), "ยอดขาย 400,000 ลิตร/เดือน ทางหลวงหมายเลข 24");
  assert.equal(containsPersonalData("call 089 123 4567"), true);
  assert.equal(containsPersonalData("ขาย 17ล้าน"), false);
});

/* ---------- reposts ---------- */

const POSTS = [
  { permalink: url("300"), post_date_iso: "2026-11-29", province: "สุราษฎร์ธานี", land_size: "1 ไร่ 2 งาน 45 ตร.วา", price: "13,500,000 THB", full_text: "ขายปั๊มน้ำมัน ในราคา 13,500,000 บาท เนื้อที่ 1 ไร่ 2 งาน 45 ตรว. พิกัด ต.ทุ่ง" },
  { permalink: url("200"), post_date_iso: "2026-11-25", province: "สุราษฎร์ธานี", land_size: "1 ไร่ 2 งาน 45 ตร.วา", price: "13,500,000 THB", note: "repost", full_text: "ขายปั๊มน้ำมัน ในราคา 13,500,000 บาท เนื้อที่ 1 ไร่ 2 งาน 45 ตรว. พิกัด ต.ทุ่ง (repost)" },
  { permalink: url("100"), post_date_iso: "2026-11-16", note: `repost of ${url("300")} (Surat Thani pump 13.5M)` },
  // Reworded repost: different text, same province / size / price.
  { permalink: url("250"), post_date_iso: "2026-11-23", province: "บุรีรัมย์", land_size: "7.5 ไร่", price: "68,000,000 THB (negotiable)", note: "repost", full_text: "PT with land 7.5 rai sell 68 million baht." },
  { permalink: url("280"), post_date_iso: "2026-11-28", province: "บุรีรัมย์", land_size: "~7.5 ไร่", price: "68,000,000 THB (negotiable)", full_text: "ขายสถานีบริการน้ำมัน PT พร้อมที่ดิน 7.5 ไร่ ทางหลวงหมายเลข 24" },
  // Land listing whose price changed between posts.
  { permalink: url("150"), post_date_iso: "2026-11-20", province: "นครปฐม", land_size: "3 ไร่ 2 งาน 71 ตร.วา", price: "1.7M THB/rai", full_text: "เจ้าของขายเอง ที่ทั้งหมด 3 ไร่ 2 งาน 71 ตารางวา ขายไร่ละ 1.7 ล้าน" },
  { permalink: url("120"), post_date_iso: "2026-11-17", note: `repost of ${url("150")} (Nakhon Pathom land); price now 1.6M THB/rai` },
  // Unrelated listing.
  { permalink: url("110"), post_date_iso: "2026-11-15", province: "นครสวรรค์", price: "17,000,000 THB", full_text: "ขายปั้มบางจาก นครสวรรค์ 17ล้าน." },
];

test("groupReposts collapses linked, bare and reworded reposts and keeps the newest post", () => {
  const groups = groupReposts(POSTS, { groupId: G });
  assert.equal(groups.length, 4);
  const byPrimary = Object.fromEntries(groups.map((g) => [facebookPostId(g.primary.permalink), g.posts.map((p) => facebookPostId(p.permalink))]));
  assert.deepEqual(byPrimary["300"], ["300", "200", "100"]);
  assert.deepEqual(byPrimary["280"], ["280", "250"]);
  assert.deepEqual(byPrimary["150"], ["150", "120"]);
  assert.deepEqual(byPrimary["110"], ["110"]);
});

test("groupReposts honours hand-made links and never merges unrelated posts", () => {
  const a = { permalink: url("501"), post_date_iso: "2026-11-27", full_text: "ปั๊มปตท 36 หัวจ่าย ต้องการขาย" };
  const b = { permalink: url("500"), post_date_iso: "2026-11-27", full_text: "มีใครสนใจปั๊มปตทภาคเหนือไหมครับ 36 หัวจ่าย" };
  assert.equal(groupReposts([a, b], { groupId: G }).length, 2);
  const linked = groupReposts([a, b], { groupId: G, extraLinks: [[url("501"), url("500")]] });
  assert.equal(linked.length, 1);
  assert.equal(facebookPostId(linked[0].primary.permalink), "501"); // same day: higher post id is newer
});

test("priceHistory uses the newest post's price and notes a change", () => {
  const [group] = groupReposts(POSTS, { groupId: G }).filter((g) => facebookPostId(g.primary.permalink) === "150");
  const h = priceHistory(group.posts);
  assert.equal(h.rows.length, 2);
  assert.equal(h.rows[0].perRai, 1600000); // 2026-11-17 repost
  assert.equal(h.latest.perRai, 1700000); // 2026-11-20 post is the newest
  assert.equal(h.changed, true);

  const [same] = groupReposts(POSTS, { groupId: G }).filter((g) => facebookPostId(g.primary.permalink) === "300");
  assert.equal(priceHistory(same.posts).changed, false);
});

/* ---------- enrichment ---------- */

const normalizer = buildProvinceNormalizer([
  { province: "Surat Thani", province_th: "สุราษฎร์ธานี", price_per_rai: { value: 3000000 } },
  { province: "Nakhon Sawan", province_th: "นครสวรรค์", price_per_rai: { value: 2000000 } },
]);
const enrich = (item) => enrichCollectedListing(item, { provinceNormalizer: normalizer, knownStations: [{ lat: 9.45, lon: 99.2, name: "PTT" }], scrapedAt: "2026-11-30T00:00:00Z" });

const RECORD = {
  id: "facebook-group:300",
  post_url: url("300"),
  post_date: "2026-11-29",
  first_seen_date: "2026-11-16",
  repost_urls: [url("200"), url("100")],
  title: "Land for sale – Thung, Chaiya, Surat Thani",
  description: "ขายที่ดิน ไร่ละ 1 ล้าน โทร 089-111-2222",
  deal_type: "sale",
  listing_type: "sale",
  province_th: "สุราษฎร์ธานี",
  province_en: "Surat Thani",
  district: "ไชยา",
  subdistrict: "ทุ่ง",
  area: { sqm: 3200, rai: 2, display: "2 rai (3,200 sqm)", approximate: false },
  price: { total: 2000000, total_status: "estimated", per_rai: 1000000, lease_monthly: null },
  price_history: [{ date: "2026-11-29", post_url: url("300"), text: "1M THB/rai" }],
  location: { lat: 9.444112, lon: 99.177797, query: "อำเภอไชยา จังหวัดสุราษฎร์ธานี", precision: "locality" },
};

test("finalizeFacebookListing labels estimated totals, approximate pins and strips personal data", () => {
  const item = facebookRecordToCollectorItem(RECORD);
  assert.equal(item.source, FACEBOOK_SOURCE);
  assert.equal(item.coordPrecision, "locality");
  assert.deepEqual(item.photos, []);
  assert.ok(!item.description.includes("089-111-2222"));

  const out = finalizeFacebookListing(enrich(item), RECORD);
  assert.equal(out.source, "Facebook group");
  assert.deepEqual(out.sources, ["Facebook group"]);
  assert.equal(out.source_url, url("300"));
  assert.equal(out.post_date, "2026-11-29");
  assert.deepEqual(out.repost_urls, [url("200"), url("100")]);
  assert.deepEqual(out.also_listed_at, []); // reposts are not cross-source duplicates
  assert.deepEqual(out.photos, []);
  assert.equal(out.listed_date, "2026-11-29");
  assert.equal(out.price_thb.value, 2000000);
  assert.equal(out.price_thb.status, "estimated");
  assert.equal(out.price_per_rai.value, 1000000);
  assert.equal(out.price_per_rai.status, "verified");
  assert.equal(out.coordinates.status, "estimated");
  assert.equal(out.coordinates.approximate, true);
  assert.match(out.coordinates.note, /Approximate location/);
  assert.match(out.competitors.note, /approximate district centroid/);
  assert.ok(out.risks[0].includes("Facebook group post"));
  assert.ok(Number.isFinite(out.scores.overall));
  assert.equal(containsPersonalData(JSON.stringify(out)), false);
});

test("a Facebook listing without a district follows the no-GPS rules", () => {
  const rec = {
    ...RECORD,
    id: "facebook-group:110",
    post_url: url("110"),
    district: null,
    subdistrict: null,
    province_th: "นครสวรรค์",
    province_en: "Nakhon Sawan",
    area: null,
    price: { total: 17000000, total_status: "verified", per_rai: null, lease_monthly: null },
    location: { lat: null, lon: null, reason: "The post names only the province." },
  };
  const out = finalizeFacebookListing(enrich(facebookRecordToCollectorItem(rec)), rec);
  assert.equal(out.coordinates.value, null);
  assert.equal(out.coordinates.status, "unavailable");
  assert.equal(out.competitors.status, "unavailable");
  assert.equal(out.scores.factors.traffic.status, "imputed_penalty");
  assert.equal(out.price_thb.status, "verified");
  assert.equal(out.area_rai.status, "unavailable");
});

test("re-merging the snapshot replaces earlier Facebook rows instead of duplicating them", () => {
  const snapshot = { listings: [RECORD] };
  const first = buildFacebookListings(snapshot, enrich);
  const existing = [{ id: "dp-1", source: "DotProperty", source_url: "https://example.com/1", coordinates: { value: { lat: 13.7, lon: 100.5 } } }];
  const run1 = mergeAndDeduplicateListings(withoutFacebookListings(existing), first);
  assert.equal(run1.listings.length, 2);
  const edited = buildFacebookListings({ listings: [{ ...RECORD, title: "Edited title" }] }, enrich);
  const run2 = mergeAndDeduplicateListings(withoutFacebookListings(run1.listings), edited);
  assert.equal(run2.listings.length, 2);
  assert.equal(run2.listings.find((r) => r.source === FACEBOOK_SOURCE).title, "Edited title");
});

test("the Thailand-bounds guard drops a Facebook row with a bad pin", () => {
  const bad = { ...RECORD, id: "facebook-group:bad", post_url: url("999"), location: { lat: 35.6, lon: 139.7, query: "x" } };
  const rows = buildFacebookListings({ listings: [bad] }, enrich);
  const merged = mergeAndDeduplicateListings([], rows);
  assert.equal(merged.listings.length, 0);
  assert.equal(merged.droppedOutsideThailand, 1);
});

/* ---------- committed snapshot ---------- */

test("docs/data/facebook-listings.json is redacted, deduplicated and inside Thailand", () => {
  const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8"));
  const rows = snapshot.listings;
  assert.ok(rows.length > 0);
  assert.equal(snapshot.meta.counts.distinct_listings, rows.length);
  assert.equal(snapshot.meta.counts.raw_posts, rows.length + rows.reduce((n, r) => n + r.repost_urls.length, 0));

  const ids = new Set();
  const urls = new Set();
  for (const r of rows) {
    assert.ok(!ids.has(r.id), `duplicate id ${r.id}`);
    ids.add(r.id);
    for (const u of [r.post_url, ...r.repost_urls]) {
      assert.match(u, /^https:\/\/www\.facebook\.com\/groups\/\d+\/posts\/\d+\/$/);
      assert.ok(!urls.has(u), `post ${u} appears in two listings`);
      urls.add(u);
    }
    assert.ok(!("photos" in r) || r.photos.length === 0);
    for (const key of ["poster", "poster_name", "author", "phone", "line_id", "email", "seller_name"]) {
      assert.ok(!(key in r), `${r.id} must not store ${key}`);
    }
    assert.equal(containsPersonalData(JSON.stringify(r)), false, `${r.id} contains personal data`);
    if (r.location.lat != null) {
      assert.equal(coordinatePlotIssue(r.location.lat, r.location.lon), null);
      assert.ok(r.location.lat >= THAILAND_COORD_BOUNDS.minLat && r.location.lat <= THAILAND_COORD_BOUNDS.maxLat);
      assert.ok(r.district || r.subdistrict, `${r.id} has a pin without a district or subdistrict`);
    }
    if (r.price.total_status === "estimated") {
      assert.ok(r.price.per_rai > 0 && r.area?.rai > 0, `${r.id} estimated total needs a per-rai price and a size`);
      assert.equal(r.price.total, Math.round(r.price.per_rai * r.area.rai));
    }
    assert.match(r.post_date, /^\d{4}-\d{2}-\d{2}$/);
  }

  const enriched = buildFacebookListings(snapshot, enrich);
  assert.equal(enriched.length, rows.length);
  for (const l of enriched) {
    assert.equal(l.source, FACEBOOK_SOURCE);
    assert.ok(l.source_url.startsWith("https://www.facebook.com/groups/"));
  }
});

test("redactPersonalData leaves post ids and long numbers inside links alone", () => {
  const s = `${url("29752280337711510")} ${url("29669897725949772")}`;
  assert.equal(redactPersonalData(s), s);
  assert.equal(redactPersonalData("โทร0891234567"), "โทร[redacted]");
});
