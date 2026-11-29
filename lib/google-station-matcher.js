const EARTH_RADIUS_M = 6371000;

export function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineMeters(lat1, lon1, lat2, lon2) {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2)
  ) {
    return Infinity;
  }
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

export function hasValidCoords(lat, lon) {
  if (lat === null || lat === undefined || lat === "" || lon === null || lon === undefined || lon === "") {
    return false;
  }
  const nLat = Number(lat);
  const nLon = Number(lon);
  return Number.isFinite(nLat) && Number.isFinite(nLon);
}

export function stationKey(station) {
  if (!hasValidCoords(station?.lat, station?.lon)) return "";
  return `${Number(station.lat).toFixed(5)},${Number(station.lon).toFixed(5)}`;
}

export function needsFuelVerification(station, identifyFn) {
  if (!station || typeof identifyFn !== "function") return false;
  if (!hasValidCoords(station.lat, station.lon)) {
    return false;
  }
  const identified = identifyFn(station);
  return identified?.id === "fuel";
}

export function extractDisplayName(place) {
  if (!place) return "";
  if (typeof place.displayName === "string") return place.displayName.trim();
  if (place.displayName && typeof place.displayName.text === "string") {
    return place.displayName.text.trim();
  }
  if (typeof place.name === "string" && !place.name.startsWith("places/")) {
    return place.name.trim();
  }
  return "";
}

/**
 * Group target fuel stations into spatial search centers so nearby generic pins
 * share a single Places Nearby Search request (preserving demo quota).
 */
export function buildSearchClusters(
  stations,
  { clusterRadiusMeters = 800, searchRadiusMeters = 1200, minSearchRadiusMeters = 450, maxClusters = 4 } = {}
) {
  const valid = (stations || [])
    .filter((s) => hasValidCoords(s?.lat, s?.lon))
    .map((s) => ({
      lat: Number(s.lat),
      lon: Number(s.lon),
      station: s,
    }));

  const clusters = [];
  for (const item of valid) {
    let assigned = null;
    let bestDist = Infinity;
    for (const c of clusters) {
      const d = haversineMeters(item.lat, item.lon, c.centerLat, c.centerLon);
      if (d <= clusterRadiusMeters && d < bestDist) {
        assigned = c;
        bestDist = d;
      }
    }
    if (assigned) {
      assigned.items.push(item);
      const n = assigned.items.length;
      assigned.centerLat = assigned.items.reduce((acc, x) => acc + x.lat, 0) / n;
      assigned.centerLon = assigned.items.reduce((acc, x) => acc + x.lon, 0) / n;
    } else {
      clusters.push({
        centerLat: item.lat,
        centerLon: item.lon,
        items: [item],
      });
    }
  }

  return clusters.slice(0, maxClusters).map((c) => {
    let maxOffset = 0;
    for (const item of c.items) {
      const d = haversineMeters(item.lat, item.lon, c.centerLat, c.centerLon);
      if (d > maxOffset) maxOffset = d;
    }
    const radius = Math.min(
      5000,
      Math.max(minSearchRadiusMeters, Math.round(maxOffset + (c.items.length === 1 ? 450 : searchRadiusMeters * 0.5)))
    );
    return {
      latitude: Number(c.centerLat.toFixed(6)),
      longitude: Number(c.centerLon.toFixed(6)),
      radius,
      count: c.items.length,
    };
  });
}

/**
 * Match unbranded ('fuel') stations one-to-one with closest Google Places gas_station results
 * within maxDistanceMeters. Re-classifies resolved names via identifyFn.
 */
export function matchStationsWithPlaces(
  stations,
  googlePlaces,
  identifyFn,
  { maxDistanceMeters = 350 } = {}
) {
  const stationList = Array.isArray(stations) ? stations : [];
  const placeList = Array.isArray(googlePlaces) ? googlePlaces : [];
  if (!stationList.length || !placeList.length) return [];

  const pairs = [];
  for (let si = 0; si < stationList.length; si++) {
    const st = stationList[si];
    if (!hasValidCoords(st?.lat, st?.lon)) continue;
    const sLat = Number(st.lat);
    const sLon = Number(st.lon);

    for (let pi = 0; pi < placeList.length; pi++) {
      const pl = placeList[pi];
      const rawPLat = pl?.location?.latitude ?? pl?.lat;
      const rawPLon = pl?.location?.longitude ?? pl?.lon;
      if (!hasValidCoords(rawPLat, rawPLon)) continue;
      const pLat = Number(rawPLat);
      const pLon = Number(rawPLon);

      const dist = haversineMeters(sLat, sLon, pLat, pLon);
      if (dist <= maxDistanceMeters) {
        pairs.push({ si, pi, dist });
      }
    }
  }

  pairs.sort((a, b) => a.dist - b.dist);

  const usedStations = new Set();
  const usedPlaces = new Set();
  const matches = [];

  for (const { si, pi, dist } of pairs) {
    if (usedStations.has(si) || usedPlaces.has(pi)) continue;
    const st = stationList[si];
    const pl = placeList[pi];
    const matchedName = extractDisplayName(pl);
    if (!matchedName) continue;

    usedStations.add(si);
    usedPlaces.add(pi);

    const resolvedBrand =
      typeof identifyFn === "function" ? identifyFn({ name: matchedName }) : { id: "fuel", label: "Fuel" };

    matches.push({
      key: stationKey(st),
      originalName: st.name || "fuel",
      matchedName,
      resolvedBrandId: resolvedBrand.id,
      resolvedBrandLabel: resolvedBrand.label,
      googlePlaceId: pl.id || null,
      googleMapsUri: pl.googleMapsUri || null,
      formattedAddress: pl.formattedAddress || null,
      businessStatus: pl.businessStatus || null,
      distanceMeters: Math.round(dist),
    });
  }

  return matches;
}

/**
 * Extract Google Maps grounding chunks (titles, Maps URIs, review snippets) from a Gemini response.
 */
export function extractGroundingChunks(response) {
  const rawChunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(rawChunks)) return [];

  const seenUris = new Set();
  const out = [];

  for (const chunk of rawChunks) {
    const maps = chunk?.maps;
    if (!maps || !maps.uri) continue;
    if (seenUris.has(maps.uri)) continue;
    seenUris.add(maps.uri);

    const snippets = Array.isArray(maps?.placeAnswerSources?.reviewSnippets)
      ? maps.placeAnswerSources.reviewSnippets
          .filter((r) => r && (r.googleMapsUri || r.author || r.reviewId))
          .map((r) => ({
            reviewId: r.reviewId || null,
            googleMapsUri: r.googleMapsUri || maps.uri,
            author: r.author || null,
          }))
      : [];

    out.push({
      title: maps.title || "Google Maps Place",
      uri: maps.uri,
      placeId: maps.placeId || null,
      reviewSnippets: snippets,
    });
  }

  return out;
}

/**
 * Convert Google Places gas_station results that did not match any existing input station
 * into verified station records for display on the map.
 */
export function buildDiscoveredStations(googlePlaces, matchedPlaceIds, identifyFn, bounds = null) {
  const places = Array.isArray(googlePlaces) ? googlePlaces : [];
  const matched = matchedPlaceIds instanceof Set ? matchedPlaceIds : new Set(matchedPlaceIds || []);
  const out = [];
  const seenKeys = new Set();

  for (const pl of places) {
    if (!pl) continue;
    if (pl.id && matched.has(pl.id)) continue;
    const rawLat = pl?.location?.latitude ?? pl?.lat;
    const rawLon = pl?.location?.longitude ?? pl?.lon;
    if (!hasValidCoords(rawLat, rawLon)) continue;
    const lat = Number(rawLat);
    const lon = Number(rawLon);
    if (
      bounds &&
      Number.isFinite(bounds.south) &&
      Number.isFinite(bounds.north) &&
      Number.isFinite(bounds.west) &&
      Number.isFinite(bounds.east)
    ) {
      if (lat < bounds.south || lat > bounds.north || lon < bounds.west || lon > bounds.east) {
        continue;
      }
    }
    const name = extractDisplayName(pl);
    if (!name) continue;
    const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const br = typeof identifyFn === "function" ? identifyFn({ name }) : { id: "fuel", label: "Fuel" };
    out.push({
      key,
      lat,
      lon,
      name,
      brandId: br.id,
      brand: br.id !== "fuel" ? br.label : null,
      googlePlaceId: pl.id || null,
      googleMapsUri: pl.googleMapsUri || null,
      formattedAddress: pl.formattedAddress || null,
      businessStatus: pl.businessStatus || null,
      google_verified: true,
    });
  }

  return out;
}

