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

  const api = {
    listingTypeOf,
    matchesListingType,
    listingTypeLabel,
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.ListingHelpers = api;
})(typeof window !== "undefined" ? window : globalThis);
