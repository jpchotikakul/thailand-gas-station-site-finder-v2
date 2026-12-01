(() => {
  // Prefer the plain JSON file (what server.js publishes, already decoded by the browser).
  // GitHub Pages only has the gzip snapshot, which this page unpacks itself.
  const DATA_URL = "data/listings.json";
  const DATA_URL_GZ = "data/listings.json.gz";
  // Empty = same origin as this page (AI Studio / `npm start`). Set to an absolute
  // origin with no trailing slash to call a hosted server.js from the static site.
  // <meta name="site-finder-api" content="https://example.com"> overrides this.
  const API_BASE_DEFAULT = "";
  const SHORTLIST_KEY = "tgsf-shortlist-v1";
  const THEME_KEY = "tgsf-theme";
  const LANG_KEY = "tgsf-lang";

  const I18N = {
    en: {
      title: "Thailand Gas Station Site Finder",
      subtitle: "Site-selection screening for high-traffic service stations",
      filters: "Filters", compare: "Compare", about: "About",
      kpi_listings: "Listings in this dataset", kpi_provinces: "Provinces covered",
      kpi_high: "High potential", kpi_high_sub: "Score 70 and above",
      kpi_price: "Avg. asking price / rai", kpi_price_sub: "Where price and area are known",
      kpi_updated: "Data last updated",
      search_filters: "Search filters", listing_type: "Listing type",
      lt_all: "All (Sale & Lease)", lt_sale: "For sale", lt_lease: "For lease", lt_both: "Sale & lease",
      province: "Province", district: "District",
      area_rai: "Land area (rai)", price: "Asking price (THB)", lease_price: "Monthly lease (THB/mo)", ppr: "Price per rai (THB)",
      area_hide_unknown: "At least the minimum (hide unknown area)",
      area_include_unknown: "Include unknown area",
      area_show_all: "Show all areas",
      road_type: "Road type", min_frontage: "Minimum frontage (m)", traffic: "Traffic potential",
      min_score: "Minimum suitability score", max_comp: "Max competitors within",
      source: "Data source", source_all: "All", source_none: "None",
      hide_flagged: "Hide flagged",
      quality_flags: "Deal-breaker flags",
      has_photos: "Has photos",
      verified_only: "Listing pin & verified price only",
      hide_suspect: "Hide listings with suspect pins",
      shortlist_only: "Shortlist only", mapped_only: "Has map coordinates",
      weights: "Score weights",
      weights_help: "Drag to change emphasis. Weights are renormalised to 100. Factor scores stay the same; only the overall total changes.",
      reset_weights: "Reset default weights", reset: "Reset filters",
      export: "Export shortlist CSV",
      export_xlsx: "Export Excel",
      leg_title: "Colour = suitability score",
      leg_high: "High potential (70+)", leg_med: "Medium (45–69)", leg_low: "Low (under 45)",
      leg_unmap: "Score unavailable", leg_cluster: "Cluster = count + score mix",
      leg_st_verified: "Verified via Google Maps", leg_st_osm: "Known fuel station (OSM)",
      st_mode_all: "All stations", st_mode_verified: "Google verified", st_mode_off: "Off",
      st_verify_btn: "Verify area (Google Maps)",
      static_map: "Live Google Maps, EV and MEA checks need the Node server and are turned off on this static site.",
      static_fuel: "Google Maps brand check is off on this static site. Counts below are from the published OpenStreetMap data.",
      static_ground: "Live Google Maps grounding needs the Node server and is off on this static site.",
      static_ev: "EV charger lookup needs the Node server and is off on this static site.",
      static_mea: "MEA Open Data is loaded by the Node server and is not available on this static site.",
      show_rings: "Rings & competitors on select",
      back: "Back to list", sort_score: "Highest score", sort_lease: "Monthly lease", search_ph: "Search title, road, district…",
      compare_title: "Compare shortlisted sites (up to 4)",
    },
    th: {
      title: "เครื่องมือคัดเลือกที่ดินปั๊มน้ำมันประเทศไทย",
      subtitle: "คัดกรองแปลงที่ดินสำหรับสถานีบริการที่มีปริมาณรถสูง",
      filters: "ตัวกรอง", compare: "เปรียบเทียบ", about: "เกี่ยวกับ",
      kpi_listings: "รายการในชุดข้อมูลนี้", kpi_provinces: "จังหวัดที่ครอบคลุม",
      kpi_high: "ศักยภาพสูง", kpi_high_sub: "คะแนน 70 ขึ้นไป",
      kpi_price: "ราคาเฉลี่ยต่อไร่", kpi_price_sub: "เฉพาะรายการที่มีราคาและเนื้อที่",
      kpi_updated: "อัปเดตข้อมูลล่าสุด",
      search_filters: "ตัวกรองการค้นหา", listing_type: "ประเภทประกาศ",
      lt_all: "ทั้งหมด (ขายและเช่า)", lt_sale: "ขาย", lt_lease: "ให้เช่า", lt_both: "ขาย / เช่า",
      province: "จังหวัด", district: "อำเภอ",
      area_rai: "เนื้อที่ (ไร่)", price: "ราคาเสนอขาย (บาท)", lease_price: "ค่าเช่ารายเดือน (บาท/เดือน)", ppr: "ราคาต่อไร่ (บาท)",
      area_hide_unknown: "อย่างน้อยตามขั้นต่ำ (ซ่อนเนื้อที่ที่ไม่ระบุ)",
      area_include_unknown: "รวมแปลงที่ไม่ระบุเนื้อที่",
      area_show_all: "แสดงทุกเนื้อที่",
      road_type: "ประเภทถนน", min_frontage: "หน้ากว้างขั้นต่ำ (ม.)", traffic: "ศักยภาพจราจร",
      min_score: "คะแนนความเหมาะสมขั้นต่ำ", max_comp: "คู่แข่งสูงสุดในรัศมี",
      source: "แหล่งข้อมูล", source_all: "ทั้งหมด", source_none: "ไม่เลือก",
      hide_flagged: "ซ่อนรายการที่ติดธง",
      quality_flags: "ธงตัวตัด / คุณภาพข้อมูล",
      has_photos: "มีรูปภาพ",
      verified_only: "เฉพาะหมุดจากประกาศและราคาที่ยืนยัน",
      hide_suspect: "ซ่อนประกาศที่หมุดอาจไม่ตรงแปลง",
      shortlist_only: "เฉพาะรายการที่บันทึกไว้", mapped_only: "มีพิกัดบนแผนที่",
      weights: "น้ำหนักคะแนน",
      weights_help: "ปรับน้ำหนักแล้วระบบจะปรับให้รวม 100 คะแนนย่อยไม่เปลี่ยน มีผลเฉพาะคะแนนรวม",
      reset_weights: "คืนค่าน้ำหนักตั้งต้น", reset: "ล้างตัวกรอง",
      export: "ส่งออกรายการที่บันทึก (CSV)",
      export_xlsx: "ส่งออก Excel",
      leg_title: "สี = คะแนนความเหมาะสม",
      leg_high: "ศักยภาพสูง (70+)", leg_med: "ปานกลาง (45–69)", leg_low: "ต่ำ (ต่ำกว่า 45)",
      leg_unmap: "ยังไม่มีคะแนน", leg_cluster: "กลุ่มหมุด = จำนวน + สัดส่วนคะแนน",
      leg_st_verified: "ยืนยันจาก Google Maps แล้ว", leg_st_osm: "ปั๊มน้ำมันใน OSM (ยังไม่ยืนยัน)",
      st_mode_all: "ปั๊มทั้งหมด", st_mode_verified: "ยืนยันจาก Google", st_mode_off: "ปิด",
      st_verify_btn: "ตรวจสอบพื้นที่ (Google Maps)",
      static_map: "การตรวจ Google Maps, EV และ กฟน. ต้องใช้เซิร์ฟเวอร์ Node และปิดอยู่บนเว็บไซต์นี้",
      static_fuel: "การตรวจยี่ห้อผ่าน Google Maps ปิดอยู่บนเว็บไซต์นี้ จำนวนด้านล่างมาจากข้อมูล OpenStreetMap ที่เผยแพร่ไว้",
      static_ground: "การตรวจพื้นที่สดผ่าน Google Maps ต้องใช้เซิร์ฟเวอร์ Node และปิดอยู่บนเว็บไซต์นี้",
      static_ev: "การค้นหาสถานีชาร์จ EV ต้องใช้เซิร์ฟเวอร์ Node และปิดอยู่บนเว็บไซต์นี้",
      static_mea: "ข้อมูลเปิดของ กฟน. โหลดผ่านเซิร์ฟเวอร์ Node และไม่มีบนเว็บไซต์นี้",
      show_rings: "แสดงวงรัศมีและคู่แข่งเมื่อเลือกแปลง",
      back: "กลับไปที่รายการ", sort_score: "คะแนนสูงสุด", sort_lease: "ค่าเช่ารายเดือน", search_ph: "ค้นหาชื่อ ถนน อำเภอ…",
      compare_title: "เปรียบเทียบแปลงที่บันทึกไว้ (สูงสุด 4 แปลง)",
    },
  };

  const WEIGHT_LABELS = {
    traffic: "Traffic potential",
    road_access: "Road access & visibility",
    land_size: "Land size & suitability",
    competition: "Competition",
    demand: "Demand generators",
    price_value: "Land price / value",
  };

  let DATA = { meta: {}, listings: [] };
  let weights = { ...SiteScore.DEFAULT_WEIGHTS };
  let shortlist = new Set(JSON.parse(localStorage.getItem(SHORTLIST_KEY) || "[]"));
  let lang = localStorage.getItem(LANG_KEY) || "en";
  let selectedId = null;
  let lastAppliedSig = "";
  let inputFilterTimer = null;
  let map, cluster, osmLayer, satLayer, ringLayer, compLayer, allStationsLayer, stationCanvasRenderer;
  let markersById = new Map();
  const roadTypes = new Set();
  let sourceSet = new Set();
  const hiddenFlags = new Set();

  const STATION_CACHE_KEY = "tgsf-gmaps-stations-v1";
  const STATION_CACHE_TTL_MS = 30 * 60 * 1000;
  let ALL_STATIONS = [];
  let stationDisplayMode = "all";
  let viewportVerifyBusy = false;
  let googleAttributionAdded = false;
  let selectedStationKeys = new Set();
  let cachedGoogleMatches = [];
  let cachedGoogleDiscovered = [];

  let gmpQuotaExceeded = false;
  let gmpQuotaDismissed = false;
  let liveServer = false;
  const fuelVerificationByListing = new Map();
  const groundingByListing = new Map();
  const evChargersByListing = new Map();
  const meaDataByProvince = new Map();

  // Case A Tier 1 quota listeners at module root
  window.gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
  };
  const origConsoleError = console.error;
  console.error = (...args) => {
    origConsoleError.apply(console, args);
    const msg = args.map((a) => String(a)).join(" ");
    if (msg.includes("OverQuotaMapError") || msg.includes("QuotaExceededError")) {
      window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
    }
  };

  function syncQuotaBanner() {
    const banner = document.getElementById("gmp-quota-banner");
    if (!banner) return;
    banner.hidden = !(gmpQuotaExceeded && !gmpQuotaDismissed);
  }
  window.addEventListener("gmp-quota-exceeded", () => {
    gmpQuotaExceeded = true;
    gmpQuotaDismissed = false;
    syncQuotaBanner();
  });

  function isQuotaResponse(res, payload) {
    return (
      res.status === 429 ||
      payload?.quotaExceeded === true ||
      payload?.error?.status === "RESOURCE_EXHAUSTED"
    );
  }

  function stationCoordKey(s) {
    if (s?.lat == null || s?.lat === "" || s?.lon == null || s?.lon === "") return "";
    const lat = Number(s.lat);
    const lon = Number(s.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "";
    return `${lat.toFixed(5)},${lon.toFixed(5)}`;
  }

  function allStationsOf(rec) {
    return (
      rec.competitors?.km10?.stations ||
      rec.competitors?.km5?.stations ||
      rec.competitors?.km3?.stations ||
      rec.competitors?.km1?.stations ||
      []
    );
  }

  function formatInlineMarkdown(escapedLine) {
    return escapedLine
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  function formatMarkdownSafe(text) {
    const lines = String(text || "").split(/\r?\n/);
    const out = [];
    let inList = false;
    for (const raw of lines) {
      const trimmed = raw.trim();
      if (!trimmed) {
        if (inList) {
          out.push("</ul>");
          inList = false;
        }
        continue;
      }
      if (/^[-*•]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
        if (!inList) {
          out.push("<ul>");
          inList = true;
        }
        const item = trimmed.replace(/^([-*•]|\d+\.)\s+/, "");
        out.push(`<li>${formatInlineMarkdown(escapeHtml(item))}</li>`);
      } else {
        if (inList) {
          out.push("</ul>");
          inList = false;
        }
        const cleanHeading = trimmed.replace(/^#{1,4}\s+/, "");
        if (/^#{1,4}\s+/.test(trimmed)) {
          out.push(`<p><strong>${formatInlineMarkdown(escapeHtml(cleanHeading))}</strong></p>`);
        } else {
          out.push(`<p>${formatInlineMarkdown(escapeHtml(trimmed))}</p>`);
        }
      }
    }
    if (inList) out.push("</ul>");
    return out.join("");
  }

  const $ = (id) => document.getElementById(id);
  const val = (field) => (field && field.value != null ? field.value : null);
  const statusOf = (field) => (field && field.status) || (field && field.value != null ? "verified" : "unavailable");

  function applyI18n() {
    const dict = I18N[lang] || I18N.en;
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n");
      if (dict[k]) el.textContent = dict[k];
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const k = el.getAttribute("data-i18n-placeholder");
      if (dict[k]) el.setAttribute("placeholder", dict[k]);
    });
    $("btn-lang").textContent = lang === "en" ? "TH" : "EN";
    document.documentElement.lang = lang;
  }

  function t(key) {
    const dict = I18N[lang] || I18N.en;
    return dict[key] || I18N.en[key] || key;
  }

  function apiBase() {
    const meta = document.querySelector('meta[name="site-finder-api"]');
    const raw = (meta?.getAttribute("content") || API_BASE_DEFAULT).trim();
    return raw.replace(/\/+$/, "");
  }

  function apiUrl(path) {
    const base = apiBase();
    return base ? base + path : path;
  }

  function pageRequestsStaticMode() {
    const meta = document.querySelector('meta[name="site-finder-static"]');
    return meta?.getAttribute("content") === "1";
  }

  function isGithubPagesHost() {
    const host = (location.hostname || "").toLowerCase();
    return host === "github.io" || host.endsWith(".github.io");
  }

  async function detectLiveServer() {
    // The static shell and GitHub Pages cannot run server.js. Skip the probe so a
    // missing /api/health does not show up as a console error on every visit.
    if (!apiBase() && (pageRequestsStaticMode() || isGithubPagesHost())) return false;
    try {
      const res = await fetch(apiUrl("/api/health"), {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return false;
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      if (!ct.includes("json")) return false;
      const body = await res.json();
      return body?.ok === true;
    } catch {
      return false;
    }
  }

  async function readJsonResponse(res) {
    const bytes = new Uint8Array(await res.arrayBuffer());
    const gzipped = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
    if (!gzipped) return JSON.parse(new TextDecoder().decode(bytes));
    if (typeof DecompressionStream !== "function") {
      throw new Error("this browser cannot decompress listings.json.gz");
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return JSON.parse(await new Response(stream).text());
  }

  async function loadDataset() {
    // The committed dataset is listings.json.gz. Read that first so a missing
    // listings.json (GitHub Pages) does not 404 in the console. server.js also
    // serves the gzip file; the plain JSON remains the fallback.
    const gz = await fetch(DATA_URL_GZ);
    if (gz.ok) {
      try {
        return await readJsonResponse(gz);
      } catch (err) {
        const primary = await fetch(DATA_URL);
        if (primary.ok) return readJsonResponse(primary);
        throw err;
      }
    }
    const primary = await fetch(DATA_URL);
    if (primary.ok) return readJsonResponse(primary);
    throw new Error("HTTP " + (primary.status || gz.status));
  }

  function applyStaticServerState() {
    if (liveServer) return;
    const btn = $("btn-verify-map-stations");
    if (btn) {
      btn.disabled = true;
      btn.classList.add("is-offline");
      btn.title = t("static_map");
    }
    const disc = $("disclaimer");
    if (disc) {
      let note = $("static-server-note");
      if (!note) {
        note = document.createElement("span");
        note.id = "static-server-note";
        disc.appendChild(document.createTextNode(" "));
        disc.appendChild(note);
      }
      note.textContent = t("static_map");
    }
  }

  function offlineBar(noteKey, buttonLabel) {
    return `<div class="gmaps-bar is-offline"><span class="gmaps-status">${escapeHtml(t(noteKey))}</span><button type="button" class="text-btn" disabled>${escapeHtml(buttonLabel)}</button></div>`;
  }

  function finiteNumber(n) {
    if (n == null || n === "") return null;
    const x = typeof n === "number" ? n : Number(n);
    return Number.isFinite(x) ? x : null;
  }
  function fmtMoney(n) {
    const x = finiteNumber(n);
    if (x == null) return "Data not available";
    if (x >= 1e6) return "฿" + (x / 1e6).toFixed(x >= 1e7 ? 1 : 2).replace(/\.0$/, "") + "m";
    return "฿" + Math.round(x).toLocaleString("en-US");
  }
  function fmtMoneyFull(n) {
    const x = finiteNumber(n);
    if (x == null) return "Data not available";
    return "฿" + Math.round(x).toLocaleString("en-US");
  }
  function fmtNum(n, d = 2) {
    const x = finiteNumber(n);
    if (x == null) return "Data not available";
    return x.toLocaleString("en-US", { maximumFractionDigits: d });
  }
  function formatTrafficPotential(rec) {
    const tp = rec.traffic_potential || {};
    const band = tp.band ? String(tp.band) : "";
    const n = finiteNumber(tp.score);
    if (band && n != null) return band + " · " + n.toLocaleString("en-US", { maximumFractionDigits: 1 });
    if (band) return band;
    if (n != null) return n.toLocaleString("en-US", { maximumFractionDigits: 1 });
    return "Data not available";
  }
  function coordsOf(rec) {
    const c = val(rec.coordinates);
    return c && c.lat != null ? c : null;
  }
  function scored(rec) {
    return Object.assign({ overall: rec.scores?.overall, band: rec.scores?.band, completeness: rec.scores?.completeness }, SiteScore.reweight(rec, weights));
  }

  function badgeLabels() {
    return lang === "th" ? {
      verified: "จากประกาศ",
      calculated: "คำนวณแล้ว",
      estimated: "ประมาณการ",
      unavailable: "ไม่มีข้อมูล",
      listing_pin: "หมุดจากประกาศ (ผู้ขายปัก โดยประมาณ)",
      suspect: "หมุดอาจไม่ตรงแปลง",
      imputed_neutral: "ค่ากลาง — ไม่มีข้อมูล",
      imputed_penalty: "หักคะแนน — ไม่มีข้อมูล",
    } : {
      verified: "Verified",
      calculated: "Calculated",
      estimated: "Estimated",
      unavailable: "Data not available",
      listing_pin: "Listing pin (seller-placed, approximate)",
      suspect: "Pin may be inaccurate",
      imputed_neutral: "Neutral default – data missing",
      imputed_penalty: "Penalty default – data missing",
    };
  }
  function badge(field, extraNote) {
    const st = typeof field === "string" ? field : statusOf(field);
    const note = (typeof field === "object" && field && (field.note || field.suspect_reason)) || extraNote || "";
    const labels = badgeLabels();
    const label = labels[st] || labels.unavailable;
    const cls = st === "verified" ? "verified"
      : st === "calculated" ? "calculated"
      : st === "estimated" ? "estimated"
      : st === "listing_pin" ? "listing-pin"
      : st === "suspect" ? "suspect"
      : (st === "imputed_neutral" || st === "imputed_penalty") ? "fallback"
      : "unavailable";
    const title = note ? ` title="${escapeAttr(note)}"` : "";
    return `<span class="badge ${cls}"${title}>${label}</span>`;
  }
  function factorBadge(key, f, rec) {
    const st = f.status || "unavailable";
    if (st === "imputed_neutral" || st === "imputed_penalty") return badge(st, f.note);
    if (st === "computed") {
      if (key === "land_size") {
        const src = statusOf(rec.area_rai) || statusOf(rec.area_sqm) || "calculated";
        return badge(src === "verified" || src === "calculated" ? src : "estimated", f.note);
      }
      if (key === "price_value") return badge("calculated", f.note);
      return badge("estimated", f.note);
    }
    return badge(st, f.note);
  }
  function escapeAttr(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function fieldValue(field, formatter) {
    const v = val(field);
    if (v == null || v === "") return "Data not available";
    return formatter ? formatter(v) : escapeHtml(String(v));
  }

  /* ---------- filters ---------- */
  function currentFilters() {
    return {
      listingType: $("f-listing-type") ? $("f-listing-type").value : "",
      province: $("f-province").value,
      district: $("f-district").value,
      areaMin: num($("f-area-min").value),
      areaMax: num($("f-area-max").value),
      areaMode: $("f-area-mode") ? $("f-area-mode").value : "hide",
      priceMin: num($("f-price-min").value),
      priceMax: num($("f-price-max").value),
      leaseMin: $("f-lease-min") ? num($("f-lease-min").value) : null,
      leaseMax: $("f-lease-max") ? num($("f-lease-max").value) : null,
      pprMin: num($("f-ppr-min").value),
      pprMax: num($("f-ppr-max").value),
      roads: new Set(roadTypes),
      frontage: num($("f-frontage").value),
      traffic: $("f-traffic").value,
      minScore: num($("f-score").value) || 0,
      compRadius: $("f-comp-radius").value,
      compMax: num($("f-comp-max").value),
      sources: new Set(sourceSet),
      hideFlagged: $("f-hide-flagged") ? $("f-hide-flagged").checked : false,
      hiddenFlags: new Set(hiddenFlags),
      photos: $("f-photos").checked,
      verified: $("f-verified").checked,
      shortlistOnly: $("f-shortlist").checked,
      mapped: $("f-mapped").checked,
      hideSuspect: $("f-hide-suspect") ? $("f-hide-suspect").checked : false,
      q: ($("f-q").value || "").trim().toLowerCase(),
      sort: $("f-sort").value,
    };
  }
  function num(v) {
    if (v === "" || v == null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function matches(rec, f) {
    if (!ListingHelpers.matchesListingType(rec, f.listingType)) return false;
    if (f.province && rec.province !== f.province) return false;
    if (f.district && rec.district !== f.district) return false;
    if (!ListingHelpers.matchesAreaFilter(rec, { areaMin: f.areaMin, areaMax: f.areaMax, areaMode: f.areaMode })) return false;
    const price = val(rec.price_thb);
    if (f.priceMin != null && (price == null || price < f.priceMin)) return false;
    if (f.priceMax != null && (price == null || price > f.priceMax)) return false;
    const lease = val(rec.lease_price_thb);
    if (f.leaseMin != null && (lease == null || lease < f.leaseMin)) return false;
    if (f.leaseMax != null && (lease == null || lease > f.leaseMax)) return false;
    const ppr = val(rec.price_per_rai);
    if (f.pprMin != null && (ppr == null || ppr < f.pprMin)) return false;
    if (f.pprMax != null && (ppr == null || ppr > f.pprMax)) return false;
    if (f.roads.size) {
      const hw = val(rec.road?.highway) || "other";
      const group = ["motorway", "trunk", "primary", "secondary"].includes(hw) ? hw : "other";
      if (!f.roads.has(group)) return false;
    }
    if (f.frontage != null) {
      const fr = val(rec.frontage_m);
      if (fr == null || fr < f.frontage) return false;
    }
    if (f.traffic) {
      const band = rec.traffic_potential?.band;
      if (band !== f.traffic) return false;
    }
    const sc = scored(rec);
    if (sc.overall == null || sc.overall < f.minScore) return false;
    if (f.compMax != null) {
      const key = "km" + f.compRadius;
      const c = rec.competitors?.[key]?.count;
      if (c == null || c > f.compMax) return false;
    }
    if (!ListingHelpers.matchesSources(rec, f.sources)) return false;
    const flags = ListingHelpers.qualityFlags(rec);
    if (f.hideFlagged && flags.length) return false;
    if (f.hiddenFlags.size && flags.some((flag) => f.hiddenFlags.has(flag))) return false;
    if (f.photos && !(rec.photos && rec.photos.length)) return false;
    if (f.verified) {
      const cst = statusOf(rec.coordinates);
      if (cst !== "listing_pin" && rec.coordinates?.precision !== "listing") return false;
      if (statusOf(rec.price_thb) !== "verified" && statusOf(rec.lease_price_thb) !== "verified") return false;
    }
    if (f.hideSuspect && rec.pin_quality?.suspect) return false;
    if (f.shortlistOnly && !shortlist.has(rec.id)) return false;
    if (f.mapped && !coordsOf(rec)) return false;
    if (f.q) {
      const blob = [rec.title, rec.address_text, rec.province, rec.province_th, rec.district, rec.subdistrict, rec.road?.name?.value, rec.description]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!blob.includes(f.q)) return false;
    }
    return true;
  }

  function filtered() {
    const f = currentFilters();
    let rows = DATA.listings.filter((r) => matches(r, f));
    const key = f.sort;
    rows.sort((a, b) => {
      const sa = scored(a), sb = scored(b);
      if (key === "ppr") return (val(b.price_per_rai) || 0) - (val(a.price_per_rai) || 0);
      if (key === "price") return (val(b.price_thb) || 0) - (val(a.price_thb) || 0);
      if (key === "lease") return (val(b.lease_price_thb) || 0) - (val(a.lease_price_thb) || 0);
      if (key === "area") return (val(b.area_rai) || 0) - (val(a.area_rai) || 0);
      if (key === "comp") return (a.competitors?.km3?.count ?? 99) - (b.competitors?.km3?.count ?? 99);
      return (sb.overall || 0) - (sa.overall || 0);
    });
    return rows;
  }

  /* ---------- map ---------- */
  function initMap() {
    map = L.map("map", { zoomControl: true, attributionControl: true }).setView([13.5, 101.2], 6);
    osmLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });
    satLayer = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19,
      attribution: "Tiles © Esri",
    });
    osmLayer.addTo(map);
    cluster = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 48,
      spiderfyOnMaxZoom: true,
      iconCreateFunction: clusterIcon,
    });
    map.addLayer(cluster);
    stationCanvasRenderer = L.canvas({ padding: 0.5 });
    allStationsLayer = L.layerGroup().addTo(map);
    ringLayer = L.layerGroup().addTo(map);
    compLayer = L.layerGroup().addTo(map);

    map.on("moveend zoomend", () => {
      renderGlobalStations();
    });
    map.on("popupopen", (e) => {
      const popupEl = e.popup?.getElement();
      if (!popupEl) return;
      const verifyBtn = popupEl.querySelector("[data-verify-station-key]");
      if (verifyBtn) {
        verifyBtn.addEventListener("click", () => {
          const key = verifyBtn.getAttribute("data-verify-station-key");
          const st = ALL_STATIONS.find((x) => x.key === key);
          if (st) {
            verifyBtn.disabled = true;
            verifyBtn.textContent = lang === "th" ? "กำลังตรวจสอบ…" : "Checking…";
            verifyVisibleStations({ targetStation: st });
          }
        });
      }
    });

    document.querySelectorAll(".basemap-toggle button").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".basemap-toggle button").forEach((b) => b.classList.remove("on"));
        btn.classList.add("on");
        if (btn.dataset.base === "sat") {
          map.removeLayer(osmLayer);
          satLayer.addTo(map);
        } else {
          map.removeLayer(satLayer);
          osmLayer.addTo(map);
        }
      });
    });
  }

  function colorFor(band) {
    return band === "high" ? "#3dcc7a" : band === "medium" ? "#e0b33a" : band === "low" ? "#e15b4d" : "#7a8792";
  }

  function clusterIcon(cl) {
    const children = cl.getAllChildMarkers();
    const summary = SiteScore.summarizeCluster(
      children.map((m) => ({ score: m._siteScore, band: m._siteBand }))
    );
    const size = summary.total >= 100 ? 48 : summary.total >= 10 ? 42 : 36;
    const avgTxt = summary.avgScore != null ? summary.avgScore.toFixed(1) : "–";
    const tooltip =
      lang === "th"
        ? `${summary.total.toLocaleString()} แปลง · คะแนนเฉลี่ย ${avgTxt} (สูง 70+: ${summary.high}, ปานกลาง: ${summary.medium}, ต่ำ: ${summary.low})`
        : `${summary.total.toLocaleString()} sites · Avg score ${avgTxt} (${summary.high} high 70+, ${summary.medium} medium, ${summary.low} low)`;
    const html = `<div class="site-cluster" style="width:${size}px;height:${size}px;background:${summary.gradient}" title="${escapeAttr(tooltip)}" aria-label="${escapeAttr(tooltip)}"><span class="site-cluster-inner">${summary.total}</span></div>`;
    return L.divIcon({
      className: "site-cluster-wrap",
      html,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
  }

  function markerIcon(rec) {
    const sc = scored(rec);
    const color = colorFor(sc.band);
    const html = `<div class="score-marker" style="background:${color}"><span>${finiteNumber(sc.overall) != null ? Math.round(finiteNumber(sc.overall)) : "–"}</span></div>`;
    return L.divIcon({ className: "", html, iconSize: [28, 28], iconAnchor: [14, 26], popupAnchor: [0, -24] });
  }

  function refreshMap(rows) {
    cluster.clearLayers();
    markersById.clear();
    const bounds = [];
    rows.forEach((rec) => {
      const c = coordsOf(rec);
      if (!c) return;
      const sc = scored(rec);
      const m = L.marker([c.lat, c.lon], { icon: markerIcon(rec), title: rec.title });
      m._siteScore = sc.overall;
      m._siteBand = sc.band;
      m.on("click", () => selectListing(rec.id, { fromMap: true }));
      cluster.addLayer(m);
      markersById.set(rec.id, m);
      bounds.push([c.lat, c.lon]);
    });
    if (bounds.length && !selectedId) {
      try { map.fitBounds(bounds, { padding: [30, 30], maxZoom: 10 }); } catch (e) {}
    }
  }

  function drawSelection(rec) {
    ringLayer.clearLayers();
    compLayer.clearLayers();
    selectedStationKeys = new Set();
    const c = coordsOf(rec);
    if (!c || !$("f-rings").checked) {
      renderGlobalStations();
      return;
    }
    const colors = { 1000: "#e15b4d", 3000: "#e0b33a", 5000: "#5b9fff", 10000: "#9aa8b5" };
    [1000, 3000, 5000, 10000].forEach((r) => {
      L.circle([c.lat, c.lon], { radius: r, color: colors[r], weight: 1, fillOpacity: 0.04 }).addTo(ringLayer);
    });
    const stations = rec.competitors?.km10?.stations || [];
    stations.forEach((s) => {
      if (s.distance_km == null) return;
      if (s.lat == null || s.lon == null) return;
      if (stationDisplayMode === "verified" && !s.google_verified) return;
      const skey = stationCoordKey(s);
      if (skey) selectedStationKeys.add(skey);
      const brand = StationBrands.identify(s);
      const label = s.brand || s.name || brand.label;
      const verifiedNote = s.google_verified ? " · Google Maps verified" : "";
      L.marker([s.lat, s.lon], {
        icon: StationBrands.leafletIcon(L, s),
        title: `${label} · ${s.distance_km} km${verifiedNote}`,
        riseOnHover: true,
        zIndexOffset: brand.id === "fuel" ? 150 : 250,
      })
        .bindTooltip(`${escapeHtml(label)} · ${s.distance_km} km${verifiedNote}`, { direction: "top", offset: [0, -8] })
        .bindPopup(stationPopupHtml(s))
        .addTo(compLayer);
    });
    renderGlobalStations();
  }

  function loadStationSessionCache() {
    try {
      const raw = sessionStorage.getItem(STATION_CACHE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || Date.now() > Number(parsed.expiresAt || 0)) {
        sessionStorage.removeItem(STATION_CACHE_KEY);
        return;
      }
      cachedGoogleMatches = Array.isArray(parsed.matches) ? parsed.matches : [];
      cachedGoogleDiscovered = Array.isArray(parsed.discoveredStations) ? parsed.discoveredStations : [];
      if (cachedGoogleMatches.length || cachedGoogleDiscovered.length) {
        StationCatalog.mergeGoogleResults(
          ALL_STATIONS,
          {
            matches: cachedGoogleMatches,
            discoveredStations: cachedGoogleDiscovered,
            listings: DATA.listings,
          },
          StationBrands.identify
        );
      }
    } catch (e) {}
  }

  function saveStationSessionCache(matches, discoveredStations) {
    try {
      const matchMap = new Map(cachedGoogleMatches.map((m) => [m.key, m]));
      for (const m of matches || []) {
        if (m?.key) matchMap.set(m.key, m);
      }
      const discMap = new Map(cachedGoogleDiscovered.map((d) => [d.googlePlaceId || d.key, d]));
      for (const d of discoveredStations || []) {
        const dk = d?.googlePlaceId || d?.key;
        if (dk) discMap.set(dk, d);
      }
      cachedGoogleMatches = Array.from(matchMap.values()).slice(-600);
      cachedGoogleDiscovered = Array.from(discMap.values()).slice(-600);
      sessionStorage.setItem(
        STATION_CACHE_KEY,
        JSON.stringify({
          expiresAt: Date.now() + STATION_CACHE_TTL_MS,
          matches: cachedGoogleMatches,
          discoveredStations: cachedGoogleDiscovered,
        })
      );
    } catch (e) {}
  }

  function setStationMsg(text, tone = "") {
    const el = $("stations-verify-msg");
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = "";
      el.className = "stations-msg";
      return;
    }
    el.hidden = false;
    el.textContent = text;
    el.className = "stations-msg" + (tone ? " " + tone : "");
  }

  function stationPopupHtml(s) {
    const br = StationBrands.identify(s);
    const title = s.name || s.brand || br.label;
    const addr = s.google_address || s.formattedAddress || "";
    const statusText = s.google_verified
      ? (lang === "th" ? "✓ ยืนยันจาก Google Maps แล้ว" : "✓ Verified via Google Maps")
      : (lang === "th" ? "ข้อมูลจาก OpenStreetMap (ยังไม่ยืนยัน)" : "OSM amenity=fuel (unverified)");
    const mapsUri = s.google_maps_uri || s.googleMapsUri;
    const key = s.key || stationCoordKey(s);
    const actionHtml = mapsUri
      ? `<a class="station-popup-btn" href="${escapeAttr(mapsUri)}" target="_blank" rel="noopener noreferrer">${lang === "th" ? "เปิดใน Google Maps ↗" : "Open in Google Maps ↗"}</a>`
      : key && liveServer
        ? `<button type="button" class="station-popup-btn" data-verify-station-key="${escapeAttr(key)}">${lang === "th" ? "ตรวจสอบด้วย Google Maps" : "Verify via Google Maps"}</button>`
        : "";
    return `<div class="station-popup">
      <div class="station-popup-head">
        <span class="comp-brand-chip" style="background:${br.pillBg};color:${br.pillColor}">${escapeHtml(br.label)}</span>
        <span class="station-popup-title">${escapeHtml(title)}</span>
      </div>
      ${addr ? `<div class="station-popup-addr">${escapeHtml(addr)}</div>` : ""}
      <div class="station-popup-status ${s.google_verified ? "verified" : "osm"}">${statusText}</div>
      ${actionHtml ? `<div class="station-popup-actions">${actionHtml}</div>` : ""}
    </div>`;
  }

  function renderGlobalStations() {
    if (!map || !allStationsLayer) return;
    allStationsLayer.clearLayers();

    const rawBounds = map.getBounds().pad(0.12);
    const bounds = {
      south: rawBounds.getSouth(),
      west: rawBounds.getWest(),
      north: rawBounds.getNorth(),
      east: rawBounds.getEast(),
    };
    const res = StationCatalog.filterStations(ALL_STATIONS, { mode: stationDisplayMode, bounds });

    const pill = $("stations-count-pill");
    if (pill) {
      if (stationDisplayMode === "off") {
        pill.textContent = lang === "th" ? "ซ่อนปั๊ม" : "Stations off";
      } else if (stationDisplayMode === "verified") {
        pill.textContent =
          lang === "th"
            ? `${res.totalVerified.toLocaleString()} ยืนยันแล้ว`
            : `${res.totalVerified.toLocaleString()} Google verified`;
      } else {
        pill.textContent =
          lang === "th"
            ? `${res.totalKnown.toLocaleString()} ปั๊ม · ${res.totalVerified.toLocaleString()} ✓`
            : `${res.totalKnown.toLocaleString()} stations · ${res.totalVerified.toLocaleString()} ✓`;
      }
    }

    if (res.totalVerified > 0 && !googleAttributionAdded && map.attributionControl) {
      map.attributionControl.addAttribution("Places data © Google");
      googleAttributionAdded = true;
    }

    if (stationDisplayMode === "off") return;

    if (stationDisplayMode === "verified" && res.totalVerified === 0 && !viewportVerifyBusy) {
      setStationMsg(
        lang === "th"
          ? "ยังไม่มีปั๊มที่ยืนยัน — ซูมเข้าแล้วกด ตรวจสอบพื้นที่"
          : "0 verified yet — zoom in (11+) & click Verify area",
        "warn"
      );
    }

    const zoom = map.getZoom();
    const useBrandIcons = zoom >= 11 && res.items.length <= 220;

    if (useBrandIcons) {
      for (const s of res.items) {
        if (selectedStationKeys.has(s.key)) continue;
        const br = StationBrands.identify(s);
        const label = s.name || s.brand || br.label;
        const verifiedNote = s.google_verified ? " · Google Maps verified ✓" : "";
        L.marker([s.lat, s.lon], {
          icon: StationBrands.leafletIcon(L, s),
          title: `${label}${verifiedNote}`,
          riseOnHover: true,
          zIndexOffset: s.google_verified ? 260 : br.id === "fuel" ? 110 : 180,
        })
          .bindTooltip(`${escapeHtml(label)}${verifiedNote}`, { direction: "top", offset: [0, -8] })
          .bindPopup(stationPopupHtml(s))
          .addTo(allStationsLayer);
      }
    } else {
      const verifiedDots = [];
      for (const s of res.items) {
        if (selectedStationKeys.has(s.key) && zoom >= 11) continue;
        const br = StationBrands.identify(s);
        const label = s.name || s.brand || br.label;
        const isV = Boolean(s.google_verified);
        const dot = L.circleMarker([s.lat, s.lon], {
          renderer: stationCanvasRenderer,
          radius: isV ? 5.5 : zoom >= 9 ? 3.5 : 2.5,
          color: isV ? "#ffffff" : "#0f172a",
          weight: isV ? 1.8 : 0.75,
          fillColor: isV ? "#10b981" : "#f59e0b",
          fillOpacity: isV ? 0.96 : 0.8,
        })
          .bindTooltip(
            `${escapeHtml(br.label)}: ${escapeHtml(label)}${isV ? " · Google Maps ✓" : ""}`,
            { direction: "top", offset: [0, -4] }
          )
          .bindPopup(stationPopupHtml(s));
        dot.addTo(allStationsLayer);
        if (isV) verifiedDots.push(dot);
      }
      for (const vd of verifiedDots) vd.bringToFront();
    }
  }

  async function verifyVisibleStations({ targetStation = null } = {}) {
    if (!liveServer) {
      applyStaticServerState();
      return;
    }
    if (!map || viewportVerifyBusy) return;

    const zoom = map.getZoom();
    if (!targetStation && zoom < 11) {
      setStationMsg(
        lang === "th"
          ? "กรุณาซูมเข้า (ระดับ 11+) ก่อนตรวจสอบปั๊มด้วย Google Maps"
          : "Zoom in closer (zoom 11+) to verify visible stations via Google Maps.",
        "warn"
      );
      return;
    }

    const rawBounds = map.getBounds();
    const center = targetStation ? { lat: targetStation.lat, lng: targetStation.lon } : map.getCenter();
    const corner = rawBounds.getNorthEast();
    const halfDiagMeters = targetStation
      ? 2500
      : Math.min(15000, Math.max(1200, Math.round(map.distance(center, corner))));

    const bounds = {
      south: rawBounds.getSouth(),
      west: rawBounds.getWest(),
      north: rawBounds.getNorth(),
      east: rawBounds.getEast(),
    };

    const inView = StationCatalog.filterStations(ALL_STATIONS, { mode: "all", bounds });
    const candidates = targetStation
      ? [targetStation]
      : inView.inViewAll.filter((s) => !s.google_verified).slice(0, 60);

    const btn = $("btn-verify-map-stations");
    viewportVerifyBusy = true;
    if (btn) {
      btn.disabled = true;
      btn.textContent = lang === "th" ? "กำลังตรวจสอบ…" : "Verifying…";
    }
    setStationMsg(
      lang === "th" ? "กำลังตรวจสอบสถานีบริการน้ำมันจาก Google Maps…" : "Checking visible fuel stations via Google Maps…"
    );

    try {
      const res = await fetch(apiUrl("/api/verify-fuel-stations"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          includeAllBrands: true,
          stations: candidates,
          viewport: {
            centerLat: center.lat,
            centerLon: center.lng,
            radiusMeters: halfDiagMeters,
            ...bounds,
          },
        }),
      });
      const payload = await res.json().catch(() => ({}));

      if (isQuotaResponse(res, payload)) {
        window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
        setStationMsg(
          lang === "th" ? "โควต้า Google Maps Platform เต็มแล้ว" : "Google Maps Platform quota reached.",
          "warn"
        );
        return;
      }
      if (!res.ok) {
        setStationMsg(payload?.error?.message || `Google Maps verification failed (HTTP ${res.status}).`, "warn");
        return;
      }

      const matches = Array.isArray(payload?.matches) ? payload.matches : [];
      const discovered = Array.isArray(payload?.discoveredStations) ? payload.discoveredStations : [];

      const stats = StationCatalog.mergeGoogleResults(
        ALL_STATIONS,
        {
          matches,
          discoveredStations: discovered,
          listings: DATA.listings,
          checkedKeys: candidates.map((c) => c.key).filter(Boolean),
        },
        StationBrands.identify
      );
      saveStationSessionCache(matches, discovered);

      if (selectedId) {
        const rec = DATA.listings.find((r) => r.id === selectedId);
        if (rec) {
          drawSelection(rec);
          preserveDetailRender(rec);
        }
      } else {
        renderGlobalStations();
      }

      const totalV = matches.length + discovered.length;
      setStationMsg(
        lang === "th"
          ? `Google Maps: ยืนยัน ${matches.length} แห่ง${discovered.length ? ` · เพิ่มใหม่ ${discovered.length} แห่ง` : ""} (รวมยืนยันแล้ว ${stats.totalVerified.toLocaleString()})`
          : totalV
            ? `Google Maps: ${matches.length} matched${discovered.length ? `, +${discovered.length} new found` : ""} (${stats.totalVerified.toLocaleString()} verified).`
            : "No matching gas stations returned by Google Maps in this area.",
        totalV ? "ok" : ""
      );
    } catch (err) {
      setStationMsg(err?.message || "Network error during Google Maps verification.", "warn");
    } finally {
      viewportVerifyBusy = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = I18N[lang]?.st_verify_btn || "Verify area (Google Maps)";
      }
    }
  }

  /* ---------- list & detail ---------- */
  function renderList(rows) {
    const el = $("list");
    $("list-count").textContent = rows.length.toLocaleString() + " shown";
    if (!rows.length) {
      el.innerHTML = `<div class="empty">No listings match these filters.</div>`;
      return;
    }
    const html = rows.slice(0, 400).map((rec) => {
      const sc = scored(rec);
      const lt = ListingHelpers.listingTypeOf(rec);
      const txBadge = lt !== "sale" ? `<span class="tx-badge ${lt}">${escapeHtml(ListingHelpers.listingTypeLabel(lt, lang))}</span>` : "";
      const thumb = rec.photos && rec.photos[0] ? `style="background-image:url('${escapeAttr(rec.photos[0])}')"` : "";
      const loc = [rec.subdistrict, rec.district, rec.province_th || rec.province].filter(Boolean).join(", ");
      const leaseUnit = lang === "th" ? "/เดือน" : "/mo";
      const facts = [
        rec.area_display || (val(rec.area_rai) != null ? fmtNum(val(rec.area_rai), 2) + " rai" : null),
        val(rec.price_thb) != null ? fmtMoney(val(rec.price_thb)) : null,
        val(rec.lease_price_thb) != null ? fmtMoney(val(rec.lease_price_thb)) + leaseUnit : null,
        isFacebookListing(rec) && rec.post_date ? (lang === "th" ? "โพสต์ " : "Posted ") + rec.post_date : null,
      ].filter(Boolean).join(" · ");
      return `<article class="card ${rec.id === selectedId ? "active" : ""}" data-id="${escapeAttr(rec.id)}">
        <div class="thumb" ${thumb}></div>
        <div class="meta">
          <h3>${escapeHtml(rec.title)}</h3>
          <div class="loc">${txBadge}${escapeHtml(loc || rec.address_text || "")}</div>
          <div class="facts">${escapeHtml(facts)}</div>
          <div class="flag-row">${ListingHelpers.qualityFlags(rec).slice(0, 3).map((flag) => `<span class="badge flag">${escapeHtml(ListingHelpers.qualityFlagLabel(flag, lang))}</span>`).join("")}</div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
          <div class="score-badge ${sc.band || "low"}">${finiteNumber(sc.overall) != null ? Math.round(finiteNumber(sc.overall)) : "–"}</div>
          ${rec.pin_quality?.suspect ? `<div class="pin-flag">${lang === "th" ? "หมุดอาจไม่ตรงแปลง" : "Pin may be inaccurate"}</div>` : ""}
          <button type="button" class="star ${shortlist.has(rec.id) ? "on" : ""}" data-star="${escapeAttr(rec.id)}" aria-label="Shortlist">★</button>
        </div>
      </article>`;
    }).join("");
    el.innerHTML = html + (rows.length > 400 ? `<div class="empty">Showing the first 400 of ${rows.length.toLocaleString()}. Narrow the filters to see the rest in the list — all matching pins stay on the map.</div>` : "");
  }

  function normalizeField(field) {
    if (field == null) return { value: null, status: "unavailable" };
    if (typeof field !== "object") return { value: field, status: "verified" };
    if ("value" in field) return field;
    // Objects such as traffic_potential use score/band + status, not "value".
    const n = finiteNumber(field.score);
    const value = n != null ? n : (field.band || null);
    return { value, status: field.status || "unavailable", note: field.note };
  }
  function kv(label, field, formatter) {
    const v = normalizeField(field);
    return `<div class="item"><div class="k">${escapeHtml(label)} ${badge(v)}</div><div class="v">${fieldValue(v, formatter)}</div></div>`;
  }

  /* Facebook group listings: a manual, read-only snapshot (docs/data/facebook-listings.json). */
  function isFacebookListing(rec) {
    return rec?.source === "Facebook group" || rec?.source_id === "facebook-group";
  }
  function facebookPostHtml(rec) {
    if (!isFacebookListing(rec)) return "";
    const th = lang === "th";
    const pinned = rec.coordinates?.value?.lat != null;
    const reposts = Array.isArray(rec.repost_urls) ? rec.repost_urls : [];
    const dateLine = [
      rec.post_date ? `${th ? "โพสต์ล่าสุด" : "Posted"} ${escapeHtml(rec.post_date)}` : (th ? "ไม่มีวันที่โพสต์" : "Post date: Data not available"),
      rec.first_seen_date && rec.first_seen_date !== rec.post_date ? `${th ? "พบครั้งแรก" : "first seen"} ${escapeHtml(rec.first_seen_date)}` : "",
      reposts.length ? `${reposts.length} ${th ? "โพสต์ซ้ำ" : reposts.length === 1 ? "repost" : "reposts"}` : "",
      rec.deal_type === "takeover" ? (th ? "เซ้งกิจการ/โครงสร้าง" : "takeover (เซ้ง)") : "",
    ].filter(Boolean).join(" · ");
    const locLine = pinned
      ? `${badge("estimated", rec.coordinates?.note)} ${th ? "ตำแหน่งโดยประมาณ: จุดกึ่งกลางอำเภอ/ตำบลที่ระบุในโพสต์ ไม่ใช่ตำแหน่งแปลง" : "Approximate location: centroid of the district or subdistrict named in the post, not the parcel."}`
      : `${badge("unavailable", rec.coordinates?.note)} ${escapeHtml(rec.coordinates?.note || (th ? "ไม่มีพิกัด" : "No map pin."))}`;
    const history = (rec.price_history || []).length > 1 && new Set(rec.price_history.map((h) => h.text)).size > 1
      ? `<div>${th ? "ราคาในโพสต์ต่าง ๆ" : "Price across posts"}: ${rec.price_history.map((h) => `${escapeHtml(h.date || "")} ${escapeHtml(h.text || "")}`).join(" → ")}</div>`
      : "";
    const repostList = reposts.length
      ? `<details><summary>${th ? "ลิงก์โพสต์ซ้ำ" : "Other copies of this post"}</summary>${reposts.map((u) => `<a href="${escapeAttr(u)}" target="_blank" rel="noopener noreferrer">${escapeHtml(u)}</a>`).join("<br>")}</details>`
      : "";
    return `<div class="fb-post-note muted">
      <div><strong>${th ? "โพสต์ในกลุ่ม Facebook" : "Facebook group post"}</strong>${dateLine ? " · " + dateLine : ""}</div>
      <div>${locLine}</div>
      ${history}
      <div>${th ? "ข้อมูลจากผู้โพสต์ ยังไม่ได้ตรวจสอบ ไม่เก็บชื่อ เบอร์โทร LINE หรือรูปภาพ" : "Seller claims, not checked. Names, phone numbers, LINE IDs and photos are not stored."}</div>
      ${repostList}
    </div>`;
  }

  function renderDetail(rec) {
    const sc = scored(rec);
    const c = coordsOf(rec);
    const photos = rec.photos || [];
    const loc = [rec.subdistrict, rec.district, rec.province, rec.province_th].filter(Boolean).join(" · ");
    const factors = rec.scores?.factors || {};
    const factorHtml = Object.keys(SiteScore.DEFAULT_WEIGHTS).map((k) => {
      const f = factors[k] || {};
      const label = f.label || WEIGHT_LABELS[k];
      const score = f.score;
      const band = SiteScore.band(score);
      const w = sc.weights ? sc.weights[k] : f.weight;
      return `<div class="factor" title="${escapeAttr(f.note || "")}">
        <div class="row"><span>${escapeHtml(label)} ${factorBadge(k, f, rec)}</span><span>${finiteNumber(score) != null ? fmtNum(score, 1) : "–"} · ${finiteNumber(w) != null ? fmtNum(w, 0) + "%" : "–"}</span></div>
        <div class="bar ${band || ""}"><span style="width:${score != null ? score : 0}%"></span></div>
      </div>`;
    }).join("");

    const allStations = allStationsOf(rec);
    const compRows = ["1", "3", "5", "10"].map((k) => {
      const b = rec.competitors?.["km" + k];
      const count = b && b.count != null ? b.count : "Data not available";
      const inRadius = allStations.filter((s) => (s.distance_km ?? 99) <= Number(k)).slice(0, 6);
      const itemsHtml = inRadius.length
        ? `<div class="comp-station-list">${inRadius.map((s) => {
            const br = StationBrands.identify(s);
            const displayName = s.name || s.brand || "Station";
            const mapsLink = s.google_maps_uri
              ? ` <a href="${escapeAttr(s.google_maps_uri)}" target="_blank" rel="noopener noreferrer">Maps ↗</a>`
              : "";
            const verifiedBadge = s.google_verified ? ` <span class="comp-gmaps-badge" title="Double-checked via Google Maps">✓</span>` : "";
            return `<span class="comp-station-item"><span class="comp-brand-chip" style="background:${br.pillBg};color:${br.pillColor}">${escapeHtml(br.label)}</span><span>${escapeHtml(displayName)} (${s.distance_km} km)</span>${verifiedBadge}${mapsLink}</span>`;
          }).join("")}</div>`
        : "—";
      return `<tr><td>${k} km</td><td>${count}</td><td>${itemsHtml}</td></tr>`;
    }).join("");

    const gen = rec.generators || {};
    const genLines = [
      ["Industrial (10 km)", gen.industrial_10km],
      ["Malls (5 km)", gen.malls_5km],
      ["Supermarkets (5 km)", gen.supermarkets_5km],
      ["Convenience (3 km)", gen.convenience_3km],
      ["Restaurants (3 km)", gen.restaurants_3km],
      ["EV chargers (5 km)", gen.ev_chargers_5km],
      ["Schools (5 km)", gen.schools_5km],
      ["Hospitals (5 km)", gen.hospitals_5km],
      ["Attractions (10 km)", gen.attractions_10km],
      ["Hotels (5 km)", gen.hotels_5km],
      ["Towns (10 km)", gen.towns_10km],
    ].map(([label, node]) => {
      if (!node) return `<div class="item"><div class="k">${label} ${badge("unavailable")}</div><div class="v">Data not available</div></div>`;
      const names = (node.items || []).slice(0, 4).map((x) => (x.name || "") + (x.distance_km != null ? ` (${x.distance_km} km)` : "")).join("; ");
      const count = node.count != null ? node.count : (node.items || []).length;
      return `<div class="item"><div class="k">${label} ${badge(gen)}</div><div class="v">${count}${names ? " — " + escapeHtml(names) : ""}</div></div>`;
    }).join("");

    const gps = c
      ? `${c.lat.toFixed(6)}, ${c.lon.toFixed(6)}`
      : "Data not available";
    const gallery = photos.length
      ? `<div class="gallery" id="gallery">
          <img id="gallery-img" src="${escapeAttr(photos[0])}" alt="" />
          ${photos.length > 1 ? `<button class="nav prev" type="button" data-dir="-1">‹</button><button class="nav next" type="button" data-dir="1">›</button>` : ""}
        </div>`
      : `<div class="gallery"><div class="empty">No photos in this listing.</div></div>`;

    const adv = (rec.advantages || []).map((t) => `<li>${escapeHtml(t)}</li>`).join("") || "<li>No automatically generated advantages from the available facts.</li>";
    const risks = (rec.risks || []).map((t) => `<li>${escapeHtml(t)}</li>`).join("");

    const lt = ListingHelpers.listingTypeOf(rec);
    const txBadge = lt !== "sale" ? `<span class="tx-badge ${lt}">${escapeHtml(ListingHelpers.listingTypeLabel(lt, lang))}</span>` : "";

    $("detail").innerHTML = `
      ${gallery}
      <div class="detail-body">
        <div class="detail-head">
          <h2>${escapeHtml(rec.title)}</h2>
          <div class="score-badge ${sc.band || "low"}">${sc.overall != null ? fmtNum(sc.overall, 1) : "–"}</div>
        </div>
        <div class="detail-loc">${txBadge}${escapeHtml(loc || rec.address_text || "")} · ${escapeHtml(rec.source || "")}</div>${facebookPostHtml(rec)}
        <div class="completeness"><span>Data completeness</span><div class="track"><span style="width:${Math.round((sc.completeness || 0) * 100)}%"></span></div><span>${Math.round((sc.completeness || 0) * 100)}%</span></div>
        <div class="actions">
          <button type="button" class="text-btn ${shortlist.has(rec.id) ? "primary" : ""}" id="detail-star">${shortlist.has(rec.id) ? "★ In shortlist" : "☆ Add to shortlist"}</button>
          <a class="text-btn primary" href="${escapeAttr(rec.source_url)}" target="_blank" rel="noopener">${isFacebookListing(rec) ? (lang === "th" ? "ดูโพสต์บน Facebook" : "View post on Facebook") : "Open original listing"}</a>
          ${c ? `<a class="text-btn" href="https://www.google.com/maps?q=${c.lat},${c.lon}" target="_blank" rel="noopener">Google Maps</a>` : ""}
        </div>
        ${rec.pin_quality?.suspect ? `<div class="pin-warning"><strong>${badge("suspect")}</strong> ${escapeHtml((rec.coordinates && rec.coordinates.suspect_reason) || (rec.pin_quality.reasons || []).join(" ") || (lang === "th" ? "หมุดนี้อยู่บนหรือใกลถนนหรือทางแยกใน OpenStreetMap อาจเป็นหมุดที่ผู้ขายปักบนถนน ไม่ใช่จุดศูนย์กลางแปลง" : "This pin sits on or next to an OpenStreetMap road or junction, so it may be a seller pin on the carriageway rather than the parcel. Road distances and nearby counts are shown with reduced confidence."))}</div>` : ""}
        <div class="side-title">${escapeHtml(t("quality_flags"))}</div>
        <div class="flag-row">${(ListingHelpers.qualityFlags(rec).map((flag) => `<span class="badge flag">${escapeHtml(ListingHelpers.qualityFlagLabel(flag, lang))}</span>`).join("")) || `<span class="muted">${lang === "th" ? "ไม่มีธง" : "No deal-breaker flags"}</span>`}</div>
        <div class="kv">
          ${kv("Listing type", { value: ListingHelpers.listingTypeLabel(lt, lang), status: "verified" })}
          ${val(rec.lease_price_thb) != null || lt !== "sale" ? kv("Monthly lease", rec.lease_price_thb, (v) => fmtMoneyFull(v) + " / mo") : ""}
          ${val(rec.lease_price_per_rai) != null ? kv("Lease / rai / mo", rec.lease_price_per_rai, (v) => fmtMoneyFull(v) + " / mo") : ""}
          ${val(rec.price_thb) != null || lt !== "lease" ? kv("Asking price", rec.price_thb, fmtMoneyFull) : ""}
          ${val(rec.price_per_rai) != null || lt !== "lease" ? kv("Price per rai", rec.price_per_rai, fmtMoneyFull) : ""}
          ${kv("Land area", rec.area_rai, (v) => rec.area_display || fmtNum(v, 2) + " rai")}
          ${kv("Seller / agent", rec.seller_name)}
          ${kv("Road frontage", rec.frontage_m, (v) => fmtNum(v, 1) + " m")}
          ${rec.road_name_listing?.value ? kv("Road named on listing", rec.road_name_listing) : ""}
          ${kv("Road / highway", rec.road?.name)}
          ${kv("Road type (OSM)", rec.road?.highway)}
          ${kv("Lanes (OSM)", rec.road?.lanes)}
          ${kv("Distance to major road", rec.road?.distance_m, (v) => fmtNum(v, 0) + " m")}
          ${kv("Traffic potential (proxy)", rec.traffic_potential, () => formatTrafficPotential(rec))}
          ${kv("Official traffic count", rec.official_traffic_volume)}
          <div class="item span"><div class="k">GPS coordinates ${badge(rec.coordinates)}${rec.pin_quality?.suspect ? badge("suspect", rec.coordinates?.suspect_reason || (rec.pin_quality.reasons || []).join(" ")) : ""}</div><div class="v">${escapeHtml(gps)}${rec.coordinates?.precision ? " · " + escapeHtml(rec.coordinates.precision.replaceAll("_", " ")) : ""}</div></div>
          <div class="item span"><div class="k">Zoning, cadastral &amp; appraisal ${badge(rec.zoning)}</div><div class="v">Check official portals: <a href="${escapeAttr((rec.zoning && rec.zoning.viewer_url) || "https://onedpt.dpt.go.th/")}" target="_blank" rel="noopener">DPT Zoning (onedpt)</a> · <a href="https://landsmaps.dol.go.th/" target="_blank" rel="noopener">DOL LandsMaps (Chanote)</a> · <a href="https://assessprice.treasury.go.th/" target="_blank" rel="noopener">Treasury D-Value (Appraisal)</a></div></div>
        </div>
        <div class="side-title">Score breakdown</div>
        <div class="factors">${factorHtml}</div>
        <div class="side-title">Nearby competitors (OSM + Google Maps check)</div>
        ${renderVerificationBar(rec)}
        <p class="muted">${escapeHtml(rec.competitors?.note || "Estimated from OSM amenity=fuel; generic 'Fuel' pins are double-checked via Google Maps.")}</p>
        <table class="comp-table"><thead><tr><th>Radius</th><th>Count</th><th>Nearest stations</th></tr></thead><tbody>${compRows}</tbody></table>
        <div class="side-title">Google Maps Grounding (live site check)</div>
        ${renderGroundingSection(rec)}
        <div class="side-title">EV chargers &amp; utility open data</div>
        ${renderEvAndUtilitySection(rec)}
        <div class="side-title">Nearby traffic generators (OpenStreetMap)</div>
        <div class="kv">${genLines}</div>
        <div class="callout"><strong>Key advantages</strong><ul>${adv}</ul></div>
        <div class="callout risk"><strong>Key risks</strong><ul>${risks}</ul></div>
        ${(rec.also_listed_at || []).length ? `<p class="muted">Also listed at: ${(rec.also_listed_at || []).map((u) => `<a href="${escapeAttr(u)}" target="_blank" rel="noopener">${escapeHtml(u)}</a>`).join("<br>")}</p>` : ""}
      </div>`;

    $("panel").classList.add("is-detail");
    $("detail").classList.add("open");
    $("list").classList.add("hidden");
    $("btn-back").style.display = "inline-flex";

    if (photos.length > 1) {
      let i = 0;
      $("detail").querySelectorAll(".nav").forEach((btn) => {
        btn.addEventListener("click", () => {
          i = (i + Number(btn.dataset.dir) + photos.length) % photos.length;
          $("gallery-img").src = photos[i];
        });
      });
    }
    $("detail-star").addEventListener("click", () => {
      toggleShort(rec.id);
      renderDetail(rec);
      apply();
    });
    const verifyBtn = $("btn-verify-fuel");
    if (verifyBtn) {
      verifyBtn.addEventListener("click", () => verifyFuelStations(rec, { force: true }));
    }
    const groundingBtn = $("btn-gmaps-grounding");
    if (groundingBtn) {
      groundingBtn.addEventListener("click", () => fetchMapsGrounding(rec, { force: true }));
    }
    const evBtn = $("btn-check-ev");
    if (evBtn) {
      evBtn.addEventListener("click", () => fetchNearbyEvChargers(rec, { force: true }));
    }
    const img = $("gallery-img");
    if (img) img.addEventListener("error", () => { img.replaceWith(Object.assign(document.createElement("div"), { className: "empty", textContent: "Photo could not be loaded from the listing host." })); });
  }

  function renderVerificationBar(rec) {
    if (!liveServer) return offlineBar("static_fuel", "Double-check 'Fuel' pins");
    const stations = allStationsOf(rec);
    const fuelLeft = stations.filter((s) => StationBrands.identify(s).id === "fuel" && Boolean(stationCoordKey(s)));
    const verifiedCount = stations.filter((s) => s.google_verified).length;
    const st = fuelVerificationByListing.get(rec.id);

    let msg = "";
    if (st?.status === "loading") {
      msg = `Checking ${fuelLeft.length} generic 'Fuel' station${fuelLeft.length === 1 ? "" : "s"} via Google Maps…`;
    } else if (st?.status === "quota") {
      msg = "Google Maps quota reached while verifying 'Fuel' pins.";
    } else if (st?.status === "error") {
      msg = st.message || "Could not verify 'Fuel' pins via Google Maps.";
    } else if (st?.status === "done") {
      msg = `Google Maps check: <strong>${st.rebrandedCount}</strong> updated to specific brands (${st.matchedCount}/${st.checkedCount} matched).`;
    } else if (verifiedCount > 0) {
      msg = `<strong>${verifiedCount}</strong> station${verifiedCount === 1 ? "" : "s"} verified via Google Maps.`;
    } else if (fuelLeft.length > 0) {
      msg = `<strong>${fuelLeft.length}</strong> unbranded 'Fuel' pin${fuelLeft.length === 1 ? "" : "s"} ready for Google Maps check.`;
    } else {
      msg = "All nearby stations already have identified brands.";
    }

    const disabled = st?.status === "loading" ? " disabled" : "";
    return `<div class="gmaps-bar"><span class="gmaps-status">${msg}</span><button type="button" class="text-btn" id="btn-verify-fuel"${disabled}>${st?.status === "loading" ? "Checking…" : "Double-check 'Fuel' pins"}</button></div>`;
  }

  function renderGroundingSection(rec) {
    const c = coordsOf(rec);
    const state = groundingByListing.get(rec.id);
    if (!liveServer) {
      if (!c) return `<p class="muted">No GPS coordinates available for Google Maps grounding.</p>`;
      return offlineBar("static_ground", "Ask Google Maps about this site");
    }
    if (!c) {
      return `<p class="muted">No GPS coordinates available for Google Maps grounding.</p>`;
    }
    const btnLabel = state?.status === "loading" ? "Checking Google Maps…" : state?.status === "done" ? "Refresh Google Maps check" : "Ask Google Maps about this site";
    const disabled = state?.status === "loading" ? " disabled" : "";
    let bodyHtml = "";
    if (state?.status === "error" || state?.status === "quota") {
      bodyHtml = `<p class="muted">${escapeHtml(state.message || "Unable to fetch Google Maps grounding right now.")}</p>`;
    } else if (state?.status === "done") {
      const chunks = Array.isArray(state.groundingChunks) ? state.groundingChunks : [];
      const linksHtml = chunks.length
        ? `<div class="gmaps-sources">
            <div class="gmaps-sources-title">Google Maps sources</div>
            <div class="gmaps-source-list">${chunks.map((ch) => {
              const snippetLinks = (ch.reviewSnippets || []).slice(0, 2).map((sn, idx) =>
                `<a class="gmaps-source-link" href="${escapeAttr(sn.googleMapsUri)}" target="_blank" rel="noopener noreferrer">Review${sn.author ? ` (${escapeHtml(sn.author)})` : ` #${idx + 1}`} ↗</a>`
              ).join("");
              return `<a class="gmaps-source-link" href="${escapeAttr(ch.uri)}" target="_blank" rel="noopener noreferrer">${escapeHtml(ch.title)} ↗</a>${snippetLinks}`;
            }).join("")}</div>
          </div>`
        : "";
      bodyHtml = `<div class="gmaps-grounding-box"><div class="gmaps-grounding-text">${formatMarkdownSafe(state.text)}</div>${linksHtml}</div>`;
    }
    return `<div class="gmaps-bar"><span class="gmaps-status">${state?.status === "done" ? (state.mode === "gemini_maps_grounding" ? "Grounded in Google Maps via Gemini" : "Verified with Google Maps Places API (New)") : "Verify nearby brands and Google Maps links for this site."}</span><button type="button" class="text-btn primary" id="btn-gmaps-grounding"${disabled}>${btnLabel}</button></div>${bodyHtml}`;
  }

  function renderEvAndUtilitySection(rec) {
    const c = coordsOf(rec);
    const evState = evChargersByListing.get(rec.id);
    const meaState = rec.province ? meaDataByProvince.get(rec.province) : null;
    const isMeaProvince = ["Bangkok", "Nonthaburi", "Samut Prakan"].includes(rec.province);
    const meaOffline = isMeaProvince && !liveServer ? `<p class="muted">${escapeHtml(t("static_mea"))}</p>` : "";

    if (!liveServer) {
      const evHtml = !c
        ? `<p class="muted">No GPS coordinates available for EV charger lookup.</p>`
        : offlineBar("static_ev", "Check nearby EV chargers (5 km)");
      return evHtml + meaOffline;
    }

    let evHtml = "";
    if (!c) {
      evHtml = `<p class="muted">No GPS coordinates available for EV charger lookup.</p>`;
    } else {
      const btnLabel = evState?.status === "loading" ? "Checking EV chargers…" : evState?.status === "done" ? "Refresh EV chargers" : "Check nearby EV chargers (5 km)";
      const disabled = evState?.status === "loading" ? " disabled" : "";
      let evBody = "";
      if (evState?.status === "error" || evState?.status === "quota") {
        evBody = `<p class="muted">${escapeHtml(evState.message || "Unable to fetch nearby EV chargers.")}</p>`;
      } else if (evState?.status === "done") {
        const list = evState.chargers || [];
        evBody = list.length
          ? `<div class="gmaps-grounding-box"><div class="gmaps-source-list">${list.map((ch) => {
              const label = `${ch.name}${ch.distance_km != null ? ` (${ch.distance_km} km)` : ""}`;
              return ch.googleMapsUri
                ? `<a class="gmaps-source-link" href="${escapeAttr(ch.googleMapsUri)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)} ↗</a>`
                : `<span class="comp-station-item">${escapeHtml(label)}</span>`;
            }).join("")}</div></div>`
          : `<p class="muted">No EV charging stations returned within 5 km via Google Maps Places.</p>`;
      }
      evHtml = `<div class="gmaps-bar"><span class="gmaps-status">${evState?.status === "done" ? `Google Places EV: <strong>${(evState.chargers || []).length}</strong> station(s) within 5 km.` : "Check nearby EV fast-charging hubs (co-location or competition)."}</span><button type="button" class="text-btn" id="btn-check-ev"${disabled}>${btnLabel}</button></div>${evBody}`;
    }

    let meaHtml = "";
    if (isMeaProvince) {
      if (meaState?.status === "loading") {
        meaHtml = `<p class="muted">Loading MEA Open Data utility statistics for ${escapeHtml(rec.province)}…</p>`;
      } else if (meaState?.status === "done" && (meaState.datasets || []).length) {
        meaHtml = `<div class="gmaps-sources" style="margin-top:8px">
          <div class="gmaps-sources-title">MEA Open Data — ${escapeHtml(rec.province)} grid &amp; electricity demand</div>
          <div class="gmaps-source-list">${meaState.datasets.map((ds) =>
            `<a class="gmaps-source-link" href="${escapeAttr(ds.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(ds.title)} (${escapeHtml((ds.formats || []).join("/") || "data")}) ↗</a>`
          ).join("")}</div>
        </div>`;
      }
    }

    return evHtml + meaHtml;
  }

  function preserveDetailRender(rec) {
    if (selectedId !== rec.id) return;
    const detailEl = $("detail");
    const prevScroll = detailEl ? detailEl.scrollTop : 0;
    renderDetail(rec);
    if (detailEl) detailEl.scrollTop = prevScroll;
  }

  async function verifyFuelStations(rec, { force = false } = {}) {
    if (!liveServer) return;
    const stations = allStationsOf(rec);
    const candidates = stations.filter((s) => {
      if (!stationCoordKey(s)) return false;
      if (StationBrands.identify(s).id !== "fuel") return false;
      return force ? !s.google_verified : (!s.google_verified && !s.google_checked);
    });

    if (!candidates.length) {
      if (force) {
        const prev = fuelVerificationByListing.get(rec.id);
        if (!prev) {
          fuelVerificationByListing.set(rec.id, { status: "done", checkedCount: 0, matchedCount: 0, rebrandedCount: 0 });
          preserveDetailRender(rec);
        }
      }
      return;
    }

    const c = coordsOf(rec);
    fuelVerificationByListing.set(rec.id, { status: "loading" });
    preserveDetailRender(rec);

    try {
      const res = await fetch(apiUrl("/api/verify-fuel-stations"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listingId: rec.id,
          listingLat: c?.lat ?? null,
          listingLon: c?.lon ?? null,
          stations: candidates,
        }),
      });
      const payload = await res.json().catch(() => ({}));

      if (isQuotaResponse(res, payload)) {
        window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
        fuelVerificationByListing.set(rec.id, {
          status: "quota",
          message: "Google Maps Platform quota reached.",
        });
        preserveDetailRender(rec);
        return;
      }

      if (!res.ok) {
        fuelVerificationByListing.set(rec.id, {
          status: "error",
          message: payload?.error?.message || `Google Maps check failed (HTTP ${res.status}).`,
        });
        preserveDetailRender(rec);
        return;
      }

      const matches = Array.isArray(payload?.matches) ? payload.matches : [];
      const discovered = Array.isArray(payload?.discoveredStations) ? payload.discoveredStations : [];
      const matchByKey = new Map(matches.map((m) => [m.key, m]));

      candidates.forEach((s) => {
        s.google_checked = true;
      });
      stations.forEach((s) => {
        const m = matchByKey.get(stationCoordKey(s));
        if (!m) return;
        if (!s.original_name) s.original_name = s.name;
        s.name = m.matchedName;
        if (m.resolvedBrandId && m.resolvedBrandId !== "fuel") {
          s.brand = m.resolvedBrandLabel;
        }
        s.google_verified = true;
        s.google_place_id = m.googlePlaceId || null;
        s.google_maps_uri = m.googleMapsUri || null;
        s.google_address = m.formattedAddress || null;
      });

      if (ALL_STATIONS.length) {
        StationCatalog.mergeGoogleResults(
          ALL_STATIONS,
          {
            matches,
            discoveredStations: discovered,
            listings: DATA.listings,
            checkedKeys: candidates.map(stationCoordKey).filter(Boolean),
          },
          StationBrands.identify
        );
        saveStationSessionCache(matches, discovered);
      }

      fuelVerificationByListing.set(rec.id, {
        status: "done",
        checkedCount: Number(payload?.checkedCount ?? candidates.length),
        matchedCount: Number(payload?.matchedCount ?? matches.length),
        rebrandedCount: Number(payload?.rebrandedCount ?? 0),
      });

      if (selectedId === rec.id) {
        drawSelection(rec);
        preserveDetailRender(rec);
      } else {
        renderGlobalStations();
      }
    } catch (err) {
      fuelVerificationByListing.set(rec.id, {
        status: "error",
        message: err?.message || "Network error during Google Maps verification.",
      });
      preserveDetailRender(rec);
    }
  }

  async function fetchMapsGrounding(rec, { force = false } = {}) {
    if (!liveServer) return;
    const c = coordsOf(rec);
    if (!c) return;
    const prev = groundingByListing.get(rec.id);
    if (!force && prev?.status === "done") return;

    groundingByListing.set(rec.id, { status: "loading" });
    preserveDetailRender(rec);

    try {
      const fuelStations = allStationsOf(rec).filter((s) => StationBrands.identify(s).id === "fuel");
      const res = await fetch(apiUrl("/api/site-maps-grounding"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: rec.title,
          province: rec.province,
          district: rec.district,
          lat: c.lat,
          lon: c.lon,
          fuelStations,
        }),
      });
      const payload = await res.json().catch(() => ({}));

      if (isQuotaResponse(res, payload)) {
        window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
        groundingByListing.set(rec.id, {
          status: "quota",
          message: "Google Maps / Gemini quota reached.",
        });
        preserveDetailRender(rec);
        return;
      }

      if (!res.ok) {
        groundingByListing.set(rec.id, {
          status: "error",
          message: payload?.error?.message || `Unable to load Google Maps grounding (HTTP ${res.status}).`,
        });
        preserveDetailRender(rec);
        return;
      }

      groundingByListing.set(rec.id, {
        status: "done",
        mode: payload?.mode || "google_places_nearby",
        text: payload?.text || "",
        groundingChunks: Array.isArray(payload?.groundingChunks) ? payload.groundingChunks : [],
      });
      preserveDetailRender(rec);
    } catch (err) {
      groundingByListing.set(rec.id, {
        status: "error",
        message: err?.message || "Network error while contacting Google Maps grounding.",
      });
      preserveDetailRender(rec);
    }
  }

  async function fetchNearbyEvChargers(rec, { force = false } = {}) {
    if (!liveServer) return;
    const c = coordsOf(rec);
    if (!c) return;
    const prev = evChargersByListing.get(rec.id);
    if (!force && prev?.status === "done") return;

    evChargersByListing.set(rec.id, { status: "loading" });
    preserveDetailRender(rec);

    try {
      const res = await fetch(apiUrl("/api/nearby-ev-chargers"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: c.lat, lon: c.lon }),
      });
      const payload = await res.json().catch(() => ({}));
      if (isQuotaResponse(res, payload)) {
        window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
        evChargersByListing.set(rec.id, { status: "quota", message: "Google Maps quota reached." });
        preserveDetailRender(rec);
        return;
      }
      if (!res.ok) {
        evChargersByListing.set(rec.id, { status: "error", message: payload?.error?.message || `HTTP ${res.status}` });
        preserveDetailRender(rec);
        return;
      }
      evChargersByListing.set(rec.id, { status: "done", chargers: Array.isArray(payload?.chargers) ? payload.chargers : [] });
      preserveDetailRender(rec);
    } catch (err) {
      evChargersByListing.set(rec.id, { status: "error", message: err?.message || "Network error checking EV chargers." });
      preserveDetailRender(rec);
    }
  }

  async function fetchMeaOpenData(rec) {
    if (!liveServer) return;
    if (!["Bangkok", "Nonthaburi", "Samut Prakan"].includes(rec?.province)) return;
    const prev = meaDataByProvince.get(rec.province);
    if (prev?.status === "done" || prev?.status === "loading") return;

    meaDataByProvince.set(rec.province, { status: "loading" });
    preserveDetailRender(rec);

    try {
      const res = await fetch(apiUrl(`/api/mea-open-data?province=${encodeURIComponent(rec.province)}`));
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        meaDataByProvince.set(rec.province, { status: "error" });
        return;
      }
      meaDataByProvince.set(rec.province, {
        status: "done",
        datasets: Array.isArray(payload?.datasets) ? payload.datasets : [],
      });
      preserveDetailRender(rec);
    } catch {
      meaDataByProvince.set(rec.province, { status: "error" });
    }
  }

  function selectListing(id, opts = {}) {
    selectedId = id;
    const rec = DATA.listings.find((r) => r.id === id);
    if (!rec) return;
    renderDetail(rec);
    drawSelection(rec);
    const c = coordsOf(rec);
    if (c && !opts.fromMap) {
      map.setView([c.lat, c.lon], Math.max(map.getZoom(), 12), { animate: true });
    }
    document.querySelectorAll(".card").forEach((el) => el.classList.toggle("active", el.dataset.id === id));
    if (liveServer) {
      verifyFuelStations(rec);
      fetchMeaOpenData(rec);
    }
  }

  function showList() {
    selectedId = null;
    selectedStationKeys = new Set();
    $("panel").classList.remove("is-detail");
    $("detail").classList.remove("open");
    $("list").classList.remove("hidden");
    $("btn-back").style.display = "none";
    ringLayer && ringLayer.clearLayers();
    compLayer && compLayer.clearLayers();
    renderGlobalStations();
  }

  function toggleShort(id) {
    if (shortlist.has(id)) shortlist.delete(id);
    else shortlist.add(id);
    localStorage.setItem(SHORTLIST_KEY, JSON.stringify([...shortlist]));
  }

  /* ---------- compare & export ---------- */
  function openCompare() {
    const recs = [...shortlist].map((id) => DATA.listings.find((r) => r.id === id)).filter(Boolean).slice(0, 4);
    recs.sort((a, b) => (scored(b).overall || 0) - (scored(a).overall || 0));
    if (!recs.length) {
      $("compare-body").innerHTML = `<p class="empty">Star up to four sites, then compare them side by side.</p>`;
      $("compare-modal").classList.add("open");
      return;
    }
    const rows = [
      ["Suitability score", (r) => { const s = scored(r); return `${finiteNumber(s.overall) != null ? fmtNum(s.overall, 1) : "–"} (${s.band || "–"})`; }],
      ["Listing type", (r) => escapeHtml(ListingHelpers.listingTypeLabel(ListingHelpers.listingTypeOf(r), lang))],
      ["Data completeness", (r) => Math.round((scored(r).completeness || 0) * 100) + "%"],
      ["Province / district", (r) => [r.province_th || r.province, r.district].filter(Boolean).join(", ")],
      ["Asking price", (r) => fmtMoneyFull(val(r.price_thb))],
      ["Monthly lease", (r) => val(r.lease_price_thb) != null ? fmtMoneyFull(val(r.lease_price_thb)) + " / mo" : "Data not available"],
      ["Price per rai", (r) => fmtMoneyFull(val(r.price_per_rai))],
      ["Land area", (r) => r.area_display || fmtNum(val(r.area_rai), 2) + " rai"],
      ["Frontage", (r) => val(r.frontage_m) != null ? fmtNum(val(r.frontage_m), 1) + " m" : "Data not available"],
      ["Road", (r) => val(r.road?.name) || "Data not available"],
      ["Road type", (r) => val(r.road?.highway) || "Data not available"],
      ["Traffic proxy", (r) => r.traffic_potential?.band || "Data not available"],
      ["Competitors 1 / 3 / 5 / 10 km", (r) => ["km1","km3","km5","km10"].map((k) => r.competitors?.[k]?.count ?? "–").join(" / ")],
      ["Coordinates", (r) => { const c = coordsOf(r); return c ? `${c.lat.toFixed(5)}, ${c.lon.toFixed(5)} (${statusOf(r.coordinates)})` : "Data not available"; }],
      ["Source", (r) => r.source],
      ["Listing", (r) => `<a href="${escapeAttr(r.source_url)}" target="_blank" rel="noopener">Open</a>`],
    ];
    const head = `<tr><th></th>${recs.map((r) => `<th>${escapeHtml(r.title)}<div class="score-badge ${scored(r).band}" style="margin-top:6px">${finiteNumber(scored(r).overall) != null ? fmtNum(scored(r).overall, 1) : "–"}</div></th>`).join("")}</tr>`;
    const body = rows.map(([label, fn]) => `<tr><td class="row-label">${escapeHtml(label)}</td>${recs.map((r) => `<td>${fn(r)}</td>`).join("")}</tr>`).join("");
    $("compare-body").innerHTML = `<div style="overflow:auto"><table class="compare-table"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
    $("compare-modal").classList.add("open");
  }

  // Pinned the same way as Leaflet (unpkg + exact version). Fetched on the first Excel click.
  const XLSX_URL = "https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js";
  let xlsxPromise = null;

  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (xlsxPromise) return xlsxPromise;
    xlsxPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = XLSX_URL;
      script.async = true;
      script.onload = () => {
        if (window.XLSX) resolve(window.XLSX);
        else reject(new Error("Excel library loaded without XLSX"));
      };
      script.onerror = () => {
        xlsxPromise = null;
        script.remove();
        reject(new Error("Could not load Excel library"));
      };
      document.head.appendChild(script);
    });
    return xlsxPromise;
  }

  function exportRecords() {
    const recs = [...shortlist].map((id) => DATA.listings.find((r) => r.id === id)).filter(Boolean);
    return recs.length ? recs : filtered();
  }

  function buildExportRows(records) {
    return records.map((r) => ExportRows.listingExportRow(r, {
      score: scored(r),
      listingType: ListingHelpers.listingTypeOf(r),
      qualityFlags: ListingHelpers.qualityFlags(r),
    }));
  }

  function exportCsv() {
    const csv = ExportRows.toCsv(buildExportRows(exportRecords()));
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "gas-station-sites-shortlist.csv";
    a.click();
  }

  async function exportXlsx() {
    const btn = $("btn-export-xlsx");
    if (btn) btn.disabled = true;
    try {
      const XLSX = await loadXlsx();
      const model = ExportRows.exportSheetModel(buildExportRows(exportRecords()));
      const ws = XLSX.utils.aoa_to_sheet(model.aoa);
      model.links.forEach((link) => {
        const addr = XLSX.utils.encode_cell({ r: link.r, c: link.c });
        if (!ws[addr]) return;
        const hyperlink = { Target: link.target };
        if (link.tooltip) hyperlink.Tooltip = link.tooltip;
        ws[addr].l = hyperlink;
      });
      ws["!cols"] = model.cols;
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Shortlist");
      XLSX.writeFile(wb, "gas-station-sites-shortlist.xlsx");
    } catch (err) {
      console.error(err);
      window.alert("Could not export Excel. Check your connection and try again.");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ---------- populate & apply ---------- */
  function populateFilters() {
    const provinces = [...new Set(DATA.listings.map((r) => r.province).filter(Boolean))].sort();
    $("f-province").innerHTML = `<option value="">All</option>` + provinces.map((p) => {
      const th = DATA.listings.find((r) => r.province === p)?.province_th;
      return `<option value="${escapeAttr(p)}">${escapeHtml(th ? p + " — " + th : p)}</option>`;
    }).join("");
    const sources = [...new Set(DATA.listings.flatMap((r) => [r.source, ...(r.sources || [])]).filter(Boolean))].sort();
    sourceSet = new Set(sources);
    const sourceBox = $("f-source");
    if (sourceBox) {
      sourceBox.innerHTML = sources.map((s) => `<button type="button" class="chip on" data-source="${escapeAttr(s)}">${escapeHtml(s)}</button>`).join("");
    }
    renderFlagChips();
    fillDistricts();
  }
  function renderFlagChips() {
    const box = $("f-flags");
    if (!box) return;
    box.innerHTML = ListingHelpers.QUALITY_FLAGS.map((flag) => `<button type="button" class="chip${hiddenFlags.has(flag.id) ? " on" : ""}" data-flag="${flag.id}">${escapeHtml(ListingHelpers.qualityFlagLabel(flag.id, lang))}</button>`).join("");
  }
  function fillDistricts() {
    const prov = $("f-province").value;
    const dists = [...new Set(DATA.listings.filter((r) => !prov || r.province === prov).map((r) => r.district).filter(Boolean))].sort();
    const prev = $("f-district").value;
    $("f-district").innerHTML = `<option value="">All</option>` + dists.map((d) => `<option>${escapeHtml(d)}</option>`).join("");
    if (dists.includes(prev)) $("f-district").value = prev;
  }

  function renderWeights() {
    $("weight-sliders").innerHTML = Object.keys(SiteScore.DEFAULT_WEIGHTS).map((k) => `
      <div class="weight">
        <div class="top"><span>${escapeHtml(WEIGHT_LABELS[k])}</span><span id="w-out-${k}">${weights[k]}%</span></div>
        <input type="range" min="0" max="60" value="${weights[k]}" data-w="${k}" />
      </div>`).join("");
    $("weight-sliders").querySelectorAll("input").forEach((inp) => {
      inp.addEventListener("input", () => {
        weights[inp.dataset.w] = Number(inp.value);
        $("w-out-" + inp.dataset.w).textContent = inp.value + "%";
        apply();
        if (selectedId) {
          const rec = DATA.listings.find((r) => r.id === selectedId);
          if (rec) renderDetail(rec);
        }
      });
    });
  }

  function currentApplySig(f) {
    return JSON.stringify({
      ...f,
      roads: [...f.roads].sort(),
      sources: [...f.sources].sort(),
      hiddenFlags: [...f.hiddenFlags].sort(),
      weights,
      lang,
      shortlist: [...shortlist].sort(),
    });
  }

  function apply(opts = {}) {
    const f = currentFilters();
    const sig = currentApplySig(f);
    if (opts.skipIfUnchanged && sig === lastAppliedSig) return;
    lastAppliedSig = sig;
    const rows = filtered();
    renderList(rows);
    refreshMap(rows);
    if (selectedId && !rows.some((r) => r.id === selectedId)) showList();
  }

  function kpis() {
    const meta = DATA.meta || {};
    $("kpi-count").textContent = (meta.listings_count ?? DATA.listings.length).toLocaleString();
    const src = meta.sources || {};
    $("kpi-sources").textContent = Object.entries(src).map(([k, v]) => `${k} ${Number(v).toLocaleString()}`).join(" · ");
    $("kpi-provinces").textContent = meta.province_count ?? "–";
    const lt = meta.listing_types;
    const mappedLabel = meta.with_coordinates != null ? `${meta.with_coordinates.toLocaleString()} mapped` : "";
    const txLabel = lt && (lt.lease || lt.both) ? `${(lt.lease || 0).toLocaleString()} lease · ${(lt.both || 0).toLocaleString()} both` : "";
    $("kpi-mapped").textContent = [mappedLabel, txLabel].filter(Boolean).join(" · ");
    $("kpi-high").textContent = (meta.high_potential_count ?? "–").toLocaleString?.() || meta.high_potential_count;
    $("kpi-price").textContent = meta.average_price_per_rai != null ? fmtMoney(meta.average_price_per_rai) : "–";
    const ts = meta.generated_at;
    if (ts) {
      const d = new Date(ts);
      $("kpi-updated").textContent = isNaN(d) ? ts : d.toLocaleString("en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
    }
    if (meta.disclaimer) $("disclaimer").textContent = meta.disclaimer;
    if (!liveServer) applyStaticServerState();
  }

  function bind() {
    syncQuotaBanner();
    const dismissQuotaBtn = $("btn-dismiss-quota");
    if (dismissQuotaBtn) {
      dismissQuotaBtn.addEventListener("click", () => {
        gmpQuotaDismissed = true;
        syncQuotaBanner();
      });
    }

    const numericInputIds = new Set(["f-area-min","f-area-max","f-price-min","f-price-max","f-lease-min","f-lease-max","f-ppr-min","f-ppr-max","f-frontage","f-comp-max"]);
    ["f-listing-type","f-province","f-district","f-area-min","f-area-max","f-area-mode","f-price-min","f-price-max","f-lease-min","f-lease-max","f-ppr-min","f-ppr-max","f-frontage","f-traffic","f-comp-radius","f-comp-max","f-photos","f-verified","f-shortlist","f-mapped","f-hide-suspect","f-hide-flagged","f-q","f-sort","f-rings"].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener("change", () => {
        if (inputFilterTimer) { clearTimeout(inputFilterTimer); inputFilterTimer = null; }
        if (id === "f-province") fillDistricts();
        if (id === "f-rings") {
          if (selectedId) {
            const rec = DATA.listings.find((r) => r.id === selectedId);
            if (rec) drawSelection(rec);
          }
          return;
        }
        apply({ skipIfUnchanged: true });
      });
      el.addEventListener("input", () => {
        if (id === "f-score") $("f-score-out").textContent = el.value;
        if (id === "f-q" || numericInputIds.has(id)) {
          if (inputFilterTimer) clearTimeout(inputFilterTimer);
          inputFilterTimer = setTimeout(() => { inputFilterTimer = null; apply(); }, 100);
        }
      });
    });
    $("f-score").addEventListener("change", apply);
    $("f-score").addEventListener("input", () => { $("f-score-out").textContent = $("f-score").value; });
    $("f-road").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-road]");
      if (!chip) return;
      const r = chip.dataset.road;
      if (roadTypes.has(r)) roadTypes.delete(r); else roadTypes.add(r);
      chip.classList.toggle("on", roadTypes.has(r));
      apply();
    });
    const sourceBox = $("f-source");
    if (sourceBox) {
      sourceBox.addEventListener("click", (e) => {
        const chip = e.target.closest("[data-source]");
        if (!chip) return;
        const name = chip.dataset.source;
        if (sourceSet.has(name)) sourceSet.delete(name); else sourceSet.add(name);
        chip.classList.toggle("on", sourceSet.has(name));
        apply();
      });
    }
    const sourceAll = $("f-source-all");
    if (sourceAll) {
      sourceAll.addEventListener("click", () => {
        sourceBox.querySelectorAll("[data-source]").forEach((chip) => {
          sourceSet.add(chip.dataset.source);
          chip.classList.add("on");
        });
        apply();
      });
    }
    const sourceNone = $("f-source-none");
    if (sourceNone) {
      sourceNone.addEventListener("click", () => {
        sourceSet.clear();
        sourceBox.querySelectorAll("[data-source]").forEach((chip) => chip.classList.remove("on"));
        apply();
      });
    }
    const flagBox = $("f-flags");
    if (flagBox) {
      flagBox.addEventListener("click", (e) => {
        const chip = e.target.closest("[data-flag]");
        if (!chip) return;
        const id = chip.dataset.flag;
        if (hiddenFlags.has(id)) hiddenFlags.delete(id); else hiddenFlags.add(id);
        chip.classList.toggle("on", hiddenFlags.has(id));
        apply();
      });
    }
    $("list").addEventListener("click", (e) => {
      const star = e.target.closest("[data-star]");
      if (star) { e.stopPropagation(); toggleShort(star.dataset.star); apply(); return; }
      const card = e.target.closest(".card");
      if (card) selectListing(card.dataset.id);
    });
    $("btn-back").addEventListener("click", showList);
    $("btn-reset").addEventListener("click", () => {
      ["f-province","f-district","f-area-max","f-price-min","f-price-max","f-lease-min","f-lease-max","f-ppr-min","f-ppr-max","f-frontage","f-traffic","f-comp-max","f-q"].forEach((id) => { if ($(id)) $(id).value = ""; });
      if ($("f-listing-type")) $("f-listing-type").value = "sale";
      if ($("f-area-min")) $("f-area-min").value = "1";
      if ($("f-area-mode")) $("f-area-mode").value = "hide";
      $("f-comp-radius").value = "3";
      $("f-score").value = 0; $("f-score-out").textContent = "0";
      $("f-photos").checked = $("f-verified").checked = $("f-shortlist").checked = $("f-mapped").checked = false; if ($("f-hide-suspect")) $("f-hide-suspect").checked = false;
      if ($("f-hide-flagged")) $("f-hide-flagged").checked = false;
      roadTypes.clear();
      document.querySelectorAll("#f-road .chip").forEach((c) => c.classList.remove("on"));
      hiddenFlags.clear();
      renderFlagChips();
      document.querySelectorAll("#f-source [data-source]").forEach((chip) => {
        sourceSet.add(chip.dataset.source);
        chip.classList.add("on");
      });
      fillDistricts();
      apply();
    });
    $("btn-reset-weights").addEventListener("click", () => { weights = { ...SiteScore.DEFAULT_WEIGHTS }; renderWeights(); apply(); if (selectedId) renderDetail(DATA.listings.find((r) => r.id === selectedId)); });
    $("btn-export").addEventListener("click", exportCsv);
    const exportXlsxBtn = $("btn-export-xlsx");
    if (exportXlsxBtn) exportXlsxBtn.addEventListener("click", () => { exportXlsx(); });
    $("btn-compare").addEventListener("click", openCompare);
    $("btn-close-compare").addEventListener("click", () => $("compare-modal").classList.remove("open"));
    $("compare-modal").addEventListener("click", (e) => { if (e.target.id === "compare-modal") $("compare-modal").classList.remove("open"); });
    $("btn-filters").addEventListener("click", () => $("sidebar").classList.toggle("open"));
    $("btn-lang").addEventListener("click", () => { lang = lang === "en" ? "th" : "en"; localStorage.setItem(LANG_KEY, lang); applyI18n(); renderFlagChips(); apply(); renderGlobalStations(); if (!liveServer) applyStaticServerState(); if (selectedId) renderDetail(DATA.listings.find((r) => r.id === selectedId)); });
    $("btn-theme").addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(THEME_KEY, next);
    });
    document.querySelectorAll("[data-station-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-station-mode]").forEach((b) => b.classList.remove("on"));
        btn.classList.add("on");
        stationDisplayMode = btn.dataset.stationMode || "all";
        if (liveServer) setStationMsg("");
        else applyStaticServerState();
        if (selectedId) {
          const rec = DATA.listings.find((r) => r.id === selectedId);
          if (rec) {
            drawSelection(rec);
            return;
          }
        }
        renderGlobalStations();
      });
    });
    const verifyMapBtn = $("btn-verify-map-stations");
    if (verifyMapBtn) {
      verifyMapBtn.addEventListener("click", () => verifyVisibleStations());
    }
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme) document.documentElement.setAttribute("data-theme", savedTheme);
  }

  async function boot() {
    applyI18n();
    initMap();
    bind();
    renderWeights();
    $("list").innerHTML = `<div class="empty">Loading listings…</div>`;
    try {
      const [serverUp, data] = await Promise.all([detectLiveServer(), loadDataset()]);
      liveServer = serverUp;
      DATA = data;
    } catch (err) {
      $("list").innerHTML = `<div class="empty">Could not load listings (${escapeHtml(err.message)}). The page looks for data/listings.json, then data/listings.json.gz. Serve this folder over HTTP rather than opening the file directly.</div>`;
      return;
    }
    ALL_STATIONS = StationCatalog.collectKnownStations(DATA.listings);
    loadStationSessionCache();
    kpis();
    populateFilters();
    apply();
    renderGlobalStations();
    setTimeout(() => { try { map.invalidateSize(); renderGlobalStations(); } catch (e) {} }, 250);
    window.addEventListener("resize", () => { try { map.invalidateSize(); } catch (e) {} });
  }

  boot();
})();
