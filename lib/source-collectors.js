import "../docs/js/score.js";
import "../docs/js/listing-helpers.js";
import { haversineMeters } from "./google-station-matcher.js";

const SiteScore = globalThis.SiteScore;
const ListingHelpers = globalThis.ListingHelpers;

const USER_AGENT = "ThailandGasStationSiteFinder/1.0 (+https://github.com/piyaster11/thailand-gas-station-site-finder)";
const SQM_PER_RAI = 1600;
const SQM_PER_NGAN = 400;
const SQM_PER_SQWA = 4;

export function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

export function stripHtml(html) {
  return decodeHtmlEntities(String(html || "").replace(/<[^>]+>/g, " "));
}

const WAH_UNIT = String.raw`(?:square\s*w(?:ah)?s?|sq\.?\s*w(?:ah)?\.?|sqw\b|ตารางวา|ตร\.?\s*วา|ตร\.?\s*ว\.?(?![าม]))`;
const RAI_UNIT = String.raw`(?:ไร่|\brai\b)`;
const WAH_RE = new RegExp(String.raw`(\d+(?:,\d{3})*(?:\.\d+)?)\s*${WAH_UNIT}`, "i");
const RAI_RE = new RegExp(String.raw`(\d+(?:,\d{3})*(?:\.\d+)?)\s*${RAI_UNIT}`, "i");

function raiMentionIsRange(text, index) {
  const before = String(text || "").slice(Math.max(0, index - 20), index);
  if (!/\d[\d,]*\s*-\s*$/.test(before)) return false;
  // "8-2-14 rai" is a rai-ngan-wah triple, not a two-ended range.
  if (/\d[\d,]*\s*-\s*\d+(?:\.\d+)?\s*-\s*$/.test(before)) return false;
  return true;
}

export function parseAreaFromText(text) {
  const s = String(text || "");
  if (!s) return null;

  // "83-3-2 rai" / "8-2-14.70 ไร่" = rai, ngan, square wah. Not "2 rai".
  const dashMatch = s.match(new RegExp(String.raw`(\d+(?:,\d{3})*)\s*-\s*(\d+)\s*-\s*(\d+(?:\.\d+)?)\s*${RAI_UNIT}`, "i"));
  if (dashMatch) {
    const rai = Number(dashMatch[1].replace(/,/g, ""));
    const ngan = Number(dashMatch[2]);
    const sqwa = Number(dashMatch[3]);
    if (Number.isFinite(rai) && Number.isFinite(ngan) && Number.isFinite(sqwa)) {
      const sqm = rai * SQM_PER_RAI + ngan * SQM_PER_NGAN + sqwa * SQM_PER_SQWA;
      return buildAreaResult(sqm, dashMatch[0]);
    }
  }

  // "X rai Y ngan Z square wah" in any subset. "6 rai and 384 square wah" sums both.
  const raiM = s.match(RAI_RE);
  const nganM = s.match(/(\d+(?:\.\d+)?)\s*(?:งาน|ngan\b)/i);
  const sqwaM = s.match(WAH_RE);
  const raiIsRange = raiM ? raiMentionIsRange(s, raiM.index) : false;
  const useRai = raiM && !raiIsRange;
  if (useRai || nganM || sqwaM) {
    const rai = useRai ? Number(raiM[1].replace(/,/g, "")) : 0;
    const ngan = nganM ? Number(nganM[1]) : 0;
    const sqwa = sqwaM ? Number(sqwaM[1].replace(/,/g, "")) : 0;
    const sqm = rai * SQM_PER_RAI + ngan * SQM_PER_NGAN + sqwa * SQM_PER_SQWA;
    if (sqm > 0 && Number.isFinite(sqm)) {
      const matched = [useRai ? raiM[0] : null, nganM?.[0], sqwaM?.[0]].filter(Boolean).join(" ");
      return buildAreaResult(sqm, matched);
    }
  }

  // Square meters ("1,648 m²", "2,400 sqm", "1,600 ตร.ม.")
  const sqmM = s.match(/(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:m²|m2|sqm|sq\.?\s*m\.?|ตร\.?\s*ม\.?|ตารางเมตร)/i);
  if (sqmM) {
    const sqm = Number(sqmM[1].replace(/,/g, ""));
    if (sqm > 0 && Number.isFinite(sqm)) {
      return buildAreaResult(sqm, sqmM[0]);
    }
  }

  return null;
}

const THAI_MONTHS = {
  มกราคม: 1, กุมภาพันธ์: 2, มีนาคม: 3, เมษายน: 4, พฤษภาคม: 5, มิถุนายน: 6,
  กรกฎาคม: 7, สิงหาคม: 8, กันยายน: 9, ตุลาคม: 10, พฤศจิกายน: 11, ธันวาคม: 12,
};

export function parseListedDateFromText(text) {
  const s = String(text || "");
  if (!s) return null;
  const iso = s.match(/\b(20\d{2}-\d{2}-\d{2})(?:[T\s]\d{2}:\d{2}:\d{2})?/);
  if (iso) return iso[1];
  const thai = s.match(/วันที่โพสต์[\s\S]{0,40}?(\d{1,2})\s+(มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม)\s+(\d{4})/);
  if (!thai) return null;
  let year = Number(thai[3]);
  if (year > 2400) year -= 543;
  const month = THAI_MONTHS[thai[2]];
  const day = Number(thai[1]);
  if (!month || !day || year < 1990 || year > 2100) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isPlaceholderPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n < 1000;
}

function buildAreaResult(sqm, rawSnippet) {
  const roundedSqm = Math.round(sqm * 10) / 10;
  const raiExact = roundedSqm / SQM_PER_RAI;
  const raiRounded = Math.round(raiExact * 1000) / 1000;
  const display = formatAreaDisplay(roundedSqm);
  return {
    sqm: roundedSqm,
    rai: raiRounded,
    display,
    raw: rawSnippet,
  };
}

export function formatAreaDisplay(sqm) {
  if (!Number.isFinite(sqm) || sqm <= 0) return null;
  if (sqm >= SQM_PER_RAI) {
    const totalSqWa = sqm / SQM_PER_SQWA;
    const rai = Math.floor(totalSqWa / 400);
    const remWa = totalSqWa - rai * 400;
    const ngan = Math.floor(remWa / 100);
    const sqwa = Math.round((remWa - ngan * 100) * 10) / 10;
    const parts = [`${rai.toLocaleString("en-US")} rai`];
    if (ngan > 0) parts.push(`${ngan} ngan`);
    if (sqwa > 0) parts.push(`${sqwa} sq wah`);
    return `${parts.join(" ")} (${Math.round(sqm).toLocaleString("en-US")} sqm)`;
  }
  const sqwa = Math.round((sqm / SQM_PER_SQWA) * 10) / 10;
  return `${sqwa} sq wah (${Math.round(sqm).toLocaleString("en-US")} sqm)`;
}

export function parseFrontageFromText(text) {
  const s = String(text || "");
  const m = s.match(/(?:หน้ากว้าง(?:ติดถนน)?|ติดถนนกว้าง|กว้างหน้าแปลง|กว้างติดถนน|(?:road\s+)?frontage)\s*[:~ประมาณ\-]*\s*(\d+(?:\.\d+)?)\s*(?:ม\.|เมตร|m\b|meters?)/i)
    || s.match(/(\d+(?:\.\d+)?)\s*(?:ม\.|เมตร|m\b|meters?)\s*(?:of\s+)?(?:road\s+)?frontage/i);
  if (!m) return null;
  const val = Number(m[1]);
  return Number.isFinite(val) && val > 0 && val <= 2000 ? Math.round(val * 10) / 10 : null;
}

export function parseThaiPrice(text, { defaultLease = false } = {}) {
  const s = String(text || "");
  if (!s) return { sale: null, lease: null };

  let lease = null;
  let sale = null;

  const leaseMatch = s.match(/(?:เช่า|rent|lease)[^0-9]{0,20}([\d,]+(?:\.\d+)?)\s*(ล้าน)?\s*(?:บาท|thb|฿)?(?:\s*\/\s*(?:เดือน|mo|month))?/i)
    || s.match(/([\d,]+(?:\.\d+)?)\s*(ล้าน)?\s*(?:บาท|thb|฿)\s*\/\s*(?:เดือน|mo|month)/i);
  if (leaseMatch) {
    let v = Number(leaseMatch[1].replace(/,/g, ""));
    if (leaseMatch[2]) v *= 1e6;
    if (Number.isFinite(v) && v >= 1000 && v <= 5e7) lease = Math.round(v);
  }

  const saleMatch = s.match(/(?:ราคาขาย|ขาย|price\s*at|ราคา)[^0-9]{0,20}(?:฿|THB)?\s*([\d,]+(?:\.\d+)?)\s*(ล้าน)?\s*(?:บาท|thb)?/i)
    || s.match(/฿\s*([\d,]+(?:\.\d+)?)\s*(m|ล้าน)?/i);
  if (saleMatch) {
    let v = Number(saleMatch[1].replace(/,/g, ""));
    if (saleMatch[2]) v *= 1e6;
    if (Number.isFinite(v) && v >= 10000) {
      if (defaultLease && !lease && v <= 5e6 && /\/|\bmo\b|เดือน|เช่า/i.test(s)) {
        lease = Math.round(v);
      } else {
        sale = Math.round(v);
      }
    }
  }

  return { sale, lease };
}

export function cleanSlugLocation(val) {
  if (!val) return null;
  return decodeHtmlEntities(String(val).replace(/-/g, " "))
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim() || null;
}

const TRANSIT_SUFFIX_RE = /\s+near\s+(?:BTS|MRT|ARL|SRT|Airport\s+Rail\s+Link|Skytrain)\b.*$/i;

export function stripTransitSuffix(str) {
  if (!str) return null;
  const cleaned = String(str).replace(TRANSIT_SUFFIX_RE, "").trim();
  return cleaned || null;
}

export function buildProvinceNormalizer(listings) {
  const byKey = new Map();
  const canonical = [];
  const medians = new Map();
  const provBuckets = new Map();

  for (const r of listings || []) {
    if (r?.province && !TRANSIT_SUFFIX_RE.test(r.province)) {
      const info = { province: r.province, province_th: r.province_th || null };
      const key = normalizeLocKey(r.province);
      if (!byKey.has(key)) {
        byKey.set(key, info);
        canonical.push({ key, info });
      }
      if (r.province_th) byKey.set(normalizeLocKey(r.province_th), info);
    }
    const ppr = r?.price_per_rai?.value;
    if (r?.province && !TRANSIT_SUFFIX_RE.test(r.province) && Number.isFinite(Number(ppr)) && Number(ppr) > 0) {
      if (!provBuckets.has(r.province)) provBuckets.set(r.province, []);
      provBuckets.get(r.province).push(Number(ppr));
    }
  }

  // Common English spelling variants
  const aliases = {
    chonburi: "chonburi",
    phangnga: "phangnga",
    krungthep: "bangkok",
    krungthepmahanakhon: "bangkok",
    bangkokmetropolis: "bangkok",
    prachuabkhirikhan: "prachuapkhirikhan",
    buriram: "buriram",
    burirum: "buriram",
    sisaket: "sisaket",
    srivichai: "suratthani",
    samutprakarn: "samutprakan",
    samutsakorn: "samutsakhon",
    nakhonratchasima: "nakhonratchasima",
    korat: "nakhonratchasima",
  };
  for (const [aliasKey, targetKey] of Object.entries(aliases)) {
    if (!byKey.has(aliasKey) && byKey.has(targetKey)) {
      byKey.set(aliasKey, byKey.get(targetKey));
    }
  }

  // Sort canonical descending by key length so prefix matching picks longest province first
  canonical.sort((a, b) => b.key.length - a.key.length);

  for (const [prov, vals] of provBuckets.entries()) {
    vals.sort((a, b) => a - b);
    const mid = Math.floor(vals.length / 2);
    medians.set(prov, vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2);
  }

  const allVals = Array.from(provBuckets.values()).flat().sort((a, b) => a - b);
  const nationalMedian = allVals.length
    ? (allVals.length % 2 ? allVals[Math.floor(allVals.length / 2)] : (allVals[allVals.length / 2 - 1] + allVals[allVals.length / 2]) / 2)
    : 4000000;

  return {
    normalize(raw) {
      if (!raw) return { province: null, province_th: null };
      const stripped = stripTransitSuffix(raw);
      if (!stripped) return { province: null, province_th: null };
      const k = normalizeLocKey(stripped);
      if (byKey.has(k)) return byKey.get(k);
      for (const { key, info } of canonical) {
        if (k.startsWith(key)) return info;
      }
      return { province: cleanSlugLocation(stripped), province_th: null };
    },
    medianPpr(province) {
      return medians.get(province) || nationalMedian;
    },
  };
}

function normalizeLocKey(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/^จังหวัด|^จ\./, "")
    .replace(/[-\s_]+/g, "")
    .trim();
}

export function parseDotPropertyRentItems(html) {
  const blocks = [...String(html || "").matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  const out = [];
  for (const m of blocks) {
    let parsed;
    try {
      parsed = JSON.parse(m[1]);
    } catch {
      continue;
    }
    const root = Array.isArray(parsed) ? parsed[0] : parsed;
    const items = root?.itemListElement;
    if (!Array.isArray(items) || items.length < 3) continue;

    for (const entry of items) {
      const it = entry?.item || entry;
      if (!it || it["@type"] !== "RealEstateListing" || !it.url) continue;
      const lat = Number(it?.about?.geo?.latitude);
      const lon = Number(it?.about?.geo?.longitude);
      const unitCode = it?.offers?.priceSpecification?.unitCode;
      const offerPrice = Number(it?.offers?.priceSpecification?.price ?? it?.offers?.price);
      const isMonthly = unitCode === "MON" || /land-for-rent/i.test(it.url);

      let salePrice = null;
      let leasePrice = null;
      if (Number.isFinite(offerPrice) && offerPrice > 0) {
        if (isMonthly) leasePrice = Math.round(offerPrice);
        else salePrice = Math.round(offerPrice);
      }

      const area = parseAreaFromText(`${it.name || ""}\n${it.description || ""}`);
      const frontage = parseFrontageFromText(`${it.name || ""}\n${it.description || ""}`);
      const addr = it?.about?.address || {};
      const slug = it.url.split("/ads/")[1] || it.url.split("/").pop();
      const sellerName = it?.seller?.name || it?.broker?.name || it?.offers?.seller?.name || null;

      out.push({
        id: `dotproperty:${slug}`,
        source: "DotProperty",
        source_url: it.url,
        title: decodeHtmlEntities(it.name),
        description: decodeHtmlEntities(it.description),
        photos: it.image ? [it.image] : [],
        rawProvince: addr.addressRegion || null,
        district: cleanSlugLocation(addr.addressLocality),
        subdistrict: cleanSlugLocation(addr.streetAddress),
        listed_date: it.datePosted || null,
        sellerName: sellerName ? decodeHtmlEntities(sellerName) : null,
        lat: Number.isFinite(lat) ? lat : null,
        lon: Number.isFinite(lon) ? lon : null,
        coordPrecision: "listing",
        salePrice,
        leasePrice,
        area,
        frontage,
      });
    }
  }
  return out;
}

export function parseThailandPropertyListHtml(html) {
  const s = String(html || "");
  const urls = [];
  const seen = new Set();
  for (const m of s.matchAll(/href="(https:\/\/www\.thailand-property\.com\/ads\/[^"]+)"/gi)) {
    const u = m[1];
    if (!seen.has(u)) {
      seen.add(u);
      urls.push(u);
    }
  }
  return urls;
}

export function parseThailandPropertyDetailHtml(html, url) {
  const s = String(html || "");
  const ldBlocks = [...s.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  let product = null;
  for (const m of ldBlocks) {
    try {
      const j = JSON.parse(m[1]);
      if (j && j["@type"] === "Product") {
        product = j;
        break;
      }
    } catch {}
  }

  const title = decodeHtmlEntities(
    product?.name || s.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, "") || ""
  );
  if (!title) return null;

  const coordM =
    s.match(/latitude["':=\s]+(\d{1,2}\.\d{3,})[\s\S]{0,120}?longitude["':=\s]+(\d{2,3}\.\d{3,})/i) ||
    s.match(/LatLng\(\s*(\d{1,2}\.\d{3,})\s*,\s*(\d{2,3}\.\d{3,})\s*\)/i);
  const lat = coordM ? Number(coordM[1]) : null;
  const lon = coordM ? Number(coordM[2]) : null;

  const offerPrice = Number(product?.offers?.price);
  const isRent = /\/land-for-rent/i.test(url) || /\/month|\bper month\b/i.test(s.slice(0, 60000));
  let salePrice = null;
  let leasePrice = null;
  if (Number.isFinite(offerPrice) && offerPrice > 0) {
    if (isRent) leasePrice = Math.round(offerPrice);
    else salePrice = Math.round(offerPrice);
  }

  const areaLine = s.match(/Land area:\s*([\s\S]{0,160}?)(?:<\/li>|<\/div>)/i)?.[1];
  const desc = decodeHtmlEntities(product?.description || "");
  const area = parseAreaFromText(`${stripHtml(areaLine)}\n${title}\n${desc}`);
  const frontage = parseFrontageFromText(`${title}\n${desc}\n${stripHtml(s.slice(0, 80000))}`);
  const agentMatch = s.match(/class="[^"]*agent-name[^"]*"[^>]*>([^<]{2,80})</i)
    || s.match(/Listed by\s*[:\-]?\s*([A-Za-z][^<|]{2,80})</i);
  const sellerName = agentMatch ? decodeHtmlEntities(agentMatch[1]) : null;
  const listedDate = product?.datePosted || product?.datePublished || parseListedDateFromText(s);

  // Location hints like "in Mai Khao, Thalang" or "... Phuket" or "... Bangkok near BTS Phrom Phong"
  const cleanTitleForLoc = stripTransitSuffix(title) || title;
  const locM = desc.match(/\bin\s+([^,]+),\s*([^,\n]+?)(?:\s+with\s+price|$)/i);
  const titleProvM = cleanTitleForLoc.match(/,\s*([A-Za-z\s-]+)$/);
  const subdistrict = locM ? stripTransitSuffix(locM[1].trim()) : null;
  const district = locM ? stripTransitSuffix(locM[2].trim()) : null;
  const rawProvince = titleProvM ? stripTransitSuffix(titleProvM[1].trim()) : null;

  const images = [];
  if (product?.image) images.push(product.image);
  const slug = url.split("/ads/")[1] || url.split("/").pop();

  return {
    id: `thailand-property:${slug}`,
    source: "Thailand-Property",
    source_url: url,
    title,
    description: desc,
    photos: images,
    rawProvince,
    district,
    subdistrict,
    listed_date: listedDate || null,
    sellerName,
    lat: Number.isFinite(lat) ? lat : null,
    lon: Number.isFinite(lon) ? lon : null,
    coordPrecision: "listing",
    salePrice,
    leasePrice,
    area,
    frontage,
  };
}

export function parseThaihometownListHtml(html) {
  const s = String(html || "");
  const seen = new Set();
  const urls = [];
  for (const m of s.matchAll(/href="(https?:\/\/www\.thaihometown\.com\/land\/[^"]*?-(\d+))"/gi)) {
    const id = m[2];
    const canonical = `https://www.thaihometown.com/land/${id}`;
    if (!seen.has(canonical)) {
      seen.add(canonical);
      urls.push({ id, url: canonical });
    }
  }
  for (const m of s.matchAll(/href="(https?:\/\/www\.thaihometown\.com\/land\/(\d+))"/gi)) {
    const id = m[2];
    const canonical = `https://www.thaihometown.com/land/${id}`;
    if (!seen.has(canonical)) {
      seen.add(canonical);
      urls.push({ id, url: canonical });
    }
  }
  return urls;
}

export function parseThaihometownDetailHtml(html, url) {
  const s = String(html || "");
  const title = decodeHtmlEntities(s.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "");
  const desc = decodeHtmlEntities(
    s.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1] || ""
  );
  if (!title && !desc) return null;

  const mapM = s.match(/https?:\/\/maps\.google\.com\/\?q=(\d{1,2}\.\d{3,}),(\d{2,3}\.\d{3,})/i);
  const lat = mapM ? Number(mapM[1]) : null;
  const lon = mapM ? Number(mapM[2]) : null;

  const locM = desc.match(/ต\.([^\s]+)\s+อ\.([^\s]+)\s+จ\.([^\s]+)/);
  const subdistrict = locM ? locM[1].trim() : null;
  const district = locM ? locM[2].trim() : null;
  const rawProvince = locM ? locM[3].trim() : null;

  const priceBlock = s.match(/ราคา\s*[:\-]?\s*([\d,]+(?:\.\d+)?)\s*(ล้าน)?\s*บาท(\s*\/\s*เดือน)?/i);
  let salePrice = null;
  let leasePrice = null;
  if (priceBlock) {
    let val = Number(priceBlock[1].replace(/,/g, ""));
    if (priceBlock[2]) val *= 1e6;
    if (Number.isFinite(val) && val > 0) {
      if (priceBlock[3] || (/ให้เช่า|ปล่อยเช่า/.test(title) && !/ขาย/.test(title))) {
        leasePrice = Math.round(val);
      } else {
        salePrice = Math.round(val);
      }
    }
  }

  const visible = stripHtml(s.slice(0, 80000));
  const area = parseAreaFromText(`${title}\n${desc}\n${visible}`);
  const frontage = parseFrontageFromText(`${title}\n${desc}\n${visible}`);
  const listedDate = parseListedDateFromText(visible);
  const sellerMatch = visible.match(/(?:ผู้ลงประกาศ|ชื่อผู้ขาย|นายหน้าผู้ลง)\s*[:：]\s*([^\n:]{2,60})/);
  const sellerName = sellerMatch && !/โทร|email|กรอก/i.test(sellerMatch[1]) ? sellerMatch[1].trim() : null;
  const photos = [];
  for (const pm of s.matchAll(/https:\/\/www\.thaihometown\.com\/photo\/[^"'>\s]+\.(?:jpg|jpeg|png|webp)/gi)) {
    if (!photos.includes(pm[0])) photos.push(pm[0]);
    if (photos.length >= 4) break;
  }

  const idMatch = url.match(/\/land\/(\d+)/);
  const idNum = idMatch ? idMatch[1] : url.split("/").pop();

  return {
    id: `thaihometown:${idNum}`,
    source: "Thaihometown",
    source_url: url,
    title: title || desc.slice(0, 120),
    description: desc,
    photos,
    rawProvince,
    district,
    subdistrict,
    listed_date: listedDate || null,
    sellerName,
    lat: Number.isFinite(lat) ? lat : null,
    lon: Number.isFinite(lon) ? lon : null,
    coordPrecision: "listing",
    salePrice,
    leasePrice,
    area,
    frontage,
  };
}

export function buildCompetitorBuckets(lat, lon, knownStations) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return {
      status: "unavailable",
      note: "Competitor counts unavailable without coordinates.",
      km1: { count: null, stations: [] },
      km3: { count: null, stations: [] },
      km5: { count: null, stations: [] },
      km10: { count: null, stations: [] },
    };
  }

  const nearby = [];
  for (const st of knownStations || []) {
    if (!Number.isFinite(st?.lat) || !Number.isFinite(st?.lon)) continue;
    // Quick bounding box prefilter (~0.1 deg ~= 11 km)
    if (Math.abs(st.lat - lat) > 0.11 || Math.abs(st.lon - lon) > 0.11) continue;
    const distKm = Math.round((haversineMeters(lat, lon, st.lat, st.lon) / 1000) * 100) / 100;
    if (distKm <= 10) {
      nearby.push({
        name: st.name || "fuel",
        brand: st.brand || null,
        distance_km: distKm,
        lat: st.lat,
        lon: st.lon,
        ...(st.google_verified ? { google_verified: true, google_maps_uri: st.google_maps_uri || null } : {}),
      });
    }
  }
  nearby.sort((a, b) => a.distance_km - b.distance_km);

  const km1 = nearby.filter((x) => x.distance_km <= 1);
  const km3 = nearby.filter((x) => x.distance_km <= 3);
  const km5 = nearby.filter((x) => x.distance_km <= 5);

  return {
    status: "estimated",
    note: "Fuel stations within 1–10 km matched against the known OSM + Google Maps station catalog.",
    km1: { count: km1.length, stations: km1.slice(0, 20) },
    km3: { count: km3.length, stations: km3.slice(0, 25) },
    km5: { count: km5.length, stations: km5.slice(0, 30) },
    km10: { count: nearby.length, stations: nearby.slice(0, 40) },
  };
}

export function scoreLandSize(rai) {
  if (!Number.isFinite(rai) || rai <= 0) return { score: 50, status: "imputed_neutral", note: "Land area was not stated; scored neutral (50)." };
  if (rai >= 1.5 && rai <= 5) return { score: 92, status: "computed", note: `${rai.toFixed(2)} rai — ideal standard gas station footprint.` };
  if (rai > 5 && rai <= 12) return { score: 86, status: "computed", note: `${rai.toFixed(2)} rai — suited to a larger service plaza / truck stop.` };
  if (rai >= 0.75 && rai < 1.5) return { score: 74, status: "computed", note: `${rai.toFixed(2)} rai — compact urban station size.` };
  if (rai > 12 && rai <= 30) return { score: 70, status: "computed", note: `${rai.toFixed(2)} rai — large parcel; parcel subdivision may be needed.` };
  return { score: 45, status: "computed", note: `${rai.toFixed(2)} rai — outside typical 0.75–12 rai station range.` };
}

export function scoreCompetition(comp) {
  const c1 = comp?.km1?.count;
  const c3 = comp?.km3?.count;
  if (c1 == null || c3 == null) return { score: 35, status: "imputed_penalty", note: "Location missing; competition imputed at penalty (35)." };
  let score = 92;
  if (c1 >= 3) score -= 35;
  else if (c1 === 2) score -= 24;
  else if (c1 === 1) score -= 12;
  if (c3 >= 8) score -= 25;
  else if (c3 >= 4) score -= 12;
  else if (c3 >= 2) score -= 5;
  score = Math.max(20, Math.min(95, score));
  return {
    score,
    status: "computed",
    note: `${c1} station(s) within 1 km and ${c3} within 3 km from known OSM/Google station catalog.`,
  };
}

export function enrichCollectedListing(raw, { provinceNormalizer, knownStations, scrapedAt = new Date().toISOString() }) {
  const normProv = provinceNormalizer.normalize(raw.rawProvince);
  const province = normProv.province;
  const provinceTh = normProv.province_th;
  const hasCoords = Number.isFinite(raw.lat) && Number.isFinite(raw.lon);
  const competitors = buildCompetitorBuckets(raw.lat, raw.lon, knownStations);

  const areaSqm = raw.area?.sqm ?? null;
  const areaRai = raw.area?.rai ?? null;
  const salePrice = raw.salePrice ?? null;
  const leasePrice = raw.leasePrice ?? null;
  const pricePerRai = salePrice != null && areaRai != null && areaRai > 0 ? Math.round(salePrice / areaRai) : null;
  const leasePerRai = leasePrice != null && areaRai != null && areaRai > 0 ? Math.round(leasePrice / areaRai) : null;

  const listingType = ListingHelpers.listingTypeOf({
    title: raw.title,
    description: raw.description,
    source_url: raw.source_url,
    price_thb: salePrice != null ? { value: salePrice } : null,
    lease_price_thb: leasePrice != null ? { value: leasePrice } : null,
  });

  const landFactor = scoreLandSize(areaRai);
  const compFactor = scoreCompetition(competitors);

  let priceFactor = { score: 50, status: "imputed_neutral", note: "Price per rai unavailable; scored neutral (50)." };
  if (pricePerRai != null && province) {
    const med = provinceNormalizer.medianPpr(province);
    const ratio = pricePerRai / med;
    const score = Math.max(20, Math.min(95, Math.round((100 - ratio * 40) * 10) / 10));
    priceFactor = {
      score,
      status: "computed",
      note: `Asking ${pricePerRai.toLocaleString("en-US")} THB/rai vs ${province} median ${Math.round(med).toLocaleString("en-US")} THB/rai (ratio ${ratio.toFixed(2)}).`,
    };
  }

  const trafficFactor = hasCoords
    ? { score: 50, status: "imputed_neutral", note: "Road-level OSM traffic enrichment pending; neutral default (50)." }
    : { score: 35, status: "imputed_penalty", note: "Coordinates missing; traffic scored at penalty default (35)." };
  const roadFactor = raw.frontage != null
    ? { score: Math.min(85, 55 + Math.round(raw.frontage / 3)), status: "computed", note: `Stated road frontage ${raw.frontage} m.` }
    : hasCoords
      ? { score: 50, status: "imputed_neutral", note: "OSM road details not yet matched; neutral default (50)." }
      : { score: 35, status: "imputed_penalty", note: "Coordinates missing; road access scored at penalty default (35)." };
  const demandFactor = hasCoords
    ? { score: 50, status: "imputed_neutral", note: "Surrounding OSM demand POIs not yet fetched; neutral default (50)." }
    : { score: 35, status: "imputed_penalty", note: "Coordinates missing; demand generators scored at penalty default (35)." };

  const dummyRec = {
    scores: {
      factors: {
        traffic: trafficFactor,
        road_access: roadFactor,
        land_size: landFactor,
        competition: compFactor,
        demand: demandFactor,
        price_value: priceFactor,
      },
    },
  };
  const scored = SiteScore.reweight(dummyRec, SiteScore.DEFAULT_WEIGHTS);

  const advantages = [];
  const risks = [];
  if (listingType === "lease" || listingType === "both") {
    advantages.push("Available for long-term lease — lower upfront land capex.");
  }
  if (competitors.km1.count === 0) {
    advantages.push("No competing fuel station within 1 km in known OSM/Google station catalog.");
  } else if (competitors.km1.count >= 2) {
    risks.push(`${competitors.km1.count} existing fuel stations within 1 km indicate dense local competition.`);
  }
  if (areaRai != null && areaRai >= 1.5 && areaRai <= 10) {
    advantages.push(`Plot size (${areaRai.toFixed(2)} rai) fits a standard station or service plaza.`);
  }
  risks.push("Road geometry, traffic count, and zoning were not pre-enriched from OSM; verify on satellite view and DPT city-plan.");

  return {
    id: raw.id,
    source: raw.source,
    sources: [raw.source],
    source_url: raw.source_url,
    also_listed_at: [],
    listing_type: listingType,
    title: raw.title,
    description: raw.description || "",
    photos: Array.isArray(raw.photos) ? raw.photos : [],
    province: province || null,
    province_th: provinceTh || null,
    district: raw.district || null,
    subdistrict: raw.subdistrict || null,
    address_text: [raw.subdistrict, raw.district, province, "Thailand"].filter(Boolean).join(", "),
    listed_date: raw.listed_date || null,
    seller_name: raw.sellerName
      ? { value: raw.sellerName, status: "verified", note: `Seller or agent name published on ${raw.source}.` }
      : { value: null, status: "unavailable", note: "Seller or agent name was not published with this listing." },
    road_name_listing: raw.roadName
      ? { value: raw.roadName, status: "verified", note: "Fronting road named on the listing. This is not a measured frontage width." }
      : { value: null, status: "unavailable", note: "The listing did not name the fronting road." },
    scraped_at: scrapedAt,
    coordinates: hasCoords
      ? {
          value: { lat: raw.lat, lon: raw.lon },
          status: raw.coordPrecision === "locality" ? "estimated" : "listing_pin",
          note: raw.coordPrecision === "locality"
            ? "Approximate location, geocoded from the district or locality rather than a parcel pin."
            : "Listing pin (seller-placed, approximate). Published with the listing, not a surveyed parcel location.",
          precision: raw.coordPrecision || "listing",
        }
      : { value: null, status: "unavailable", note: "No coordinates published with this listing." },
    price_thb: salePrice != null ? { value: salePrice, status: "verified", note: `Asking price published on ${raw.source}.` } : { value: null, status: "unavailable" },
    lease_price_thb: leasePrice != null ? { value: leasePrice, status: "verified", note: `Monthly lease published on ${raw.source}.` } : { value: null, status: "unavailable" },
    area_sqm: areaSqm != null ? { value: areaSqm, status: "verified", note: "Parsed from listing details." } : { value: null, status: "unavailable" },
    area_rai: areaRai != null ? { value: areaRai, status: "calculated", note: "Converted from listing area (1 rai = 1,600 sqm)." } : { value: null, status: "unavailable" },
    area_display: raw.area?.display || null,
    price_per_rai: pricePerRai != null ? { value: pricePerRai, status: "calculated", note: "Asking price divided by land area in rai." } : { value: null, status: "unavailable" },
    lease_price_per_rai: leasePerRai != null ? { value: leasePerRai, status: "calculated", note: "Monthly lease divided by land area in rai." } : { value: null, status: "unavailable" },
    frontage_m: raw.frontage != null ? { value: raw.frontage, status: "verified", note: "Parsed from listing text." } : { value: null, status: "unavailable" },
    road: {
      name: { value: null, status: "unavailable" },
      highway: { value: null, status: "unavailable" },
      lanes: { value: null, status: "unavailable" },
      distance_m: { value: null, status: "unavailable" },
    },
    traffic_potential: { band: null, score: null, status: "unavailable", note: "OSM road proxy not yet computed for this newly added listing." },
    official_traffic_volume: { value: null, status: "unavailable", note: "Official DOH AADT count not matched." },
    competitors,
    zoning: {
      value: null,
      status: "unavailable",
      note: "Check DPT city-plan viewer (onedpt.dpt.go.th), DOL LandsMaps, and Treasury appraisal.",
      viewer_url: "https://onedpt.dpt.go.th/",
    },
    scores: {
      overall: scored.overall,
      band: scored.band,
      completeness: scored.completeness,
      factors: {
        traffic: { label: "Traffic potential", weight: 30, ...trafficFactor },
        road_access: { label: "Road access & visibility", weight: 20, ...roadFactor },
        land_size: { label: "Land size & suitability", weight: 15, ...landFactor },
        competition: { label: "Competition", weight: 15, ...compFactor },
        demand: { label: "Surrounding demand generators", weight: 10, ...demandFactor },
        price_value: { label: "Land price / value", weight: 10, ...priceFactor },
      },
      weights_used: SiteScore.DEFAULT_WEIGHTS,
    },
    advantages,
    risks,
  };
}

const TRACKING_QUERY_PARAMS = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id",
  "fbclid", "gclid", "yclid", "mc_cid", "mc_eid", "ref", "keyref",
]);

export function canonicalListingUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    const kept = [];
    for (const [key, value] of parsed.searchParams.entries()) {
      if (!value || TRACKING_QUERY_PARAMS.has(key.toLowerCase())) continue;
      kept.push(`${key}=${value}`);
    }
    const base = `${parsed.origin}${parsed.pathname}`;
    return kept.length ? `${base}?${kept.join("&")}` : base;
  } catch {
    return raw.split("#")[0];
  }
}

// Inclusive bounding box around Thailand, including the far north of Chiang Rai,
// the deep south of Yala and Narathiwat, Mae Hong Son, and the eastern edge of
// Ubon Ratchathani. Latitude (about 5.6–20.5) and longitude (about 97.3–105.7)
// do not overlap, so a swapped pair cannot land inside the box.
export const THAILAND_COORD_BOUNDS = {
  minLat: 5.6,
  maxLat: 20.5,
  minLon: 97.3,
  maxLon: 105.7,
};

/**
 * Why a published pin would draw off the Thailand map.
 * Returns null when the map skips the pin, or when the pin is inside Thailand.
 *
 * The map draws a marker whenever `lat` is not null or undefined, and Leaflet
 * coerces the numbers with unary plus (`+null === 0`, `+"" === 0`). A latitude
 * with a blank longitude therefore lands on the prime meridian, "" / "" and
 * (0, 0) land at Null Island, and a swapped pair (Thai longitude stored as
 * latitude) is drawn off the map. Those are dropped. A missing latitude is
 * not drawn, so the listing is kept. A swapped pair is not corrected.
 */
export function coordinatePlotIssue(lat, lon) {
  if (lat == null) return null;

  const nLat = lat === "" ? 0 : Number(lat);
  const nLon = lon == null || lon === "" ? 0 : Number(lon);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) return "invalid";
  if (nLat === 0 && nLon === 0) return "null-island";

  const { minLat, maxLat, minLon, maxLon } = THAILAND_COORD_BOUNDS;
  const swapped = nLat >= minLon && nLat <= maxLon && nLon >= minLat && nLon <= maxLat;
  if (swapped) return "swapped";
  if (nLat < -90 || nLat > 90 || nLon < -180 || nLon > 180) return "invalid";
  if (lat === "" || lon == null || lon === "") return "incomplete";
  if (nLat < minLat || nLat > maxLat || nLon < minLon || nLon > maxLon) return "outside-thailand";
  return null;
}

export function listingCoordinatePlotIssue(listing) {
  const value = listing?.coordinates?.value;
  if (value == null || typeof value !== "object") return null;
  return coordinatePlotIssue(value.lat, value.lon);
}

function recordDroppedCoordinate(dropped, listing) {
  const reason = listingCoordinatePlotIssue(listing);
  if (!reason) return false;
  dropped.push({
    id: listing?.id || null,
    source: listing?.source || null,
    reason,
  });
  return true;
}

function tallyDroppedCoordinates(dropped) {
  const reasons = {};
  for (const row of dropped) {
    reasons[row.reason] = (reasons[row.reason] || 0) + 1;
  }
  return reasons;
}

export function mergeAndDeduplicateListings(existingListings, incomingListings) {
  const dropped = [];
  // Filter carried-over rows here, not only fresh parses. A source that fails
  // (DotProperty returning a bot challenge, for example) contributes nothing
  // new, and its previous rows would otherwise be republished with a bad pin.
  const merged = [];
  for (const listing of existingListings || []) {
    if (recordDroppedCoordinate(dropped, listing)) continue;
    merged.push({ ...listing });
  }
  const byUrl = new Map();
  const byGeo = [];

  for (let i = 0; i < merged.length; i++) {
    const r = merged[i];
    if (r.source_url) byUrl.set(canonicalListingUrl(r.source_url), i);
    const c = r.coordinates?.value;
    if (c?.lat != null && c?.lon != null) {
      byGeo.push({ idx: i, lat: Number(c.lat), lon: Number(c.lon), price: r.price_thb?.value ?? r.lease_price_thb?.value ?? null, area: r.area_rai?.value ?? null });
    }
  }

  let added = 0;
  let deduplicated = 0;

  for (const item of incomingListings || []) {
    if (recordDroppedCoordinate(dropped, item)) continue;
    if (!item?.source_url) continue;
    const normUrl = canonicalListingUrl(item.source_url);
    if (byUrl.has(normUrl)) {
      const existing = merged[byUrl.get(normUrl)];
      if (item.listing_type && item.listing_type !== "sale" && !existing.listing_type) {
        existing.listing_type = item.listing_type;
      }
      if (!existing.lease_price_thb?.value && item.lease_price_thb?.value) {
        existing.lease_price_thb = item.lease_price_thb;
      }
      if (!existing.lease_price_per_rai?.value && item.lease_price_per_rai?.value) {
        existing.lease_price_per_rai = item.lease_price_per_rai;
      }
      if (!existing.seller_name?.value && item.seller_name?.value) existing.seller_name = item.seller_name;
      if (!existing.frontage_m?.value && item.frontage_m?.value) existing.frontage_m = item.frontage_m;
      if (!existing.listed_date && item.listed_date) existing.listed_date = item.listed_date;
      if (!existing.road_name_listing?.value && item.road_name_listing?.value) existing.road_name_listing = item.road_name_listing;
      continue;
    }

    const ic = item.coordinates?.value;
    const iPrice = item.price_thb?.value ?? item.lease_price_thb?.value ?? null;
    const iArea = item.area_rai?.value ?? null;
    let dupIdx = -1;

    if (ic?.lat != null && ic?.lon != null && iPrice != null && iArea != null) {
      for (const g of byGeo) {
        if (Math.abs(g.lat - ic.lat) > 0.001 || Math.abs(g.lon - ic.lon) > 0.001) continue;
        if (g.price == null || g.area == null) continue;
        const priceDiff = Math.abs(g.price - iPrice) / Math.max(1, g.price);
        const areaDiff = Math.abs(g.area - iArea) / Math.max(0.01, g.area);
        if (priceDiff <= 0.02 && areaDiff <= 0.02 && haversineMeters(g.lat, g.lon, ic.lat, ic.lon) <= 60) {
          dupIdx = g.idx;
          break;
        }
      }
    }

    if (dupIdx >= 0) {
      const target = merged[dupIdx];
      target.also_listed_at = Array.isArray(target.also_listed_at) ? target.also_listed_at : [];
      if (!target.also_listed_at.includes(item.source_url)) {
        target.also_listed_at.push(item.source_url);
      }
      target.sources = Array.isArray(target.sources) ? target.sources : [target.source].filter(Boolean);
      if (item.source && !target.sources.includes(item.source)) {
        target.sources.push(item.source);
      }
      deduplicated += 1;
      continue;
    }

    const newIdx = merged.length;
    merged.push(item);
    byUrl.set(normUrl, newIdx);
    if (ic?.lat != null && ic?.lon != null) {
      byGeo.push({ idx: newIdx, lat: ic.lat, lon: ic.lon, price: iPrice, area: iArea });
    }
    added += 1;
  }

  return {
    listings: merged,
    added,
    deduplicated,
    droppedOutsideThailand: dropped.length,
    droppedCoordinateReasons: tallyDroppedCoordinates(dropped),
  };
}

export function recomputeMeta(existingMeta, listings) {
  const sources = {};
  const listingTypes = { sale: 0, lease: 0, both: 0 };
  const provinces = new Set();
  let withCoords = 0;
  let highPotential = 0;
  let pprSum = 0;
  let pprCount = 0;

  for (const r of listings) {
    const src = r.source || "Unknown";
    sources[src] = (sources[src] || 0) + 1;

    const lt = ListingHelpers.listingTypeOf(r);
    listingTypes[lt] = (listingTypes[lt] || 0) + 1;

    if (r.province) provinces.add(r.province);
    if (r.coordinates?.value?.lat != null && r.coordinates?.value?.lon != null) withCoords += 1;
    if (Number(r.scores?.overall) >= 70) highPotential += 1;
    const ppr = Number(r.price_per_rai?.value);
    if (Number.isFinite(ppr) && ppr > 0) {
      pprSum += ppr;
      pprCount += 1;
    }
  }

  return {
    ...existingMeta,
    generated_at: new Date().toISOString(),
    listings_count: listings.length,
    with_coordinates: withCoords,
    high_potential_count: highPotential,
    average_price_per_rai: pprCount ? Math.round(pprSum / pprCount) : existingMeta?.average_price_per_rai ?? null,
    sources,
    listing_types: listingTypes,
    provinces_covered: Array.from(provinces).sort(),
    province_count: provinces.size,
  };
}

/**
 * A source that fails or returns nothing is a warning. Its previous listings
 * stay in the file, and listings from sources that returned data are still merged.
 * The publish is rejected only when the merged count falls below `minRatio`
 * of the previous file (default: below 50%).
 */
export function collectSourceWarning(source) {
  const name = source?.name || "Unknown source";
  const count = Number(source?.count) || 0;
  if (count > 0 && !source?.error) return null;
  return {
    name,
    count,
    reason: source?.error || "returned no listings",
  };
}

export function evaluateCollectSanity({ previousCount, newCount, sources, minRatio = 0.5 } = {}) {
  const warnings = [];
  const failures = [];
  const previous = Number(previousCount) || 0;
  const next = Number(newCount) || 0;

  for (const source of sources || []) {
    const warning = collectSourceWarning(source);
    if (warning) warnings.push(warning);
  }

  if (previous > 0 && next < previous * minRatio) {
    const percent = Math.round(minRatio * 100);
    failures.push(
      `Listing count dropped from ${previous} to ${next}, below ${percent}% of the previous dataset.`
    );
  }

  return { ok: failures.length === 0, warnings, failures };
}

export function formatCollectWarningAnnotations(warnings) {
  return (warnings || []).map((warning) => {
    const name = String(warning?.name || "Unknown source").replace(/[\r\n]/g, " ");
    const reason = String(warning?.reason || "returned no listings").replace(/[\r\n]/g, " ");
    return `::warning::${name} failed: ${reason}`;
  });
}

function summaryWarnings(report) {
  if (Array.isArray(report?.warnings)) return report.warnings;
  return (report?.sources || []).map(collectSourceWarning).filter(Boolean);
}

function sanitizeSummary(value) {
  return String(value || "").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
}

export function formatCollectSummary(report) {
  const lines = ["## Listings collection", ""];
  lines.push("| Source | Fetched this run | Status |");
  lines.push("| --- | ---: | --- |");
  for (const source of report?.sources || []) {
    const warning = collectSourceWarning(source);
    const status = warning ? `failed: ${sanitizeSummary(warning.reason)}` : "ok";
    lines.push(`| ${source.name} | ${Number(source.count) || 0} | ${status} |`);
  }
  if (!(report?.sources || []).length) {
    lines.push("| (none) | 0 | failed: collector did not report any source |");
  }
  lines.push("");
  lines.push(`- Previous listings: **${formatCount(report?.previousCount)}**`);
  lines.push(`- Listings after merge: **${formatCount(report?.newCount)}**`);
  lines.push(`- Added: ${Number(report?.added) || 0}`);
  lines.push(`- Deduplicated: ${Number(report?.deduplicated) || 0}`);
  const droppedOutsideThailand = Number(report?.droppedOutsideThailand) || 0;
  const reasonParts = Object.entries(report?.droppedCoordinateReasons || {})
    .filter(([, count]) => Number(count) > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([reason, count]) => `${count} ${reason}`);
  const reasonText = reasonParts.length ? ` (${reasonParts.join(", ")})` : "";
  lines.push(`- Dropped for coordinates outside Thailand: ${droppedOutsideThailand}${reasonText}`);

  const datasetSources = report?.datasetSources;
  if (datasetSources && Object.keys(datasetSources).length) {
    lines.push("");
    lines.push("Dataset totals by source:");
    lines.push("");
    lines.push("| Source | Listings |");
    lines.push("| --- | ---: |");
    for (const [name, count] of Object.entries(datasetSources)) {
      lines.push(`| ${name} | ${count} |`);
    }
  }

  const warnings = summaryWarnings(report);
  lines.push("");
  if (warnings.length) {
    lines.push("### Sources that failed");
    lines.push("");
    lines.push("Each failed source kept the listings already stored for it in the previous file. Coordinates outside Thailand are still dropped from those carried-over rows. New listings were merged only from sources that returned data.");
    lines.push("");
    for (const warning of warnings) {
      lines.push(`- **${warning.name}**: ${sanitizeSummary(warning.reason)}`);
    }
    lines.push("");
  }

  if (report?.ok) {
    if (warnings.length) {
      lines.push("Sanity check passed with warnings. The merged count stayed at or above 50% of the previous file, so docs/data/listings.json.gz was updated.");
    } else {
      lines.push("Sanity check passed. Every source returned listings, and the count stayed at or above 50% of the previous file.");
    }
  } else {
    lines.push("### Sanity check failed");
    lines.push("");
    const failures = report?.failures?.length ? report.failures : ["Collector did not complete."];
    for (const failure of failures) lines.push(`- ${failure}`);
    lines.push("");
    lines.push("docs/data/listings.json.gz was not changed.");
  }
  return lines.join("\n");
}

function formatCount(value) {
  return Number.isFinite(Number(value)) ? String(value) : "unknown";
}

async function politeDelay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function describeFetchError(err, url) {
  if (err?.name === "TimeoutError" || err?.name === "AbortError") return `timeout fetching ${url}`;
  const message = err?.message || "request failed";
  return `${message} (${url})`;
}

function fetchFailureMessage(res, html, url) {
  const head = String(html || "").slice(0, 5000);
  if (/just a moment|cf-challenge|cdn-cgi\/challenge-platform/i.test(head)) {
    return `blocked by a bot challenge (HTTP ${res.status}) at ${url}`;
  }
  if (!res.ok) return `HTTP ${res.status} for ${url}`;
  return null;
}

export async function collectDotPropertyRent({ maxPages = 10, delayMs = 600 } = {}) {
  const collected = [];
  let lastError = null;
  for (let page = 1; page <= maxPages; page++) {
    const url = page === 1
      ? "https://www.dotproperty.co.th/en/land-for-rent"
      : `https://www.dotproperty.co.th/en/land-for-rent?page=${page}`;
    try {
      const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(12000) });
      const html = await res.text();
      const failure = fetchFailureMessage(res, html, url);
      if (failure) {
        lastError = failure;
        break;
      }
      const items = parseDotPropertyRentItems(html);
      if (!items.length) {
        if (!collected.length) lastError = `no listings parsed from ${url}`;
        break;
      }
      collected.push(...items);
      if (page < maxPages) await politeDelay(delayMs);
    } catch (err) {
      lastError = describeFetchError(err, url);
      break;
    }
  }
  return {
    items: collected,
    error: collected.length === 0 ? (lastError || "DotProperty Rent returned no listings") : null,
  };
}

export async function collectThailandProperty({ maxPages = 2, maxDetailsPerMode = 25, delayMs = 500 } = {}) {
  const collected = [];
  let lastError = null;
  let urlsFound = 0;
  const modes = [
    { path: "https://www.thailand-property.com/land-for-sale", isRent: false },
    { path: "https://www.thailand-property.com/land-for-rent", isRent: true },
  ];

  for (const mode of modes) {
    const detailUrls = [];
    for (let page = 1; page <= maxPages; page++) {
      const url = page === 1 ? mode.path : `${mode.path}?page=${page}`;
      try {
        const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(12000) });
        const html = await res.text();
        const failure = fetchFailureMessage(res, html, url);
        if (failure) {
          lastError = failure;
          break;
        }
        const found = parseThailandPropertyListHtml(html);
        if (!found.length) {
          if (!detailUrls.length) lastError = lastError || `no listings parsed from ${url}`;
          break;
        }
        for (const u of found) {
          if (!detailUrls.includes(u)) detailUrls.push(u);
          if (detailUrls.length >= maxDetailsPerMode) break;
        }
        if (detailUrls.length >= maxDetailsPerMode) break;
        await politeDelay(delayMs);
      } catch (err) {
        lastError = describeFetchError(err, url);
        break;
      }
    }
    urlsFound += detailUrls.length;

    for (const dUrl of detailUrls.slice(0, maxDetailsPerMode)) {
      try {
        const res = await fetch(dUrl, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
        const html = await res.text();
        const failure = fetchFailureMessage(res, html, dUrl);
        if (failure) {
          lastError = failure;
          continue;
        }
        const item = parseThailandPropertyDetailHtml(html, dUrl);
        if (item && (item.lat != null || item.rawProvince)) {
          if (mode.isRent && item.salePrice && !item.leasePrice) {
            item.leasePrice = item.salePrice;
            item.salePrice = null;
          }
          collected.push(item);
        }
        await politeDelay(delayMs);
      } catch (err) {
        lastError = describeFetchError(err, dUrl);
      }
    }
  }

  return {
    items: collected,
    error: collected.length === 0
      ? (lastError || (urlsFound ? "detail pages returned no usable listings" : "Thailand-Property returned no listings"))
      : null,
  };
}

export async function collectThaihometown({ maxPages = 2, maxDetails = 30, delayMs = 500 } = {}) {
  const detailRefs = [];
  const seen = new Set();
  let lastError = null;

  for (let page = 1; page <= maxPages; page++) {
    const url = page === 1
      ? "https://www.thaihometown.com/land/"
      : `https://www.thaihometown.com/land/?page=${page}`;
    try {
      const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(12000) });
      const buf = await res.arrayBuffer();
      const html = new TextDecoder("windows-874").decode(buf);
      const failure = fetchFailureMessage(res, html, url);
      if (failure) {
        lastError = failure;
        break;
      }
      const list = parseThaihometownListHtml(html);
      if (!list.length) {
        if (!detailRefs.length) lastError = `no listings parsed from ${url}`;
        break;
      }
      for (const entry of list) {
        if (!seen.has(entry.url)) {
          seen.add(entry.url);
          detailRefs.push(entry.url);
          if (detailRefs.length >= maxDetails) break;
        }
      }
      if (detailRefs.length >= maxDetails) break;
      await politeDelay(delayMs);
    } catch (err) {
      lastError = describeFetchError(err, url);
      break;
    }
  }

  const collected = [];
  for (const dUrl of detailRefs.slice(0, maxDetails)) {
    try {
      const res = await fetch(dUrl, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
      const buf = await res.arrayBuffer();
      const html = new TextDecoder("windows-874").decode(buf);
      const failure = fetchFailureMessage(res, html, dUrl);
      if (failure) {
        lastError = failure;
        continue;
      }
      const item = parseThaihometownDetailHtml(html, dUrl);
      if (item && (item.lat != null || item.rawProvince)) {
        collected.push(item);
      }
      await politeDelay(delayMs);
    } catch (err) {
      lastError = describeFetchError(err, dUrl);
    }
  }

  return {
    items: collected,
    error: collected.length === 0
      ? (lastError || (detailRefs.length ? "detail pages returned no usable listings" : "Thaihometown returned no listings"))
      : null,
  };
}
