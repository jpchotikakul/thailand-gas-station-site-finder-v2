/**
 * Build docs/data/facebook-listings.json from a manual, read-only capture of
 * public Facebook group posts. This script never contacts Facebook. It only
 * reads local capture files and, for an approximate pin, asks Nominatim for a
 * district or subdistrict centroid (1 request per second, identified UA,
 * cached).
 *
 *   node scripts/build-facebook-listings.mjs capture-1.json [capture-2.json ...]
 *     [--out docs/data/facebook-listings.json] [--geocode-cache path.json] [--no-geocode]
 *
 * The capture files themselves are not committed: they hold the raw post text.
 * Only the redacted, normalised snapshot is.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  FACEBOOK_SOURCE,
  FACEBOOK_SOURCE_ID,
  canonicalFacebookPermalink,
  containsPersonalData,
  facebookPostId,
  groupReposts,
  parseFacebookDealType,
  parseFacebookLandSize,
  priceHistory,
  redactPersonalData,
} from "../lib/facebook-listings.js";
import { coordinatePlotIssue } from "../lib/source-collectors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const USER_AGENT = "ThailandGasStationSiteFinder/1.0 (+https://github.com/jpchotikakul/thailand-gas-station-site-finder-v2)";

const PRIMARY_GROUP_ID = "7178095908889941";

const GROUPS = {
  "7178095908889941": {
    id: "7178095908889941",
    name: "ขาย-ซื้อ : ปั๊มน้ำมัน ทั่วไทย",
    url: "https://www.facebook.com/groups/7178095908889941/",
  },
  "211553329541456": {
    id: "211553329541456",
    name: "ผู้ประกอบการ ปั๊มน้ำมันไทย",
    url: "https://www.facebook.com/groups/211553329541456/",
  },
};

function groupFromPermalink(permalink) {
  const m = String(permalink || "").match(/facebook\.com\/groups\/(\d+)\//);
  const known = m && GROUPS[m[1]];
  if (known) return known;
  if (!m) return GROUPS[PRIMARY_GROUP_ID];
  return { id: m[1], name: null, url: `https://www.facebook.com/groups/${m[1]}/` };
}

const PROVINCES = {
  "สุราษฎร์ธานี": "Surat Thani",
  "กาญจนบุรี": "Kanchanaburi",
  "ชุมพร": "Chumphon",
  "บุรีรัมย์": "Buri Ram",
  "กาฬสินธุ์": "Kalasin",
  "สมุทรสาคร": "Samut Sakhon",
  "กรุงเทพมหานคร": "Bangkok",
  "เชียงราย": "Chiang Rai",
  "ปราจีนบุรี": "Prachin Buri",
  "อุดรธานี": "Udon Thani",
  "นครปฐม": "Nakhon Pathom",
  "ขอนแก่น": "Khon Kaen",
  "นครสวรรค์": "Nakhon Sawan",
  "ร้อยเอ็ด": "Roi Et",
  "ตราด": "Trat",
  "นครราชสีมา": "Nakhon Ratchasima",
  "นครศรีธรรมราช": "Nakhon Si Thammarat",
  "อุตรดิตถ์": "Uttaradit",
  "อุบลราชธานี": "Ubon Ratchathani",
};

/**
 * Corrections read from the posts themselves, keyed by the listing's newest
 * post id. Each one says which post text it comes from.
 */
const POST_FACTS = {
  // Surat Thani 13.5M pump. Repost 29711855695087308 (another account) adds อ.ไชยา;
  // ต.ทุ่ง is a subdistrict of อ.ไชยา.
  "29837642519175291": { title: "Gas station for sale – Thung, Chaiya, Surat Thani", district: "ไชยา", subdistrict: "ทุ่ง" },
  "29828790446727165": { title: "Dam-view land for sale – Si Sawat, Kanchanaburi", district: "ศรีสวัสดิ์" },
  "29826504483622428": { title: "Roadside land for sale (100 m frontage) – near Pathom Phon junction, Chumphon", location_text: "ก่อนถึงแยกปฐมพร ขาล่องใต้" },
  "29824886597117550": { title: "Rice-field land for sale – Phanom Thuan, Kanchanaburi", location_text: "บ้านรางยอม" },
  "29824273480512195": { title: "Gas station business for sale (main road, 7-Eleven, Amazon, KFC) – Kanchanaburi" },
  "29823867173886159": { title: "Beachfront land for sale – Chum Kho, Pathio, Chumphon" },
  "29823636000575943": { title: "PT gas station with land for sale – Hwy 24, Nong Bot, Nang Rong, Buri Ram" },
  "29815724954700381": { title: "Gas station for sale – Mo Thai, Chaiya, Surat Thani" },
  // PTT 36-nozzle station: two posts the same day, minutes apart, with the same
  // brand, nozzle count and "still open"; 29814658278140382 adds "northern region".
  "29814693231470220": { title: "Operating PTT gas station (36 nozzles) for sale – northern Thailand (province not stated)", location_text: "ภาคเหนือ (province not stated)" },
  "29810897591849784": { title: "Land with gas station, car care and restaurant for sale – Hua Na Kham, Yang Talat, Kalasin" },
  // ท่าฉลอม is a subdistrict of Mueang Samut Sakhon (post: "อยู่ท่าฉลอมสมุทรสาคร").
  "29802252912714252": { title: "Licensed oil depot (5 × 2M L tanks) for sale – Tha Chalom, Samut Sakhon", subdistrict: "ท่าฉลอม" },
  "29787501347522742": { title: "Shell gas station with land for sale – Lat Krabang, Bangkok", district: "ลาดกระบัง" },
  // Newest post says "เชียงรายแม่จันแม่สาย" (the Chiang Rai–Mae Chan–Mae Sai stretch of
  // AH1); repost 29764737083132502 gives ตำบลท่าสุด อำเภอเมืองเชียงราย.
  "29787171460889064": { title: "Land with gas station business for sale – AH1, Tha Sut, Mueang Chiang Rai", district: "เมืองเชียงราย", subdistrict: "ท่าสุด" },
  "29776333028639574": { title: "Gas station structure takeover (เซ้ง) – Bang Kung, Si Maha Phot, Prachin Buri" },
  // Post: "next to Chaiburi Pithaya School, Chaiburi (Chai Buri) district, Surat Thani".
  "29757519597187584": { title: "Caltex gas station with land for sale or rent – Chai Buri, Surat Thani", district: "ชัยบุรี" },
  "29734415026164708": { title: "Vacant land for sale near Udon Thani Airport / Big C Nadi – Udon Thani" },
  "29724379260501618": { title: "Roadside land for sale – Don Faek, Nakhon Chai Si, Nakhon Pathom" },
  "29715699014702976": { title: "Shell gas station (28 nozzles) with 17 rai for sale – Mittraphap Rd, Phon, Khon Kaen" },
  // 5 Nov post states 50,000,000 THB and 109 m. The 19 Nov post (newer, no figure) says 100 m
  // and invites offers; the note on the 5 Nov post calls 109 m the current frontage.
  "29514584118147801": { title: "Shell gas station (28 nozzles) with 17 rai for sale – Mittraphap Rd, Phon, Khon Kaen" },
  "29658177817121763": { title: "Bangchak gas station for sale – Nakhon Sawan" },
  // Province not stated; ถนนประชาอุทิศ with CJ and ตลาดยิ่งรวย points to Bangkok.
  "29646388318300713": { title: "Land leased to a PT gas station (21 years left) for sale – Pracha Uthit Rd (Bangkok, inferred)", province_status: "estimated" },
  "29852165064389703": { title: "Roadside land for sale – Wang Samakkhi, Phon Thong, Roi Et", district: "โพนทอง", subdistrict: "วังสามัคคี" },
  "29847907701482106": { title: "PTT gas station for sale (6 rai) – Nakhon Pathom (district not stated)" },
  "29643325751940303": { title: "Former gas station land for sale or lease – Wang Krachae, Mueang Trat", district: "เมืองตราด", subdistrict: "วังกระแจะ" },
  "29567508769522002": { title: "Land for sale – Korat ring road 290, Nakhon Ratchasima (district not stated)" },
  "29544946405111572": { title: "LPG bottling business with land for sale – Mueang Nakhon Si Thammarat", district: "เมืองนครศรีธรรมราช" },
  // "ใกล้ อ.โนนสูง (9 กม.)" is a distance, not a district, so it must not be geocoded.
  "29524989900440556": { title: "Land with warehouse for sale – Mittraphap Rd km 184, Nakhon Ratchasima", district: null, location_text: "9 km from Non Sung district, Mittraphap km 184" },
  "29514933034779576": { title: "Roadside land for sale – Hwy 24, Non Daeng, Nakhon Ratchasima", district: "โนนแดง", subdistrict: "โนนแดง" },
  "29500142642925282": { title: "PT gas station with land for sale – Uttaradit (district not stated)" },
  "29515312988074914": { title: "Beachfront land for sale – Klai, Tha Sala, Nakhon Si Thammarat", district: "ท่าศาลา", subdistrict: "กลาย" },
  "29496976806575199": { title: "Land near the sea for sale – Sao Phao, Sichon, Nakhon Si Thammarat", district: "สิชล", subdistrict: "เสาเภา" },
  "29486823987590481": { title: "Land with an LPG station for sale or lease – Khlong Sam Wa, Bangkok", district: "คลองสามวา" },
  "29477420731864140": { title: "Orchard land for sale – Khao Kaeo, Lan Saka, Nakhon Si Thammarat", district: "ลานสกา", subdistrict: "เขาแก้ว" },
  "29464843883121825": { title: "Land with a leased PT station for sale – near Ubon Ratchathani University" },
  "29457550760517804": { title: "Beachfront resort with land for sale – Tha Sala, Nakhon Si Thammarat", district: "ท่าศาลา" },
};

// Posts joined by hand (same listing, not marked as a repost in the capture).
const EXTRA_LINKS = [
  ["https://www.facebook.com/groups/7178095908889941/posts/29814693231470220/", "https://www.facebook.com/groups/7178095908889941/posts/29814658278140382/"],
];

const CAPTURE_NOTE_RE = /\s*\((?:text truncated|full text captured|translated text|repost|province not stated|remainder)[^)]*\)\s*/gi;

function parseArgs(argv) {
  const args = { inputs: [], out: path.join(ROOT, "docs", "data", "facebook-listings.json"), cache: null, geocode: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") args.out = path.resolve(argv[++i]);
    else if (a === "--geocode-cache") args.cache = path.resolve(argv[++i]);
    else if (a === "--no-geocode") args.geocode = false;
    else args.inputs.push(path.resolve(a));
  }
  return args;
}

function cleanThai(value) {
  if (!value) return null;
  const s = String(value)
    .replace(/\([^)]*\)/g, "")
    .replace(/^(?:ต\.|ตำบล|อ\.|อำเภอ|จ\.|จังหวัด|แขวง|เขต)\s*/, "")
    .trim();
  return s || null;
}

function provinceTh(value) {
  const s = cleanThai(value);
  if (!s) return null;
  if (/^กรุงเทพ/.test(s)) return "กรุงเทพมหานคร";
  return s;
}

function firstValue(posts, key) {
  for (const p of posts) {
    if (p[key] != null && String(p[key]).trim() !== "") return p[key];
  }
  return null;
}

/** Corrections from any post in the group. Newer posts override older ones. */
function factsFor(posts) {
  let merged = {};
  for (const p of [...posts].reverse()) {
    const facts = POST_FACTS[facebookPostId(p.permalink)];
    if (facts) merged = { ...merged, ...facts };
  }
  return merged;
}

function hasFact(facts, key) {
  return Object.prototype.hasOwnProperty.call(facts, key);
}

/** A district/subdistrict name that Nominatim can centroid. Distances and English asides are not. */
function usableAdmin(value) {
  const s = cleanThai(value);
  if (!s) return null;
  if (/^[A-Za-z]/.test(s)) return null;
  if (/ใกล้|กม\.?|กิโล|\bkm\b|\d/i.test(s)) return null;
  return s;
}

function adminField(facts, key, posts) {
  if (hasFact(facts, key)) return cleanThai(facts[key]);
  return usableAdmin(firstValue(posts, key));
}

function namedPlace(posts) {
  for (const p of posts) {
    const m = String(p.note || "").match(/here named\s+([^;)]+)/i);
    if (m) return m[1].replace(/\s+/g, " ").trim();
  }
  return null;
}

function noteAdditions(posts) {
  const extras = [];
  for (const p of posts) {
    const adds = String(p.note || "").match(/(?:^|;)\s*adds(?:\s+details)?:\s*(.+)$/i);
    if (adds) extras.push(adds[1].trim());
  }
  return extras;
}

/** "frontage 109 m now" in a capture note is the frontage to keep. */
function notedFrontage(posts) {
  for (const p of posts) {
    const m = String(p.note || "").match(/frontage\s+(\d+(?:\.\d+)?)\s*m\s+now/i);
    if (m) return Number(m[1]);
  }
  return null;
}

function parseFrontage(text) {
  const m = String(text || "").match(/(~|up to\s*)?(\d+(?:\.\d+)?)\s*m\b/i);
  if (!m) return null;
  return { value: Number(m[2]), approximate: Boolean(m[1] && m[1].includes("~")), upTo: Boolean(m[1] && /up to/i.test(m[1])) };
}

function describe(posts) {
  // Newest post first; keep up to two distinct texts (a reworded repost often
  // adds the subdistrict or a landmark).
  const texts = [];
  const notes = new Set();
  for (const p of posts) {
    const raw = String(p.full_text || "").trim();
    if (!raw) continue;
    if (/translated text/i.test(raw) || /^[\x00-\x7F\s]+$/.test(raw.slice(0, 80))) notes.add("English reading of the post captured by hand; the original may be in Thai.");
    if (/truncated|full text captured/i.test(raw)) notes.add("Long post: text truncated in the capture.");
    const clean = raw.replace(CAPTURE_NOTE_RE, " ").replace(/\s+/g, " ").trim();
    if (clean && !texts.some((t) => t === clean || t.includes(clean))) texts.push(clean);
    if (texts.length >= 2) break;
  }
  const extras = noteAdditions(posts).map((t) => `Also noted: ${t}`);
  const description = redactPersonalData([...texts.map((t, i) => (i === 0 ? t : `Also posted: ${t}`)), ...extras].filter(Boolean).join("\n\n"));
  return { description, notes: [...notes] };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

let lastGeocodeAt = 0;
async function nominatim(query) {
  const wait = 1100 - (Date.now() - lastGeocodeAt);
  if (wait > 0) await sleep(wait);
  lastGeocodeAt = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=th&addressdetails=1&accept-language=th&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  const data = await res.json();
  const hit = Array.isArray(data) ? data[0] : null;
  if (!hit) return null;
  return { lat: Number(hit.lat), lon: Number(hit.lon), display_name: hit.display_name || null };
}

function geocodeQueries({ subdistrict, district, provinceThName }) {
  const bkk = provinceThName === "กรุงเทพมหานคร";
  const sub = subdistrict ? `${bkk ? "แขวง" : "ตำบล"}${subdistrict}` : null;
  const dist = district ? `${bkk ? "เขต" : "อำเภอ"}${district}` : null;
  const prov = bkk ? provinceThName : `จังหวัด${provinceThName}`;
  const out = [];
  if (sub && dist) out.push([sub, dist, prov].join(" "));
  if (sub && !dist) out.push([sub, prov].join(" "));
  if (dist) out.push([dist, prov].join(" "));
  return out;
}

async function locate(rec, { cache, enabled }) {
  const provinceThName = rec.province_th;
  if (!provinceThName || (!rec.district && !rec.subdistrict) || rec.province_status === "estimated") {
    return {
      lat: null,
      lon: null,
      reason: !provinceThName
        ? "The post names no province, so no approximate pin was added."
        : rec.province_status === "estimated"
          ? "The post names a road but no district or province, so no approximate pin was added."
          : rec.road
            ? "The post names a road but no district or subdistrict, so no approximate pin was added."
            : "The post names only the province. Province-only addresses are not geocoded (same rule as other sources).",
    };
  }
  for (const query of geocodeQueries({ ...rec, provinceThName })) {
    let hit = cache[query];
    if (hit === undefined && enabled) {
      try {
        hit = await nominatim(query);
      } catch (err) {
        console.warn(`Geocode failed for ${query}: ${err.message}`);
        hit = null;
      }
      cache[query] = hit;
    }
    if (!hit) continue;
    if (coordinatePlotIssue(hit.lat, hit.lon)) continue;
    // The centroid must fall in the named province.
    if (hit.display_name && !hit.display_name.includes(provinceThName.replace(/^จังหวัด/, ""))) continue;
    return { lat: Math.round(hit.lat * 1e6) / 1e6, lon: Math.round(hit.lon * 1e6) / 1e6, query, precision: "locality", display_name: hit.display_name };
  }
  return { lat: null, lon: null, reason: "Nominatim found no centroid for the district named in the post." };
}

function dataPoint(status) {
  return status === "verified" ? "Verified" : status === "estimated" ? "Estimated" : "Not available";
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.inputs.length) {
    console.error("Usage: node scripts/build-facebook-listings.mjs capture.json [...] [--out file] [--geocode-cache file] [--no-geocode]");
    process.exit(2);
  }
  const loaded = args.inputs.flatMap((f) => JSON.parse(fs.readFileSync(f, "utf8")));
  const byPermalink = new Map();
  for (const post of loaded) {
    const key = canonicalFacebookPermalink(post.permalink);
    const prev = byPermalink.get(key);
    if (!prev || (post.full_text && !prev.full_text)) byPermalink.set(key, post);
  }
  const posts = [...byPermalink.values()];
  const cache = args.cache && fs.existsSync(args.cache) ? JSON.parse(fs.readFileSync(args.cache, "utf8")) : {};

  const groups = groupReposts(posts, { groupId: PRIMARY_GROUP_ID, extraLinks: EXTRA_LINKS });
  const listings = [];
  const dropped = [];

  for (const { primary, posts: groupPosts } of groups) {
    const pid = facebookPostId(primary.permalink);
    const facts = factsFor(groupPosts);
    const provTh = provinceTh(facts.province_th || firstValue(groupPosts, "province"));
    const deal = parseFacebookDealType(firstValue(groupPosts, "deal_type"), groupPosts.map((p) => p.full_text || "").join(" "));
    const sizeText = firstValue(groupPosts, "land_size");
    const area = parseFacebookLandSize(sizeText);
    const prices = priceHistory(groupPosts);
    const latest = prices.latest;
    const statedFrontage = parseFrontage(firstValue(groupPosts, "frontage"));
    const updatedFrontage = notedFrontage(groupPosts);
    const frontage = updatedFrontage != null
      ? { value: updatedFrontage, approximate: false, upTo: false }
      : statedFrontage;
    const { description, notes } = describe(groupPosts);

    let price = { total: null, total_status: "unavailable", per_rai: null, lease_monthly: null, negotiable: false, raw: null };
    if (latest) {
      price = { total: latest.total, total_status: latest.total != null ? "verified" : "unavailable", per_rai: latest.perRai, lease_monthly: latest.leaseMonthly, negotiable: latest.negotiable, raw: latest.text };
      if (price.total == null && price.per_rai != null && area?.rai > 0) {
        price.total = Math.round(price.per_rai * area.rai);
        price.total_status = "estimated";
        price.total_note = `${price.per_rai.toLocaleString("en-US")} THB/rai stated × ${area.rai} rai stated = estimated total; the seller did not state a total.`;
      }
      if (groupPosts.some((p) => /negotiable|offers|ต่อรอง|เสนอ/i.test(String(p.price || "")))) price.negotiable = true;
    } else {
      const rawPrice = firstValue(groupPosts, "price");
      price.raw = rawPrice;
      price.negotiable = /negotiable|offers|ต่อรอง|เสนอ/i.test(String(rawPrice || ""));
      price.note = rawPrice ? `No figure in the post (“${rawPrice}”).` : "No asking price in the post.";
    }

    const rec = {
      id: `${FACEBOOK_SOURCE_ID}:${pid}`,
      source: FACEBOOK_SOURCE,
      post_url: canonicalFacebookPermalink(primary.permalink),
      post_date: primary.post_date_iso || null,
      first_seen_date: groupPosts[groupPosts.length - 1].post_date_iso || null,
      repost_urls: groupPosts.slice(1).map((p) => canonicalFacebookPermalink(p.permalink)),
      captured_on: firstValue(groupPosts, "captured_on"),
      group: groupFromPermalink(primary.permalink),
      title: redactPersonalData(facts.title || `${firstValue(groupPosts, "property_type") || "Listing"} – ${provTh || "location not stated"}`),
      description,
      capture_notes: notes,
      deal_type: deal.dealType,
      listing_type: deal.listingType,
      property_type: firstValue(groupPosts, "property_type"),
      province_th: provTh,
      province_en: provTh ? PROVINCES[provTh] || null : null,
      province_status: provTh ? facts.province_status || "verified" : "unavailable",
      district: adminField(facts, "district", groupPosts),
      subdistrict: adminField(facts, "subdistrict", groupPosts),
      road: firstValue(groupPosts, "road"),
      location_text: facts.location_text || firstValue(groupPosts, "location") || firstValue(groupPosts, "region") || namedPlace(groupPosts),
      area: area ? { ...area, raw: sizeText } : null,
      frontage_m: frontage ? frontage.value : null,
      frontage_note: frontage
        ? (updatedFrontage != null && statedFrontage && statedFrontage.value !== updatedFrontage
          ? `A repost states ${updatedFrontage} m as the current frontage. The newest post says ${statedFrontage.value} m.`
          : frontage.approximate
            ? "Approximate frontage stated in the post."
            : frontage.upTo
              ? "Post says frontage is up to this width."
              : "Frontage stated in the post.")
        : null,
      price,
      price_history: prices.rows.map((r) => ({ date: r.date, post_url: r.permalink, text: r.text })),
      price_changed: prices.changed,
    };
    rec.location = await locate(rec, { cache, enabled: args.geocode });
    rec.data_points = {
      price: dataPoint(price.total != null ? price.total_status : price.lease_monthly != null ? "verified" : "unavailable"),
      land_size: dataPoint(area ? (area.approximate ? "estimated" : "verified") : "unavailable"),
      location: rec.location.lat != null ? "Estimated" : "Not available",
      frontage: dataPoint(frontage ? (frontage.approximate ? "estimated" : "verified") : "unavailable"),
      province: dataPoint(rec.province_status),
    };

    const blob = JSON.stringify(rec);
    if (containsPersonalData(rec.description) || containsPersonalData(rec.title)) {
      dropped.push({ id: rec.id, reason: "personal data survived redaction" });
      continue;
    }
    if (!blob) continue;
    listings.push(rec);
  }

  listings.sort((a, b) => (a.post_date < b.post_date ? 1 : a.post_date > b.post_date ? -1 : a.id < b.id ? 1 : -1));
  const dates = posts.map((p) => p.post_date_iso).filter(Boolean).sort();
  const flagged = (rec) => {
    const flags = [];
    if (rec.listing_type === "lease") flags.push("lease_only");
    if (rec.area?.rai != null && rec.area.rai < 1) flags.push("under_1_rai");
    if (rec.location.lat == null) flags.push("no_gps");
    if (rec.price.total == null && rec.price.lease_monthly == null) flags.push("no_asking_price");
    return flags;
  };
  const flagCounts = {};
  let flaggedListings = 0;
  for (const rec of listings) {
    const f = flagged(rec);
    if (f.length) flaggedListings += 1;
    for (const id of f) flagCounts[id] = (flagCounts[id] || 0) + 1;
  }

  const snapshot = {
    meta: {
      source: FACEBOOK_SOURCE,
      source_id: FACEBOOK_SOURCE_ID,
      group: GROUPS[PRIMARY_GROUP_ID],
      groups: Object.values(GROUPS),
      kind: "one-off manual snapshot",
      method: "Posts read by hand from public Facebook groups in a signed-in browser, read only (no likes, comments, messages or joins). No automated scraping; GitHub Actions does not contact Facebook.",
      privacy: "No poster names, phone numbers, LINE IDs, emails, profile links or photos are stored. Post text is scanned and redacted for Thai phone numbers, LINE IDs and emails.",
      location_method: "Approximate pins only: Nominatim (OpenStreetMap) centroid of the subdistrict or district named in the post, 1 request per second. Province-only posts get no pin.",
      captured_on: posts.map((p) => p.captured_on).filter(Boolean).sort().pop() || null,
      post_date_range: { from: dates[0] || null, to: dates[dates.length - 1] || null },
      counts: {
        raw_posts: posts.length,
        distinct_listings: listings.length,
        reposts_collapsed: posts.length - listings.length,
        geocoded: listings.filter((r) => r.location.lat != null).length,
        with_price: listings.filter((r) => r.price.total != null || r.price.lease_monthly != null).length,
        with_estimated_total: listings.filter((r) => r.price.total_status === "estimated").length,
        with_land_size: listings.filter((r) => r.area).length,
        flagged: flaggedListings,
        flags: flagCounts,
        dropped: dropped.length,
      },
      dropped,
    },
    listings,
  };

  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, `${JSON.stringify(snapshot, null, 2)}\n`);
  if (args.cache) fs.writeFileSync(args.cache, JSON.stringify(cache, null, 2));
  console.log(JSON.stringify(snapshot.meta.counts, null, 2));
  console.log(`Wrote ${listings.length} listings to ${path.relative(ROOT, args.out)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
