/* Shared shortlist / filtered-results rows for CSV and Excel export. */
(function (global) {
  const EXPORT_COLUMNS = [
    "id", "listing_type", "title", "province", "district", "subdistrict", "score", "band", "completeness",
    "price_thb", "lease_price_thb", "price_per_rai", "lease_price_per_rai", "area_rai", "frontage_m",
    "road", "road_type", "traffic_band", "comp_1km", "comp_3km", "comp_5km", "comp_10km",
    "lat", "lon", "coord_status", "source", "source_url", "quality_flags", "seller",
  ];

  const COLUMN_WIDTHS = {
    id: 34,
    listing_type: 14,
    title: 42,
    province: 20,
    district: 22,
    subdistrict: 22,
    score: 10,
    band: 12,
    completeness: 14,
    price_thb: 14,
    lease_price_thb: 16,
    price_per_rai: 16,
    lease_price_per_rai: 18,
    area_rai: 12,
    frontage_m: 12,
    road: 28,
    road_type: 16,
    traffic_band: 14,
    comp_1km: 11,
    comp_3km: 11,
    comp_5km: 11,
    comp_10km: 12,
    lat: 12,
    lon: 12,
    coord_status: 16,
    source: 18,
    source_url: 36,
    quality_flags: 32,
    seller: 22,
  };

  const FACEBOOK_LINK_LABEL = "View post on Facebook";

  function fieldValue(field) {
    if (field && typeof field === "object" && field.value != null) return field.value;
    return null;
  }

  function finiteNumber(n) {
    if (n == null || n === "") return null;
    const x = typeof n === "number" ? n : Number(n);
    return Number.isFinite(x) ? x : null;
  }

  function isFacebookListing(rec) {
    return rec?.source === "Facebook group" || rec?.source_id === "facebook-group";
  }

  function coordinatesOf(rec) {
    const c = fieldValue(rec?.coordinates);
    if (!c || c.lat == null || c.lon == null) return null;
    return c;
  }

  function coordStatusOf(rec) {
    const field = rec?.coordinates;
    return (field && field.status) || (field && field.value != null ? "verified" : "unavailable");
  }

  function sourceUrlCell(rec) {
    const href = rec?.source_url ? String(rec.source_url) : "";
    if (!href) return "";
    if (isFacebookListing(rec)) return { text: FACEBOOK_LINK_LABEL, href, tooltip: href };
    return { text: href, href };
  }

  function listingExportRow(rec, { score = {}, listingType = "", qualityFlags = [] } = {}) {
    const coords = coordinatesOf(rec);
    const flags = Array.isArray(qualityFlags) ? qualityFlags : [];
    return [
      rec?.id ?? "",
      listingType ?? "",
      rec?.title ?? "",
      rec?.province ?? "",
      rec?.district ?? "",
      rec?.subdistrict ?? "",
      finiteNumber(score.overall),
      score.band ?? "",
      finiteNumber(score.completeness),
      finiteNumber(fieldValue(rec?.price_thb)),
      finiteNumber(fieldValue(rec?.lease_price_thb)),
      finiteNumber(fieldValue(rec?.price_per_rai)),
      finiteNumber(fieldValue(rec?.lease_price_per_rai)),
      finiteNumber(fieldValue(rec?.area_rai)),
      finiteNumber(fieldValue(rec?.frontage_m)),
      fieldValue(rec?.road?.name) ?? "",
      fieldValue(rec?.road?.highway) ?? "",
      rec?.traffic_potential?.band ?? "",
      finiteNumber(rec?.competitors?.km1?.count),
      finiteNumber(rec?.competitors?.km3?.count),
      finiteNumber(rec?.competitors?.km5?.count),
      finiteNumber(rec?.competitors?.km10?.count),
      coords ? finiteNumber(coords.lat) : null,
      coords ? finiteNumber(coords.lon) : null,
      coordStatusOf(rec),
      rec?.source ?? "",
      sourceUrlCell(rec),
      flags.join("|"),
      fieldValue(rec?.seller_name) ?? "",
    ];
  }

  function csvCell(value) {
    const raw = value && typeof value === "object" && value.href != null ? value.href : value;
    return `"${String(raw ?? "").replace(/"/g, '""')}"`;
  }

  function toCsv(rows) {
    const lines = [EXPORT_COLUMNS.join(",")];
    for (const row of rows) lines.push(row.map(csvCell).join(","));
    return lines.join("\n");
  }

  function columnWidths() {
    return EXPORT_COLUMNS.map((col) => ({ wch: COLUMN_WIDTHS[col] }));
  }

  function exportSheetModel(rows) {
    const aoa = [EXPORT_COLUMNS.slice()];
    const links = [];
    for (let r = 0; r < rows.length; r++) {
      const line = [];
      for (let c = 0; c < EXPORT_COLUMNS.length; c++) {
        const value = rows[r][c];
        if (value && typeof value === "object" && value.href != null) {
          links.push({
            r: r + 1,
            c,
            target: String(value.href),
            tooltip: value.tooltip ? String(value.tooltip) : "",
          });
          line.push(String(value.text ?? value.href));
        } else if (typeof value === "number" && Number.isFinite(value)) {
          line.push(value);
        } else {
          line.push(value == null ? "" : String(value));
        }
      }
      aoa.push(line);
    }
    return { aoa, links, cols: columnWidths() };
  }

  const api = {
    EXPORT_COLUMNS,
    COLUMN_WIDTHS,
    FACEBOOK_LINK_LABEL,
    fieldValue,
    listingExportRow,
    csvCell,
    toCsv,
    columnWidths,
    exportSheetModel,
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.ExportRows = api;
})(typeof window !== "undefined" ? window : globalThis);
