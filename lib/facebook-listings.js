/**
 * Facebook group listings: a manual, read-only snapshot.
 *
 * Nothing here talks to Facebook. Posts were read by hand from a public group
 * and saved as JSON; scripts/build-facebook-listings.mjs turns that capture
 * into docs/data/facebook-listings.json, and scripts/collect-sources.mjs merges
 * the snapshot into listings.json.gz on every run so the nightly job keeps it.
 *
 * Privacy: poster names, phone numbers, LINE IDs, emails, profile links and
 * photos are never stored. Free text is passed through redactPersonalData().
 */
import { formatAreaDisplay, parseAreaFromText } from "./source-collectors.js";

export const FACEBOOK_SOURCE = "Facebook group";
export const FACEBOOK_SOURCE_ID = "facebook-group";

const SQM_PER_RAI = 1600;

/* ---------- privacy ---------- */

const REDACTED = "[redacted]";

// Thai phone numbers: mobile 06/08/09 + 8 digits, landline 02/03x-07x + 7 digits,
// written with or without separators, or with a +66 / 66 prefix.
const PHONE_RES = [
  /(?<![\w/.,-])(?:\+?66[\s.-]?|0)(?:[689]\d)[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/g,
  /(?<![\w/.,-])(?:\+?66[\s.-]?|0)[2-7]\d?[\s.-]?\d{3}[\s.-]?\d{3,4}(?!\d)/g,
];
// "Line: abc", "ไลน์ไอดี @abc", "ID line abc", "LINE ID : abc.123"
const LINE_ID_RE = /(?:\b(?:id\s*)?line(?:\s*id)?|ไลน์(?:\s*ไอดี)?|ไอดีไลน์)\s*[:：=]?\s*@?[A-Za-z0-9._-]{2,}/gi;
const LINE_LINK_RE = /(?:https?:\/\/)?(?:line\.me|lin\.ee)\/\S+/gi;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const FB_PROFILE_RE = /(?:https?:\/\/)?(?:www\.|m\.)?(?:facebook\.com|fb\.com|fb\.me|m\.me)\/(?!groups\/)\S+/gi;
// A bare @handle (LINE official accounts are written "@abc123").
const HANDLE_RE = /(^|[\s(（:])@[A-Za-z0-9._-]{3,}/g;

/** Replace phone numbers, LINE IDs, emails and profile links with "[redacted]". */
export function redactPersonalData(text) {
  let s = String(text ?? "");
  if (!s) return s;
  s = s.replace(EMAIL_RE, REDACTED);
  s = s.replace(LINE_LINK_RE, REDACTED);
  s = s.replace(FB_PROFILE_RE, REDACTED);
  s = s.replace(LINE_ID_RE, REDACTED);
  s = s.replace(HANDLE_RE, (_m, lead) => `${lead}${REDACTED}`);
  for (const re of PHONE_RES) s = s.replace(re, REDACTED);
  return s;
}

/** True when text still contains something that looks like personal contact data. */
export function containsPersonalData(text) {
  const s = String(text ?? "");
  return redactPersonalData(s) !== s;
}

/* ---------- parsing ---------- */

function toNumber(raw, unit) {
  const n = Number(String(raw).replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  if (unit && /^(m|ล้าน)/i.test(unit)) return n * 1e6;
  return n;
}

/**
 * Land size from "1 ไร่ 2 งาน 45 ตร.วา", "4-1-62 ไร่", "8 rai", "719 ตร.วา", "~7.5 ไร่".
 * Returns { sqm, rai, display, approximate } or null.
 * Parenthetical asides are not part of the size ("1 ไร่ 81 ตร.วา (also says 1 งาน…)",
 * "11 ไร่ 2 งาน (+โกดัง ~800 ตร.ม.)"), so they cannot add a second unit or flip the
 * approximate flag. "มากกว่า" / "เศษ" sizes are approximate.
 */
export function parseFacebookLandSize(text) {
  const raw = String(text ?? "").trim();
  if (!raw || /not stated|ไม่ระบุ|ไม่ทราบ/i.test(raw)) return null;
  const s = raw.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  const area = parseAreaFromText(s);
  if (!area || !(area.sqm > 0)) return null;
  const approximate = /~|ประมาณ|approx|\babout\b|มากกว่า|เศษ/i.test(s)
    || /also says|post also|stated as|unclear/i.test(raw);
  return {
    sqm: area.sqm,
    rai: area.rai,
    display: area.display || formatAreaDisplay(area.sqm),
    approximate,
  };
}

const MONEY = String.raw`([\d,]+(?:\.\d+)?)\s*(m\b|ล้าน)?\s*(?:thb|บาท|baht|฿)?`;
const PER_RAI_RE = new RegExp(String.raw`(?:${MONEY}\s*(?:\/|per)\s*(?:rai|ไร่))|(?:ไร่ละ\s*${MONEY})`, "i");
const RENT_RE = new RegExp(String.raw`(?:rent|lease|เช่า)\s*${MONEY}\s*(?:\/|per)\s*(?:month|mo|เดือน)`, "i");
const TOTAL_RE = new RegExp(String.raw`(?:^|sale\s*|ขาย\s*|ราคา\s*)${MONEY}`, "i");

/**
 * Price from the capture's price field, e.g. "13,500,000 THB",
 * "499,900 THB/rai", "3.2M THB/rai", "sale 19,000,000 THB; rent 70,000 THB/month",
 * "negotiable", "owner invites offers".
 * Returns { total, perRai, leaseMonthly, negotiable }.
 */
/**
 * A masked figure ("3x,xxx,xxx") or a hashtag budget hook ("มีงบ 1,800,000",
 * "possibly 1,800,000 (hook text…)") is not an asking price.
 */
export function facebookPriceIsMaskedOrBudget(text) {
  const s = String(text ?? "");
  if (!s.trim()) return false;
  if (/masked|\d\s*x(?:[\d,\s]*x)+/i.test(s)) return true;
  if (/\b(?:possibly|unclear|hook text)\b/i.test(s)) return true;
  if (/มีงบ|งบประมาณ|#งบ|\bbudget\b/i.test(s) && !/(?:ขาย|sale|ราคา)\s*[\d,]+\s*(?:m\b|ล้าน|thb|บาท|baht|฿)/i.test(s)) return true;
  return false;
}

export function parseFacebookPrice(text) {
  const s = String(text ?? "").trim();
  const out = { total: null, perRai: null, leaseMonthly: null, negotiable: /negotiable|ต่อรอง|invites offers|เสนอ/i.test(s) };
  if (!s || facebookPriceIsMaskedOrBudget(s)) return out;

  const rent = s.match(RENT_RE);
  if (rent) {
    const v = toNumber(rent[1], rent[2]);
    if (v != null && v >= 1000) out.leaseMonthly = Math.round(v);
  }
  // Ignore the rent clause and any parenthetical commentary
  // ("(rental income 2M+/yr ...)") when reading the sale price.
  const saleText = s
    .replace(RENT_RE, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/;.*$/, (tail) => (/rent|เช่า/i.test(tail) ? " " : tail));

  const perRai = saleText.match(PER_RAI_RE);
  if (perRai) {
    const v = perRai[1] != null ? toNumber(perRai[1], perRai[2]) : toNumber(perRai[3], perRai[4]);
    if (v != null && v >= 1000) out.perRai = Math.round(v);
    return out;
  }
  const total = saleText.match(TOTAL_RE);
  if (total) {
    const v = toNumber(total[1], total[2]);
    if (v != null && v >= 10000) out.total = Math.round(v);
  }
  return out;
}

/**
 * Deal type from the capture's deal_type field and post text.
 * Returns { dealType: "sale"|"lease"|"both"|"takeover", listingType: "sale"|"lease"|"both" }.
 * A takeover (เซ้ง) transfers a business or structure; it is shown as a sale.
 */
export function parseFacebookDealType(dealType, text = "") {
  const d = `${dealType || ""}`.toLowerCase();
  const t = String(text || "");
  if (/takeover|เซ้ง/.test(d) || /เซ้ง/.test(t)) return { dealType: "takeover", listingType: "sale" };
  if (/sale\s*(?:or|and|\/)\s*(?:lease|rent)|ขาย\s*(?:หรือ|\/)\s*เช่า/.test(d)) return { dealType: "both", listingType: "both" };
  if (/^(?:lease|rent)|ให้เช่า/.test(d)) return { dealType: "lease", listingType: "lease" };
  return { dealType: "sale", listingType: "sale" };
}

/** "posts/29837642519175291" → "29837642519175291" */
export function facebookPostId(permalink) {
  const m = String(permalink || "").match(/\/posts\/(\d+)/) || String(permalink || "").match(/(\d{6,})\/?$/);
  return m ? m[1] : null;
}

export function canonicalFacebookPermalink(permalink) {
  const m = String(permalink || "").match(/facebook\.com\/groups\/(\d+)\/posts\/(\d+)/);
  if (!m) return String(permalink || "").split(/[?#]/)[0];
  return `https://www.facebook.com/groups/${m[1]}/posts/${m[2]}/`;
}

/**
 * The permalink a repost note points at.
 * "repost of https://…/posts/123/", "updated re-post of 123",
 * "earlier post of same listing as https://…", including another group's URL.
 */
export function repostTarget(note, groupId) {
  const s = String(note || "");
  if (!/re-?posts?|same listing|earlier post of/i.test(s)) return null;
  const url = s.match(/https?:\/\/\S*facebook\.com\/groups\/\d+\/posts\/\d+\/?/);
  if (url) return canonicalFacebookPermalink(url[0]);
  const id = s.match(/re-?post(?:\/update)?\s+of\s+(\d{6,})/i);
  if (id && groupId) return `https://www.facebook.com/groups/${groupId}/posts/${id[1]}/`;
  return null;
}

/* ---------- reposts ---------- */

function postSortKey(post) {
  // ISO date, then post id (Facebook ids increase over time).
  return `${post.post_date_iso || ""}|${String(facebookPostId(post.permalink) || "").padStart(20, "0")}`;
}

function textKey(post) {
  return String(post.full_text || "")
    .replace(/\((?:repost|text truncated|full text captured|translated text)[^)]*\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Group raw captured posts into listings.
 *  - "repost of <permalink>" notes join the post they point at;
 *  - a bare "repost" note joins the post with the same province, size and price;
 *  - the same post text joins the earlier copy;
 *  - `extraLinks` ([[permalinkA, permalinkB], ...]) joins posts by hand.
 * Each group's newest post (by date, then post id) is its primary post.
 */
export function groupReposts(posts, { groupId = null, extraLinks = [] } = {}) {
  const items = (posts || []).map((p) => ({ ...p, permalink: canonicalFacebookPermalink(p.permalink) }));
  const parent = new Map(items.map((p) => [p.permalink, p.permalink]));
  const find = (x) => {
    while (parent.get(x) !== x) {
      parent.set(x, parent.get(parent.get(x)));
      x = parent.get(x);
    }
    return x;
  };
  const union = (a, b) => {
    if (!parent.has(a) || !parent.has(b)) return;
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  const byText = new Map();
  for (const p of items) {
    const target = repostTarget(p.note, groupId);
    if (target) union(p.permalink, target);
    const key = textKey(p);
    if (key.length >= 40) {
      if (byText.has(key)) union(p.permalink, byText.get(key));
      else byText.set(key, p.permalink);
    }
  }
  // A bare "repost" note with no link joins the post with the same province,
  // land size and price (the seller re-posted with reworded text).
  const fingerprint = (p) => {
    if (!p.land_size && !p.price) return null;
    const prov = String(p.province || "").replace(/\([^)]*\)/g, "").replace(/\s+/g, "");
    const norm = (v) => String(v || "").replace(/\([^)]*\)/g, "").replace(/[~\s]+/g, "").toLowerCase();
    return `${prov}|${norm(p.land_size)}|${norm(p.price)}`;
  };
  const byFingerprint = new Map();
  for (const p of items) {
    const fp = fingerprint(p);
    if (fp && !/re-?post/i.test(p.note || "") && !byFingerprint.has(fp)) byFingerprint.set(fp, p.permalink);
  }
  for (const p of items) {
    if (!/re-?post/i.test(p.note || "") || repostTarget(p.note, groupId)) continue;
    const fp = fingerprint(p);
    if (fp && byFingerprint.has(fp)) union(p.permalink, byFingerprint.get(fp));
  }
  for (const [a, b] of extraLinks) union(canonicalFacebookPermalink(a), canonicalFacebookPermalink(b));

  const groups = new Map();
  for (const p of items) {
    const root = find(p.permalink);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(p);
  }
  return [...groups.values()].map((group) => {
    const sorted = [...group].sort((a, b) => (postSortKey(a) < postSortKey(b) ? 1 : -1));
    return { primary: sorted[0], posts: sorted };
  });
}

/**
 * Price history across a listing's posts, oldest first, with the newest
 * stated price as `latest`. Reads each post's `price` field, or a
 * "price now 1.6M THB/rai" phrase in a repost note.
 */
export function priceHistory(posts) {
  const rows = [];
  for (const p of posts || []) {
    let text = p.price || null;
    if (!text) {
      const m = String(p.note || "").match(/price\s+(?:now\s+)?(?:stated\s+)?([\d.,]+\s*M?\s*THB(?:\/rai)?)/i);
      if (m) text = m[1];
    }
    if (!text) continue;
    const parsed = parseFacebookPrice(text);
    if (parsed.total == null && parsed.perRai == null && parsed.leaseMonthly == null) continue;
    rows.push({ date: p.post_date_iso || null, permalink: p.permalink, text, ...parsed });
  }
  rows.sort((a, b) => (postSortKey(a) > postSortKey(b) ? 1 : -1));
  const latest = rows.length ? rows[rows.length - 1] : null;
  const distinct = new Set(rows.map((r) => `${r.total}|${r.perRai}|${r.leaseMonthly}`));
  return { rows, latest, changed: distinct.size > 1 };
}

/* ---------- snapshot → collector items ---------- */

/**
 * Turn one snapshot record into the raw item shape enrichCollectedListing() expects.
 */
export function facebookRecordToCollectorItem(rec) {
  const lat = rec.location?.lat;
  const lon = rec.location?.lon;
  const hasPoint = Number.isFinite(lat) && Number.isFinite(lon);
  return {
    id: rec.id,
    source: FACEBOOK_SOURCE,
    source_url: rec.post_url,
    title: rec.title,
    description: redactPersonalData(rec.description || ""),
    photos: [],
    rawProvince: rec.province_en || rec.province_th || null,
    district: rec.district || null,
    subdistrict: rec.subdistrict || null,
    listed_date: rec.post_date || null,
    lat: hasPoint ? lat : null,
    lon: hasPoint ? lon : null,
    coordPrecision: hasPoint ? "locality" : undefined,
    area: rec.area?.sqm > 0
      ? { sqm: rec.area.sqm, rai: Math.round((rec.area.sqm / SQM_PER_RAI) * 1000) / 1000, display: rec.area.display || formatAreaDisplay(rec.area.sqm) }
      : null,
    salePrice: rec.price?.total ?? null,
    leasePrice: rec.price?.lease_monthly ?? null,
    frontage: rec.frontage_m ?? null,
  };
}

/**
 * Apply Facebook-specific labels to a listing returned by enrichCollectedListing().
 */
export function finalizeFacebookListing(listing, rec) {
  const out = { ...listing };
  out.source_id = FACEBOOK_SOURCE_ID;
  out.listing_type = rec.listing_type || out.listing_type;
  out.deal_type = rec.deal_type || null;
  out.property_type = rec.property_type || null;
  out.photos = [];
  out.description = redactPersonalData(out.description || "");
  out.title = redactPersonalData(out.title || "");
  out.post_date = rec.post_date || null;
  out.first_seen_date = rec.first_seen_date || null;
  out.repost_urls = Array.isArray(rec.repost_urls) ? [...rec.repost_urls] : [];
  out.repost_count = out.repost_urls.length;
  out.price_history = Array.isArray(rec.price_history) ? rec.price_history.map((r) => ({ ...r })) : [];
  out.facebook_group = rec.group ? { ...rec.group } : null;
  out.snapshot = { captured_on: rec.captured_on || null, method: "manual read-only capture" };
  if (rec.province_th && !out.province_th) out.province_th = rec.province_th;
  if (rec.road) {
    out.road = {
      ...(out.road || {}),
      name: { value: rec.road, status: "verified", note: "Road named in the Facebook post." },
    };
  }
  if (rec.province_status === "estimated") {
    out.province_note = "Province inferred from the road named in the post, not stated by the seller.";
  }

  const pinned = out.coordinates?.value?.lat != null;
  if (pinned) {
    out.coordinates = {
      ...out.coordinates,
      status: "estimated",
      precision: "locality",
      approximate: true,
      note: `Approximate location. Nominatim centroid for “${rec.location?.query || out.address_text}”, not the parcel. The Facebook post has no map pin.`,
      geocode_query: rec.location?.query || null,
    };
    if (out.competitors && out.competitors.status !== "unavailable") {
      out.competitors = {
        ...out.competitors,
        note: `${out.competitors.note || ""} Counted from the approximate district centroid, not the parcel, so treat as area context only.`.trim(),
      };
    }
  } else {
    out.coordinates = {
      value: null,
      status: "unavailable",
      note: rec.location?.reason || "The Facebook post names no district, so no approximate pin was added.",
    };
  }

  const verifiedNote = "Stated in the Facebook post.";
  if (out.price_thb?.value != null) {
    out.price_thb = rec.price?.total_status === "estimated"
      ? { value: out.price_thb.value, status: "estimated", note: rec.price.total_note || "Per-rai price × land area; not a total stated by the seller." }
      : { value: out.price_thb.value, status: "verified", note: verifiedNote };
  } else {
    out.price_thb = { value: null, status: "unavailable", note: rec.price?.note || "No asking price in the post." };
  }
  if (rec.price?.per_rai != null) {
    out.price_per_rai = { value: rec.price.per_rai, status: "verified", note: "Per-rai price stated in the Facebook post." };
  } else if (out.price_per_rai?.value != null && out.price_thb.status === "estimated") {
    out.price_per_rai = { ...out.price_per_rai, status: "estimated" };
  }
  if (out.lease_price_thb?.value != null) {
    out.lease_price_thb = { value: out.lease_price_thb.value, status: "verified", note: "Monthly rent stated in the Facebook post." };
  }
  if (out.area_sqm?.value != null) {
    out.area_sqm = rec.area?.approximate
      ? { value: out.area_sqm.value, status: "estimated", note: "Seller gave an approximate size (\"about\")." }
      : { value: out.area_sqm.value, status: "verified", note: "Converted from the size stated in the post (rai / ngan / sq wah)." };
    if (rec.area?.approximate && out.area_rai?.value != null) out.area_rai = { ...out.area_rai, status: "estimated" };
  }
  if (out.frontage_m?.value != null) {
    out.frontage_m = { ...out.frontage_m, note: rec.frontage_note || "Frontage stated in the Facebook post." };
  }

  const risks = Array.isArray(out.risks) ? [...out.risks] : [];
  risks.unshift("Facebook group post: unverified seller claims. Confirm title deed, size, price and exact location with the seller before any visit.");
  if (rec.deal_type === "takeover") risks.unshift("Takeover (เซ้ง) of a business or structure, not a land purchase.");
  out.risks = risks;
  return out;
}

/** Collector items + finalize hooks for every record in a snapshot file. */
export function facebookSnapshotRecords(snapshot) {
  return Array.isArray(snapshot?.listings) ? snapshot.listings : [];
}

/**
 * Enrich every snapshot record with the shared scorer, then apply Facebook labels.
 * `enrich` is enrichCollectedListing bound to the run's normalizer and station catalog.
 */
export function buildFacebookListings(snapshot, enrich) {
  return facebookSnapshotRecords(snapshot).map((rec) => finalizeFacebookListing(enrich(facebookRecordToCollectorItem(rec)), rec));
}

/**
 * Drop earlier Facebook rows so the snapshot file is the only copy.
 * (mergeAndDeduplicateListings keeps the existing row on a URL match,
 * so an edited snapshot would otherwise never replace the old one.)
 */
export function withoutFacebookListings(listings) {
  return (listings || []).filter((r) => r?.source !== FACEBOOK_SOURCE);
}
