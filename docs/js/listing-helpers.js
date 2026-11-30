/* Transaction-type classification (sale, lease, sale & lease) and price helpers. */
(function (global) {
  const BOTH_RE =
    /(ขาย\s*[\/\-]\s*เช่า|ขายและ(ให้)?เช่า|เช่า\s*[\/\-]\s*ขาย|\bsale\s*(?:\/|or|and)\s*(?:rent|lease|long[- ]term\s*lease)\b|\bfor\s+sale\s*\/\s*(?:long[- ]term\s*)?(?:rent|lease)\b)/i;
  const LEASE_RE =
    /(\b(?:land\s+)?for\s+(?:rent|lease)\b|\blong[- ]term\s+lease\b|ให้เช่าที่ดิน|ที่ดินให้เช่า|ให้เช่า|ปล่อยเช่า)/i;
  const SALE_RE = /(\bfor\s+sale\b|ขายที่ดิน|ประกาศขาย|เสนอขาย)/i;

  function listingTypeOf(rec) {
    const explicit = rec?.listing_type;
    if (explicit === "sale" || explicit === "lease" || explicit === "both") {
      return explicit;
    }
    const url = String(rec?.source_url || "");
    const title = String(rec?.title || "");
    const desc = String(rec?.description || "");
    const text = `${title}\n${desc}`;
    const hasLeasePrice = rec?.lease_price_thb?.value != null;
    const hasSalePrice = rec?.price_thb?.value != null;

    if (BOTH_RE.test(text)) return "both";

    const isRentUrl = /\/land-for-rent/i.test(url);
    const isLeaseText = LEASE_RE.test(title) || LEASE_RE.test(desc);
    const isSaleText = SALE_RE.test(title) || /\/land-for-sale/i.test(url);

    if (hasLeasePrice && hasSalePrice) return "both";
    if (isRentUrl) {
      if (/ขาย/.test(title) && /เช่า/.test(title)) return "both";
      return "lease";
    }
    if (LEASE_RE.test(title)) {
      if (hasSalePrice || /ขาย/.test(title) || /\bsale\b/i.test(title)) return "both";
      return "lease";
    }
    if (isLeaseText && isSaleText && hasLeasePrice) return "both";
    return "sale";
  }

  function matchesListingType(rec, filterType) {
    if (!filterType || filterType === "all") return true;
    const t = listingTypeOf(rec);
    if (filterType === "sale") return t === "sale" || t === "both";
    if (filterType === "lease") return t === "lease" || t === "both";
    if (filterType === "lease_only") return t === "lease";
    if (filterType === "sale_only") return t === "sale";
    if (filterType === "both") return t === "both";
    return true;
  }

  function listingTypeLabel(type, lang = "en") {
    if (lang === "th") {
      if (type === "lease") return "ให้เช่า";
      if (type === "both") return "ขาย / เช่า";
      return "ขาย";
    }
    if (type === "lease") return "For lease";
    if (type === "both") return "Sale & lease";
    return "For sale";
  }

  const QUALITY_FLAGS = [
    { id: "lease_only", en: "Lease only", th: "ให้เช่าอย่างเดียว" },
    { id: "under_1_rai", en: "Under 1 rai", th: "น้อยกว่า 1 ไร่" },
    { id: "no_gps", en: "No GPS", th: "ไม่มีพิกัด" },
    { id: "no_asking_price", en: "No asking price", th: "ไม่มีราคา" },
    { id: "unit_or_price_error", en: "Likely unit or price error", th: "หน่วยหรือราคาอาจผิด" },
    { id: "stale", en: "Stale (over 1 year)", th: "เก่ากว่า 1 ปี" },
    { id: "likely_duplicate", en: "Likely duplicate", th: "น่าจะซ้ำ" },
  ];

  function fieldValue(field) {
    if (field == null) return null;
    if (typeof field === "object" && "value" in field) return field.value;
    return null;
  }

  function qualityFlags(rec, now = Date.now()) {
    const flags = [];
    const type = listingTypeOf(rec);
    if (type === "lease") flags.push("lease_only");
    const area = fieldValue(rec?.area_rai);
    if (area != null && Number(area) < 1) flags.push("under_1_rai");
    const coords = fieldValue(rec?.coordinates);
    if (!coords || coords.lat == null || coords.lon == null) flags.push("no_gps");
    const sale = fieldValue(rec?.price_thb);
    const lease = fieldValue(rec?.lease_price_thb);
    const noPrice = type === "lease" ? lease == null : type === "both" ? sale == null && lease == null : sale == null;
    if (noPrice) flags.push("no_asking_price");
    const ppr = fieldValue(rec?.price_per_rai);
    if (rec?.data_quality?.unit_or_price_error || (ppr != null && (Number(ppr) < 10000 || Number(ppr) >= 200000000))) {
      flags.push("unit_or_price_error");
    }
    if (rec?.listed_date) {
      const ts = Date.parse(rec.listed_date);
      if (Number.isFinite(ts) && now - ts > 365 * 24 * 3600 * 1000) flags.push("stale");
    }
    if ((rec?.also_listed_at || []).length > 0) flags.push("likely_duplicate");
    return flags;
  }

  function qualityFlagLabel(id, lang = "en") {
    const row = QUALITY_FLAGS.find((flag) => flag.id === id);
    if (!row) return id;
    return lang === "th" ? row.th : row.en;
  }

  function matchesSources(rec, selected) {
    if (selected == null) return true;
    const values = selected instanceof Set ? selected : new Set(selected || []);
    if (values.size === 0) return false;
    if (values.has(rec?.source)) return true;
    return (rec?.sources || []).some((source) => values.has(source));
  }

  function matchesAreaFilter(rec, { areaMin = null, areaMax = null, areaMode = "hide" } = {}) {
    const area = fieldValue(rec?.area_rai);
    if (areaMode === "all") {
      if (areaMax != null && (area == null || area > areaMax)) return false;
      return true;
    }
    if (area == null) return areaMode === "include-unknown";
    if (areaMin != null && area < areaMin) return false;
    if (areaMax != null && area > areaMax) return false;
    return true;
  }

  const api = {
    listingTypeOf,
    matchesListingType,
    listingTypeLabel,
    QUALITY_FLAGS,
    qualityFlags,
    qualityFlagLabel,
    matchesSources,
    matchesAreaFilter,
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.ListingHelpers = api;
})(typeof window !== "undefined" ? window : globalThis);
