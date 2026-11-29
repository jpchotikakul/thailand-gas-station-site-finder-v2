/* Brand identification and recognizable map logo icons for Thai fuel stations. */
(function (global) {
  const BRANDS = {
    ptt: {
      id: "ptt",
      label: "PTT",
      bg: "#ffffff",
      border: "#0052a5",
      pillBg: "#0052a5",
      pillColor: "#ffffff",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2.5C9.5 6.2 6.5 9.4 6.5 13.4a5.5 5.5 0 0 0 11 0c0-4-3-7.2-5.5-10.9Z" fill="#0052a5"/>
        <path d="M12.3 6.2c1.7 2.4 3.4 4.4 3.4 7a3.7 3.7 0 0 1-3.7 3.7c-1.1 0-2.1-.5-2.7-1.3 1.5-.1 2.9-1.2 3.1-3 .2-1.8-.6-3.7-.1-6.4Z" fill="#e1251b"/>
        <path d="M10.2 12.2c.6-.9 1.3-1.8 1.8-2.9.4 1.3.2 2.9-.7 3.8-.5.5-1.1.7-1.6.7.1-.6.2-1.1.5-1.6Z" fill="#38bdf8"/>
      </svg>`,
    },
    pt: {
      id: "pt",
      label: "PT",
      bg: "#009a44",
      border: "#ffd100",
      pillBg: "#007a36",
      pillColor: "#ffffff",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="4" fill="#009a44"/>
        <path d="M4.5 17.5h15" stroke="#ffd100" stroke-width="2" stroke-linecap="round"/>
        <text x="12" y="14.5" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="10.5" fill="#ffffff" letter-spacing="-0.5">PT</text>
      </svg>`,
    },
    bangchak: {
      id: "bangchak",
      label: "Bangchak",
      bg: "#008744",
      border: "#9be15d",
      pillBg: "#006b35",
      pillColor: "#ffffff",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 17.5C5 10.5 10.2 5.2 18.5 5c-.3 7.8-4.8 13-11.5 13-.7 0-1.4-.2-2-.5Z" fill="#8cc63f"/>
        <path d="M6.5 17.2c2.5-3.8 5.8-6.9 10.3-9.2-3.4 3.4-5.7 6.3-7.6 9.8-.9.1-1.9 0-2.7-.6Z" fill="#ffffff"/>
      </svg>`,
    },
    shell: {
      id: "shell",
      label: "Shell",
      bg: "#ffd500",
      border: "#dd1d21",
      pillBg: "#dd1d21",
      pillColor: "#ffd500",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4.2c-4.9 0-8.6 3.5-8.6 8 0 2.7 1.3 4.9 3.6 6.2l1.6 1.4h6.8l1.6-1.4c2.3-1.3 3.6-3.5 3.6-6.2 0-4.5-3.7-8-8.6-8Z" fill="#ffd500" stroke="#dd1d21" stroke-width="1.9" stroke-linejoin="round"/>
        <path d="M12 5.6v12.2M8.3 6.6l2.4 11.2M15.7 6.6l-2.4 11.2M5.5 9.2l4 8.6M18.5 9.2l-4 8.6" stroke="#dd1d21" stroke-width="1.35" stroke-linecap="round"/>
      </svg>`,
    },
    caltex: {
      id: "caltex",
      label: "Caltex",
      bg: "#ffffff",
      border: "#00579c",
      pillBg: "#e31837",
      pillColor: "#ffffff",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#ffffff" stroke="#00579c" stroke-width="2"/>
        <path d="M12 4.8l1.9 4.8 5.1.3-4 3.2 1.3 4.9-4.3-2.8-4.3 2.8 1.3-4.9-4-3.2 5.1-.3Z" fill="#e31837"/>
      </svg>`,
    },
    esso: {
      id: "esso",
      label: "Esso",
      bg: "#ffffff",
      border: "#004b87",
      pillBg: "#004b87",
      pillColor: "#ffffff",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <ellipse cx="12" cy="12" rx="9.5" ry="6.8" fill="#ffffff" stroke="#e31837" stroke-width="2.1"/>
        <text x="12" y="14.4" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="7" fill="#004b87" letter-spacing="-0.2">Esso</text>
      </svg>`,
    },
    susco: {
      id: "susco",
      label: "Susco",
      bg: "#ffffff",
      border: "#004c97",
      pillBg: "#004c97",
      pillColor: "#ffffff",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 15.5C6.5 8.5 11.5 5 19.5 4.5c-2 5.2-5.2 8.8-10.5 11H4Z" fill="#004c97"/>
        <path d="M6.5 18.5c3.5-2.8 7.5-4.4 13-4.8-1.5 3.2-4.8 5.3-9.5 5.3-1.3 0-2.4-.2-3.5-.5Z" fill="#e1251b"/>
        <circle cx="16.5" cy="8.5" r="2" fill="#facc15"/>
      </svg>`,
    },
    cosmo: {
      id: "cosmo",
      label: "Cosmo",
      bg: "#1d4ed8",
      border: "#f97316",
      pillBg: "#1e40af",
      pillColor: "#ffffff",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M16.5 7.5a6.5 6.5 0 1 0 0 9" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
        <circle cx="15.5" cy="12" r="2.3" fill="#f97316"/>
      </svg>`,
    },
    pure: {
      id: "pure",
      label: "Pure",
      bg: "#0f766e",
      border: "#5eead4",
      pillBg: "#0f766e",
      pillColor: "#ffffff",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.8C9 7.8 6.8 10.7 6.8 14a5.2 5.2 0 0 0 10.4 0c0-3.3-2.2-6.2-5.2-10.2Z" fill="#5eead4"/>
        <path d="M12 8.2c-1.5 2.1-2.5 3.7-2.5 5.5a2.5 2.5 0 0 0 5 0c0-1.8-1-3.4-2.5-5.5Z" fill="#ffffff"/>
      </svg>`,
    },
    petronas: {
      id: "petronas",
      label: "Petronas",
      bg: "#00a19c",
      border: "#ffffff",
      pillBg: "#007f7b",
      pillColor: "#ffffff",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.5C9.2 7.4 7 10.4 7 13.7a5 5 0 0 0 10 0c0-3.3-2.2-6.3-5-10.2Z" fill="#ffffff"/>
        <circle cx="12" cy="13.8" r="2.1" fill="#00a19c"/>
      </svg>`,
    },
    lpg: {
      id: "lpg",
      label: "LPG",
      bg: "#ea580c",
      border: "#fed7aa",
      pillBg: "#c2410c",
      pillColor: "#ffffff",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12.2 3.5c.3 3-1.4 4.7-2.6 6.3-1 1.3-1.6 2.6-1.6 4.2a4 4 0 0 0 8 0c0-2.6-1.4-4.7-3.8-10.5Z" fill="#ffffff"/>
        <path d="M12 11c-.8 1.2-1.4 2-1.4 3a1.6 1.6 0 0 0 3.2 0c0-1-.6-1.8-1.8-3Z" fill="#ea580c"/>
      </svg>`,
    },
    ngv: {
      id: "ngv",
      label: "NGV",
      bg: "#0284c7",
      border: "#bae6fd",
      pillBg: "#0369a1",
      pillColor: "#ffffff",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3.8C9.2 7.5 7.4 10.3 7.4 13.4a4.6 4.6 0 0 0 9.2 0c0-3.1-1.8-5.9-4.6-9.6Z" fill="#ffffff"/>
        <circle cx="12" cy="14" r="1.8" fill="#0284c7"/>
      </svg>`,
    },
    fuel: {
      id: "fuel",
      label: "Fuel",
      bg: "#334155",
      border: "#e2e8f0",
      pillBg: "#334155",
      pillColor: "#f8fafc",
      svg: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 19V6.5A1.5 1.5 0 0 1 6.5 5h6A1.5 1.5 0 0 1 14 6.5V19M4 19h11" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="7" y="7.5" width="5" height="4" rx="0.6" fill="#94a3b8"/>
        <path d="M14 9h2a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 0 3 0V9.5l-2-2" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
    },
  };

  function identify(stationOrText) {
    const raw =
      typeof stationOrText === "string"
        ? stationOrText
        : [stationOrText?.brand, stationOrText?.name].filter(Boolean).join(" ");
    const text = String(raw || "").trim();
    const low = text.toLowerCase();

    if (
      /\bp\s*t\s*t\b/.test(low) ||
      low.includes("ปตท") ||
      low.includes("ป.ต.ท") ||
      low.includes("พีทีที") ||
      low.includes("blueinnovation") ||
      low.includes("blue innovation") ||
      /\bjiffy\b/.test(low)
    ) {
      return BRANDS.ptt;
    }
    if (
      /\bp\s*t\b/.test(low) ||
      /\bptg\b/.test(low) ||
      low.includes("พีที") ||
      low.includes("พัที") ||
      low.includes("แมกซ์แคมป์")
    ) {
      return BRANDS.pt;
    }
    if (
      low.includes("bangchak") ||
      low.includes("banchak") ||
      low.includes("ban chak") ||
      low.includes("บางจาก") ||
      low.includes("inthanin") ||
      low.includes("อินทนิล")
    ) {
      return BRANDS.bangchak;
    }
    if (low.includes("shell") || low.includes("เชลล์") || low.includes("เชลส์")) {
      return BRANDS.shell;
    }
    if (low.includes("caltex") || low.includes("คาลเท็กซ์") || low.includes("คาลเทกซ์")) {
      return BRANDS.caltex;
    }
    if (low.includes("esso") || low.includes("เอสโซ่") || low.includes("เอสโซ")) {
      return BRANDS.esso;
    }
    if (low.includes("susco") || low.includes("ซัสโก้") || low.includes("ซัสโก") || low.includes("ซัสไก้")) {
      return BRANDS.susco;
    }
    if (low.includes("cosmo") || low.includes("คอสโม")) {
      return BRANDS.cosmo;
    }
    if (/\bpure\b/.test(low) || low.includes("เพียว")) {
      return BRANDS.pure;
    }
    if (low.includes("petronas") || low.includes("ปิโตรนาส")) {
      return BRANDS.petronas;
    }
    if (
      /\blpg\b/.test(low) ||
      /\bl\s*p\s*gas\b/.test(low) ||
      low.includes("แอลพีจี") ||
      low.includes("แอล พี จี") ||
      low.includes("สยามแก๊ส") ||
      low.includes("siamgas") ||
      low.includes("siam gas") ||
      low.includes("เวิลด์แก๊ส") ||
      low.includes("worldgas") ||
      low.includes("world gas") ||
      low.includes("ยูนิคแก๊ส") ||
      low.includes("unique gas") ||
      low.includes("แก๊ส") ||
      low.includes("tokico")
    ) {
      return BRANDS.lpg;
    }
    if (/\bngv\b/.test(low) || low.includes("เอ็นจีวี")) {
      return BRANDS.ngv;
    }
    return BRANDS.fuel;
  }

  function markerHtml(brand, station) {
    const b = brand || BRANDS.fuel;
    const alt = station?.brand || station?.name || b.label;
    const verified = Boolean(station?.google_verified);
    return (
      `<div class="comp-brand-marker${verified ? " is-gmaps-verified" : ""}" data-brand="${b.id}" data-verified="${verified ? "google" : "osm"}" aria-label="${escapeAttr(alt)}">` +
        `<span class="comp-brand-badge" style="background:${b.bg};border-color:${b.border}">${b.svg}${verified ? `<span class="comp-gmaps-dot" title="Verified via Google Maps">✓</span>` : ""}</span>` +
        `<span class="comp-brand-tag" style="background:${b.pillBg};color:${b.pillColor}">${b.label}</span>` +
      `</div>`
    );
  }

  function escapeAttr(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function leafletIcon(L, station) {
    const brand = identify(station);
    return L.divIcon({
      className: "comp-div-icon",
      html: markerHtml(brand, station),
      iconSize: [44, 32],
      iconAnchor: [22, 11],
      tooltipAnchor: [0, -11],
    });
  }

  const api = { BRANDS, identify, markerHtml, leafletIcon };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.StationBrands = api;
})(typeof window !== "undefined" ? window : globalThis);
