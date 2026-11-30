import { decodeHtmlEntities, parseAreaFromText, parseFrontageFromText } from "./source-collectors.js";

const USER_AGENT = "ThailandGasStationSiteFinder/1.0 (+https://github.com/piyaster11/thailand-gas-station-site-finder)";

const KRUNGTHAI_SEARCH_URL = "https://npa.krungthai.com/api/v1/product/searchAll";
const KRUNGTHAI_IMAGE_BASE = "https://npa.krungthai.com/image/product/";
// Categories the public search names as land: vacant plots, agricultural land,
// industrial land, and development land. Houses and other buildings are excluded.
const KRUNGTHAI_LAND_CATEGORIES = ["1", "31", "32", "33"];

const SAM_SEARCH_URL = "https://sam.or.th/site/npa/page_list.php";
const SAM_CATEGORIES = [
  { id: "4", label: "ที่ดินเปล่า" },
  { id: "23", label: "ปั๊มน้ำมัน" },
];

function politeDelay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fetchFailureMessage(res, html, url) {
  const head = String(html || "").slice(0, 5000);
  if (/just a moment|cf-challenge|cdn-cgi\/challenge-platform/i.test(head)) {
    return `blocked by a bot challenge (HTTP ${res.status}) at ${url}`;
  }
  if (!res.ok) return `HTTP ${res.status} for ${url}`;
  return null;
}

function describeFetchError(err, url) {
  if (err?.name === "TimeoutError" || err?.name === "AbortError") return `timeout fetching ${url}`;
  return `${err?.message || "request failed"} (${url})`;
}

function finiteCoord(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || Math.abs(number) < 0.01) return null;
  return number;
}

export function stripAdminPrefix(value) {
  const cleaned = decodeHtmlEntities(String(value || ""))
    .replace(/\s+/g, " ")
    .replace(/^(จังหวัด|อำเภอ|เขต|ตำบล|แขวง)\s*/, "")
    .replace(/^[อจต]\.\s*/, "")
    .trim();
  return cleaned || null;
}

export function parseSamLocation(text) {
  const s = decodeHtmlEntities(String(text || "")).replace(/\s+/g, " ").trim();
  if (!s) return { subdistrict: null, district: null, rawProvince: null };
  const full = s.match(/ตำบล\s*(\S+)\s+อำเภอ\s*(\S+)\s+จังหวัด\s*(\S+)/);
  if (full) {
    return { subdistrict: full[1], district: full[2], rawProvince: full[3] };
  }
  const short = s.match(/อ\.?\s*(.+?)\s+จ\.?\s*(\S+)/);
  if (short) {
    return { subdistrict: null, district: short[1].trim(), rawProvince: short[2].trim() };
  }
  return { subdistrict: null, district: null, rawProvince: stripAdminPrefix(s) };
}

function areaFromSqmOrText(sqm, text) {
  if (Number.isFinite(sqm) && sqm > 0) return parseAreaFromText(`${sqm} sqm`);
  const raw = decodeHtmlEntities(String(text || "")).replace(/\s+/g, " ").trim();
  if (!raw) return null;
  return parseAreaFromText(/\d\s*-\s*\d\s*-\s*\d/.test(raw) && !/ไร่|rai/i.test(raw) ? `${raw} ไร่` : raw);
}

function krungthaiPhoto(fileName) {
  const name = String(fileName || "").replace(/^\/+/, "");
  if (!name) return null;
  if (/^https?:\/\//i.test(name)) return name;
  return `${KRUNGTHAI_IMAGE_BASE}${name}`;
}

export function parseKrungthaiNpaAsset(row) {
  if (!row || row.collGrpId == null || row.collGrpId === "") return null;
  const lat = finiteCoord(row.lat);
  const lon = finiteCoord(row.lon);
  const price = Number(String(row.priceNumber ?? row.price ?? "").replace(/,/g, ""));
  const photos = [];
  for (const image of Array.isArray(row.listImg) ? row.listImg : []) {
    const url = krungthaiPhoto(image?.fileName);
    if (url && !photos.includes(url)) photos.push(url);
  }
  const thumb = krungthaiPhoto(row.fileName);
  if (thumb && !photos.includes(thumb)) photos.unshift(thumb);

  const place = [row.shrTambonName, row.shrAmphurName, row.shrProvinceName].filter(Boolean).join(" ");
  return {
    id: `krungthai-npa:${row.collGrpId}`,
    source: "Krungthai NPA",
    source_url: row.shareURL || `https://npa.krungthai.com/propertyDetail/${row.collGrpId}`,
    title: [row.collCateName || row.collTypeName || "ที่ดิน", row.collCode].filter(Boolean).join(" "),
    description: decodeHtmlEntities(row.collDesc || row.assetDesc || place),
    photos,
    rawProvince: stripAdminPrefix(row.shrProvinceName),
    district: stripAdminPrefix(row.shrAmphurName),
    subdistrict: stripAdminPrefix(row.shrTambonName),
    listed_date: row.priceStrDt || null,
    sellerName: cleanContactName(row.contactName),
    roadName: cleanRoadName(row.road),
    lat,
    lon,
    coordPrecision: lat != null && lon != null ? "listing" : null,
    salePrice: Number.isFinite(price) && price >= 10000 ? Math.round(price) : null,
    leasePrice: null,
    area: areaFromSqmOrText(Number(row.sumAreaNum), row.area || row.calSumAreaCollGrpId),
    frontage: null,
  };
}

export function cleanContactName(value) {
  const name = decodeHtmlEntities(String(value || "")).replace(/\s+/g, " ").trim();
  if (!name || name === "-" || name.length < 2 || name.length > 80) return null;
  if (/ติดต่อธนาคาร|ไม่ระบุ/i.test(name)) return null;
  return name;
}

export function cleanRoadName(value) {
  const road = decodeHtmlEntities(String(value || "")).replace(/&ndash;/g, "–").replace(/\s+/g, " ").trim();
  if (!road || road === "-" || road.length < 4) return null;
  if (/^(อิสาน|เหนือ|กลาง|ใต้|ตะวันออก)$/.test(road)) return null;
  return road;
}

export function parseSamNpaResultCount(html) {
  const match = String(html || "").match(/ผลการค้นหา\s*<span>([\d,]+)<\/span>/);
  if (!match) return null;
  const count = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(count) ? count : null;
}

export function parseSamNpaListHtml(html) {
  const cards = String(html || "").split(/class=['"]col-md-12 full_blog['"]/);
  const items = [];
  const seen = new Set();
  for (const card of cards.slice(1)) {
    const id = card.match(/gotoDetail\((\d+)\)/)?.[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const type = decodeHtmlEntities(card.match(/ประเภททรัพย์สิน\s*:\s*<span>([\s\S]*?)<\/span>/)?.[1] || "");
    const code = decodeHtmlEntities(card.match(/รหัสทรัพย์สิน:\s*<span>([\s\S]*?)<\/span>/)?.[1] || "");
    const place = decodeHtmlEntities(card.match(/สถานที่ตั้ง\s*:\s*<span>([\s\S]*?)<\/span>/)?.[1] || "");
    const areaText = decodeHtmlEntities(card.match(/พื้นที่\/เนื้อที่:\s*<span>([\s\S]*?)<\/span>/)?.[1] || "");
    const priceText = card.match(/ราคาประกาศขาย\s*:\s*([\d,]+)/)?.[1];
    const price = priceText ? Number(priceText.replace(/,/g, "")) : null;
    const image = card.match(/src="(https?:\/\/[^"]+\/npa\/[^"]+)"/i)?.[1] || null;
    const location = parseSamLocation(place);
    items.push({
      id: `sam-npa:${id}`,
      samId: id,
      source: "SAM NPA",
      source_url: `https://sam.or.th/site/npa/detail.php?id=${id}`,
      title: [type || "ทรัพย์สิน", code].filter(Boolean).join(" "),
      description: place,
      photos: image ? [image] : [],
      rawProvince: location.rawProvince,
      district: location.district,
      subdistrict: location.subdistrict,
      listed_date: null,
      lat: null,
      lon: null,
      coordPrecision: null,
      salePrice: Number.isFinite(price) && price >= 10000 ? Math.round(price) : null,
      leasePrice: null,
      area: parseAreaFromText(areaText),
      frontage: null,
    });
  }
  return items;
}

export function parseSamNpaMapHtml(html) {
  const s = String(html || "");
  const coords = new Map();
  for (const match of s.matchAll(/marker(\d+)\s*=\s*new google\.maps\.Marker\(\{\s*position:\s*new google\.maps\.LatLng\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)/g)) {
    const lat = finiteCoord(match[2]);
    const lon = finiteCoord(match[3]);
    if (lat != null && lon != null) coords.set(match[1], { lat, lon });
  }
  const items = [];
  const seen = new Set();
  for (const match of s.matchAll(/getMarkerContent\(\s*"([^"]*)"\s*,\s*"(\d+)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"/g)) {
    const id = match[2];
    if (seen.has(id)) continue;
    seen.add(id);
    const point = coords.get(id);
    const priceText = match[6].match(/([\d,]+)/)?.[1];
    const price = priceText ? Number(priceText.replace(/,/g, "")) : null;
    const location = parseSamLocation(match[5]);
    const imageName = match[3];
    items.push({
      id: `sam-npa:${id}`,
      samId: id,
      source: "SAM NPA",
      source_url: `https://sam.or.th/site/npa/detail.php?id=${id}`,
      title: [match[4] || "ทรัพย์สิน", match[1]].filter(Boolean).join(" "),
      description: match[5],
      photos: imageName ? [`https://www.sam.or.th/site/images/npa/${id}/${imageName}`] : [],
      rawProvince: location.rawProvince,
      district: location.district,
      subdistrict: location.subdistrict,
      listed_date: null,
      lat: point?.lat ?? null,
      lon: point?.lon ?? null,
      coordPrecision: point ? "listing" : null,
      salePrice: Number.isFinite(price) && price >= 10000 ? Math.round(price) : null,
      leasePrice: null,
      area: null,
      frontage: null,
    });
  }
  return items;
}

export function parseSamNpaDetailCoords(html) {
  const s = String(html || "");
  const match = s.match(/show_map\.php\?lat=([0-9.]+)&(?:amp;)?lng=([0-9.]+)/i);
  const lat = match ? finiteCoord(match[1]) : null;
  const lon = match ? finiteCoord(match[2]) : null;
  const place = decodeHtmlEntities(s.match(/ที่ตั้ง\s*:\s*<span>([\s\S]*?)<\/span>/)?.[1] || "");
  const location = parseSamLocation(place);
  const areaText = decodeHtmlEntities(s.match(/เนื้อที่\s*:\s*<span>([\s\S]*?)<\/span>/)?.[1] || "");
  const frontageText = decodeHtmlEntities(s.match(/หน้ากว้างติดถนน\s*:\s*<span>([\s\S]*?)<\/span>/)?.[1] || "");
  const frontage = parseFrontageFromText(frontageText ? `หน้ากว้าง ${frontageText}` : "");
  if (lat == null && lon == null && !areaText && frontage == null) return null;
  return {
    lat,
    lon,
    ...location,
    areaText: areaText || null,
    frontage,
  };
}

export function mergeSamNpaRecords(listItems, mapItems) {
  const byId = new Map();
  for (const item of listItems || []) {
    if (item?.id) byId.set(item.id, { ...item });
  }
  for (const item of mapItems || []) {
    if (!item?.id) continue;
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, { ...item });
      continue;
    }
    if (existing.lat == null && item.lat != null && item.lon != null) {
      existing.lat = item.lat;
      existing.lon = item.lon;
      existing.coordPrecision = "listing";
    }
    if (!existing.photos?.length && item.photos?.length) existing.photos = item.photos;
    if (existing.salePrice == null && item.salePrice != null) existing.salePrice = item.salePrice;
    if (!existing.district && item.district) existing.district = item.district;
    if (!existing.rawProvince && item.rawProvince) existing.rawProvince = item.rawProvince;
  }
  return [...byId.values()];
}

export async function fillMissingCoordinatesFromDistrict(items, geocode, { delayMs = 1100 } = {}) {
  const cache = new Map();
  const out = [];
  for (const item of items || []) {
    const next = { ...item };
    const hasPoint = finiteCoord(next.lat) != null && finiteCoord(next.lon) != null;
    if (!hasPoint && (next.district || next.rawProvince) && typeof geocode === "function") {
      const key = `${next.rawProvince || ""}|${next.district || ""}`;
      if (!cache.has(key)) {
        let point = null;
        try {
          point = await geocode({ province: next.rawProvince, district: next.district });
        } catch {
          point = null;
        }
        const lat = finiteCoord(point?.lat);
        const lon = finiteCoord(point?.lon);
        cache.set(key, lat != null && lon != null ? { lat, lon } : null);
        if (delayMs > 0) await politeDelay(delayMs);
      }
      const hit = cache.get(key);
      if (hit) {
        next.lat = hit.lat;
        next.lon = hit.lon;
        next.coordPrecision = "locality";
      }
    }
    out.push(next);
  }
  return out;
}

async function nominatimDistrict({ province, district }) {
  const query = [district, province, "ประเทศไทย"].filter(Boolean).join(" ");
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=th&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const hit = Array.isArray(data) ? data[0] : null;
  if (!hit) return null;
  return { lat: Number(hit.lat), lon: Number(hit.lon) };
}

async function readResponse(res) {
  return res.text();
}

export async function collectKrungthaiNpa({ delayMs = 1100, rowsPerPage = 50, maxPages = 30 } = {}) {
  const collected = [];
  const seen = new Set();
  let lastError = null;
  try {
    for (let page = 1; page <= maxPages; page++) {
      const res = await fetch(KRUNGTHAI_SEARCH_URL, {
        method: "POST",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json",
          "Content-Type": "application/json",
          Referer: "https://npa.krungthai.com/search-result?page=property",
        },
        body: JSON.stringify({
          typeProp: KRUNGTHAI_LAND_CATEGORIES,
          paging: { currentPage: page, rowsPerPage, totalRows: 0 },
        }),
        signal: AbortSignal.timeout(25000),
      });
      const text = await readResponse(res);
      const failure = fetchFailureMessage(res, text, KRUNGTHAI_SEARCH_URL);
      if (failure) {
        lastError = failure;
        break;
      }
      let payload;
      try {
        payload = JSON.parse(text);
      } catch {
        lastError = `search response was not JSON (${KRUNGTHAI_SEARCH_URL})`;
        break;
      }
      const rows = Array.isArray(payload?.dataResponse) ? payload.dataResponse : [];
      if (!rows.length) {
        if (!collected.length) lastError = `no listings parsed from ${KRUNGTHAI_SEARCH_URL}`;
        break;
      }
      for (const row of rows) {
        const item = parseKrungthaiNpaAsset(row);
        if (!item || seen.has(item.id)) continue;
        seen.add(item.id);
        collected.push(item);
      }
      const pageCount = Number(payload?.paging?.pageCount) || page;
      console.log(`Krungthai NPA page ${page}/${pageCount}: ${rows.length} rows`);
      if (page >= pageCount) break;
      await politeDelay(delayMs);
    }
  } catch (err) {
    lastError = describeFetchError(err, KRUNGTHAI_SEARCH_URL);
  }
  return {
    items: collected,
    error: collected.length === 0 ? (lastError || "Krungthai NPA returned no listings") : null,
  };
}

async function postSamPage({ productType, page, limit, layout }) {
  const body = new URLSearchParams();
  body.set("layout", layout);
  body.set("limit", String(limit));
  body.set("page", String(page));
  body.set("sort", "");
  body.set("order", "");
  body.set("keyword", "");
  body.append("product_type[]", String(productType));
  body.set("s_product_type", String(productType));
  const res = await fetch(SAM_SEARCH_URL, {
    method: "POST",
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "text/html",
      "Content-Type": "application/x-www-form-urlencoded",
      Referer: "https://sam.or.th/site/npa/",
    },
    body,
    signal: AbortSignal.timeout(30000),
  });
  const html = await res.text();
  return { res, html };
}

export async function collectSamNpa({ delayMs = 1100, limit = 100, maxPages = 20, geocode = nominatimDistrict } = {}) {
  const listItems = [];
  const mapItems = [];
  let lastError = null;
  let requests = 0;
  try {
    for (const category of SAM_CATEGORIES) {
      const categoryList = [];
      let reported = null;
      for (let page = 1; page <= maxPages; page++) {
        if (requests > 0) await politeDelay(delayMs);
        requests += 1;
        const { res, html } = await postSamPage({ productType: category.id, page, limit, layout: "list" });
        const failure = fetchFailureMessage(res, html, SAM_SEARCH_URL);
        if (failure) {
          lastError = failure;
          break;
        }
        if (reported == null) reported = parseSamNpaResultCount(html);
        const pageItems = parseSamNpaListHtml(html);
        if (!pageItems.length) {
          if (page === 1) lastError = lastError || `no listings parsed from ${SAM_SEARCH_URL} (${category.label})`;
          break;
        }
        const known = new Set(categoryList.map((item) => item.id));
        const before = categoryList.length;
        for (const item of pageItems) {
          if (!known.has(item.id)) categoryList.push(item);
        }
        if (categoryList.length === before) break;
        console.log(`SAM NPA ${category.label} list page ${page}: ${categoryList.length}${reported != null ? `/${reported}` : ""}`);
        if (reported != null && categoryList.length >= reported) break;
      }

      const categoryMap = [];
      const seenOnMap = new Set();
      for (let page = 1; page <= maxPages; page++) {
        if (requests > 0) await politeDelay(delayMs);
        requests += 1;
        const { res, html } = await postSamPage({ productType: category.id, page, limit, layout: "map" });
        const failure = fetchFailureMessage(res, html, SAM_SEARCH_URL);
        if (failure) {
          lastError = lastError || failure;
          break;
        }
        const markers = parseSamNpaMapHtml(html);
        if (!markers.length) break;
        const before = categoryMap.length;
        for (const item of markers) {
          if (seenOnMap.has(item.id)) continue;
          seenOnMap.add(item.id);
          categoryMap.push(item);
        }
        if (categoryMap.length === before) break;
        console.log(`SAM NPA ${category.label} map page ${page}: ${categoryMap.length}${reported != null ? `/${reported}` : ""}`);
        if (reported != null && categoryMap.length >= reported) break;
      }
      listItems.push(...categoryList);
      mapItems.push(...categoryMap);
    }
  } catch (err) {
    lastError = describeFetchError(err, SAM_SEARCH_URL);
  }

  let items = mergeSamNpaRecords(listItems, mapItems);
  let detailFilled = 0;
  for (const item of items) {
    if (finiteCoord(item.lat) != null && finiteCoord(item.lon) != null) continue;
    if (requests > 0) await politeDelay(delayMs);
    requests += 1;
    try {
      const res = await fetch(item.source_url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html",
          Referer: SAM_SEARCH_URL,
        },
        signal: AbortSignal.timeout(20000),
      });
      const html = await res.text();
      const failure = fetchFailureMessage(res, html, item.source_url);
      if (failure) {
        lastError = lastError || failure;
        continue;
      }
      const point = parseSamNpaDetailCoords(html);
      if (!point) continue;
      if (point.lat != null && point.lon != null) {
        item.lat = point.lat;
        item.lon = point.lon;
        item.coordPrecision = "listing";
        detailFilled += 1;
      }
      if (!item.subdistrict && point.subdistrict) item.subdistrict = point.subdistrict;
      if (!item.district && point.district) item.district = point.district;
      if (!item.rawProvince && point.rawProvince) item.rawProvince = point.rawProvince;
      if (item.frontage == null && point.frontage != null) item.frontage = point.frontage;
      if (!item.area && point.areaText) item.area = parseAreaFromText(point.areaText);
    } catch (err) {
      lastError = lastError || describeFetchError(err, item.source_url);
    }
  }
  if (detailFilled) console.log(`SAM NPA detail pages supplied coordinates for ${detailFilled} listings`);
  if (items.length) {
    try {
      items = await fillMissingCoordinatesFromDistrict(items, geocode, { delayMs });
    } catch (err) {
      lastError = lastError || describeFetchError(err, "https://nominatim.openstreetmap.org/search");
    }
  }
  return {
    items,
    error: items.length === 0 ? (lastError || "SAM NPA returned no listings") : null,
  };
}
