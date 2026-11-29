/* Global fuel station catalog, Google Maps verification merging, and viewport filtering. */
(function (global) {
  function validLatLon(lat, lon) {
    if (lat === null || lat === undefined || lat === "" || lon === null || lon === undefined || lon === "") {
      return null;
    }
    const nLat = Number(lat);
    const nLon = Number(lon);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLon)) return null;
    if (nLat < -90 || nLat > 90 || nLon < -180 || nLon > 180) return null;
    return { lat: nLat, lon: nLon };
  }

  function stationKey(station) {
    const coords = validLatLon(station?.lat, station?.lon);
    if (!coords) return "";
    return `${coords.lat.toFixed(5)},${coords.lon.toFixed(5)}`;
  }

  function isGenericName(name) {
    const t = String(name || "").trim().toLowerCase();
    return !t || t === "fuel" || t === "gas station" || t === "petrol station" || t === "minipump";
  }

  function stationFromRaw(raw, key, coords) {
    return {
      key,
      lat: coords.lat,
      lon: coords.lon,
      name: raw?.name ? String(raw.name) : "fuel",
      brand: raw?.brand ? String(raw.brand) : null,
      original_name: raw?.original_name ? String(raw.original_name) : null,
      source: raw?.google_verified ? (raw.source || "google_maps") : (raw?.source || "osm"),
      google_verified: Boolean(raw?.google_verified),
      google_checked: Boolean(raw?.google_checked || raw?.google_verified),
      google_place_id: raw?.google_place_id || raw?.googlePlaceId || null,
      google_maps_uri: raw?.google_maps_uri || raw?.googleMapsUri || null,
      google_address: raw?.google_address || raw?.formattedAddress || null,
      business_status: raw?.business_status || raw?.businessStatus || null,
    };
  }

  function mergeIntoEntry(target, incoming) {
    if (!target || !incoming) return;
    if (!target.brand && incoming.brand) target.brand = incoming.brand;
    if (isGenericName(target.name) && !isGenericName(incoming.name)) {
      target.name = incoming.name;
    }
    if (incoming.google_verified && !target.google_verified) {
      if (!target.original_name) target.original_name = target.name;
      if (incoming.name) target.name = incoming.name;
      if (incoming.brand) target.brand = incoming.brand;
      target.google_verified = true;
      target.google_checked = true;
      target.google_place_id = incoming.google_place_id || incoming.googlePlaceId || target.google_place_id;
      target.google_maps_uri = incoming.google_maps_uri || incoming.googleMapsUri || target.google_maps_uri;
      target.google_address = incoming.google_address || incoming.formattedAddress || target.google_address;
      target.business_status = incoming.business_status || incoming.businessStatus || target.business_status;
    }
  }

  function collectKnownStations(listings) {
    const byKey = new Map();
    const list = Array.isArray(listings) ? listings : [];

    for (const rec of list) {
      const comp = rec?.competitors;
      if (!comp) continue;
      for (const bucketKey of ["km10", "km5", "km3", "km1"]) {
        const arr = comp[bucketKey]?.stations;
        if (!Array.isArray(arr)) continue;
        for (const raw of arr) {
          const coords = validLatLon(raw?.lat, raw?.lon);
          if (!coords) continue;
          const key = `${coords.lat.toFixed(5)},${coords.lon.toFixed(5)}`;
          const existing = byKey.get(key);
          if (!existing) {
            byKey.set(key, stationFromRaw(raw, key, coords));
          } else {
            mergeIntoEntry(existing, raw);
          }
        }
      }
    }

    return Array.from(byKey.values());
  }

  function applyMatchToStation(st, m, identifyFn) {
    if (!st || !m) return false;
    const wasVerified = Boolean(st.google_verified);
    if (!st.original_name) st.original_name = st.name;
    if (m.matchedName) st.name = m.matchedName;

    let brandId = m.resolvedBrandId;
    let brandLabel = m.resolvedBrandLabel;
    if ((!brandId || !brandLabel) && typeof identifyFn === "function") {
      const br = identifyFn({ name: m.matchedName, brand: st.brand });
      brandId = br?.id;
      brandLabel = br?.label;
    }
    if (brandId && brandId !== "fuel" && brandLabel) {
      st.brand = brandLabel;
    }

    st.google_verified = true;
    st.google_checked = true;
    st.google_place_id = m.googlePlaceId || st.google_place_id || null;
    st.google_maps_uri = m.googleMapsUri || st.google_maps_uri || null;
    st.google_address = m.formattedAddress || st.google_address || null;
    st.business_status = m.businessStatus || st.business_status || null;
    return !wasVerified;
  }

  function mergeGoogleResults(catalog, payload = {}, identifyFn) {
    const list = Array.isArray(catalog) ? catalog : [];
    const matches = Array.isArray(payload?.matches) ? payload.matches : [];
    const discoveredStations = Array.isArray(payload?.discoveredStations) ? payload.discoveredStations : [];
    const listings = Array.isArray(payload?.listings) ? payload.listings : [];
    const checkedKeys = Array.isArray(payload?.checkedKeys) ? payload.checkedKeys : [];

    const byKey = new Map();
    const byPlaceId = new Map();
    for (const s of list) {
      const k = s.key || stationKey(s);
      if (k) {
        s.key = k;
        byKey.set(k, s);
      }
      if (s.google_place_id) {
        byPlaceId.set(s.google_place_id, s);
      }
    }

    for (const k of checkedKeys) {
      const st = byKey.get(k);
      if (st) st.google_checked = true;
    }

    const matchByKey = new Map();
    let updatedCount = 0;
    for (const m of matches) {
      if (!m?.key) continue;
      matchByKey.set(m.key, m);
      const st = byKey.get(m.key);
      if (st) {
        if (applyMatchToStation(st, m, identifyFn)) updatedCount += 1;
        if (st.google_place_id) byPlaceId.set(st.google_place_id, st);
      }
    }

    let addedCount = 0;
    for (const d of discoveredStations) {
      const coords = validLatLon(d?.lat, d?.lon);
      if (!coords) continue;
      const key = d.key || `${coords.lat.toFixed(5)},${coords.lon.toFixed(5)}`;
      const pid = d.googlePlaceId || d.google_place_id || null;

      if (pid && byPlaceId.has(pid)) {
        const existing = byPlaceId.get(pid);
        if (!existing.google_verified) {
          existing.google_verified = true;
          updatedCount += 1;
        }
        continue;
      }

      if (byKey.has(key)) {
        const existing = byKey.get(key);
        const changed = applyMatchToStation(
          existing,
          {
            key,
            matchedName: d.name || existing.name,
            resolvedBrandId: d.brandId,
            resolvedBrandLabel: d.brand,
            googlePlaceId: pid,
            googleMapsUri: d.googleMapsUri || d.google_maps_uri || null,
            formattedAddress: d.formattedAddress || d.google_address || null,
            businessStatus: d.businessStatus || d.business_status || null,
          },
          identifyFn
        );
        if (changed) updatedCount += 1;
        if (pid) byPlaceId.set(pid, existing);
        continue;
      }

      let brand = d.brand || null;
      if (!brand && typeof identifyFn === "function") {
        const br = identifyFn({ name: d.name });
        if (br && br.id !== "fuel") brand = br.label;
      }

      const entry = {
        key,
        lat: coords.lat,
        lon: coords.lon,
        name: d.name || brand || "Gas station",
        brand,
        original_name: null,
        source: "google_maps",
        google_verified: true,
        google_checked: true,
        google_place_id: pid,
        google_maps_uri: d.googleMapsUri || d.google_maps_uri || null,
        google_address: d.formattedAddress || d.google_address || null,
        business_status: d.businessStatus || d.business_status || null,
      };
      list.push(entry);
      byKey.set(key, entry);
      if (pid) byPlaceId.set(pid, entry);
      addedCount += 1;
    }

    if (listings.length && (matchByKey.size || checkedKeys.length)) {
      const checkedSet = new Set(checkedKeys);
      for (const rec of listings) {
        const comp = rec?.competitors;
        if (!comp) continue;
        for (const bucketKey of ["km10", "km5", "km3", "km1"]) {
          const arr = comp[bucketKey]?.stations;
          if (!Array.isArray(arr)) continue;
          for (const st of arr) {
            const k = stationKey(st);
            if (!k) continue;
            if (checkedSet.has(k)) st.google_checked = true;
            const m = matchByKey.get(k);
            if (m) applyMatchToStation(st, m, identifyFn);
          }
        }
      }
    }

    const totalVerified = list.reduce((acc, s) => acc + (s.google_verified ? 1 : 0), 0);
    return { updatedCount, addedCount, totalKnown: list.length, totalVerified };
  }

  function inBounds(station, bounds) {
    if (!bounds) return true;
    return (
      station.lat >= bounds.south &&
      station.lat <= bounds.north &&
      station.lon >= bounds.west &&
      station.lon <= bounds.east
    );
  }

  function filterStations(stations, { mode = "all", bounds = null } = {}) {
    const list = Array.isArray(stations) ? stations : [];
    let totalVerified = 0;
    let inViewKnown = 0;
    let inViewVerified = 0;
    const items = [];
    const inViewAll = [];

    for (const s of list) {
      if (s.google_verified) totalVerified += 1;
      const inside = inBounds(s, bounds);
      if (inside) {
        inViewKnown += 1;
        if (s.google_verified) inViewVerified += 1;
        inViewAll.push(s);
      }
      if (mode === "off") continue;
      if (mode === "verified" && !s.google_verified) continue;
      if (bounds && !inside) continue;
      items.push(s);
    }

    return {
      totalKnown: list.length,
      totalVerified,
      inViewKnown,
      inViewVerified,
      inViewUnverified: inViewKnown - inViewVerified,
      inViewAll,
      items,
    };
  }

  const api = {
    stationKey,
    collectKnownStations,
    mergeGoogleResults,
    filterStations,
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.StationCatalog = api;
})(typeof window !== "undefined" ? window : globalThis);
