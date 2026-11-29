import express from "express";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import "./docs/js/brands.js";
import {
  buildDiscoveredStations,
  buildSearchClusters,
  extractGroundingChunks,
  hasValidCoords,
  haversineMeters,
  matchStationsWithPlaces,
  needsFuelVerification,
} from "./lib/google-station-matcher.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = path.join(__dirname, "docs");
const LISTINGS_PATH = path.join(DOCS_DIR, "data", "listings.json");
const LISTINGS_GZ_PATH = path.join(DOCS_DIR, "data", "listings.json.gz");
const UPSTREAM_LISTINGS_URL =
  "https://piyaster11.github.io/thailand-gas-station-site-finder/data/listings.json";
const PORT =
  process.env.NGINX_PORT && process.env.PORT === process.env.NGINX_PORT
    ? Number(process.env.DEFAULT_APP_PORT) || 3000
    : Number(process.env.PORT) || Number(process.env.DEFAULT_APP_PORT) || 3000;
const GMP_SOLUTION_ID = "gmp_mcp_codeassist_v1_aistudio";
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;

let restoreListingsPromise = null;

async function ensureListingsData() {
  if (fs.existsSync(LISTINGS_PATH)) return true;
  if (restoreListingsPromise) return restoreListingsPromise;

  restoreListingsPromise = (async () => {
    try {
      await fs.promises.mkdir(path.dirname(LISTINGS_PATH), { recursive: true });

      if (fs.existsSync(LISTINGS_GZ_PATH)) {
        const gzBuf = await fs.promises.readFile(LISTINGS_GZ_PATH);
        const rawBuf = await new Promise((resolve, reject) => {
          zlib.gunzip(gzBuf, (err, out) => (err ? reject(err) : resolve(out)));
        });
        const tmpPath = `${LISTINGS_PATH}.tmp`;
        await fs.promises.writeFile(tmpPath, rawBuf);
        await fs.promises.rename(tmpPath, LISTINGS_PATH);
        console.log("Restored docs/data/listings.json from listings.json.gz");
        return true;
      }

      const upstream = await fetch(UPSTREAM_LISTINGS_URL, {
        signal: AbortSignal.timeout(20000),
      });
      if (!upstream.ok) {
        throw new Error(`Upstream returned HTTP ${upstream.status}`);
      }
      const rawBuf = Buffer.from(await upstream.arrayBuffer());
      const tmpPath = `${LISTINGS_PATH}.tmp`;
      await fs.promises.writeFile(tmpPath, rawBuf);
      await fs.promises.rename(tmpPath, LISTINGS_PATH);

      const gzBuf = await new Promise((resolve, reject) => {
        zlib.gzip(rawBuf, { level: 9 }, (err, out) => (err ? reject(err) : resolve(out)));
      });
      const tmpGz = `${LISTINGS_GZ_PATH}.tmp`;
      await fs.promises.writeFile(tmpGz, gzBuf);
      await fs.promises.rename(tmpGz, LISTINGS_GZ_PATH);
      console.log("Downloaded and cached docs/data/listings.json");
      return true;
    } catch (err) {
      console.error("Failed to restore docs/data/listings.json:", err);
      return false;
    } finally {
      restoreListingsPromise = null;
    }
  })();

  return restoreListingsPromise;
}

const StationBrands = globalThis.StationBrands;
const app = express();
app.use(express.json({ limit: "256kb" }));

// Same-origin (AI Studio, `npm start`) needs no CORS. Set CORS_ORIGIN when a
// static host such as GitHub Pages should call this server. Comma-separated
// origins, or "*" to echo the request origin. Credentials are not used.
const CORS_ORIGIN = (process.env.CORS_ORIGIN || "").trim();
if (CORS_ORIGIN) {
  const allowedOrigins = new Set(
    CORS_ORIGIN.split(",").map((item) => item.trim()).filter(Boolean)
  );
  app.use((req, res, next) => {
    if (req.path !== "/health" && !req.path.startsWith("/api/")) return next();
    const origin = req.headers.origin || "";
    const allowAny = allowedOrigins.has("*");
    if (origin && (allowAny || allowedOrigins.has(origin))) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
      res.setHeader("Access-Control-Max-Age", "600");
    }
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
}

const nearbyCache = new Map();
const groundingCache = new Map();
const evCache = new Map();
const meaCache = new Map();

function setBoundedCache(cache, key, value) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = cache.keys().next().value;
    if (firstKey !== undefined) cache.delete(firstKey);
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
}

function getBoundedCache(cache, key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function getMapsApiKey() {
  return (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.MAPS_API_KEY ||
    process.env.GMP_API_KEY ||
    process.env.GOOGLE_MAPS_PLATFORM_API_KEY ||
    ""
  ).trim();
}

async function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;
  const { GoogleGenAI } = await import("@google/genai");
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/maps-status", (_req, res) => {
  res.json({
    placesConfigured: Boolean(getMapsApiKey()),
    geminiConfigured: Boolean((process.env.GEMINI_API_KEY || "").trim()),
    meaOpenDataAvailable: true,
  });
});

app.post("/api/nearby-ev-chargers", async (req, res) => {
  const lat = Number(req.body?.lat);
  const lon = Number(req.body?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: { status: "INVALID_ARGUMENT", message: "Valid coordinates are required." } });
  }
  const mapsKey = getMapsApiKey();
  if (!mapsKey) {
    return res.status(503).json({
      error: { status: "UNCONFIGURED", message: "Google Maps API key is not configured on the server." },
    });
  }
  const cacheKey = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const cached = getBoundedCache(evCache, cacheKey);
  if (cached) return res.json({ ...cached, cached: true });

  try {
    const upstream = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
      method: "POST",
      signal: AbortSignal.timeout(12000),
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": mapsKey,
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri,places.businessStatus",
        "X-Goog-Maps-Solution-ID": GMP_SOLUTION_ID,
      },
      body: JSON.stringify({
        includedTypes: ["electric_vehicle_charging_station"],
        maxResultCount: 10,
        rankPreference: "DISTANCE",
        locationRestriction: {
          circle: { center: { latitude: lat, longitude: lon }, radius: 5000 },
        },
      }),
    });
    const payload = await upstream.json().catch(() => ({}));
    if (upstream.status === 429 || payload?.error?.status === "RESOURCE_EXHAUSTED") {
      return res.status(429).json({
        quotaExceeded: true,
        error: { status: "RESOURCE_EXHAUSTED", message: payload?.error?.message || "Google Maps quota exceeded." },
      });
    }
    if (!upstream.ok) {
      return res.status(upstream.status >= 400 ? upstream.status : 502).json({
        error: { status: payload?.error?.status || "UPSTREAM_ERROR", message: payload?.error?.message || `Places API HTTP ${upstream.status}` },
      });
    }
    const chargers = (Array.isArray(payload?.places) ? payload.places : []).map((p) => {
      const pLat = Number(p?.location?.latitude);
      const pLon = Number(p?.location?.longitude);
      const distKm = Number.isFinite(pLat) && Number.isFinite(pLon)
        ? Math.round((haversineMeters(lat, lon, pLat, pLon) / 1000) * 100) / 100
        : null;
      return {
        id: p.id || null,
        name: p?.displayName?.text || "EV Charging Station",
        address: p?.formattedAddress || null,
        googleMapsUri: p?.googleMapsUri || null,
        lat: pLat,
        lon: pLon,
        distance_km: distKm,
      };
    });
    const result = { chargers, source: "google_places_ev" };
    setBoundedCache(evCache, cacheKey, result);
    return res.json(result);
  } catch (err) {
    return res.status(502).json({
      error: { status: "NETWORK_ERROR", message: err?.message || "Failed to fetch EV charging stations." },
    });
  }
});

app.get("/api/mea-open-data", async (req, res) => {
  const province = String(req.query?.province || "").trim();
  const meaTermMap = {
    Bangkok: "กรุงเทพมหานคร",
    Nonthaburi: "นนทบุรี",
    "Samut Prakan": "สมุทรปราการ",
  };
  const queryTerm = meaTermMap[province];
  if (!queryTerm) {
    return res.json({
      covered: false,
      province,
      message: "MEA Open Data covers Bangkok, Nonthaburi, and Samut Prakan.",
      datasets: [],
    });
  }

  const cached = getBoundedCache(meaCache, queryTerm);
  if (cached) return res.json({ ...cached, cached: true });

  try {
    const apiUrl = `https://opendata.mea.or.th/api/3/action/package_search?q=${encodeURIComponent(queryTerm)}&rows=6`;
    const upstream = await fetch(apiUrl, {
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "ThailandGasStationSiteFinder/1.0" },
    });
    if (!upstream.ok) {
      throw new Error(`MEA Open Data returned HTTP ${upstream.status}`);
    }
    const json = await upstream.json();
    const datasets = (json?.result?.results || []).slice(0, 4).map((pkg) => ({
      id: pkg.name,
      title: pkg.title,
      url: `https://opendata.mea.or.th/dataset/${pkg.name}`,
      formats: [...new Set((pkg.resources || []).map((r) => r.format).filter(Boolean))],
      modified: pkg.metadata_modified || null,
    }));
    const result = {
      covered: true,
      province,
      source: "MEA Open Data (opendata.mea.or.th)",
      datasets,
    };
    setBoundedCache(meaCache, queryTerm, result);
    return res.json(result);
  } catch (err) {
    return res.status(502).json({
      error: { status: "UPSTREAM_ERROR", message: err?.message || "Failed to query MEA Open Data." },
    });
  }
});

app.post("/api/verify-fuel-stations", async (req, res) => {
  const stations = Array.isArray(req.body?.stations) ? req.body.stations : [];
  const includeAllBrands = Boolean(req.body?.includeAllBrands);
  const rawViewport = req.body?.viewport && typeof req.body.viewport === "object" ? req.body.viewport : null;

  const targetStations = stations
    .filter((s) =>
      includeAllBrands
        ? hasValidCoords(s?.lat, s?.lon)
        : needsFuelVerification(s, StationBrands.identify)
    )
    .slice(0, includeAllBrands ? 60 : 20);

  const hasViewportCenter =
    rawViewport &&
    Number.isFinite(Number(rawViewport.centerLat)) &&
    Number.isFinite(Number(rawViewport.centerLon));

  if (!targetStations.length && !hasViewportCenter) {
    return res.json({
      checkedCount: 0,
      matchedCount: 0,
      rebrandedCount: 0,
      discoveredCount: 0,
      matches: [],
      discoveredStations: [],
      source: "none",
    });
  }

  const mapsKey = getMapsApiKey();
  if (!mapsKey) {
    return res.status(503).json({
      error: {
        status: "UNCONFIGURED",
        message: "Google Maps API key is not configured on the server.",
      },
    });
  }

  let clusters = targetStations.length
    ? buildSearchClusters(targetStations, {
        clusterRadiusMeters: includeAllBrands ? 1800 : 800,
        searchRadiusMeters: includeAllBrands ? 2500 : 1200,
        minSearchRadiusMeters: includeAllBrands ? 1200 : 500,
        maxClusters: 4,
      })
    : [];

  if (!clusters.length && hasViewportCenter) {
    const rawR = Number(rawViewport.radiusMeters);
    const radius = Number.isFinite(rawR) ? Math.min(15000, Math.max(800, Math.round(rawR))) : 3500;
    clusters = [
      {
        latitude: Number(Number(rawViewport.centerLat).toFixed(6)),
        longitude: Number(Number(rawViewport.centerLon).toFixed(6)),
        radius,
        count: 0,
      },
    ];
  }

  const placesById = new Map();
  let cacheHits = 0;

  try {
    for (const cluster of clusters) {
      const cacheKey = `${cluster.latitude.toFixed(4)},${cluster.longitude.toFixed(4)},${cluster.radius}`;
      let places = getBoundedCache(nearbyCache, cacheKey);

      if (places) {
        cacheHits += 1;
      } else {
        const upstream = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
          method: "POST",
          signal: AbortSignal.timeout(15000),
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": mapsKey,
            "X-Goog-FieldMask":
              "places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri,places.businessStatus",
            "X-Goog-Maps-Solution-ID": GMP_SOLUTION_ID,
          },
          body: JSON.stringify({
            includedTypes: ["gas_station"],
            maxResultCount: 20,
            rankPreference: "DISTANCE",
            locationRestriction: {
              circle: {
                center: {
                  latitude: cluster.latitude,
                  longitude: cluster.longitude,
                },
                radius: cluster.radius,
              },
            },
          }),
        });

        const payload = await upstream.json().catch(() => ({}));
        if (upstream.status === 429 || payload?.error?.status === "RESOURCE_EXHAUSTED") {
          return res.status(429).json({
            quotaExceeded: true,
            error: {
              status: "RESOURCE_EXHAUSTED",
              message: payload?.error?.message || "Google Maps Platform quota exceeded.",
            },
          });
        }

        if (!upstream.ok) {
          return res.status(upstream.status >= 400 ? upstream.status : 502).json({
            error: {
              status: payload?.error?.status || "UPSTREAM_ERROR",
              message: payload?.error?.message || `Places API returned HTTP ${upstream.status}`,
            },
          });
        }

        places = Array.isArray(payload?.places) ? payload.places : [];
        setBoundedCache(nearbyCache, cacheKey, places);
      }

      for (const p of places) {
        if (p?.id && !placesById.has(p.id)) {
          placesById.set(p.id, p);
        }
      }
    }

    const allPlaces = Array.from(placesById.values());
    const matches = matchStationsWithPlaces(
      targetStations,
      allPlaces,
      StationBrands.identify,
      { maxDistanceMeters: 420 }
    );

    const matchedPlaceIds = new Set(matches.map((m) => m.googlePlaceId).filter(Boolean));
    const bounds =
      rawViewport &&
      Number.isFinite(Number(rawViewport.south)) &&
      Number.isFinite(Number(rawViewport.north)) &&
      Number.isFinite(Number(rawViewport.west)) &&
      Number.isFinite(Number(rawViewport.east))
        ? {
            south: Number(rawViewport.south),
            north: Number(rawViewport.north),
            west: Number(rawViewport.west),
            east: Number(rawViewport.east),
          }
        : null;

    const discoveredStations = buildDiscoveredStations(
      allPlaces,
      matchedPlaceIds,
      StationBrands.identify,
      bounds
    );

    const rebrandedCount = matches.filter((m) => m.resolvedBrandId !== "fuel").length;

    return res.json({
      checkedCount: targetStations.length,
      matchedCount: matches.length,
      rebrandedCount,
      discoveredCount: discoveredStations.length,
      matches,
      discoveredStations,
      clustersSearched: clusters.length,
      cacheHits,
      source: "google_places",
    });
  } catch (err) {
    console.error("Error in /api/verify-fuel-stations:", err);
    return res.status(502).json({
      error: {
        status: "NETWORK_ERROR",
        message: err?.message || "Failed to contact Google Places API.",
      },
    });
  }
});

app.post("/api/site-maps-grounding", async (req, res) => {
  const lat = Number(req.body?.lat);
  const lon = Number(req.body?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: { status: "INVALID_ARGUMENT", message: "Valid coordinates are required." } });
  }

  let ai = null;
  try {
    ai = await getGeminiClient();
  } catch (err) {
    console.error("Failed to initialize Gemini client:", err);
  }
  const mapsKey = getMapsApiKey();
  const title = String(req.body?.title || "Candidate land site").slice(0, 180);
  const locationLabel = [req.body?.district, req.body?.province].filter(Boolean).join(", ");
  const fuelHints = Array.isArray(req.body?.fuelStations)
    ? req.body.fuelStations
        .filter((s) => s && Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lon)))
        .slice(0, 8)
        .map((s) => `- (${Number(s.lat).toFixed(5)}, ${Number(s.lon).toFixed(5)}) ${s.distance_km ?? "?"} km away, OSM label: "${s.name || "fuel"}"`)
        .join("\n")
    : "";

  const cacheKey = `${lat.toFixed(4)},${lon.toFixed(4)},${ai ? "gemini" : "places"}`;
  const cached = getBoundedCache(groundingCache, cacheKey);
  if (cached) {
    return res.json({ ...cached, cached: true });
  }

  if (!ai) {
    if (!mapsKey) {
      return res.status(503).json({
        error: {
          status: "UNCONFIGURED",
          message: "Set GEMINI_API_KEY in Settings > Secrets or enable Google Maps Platform to inspect this site.",
        },
      });
    }

    try {
      const upstream = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": mapsKey,
          "X-Goog-FieldMask":
            "places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri,places.businessStatus",
          "X-Goog-Maps-Solution-ID": GMP_SOLUTION_ID,
        },
        body: JSON.stringify({
          includedPrimaryTypes: ["gas_station"],
          maxResultCount: 10,
          rankPreference: "DISTANCE",
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lon },
              radius: 5000,
            },
          },
        }),
      });

      const payload = await upstream.json().catch(() => ({}));
      if (upstream.status === 429 || payload?.error?.status === "RESOURCE_EXHAUSTED") {
        return res.status(429).json({
          quotaExceeded: true,
          error: {
            status: "RESOURCE_EXHAUSTED",
            message: payload?.error?.message || "Google Maps Platform quota exceeded.",
          },
        });
      }
      if (!upstream.ok) {
        return res.status(upstream.status >= 400 ? upstream.status : 502).json({
          error: {
            status: payload?.error?.status || "UPSTREAM_ERROR",
            message: payload?.error?.message || `Places API returned HTTP ${upstream.status}`,
          },
        });
      }

      const places = Array.isArray(payload?.places) ? payload.places : [];
      const lines = places.slice(0, 8).map((p) => {
        const name = p?.displayName?.text || "Gas station";
        const brand = StationBrands.identify({ name });
        const addr = p?.formattedAddress ? ` — ${p.formattedAddress}` : "";
        return `- **${brand.label}**: ${name}${addr}`;
      });
      const text = places.length
        ? `**Google Maps Nearby Fuel Stations (within 5 km of site)**\n${lines.join("\n")}`
        : "No gas stations were returned within 5 km on Google Maps Places Nearby Search.";
      const groundingChunks = places
        .filter((p) => p?.googleMapsUri)
        .map((p) => ({
          title: p?.displayName?.text || "Google Maps Place",
          uri: p.googleMapsUri,
          placeId: p.id || null,
          reviewSnippets: [],
        }));

      const result = {
        mode: "google_places_nearby",
        text,
        groundingChunks,
      };
      setBoundedCache(groundingCache, cacheKey, result);
      return res.json(result);
    } catch (err) {
      return res.status(502).json({
        error: {
          status: "NETWORK_ERROR",
          message: err?.message || "Failed to contact Google Places API.",
        },
      });
    }
  }

  const prompt = [
    `Analyze the gas and service station site context near ${lat.toFixed(6)}, ${lon.toFixed(6)} (${title}${locationLabel ? ` in ${locationLabel}` : ""}, Thailand) using Google Maps.`,
    `Please cover:`,
    `1. Nearby fuel/gas stations visible on Google Maps (identifying specific brand names like PTT, PT, Bangchak, Shell, Caltex, Esso, Susco where present).`,
    `2. Main road / highway corridor and surrounding traffic generators (markets, retail, logistics, residential hubs).`,
    fuelHints ? `Generic OSM fuel pins near this site to check on Google Maps:\n${fuelHints}` : "",
    `Keep it concise, factual, and grounded strictly in Google Maps results.`,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        tools: [{ googleMaps: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: {
              latitude: lat,
              longitude: lon,
            },
          },
        },
      },
    });

    const result = {
      mode: "gemini_maps_grounding",
      text: response.text || "",
      groundingChunks: extractGroundingChunks(response),
    };
    setBoundedCache(groundingCache, cacheKey, result);
    return res.json(result);
  } catch (err) {
    console.error("Error in /api/site-maps-grounding:", err);
    const status = Number(err?.status) || 502;
    const msg = err?.message || "Failed to fetch Google Maps grounding insights.";
    const isQuota = status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg);
    return res.status(isQuota ? 429 : status).json({
      quotaExceeded: isQuota,
      error: {
        status: isQuota ? "RESOURCE_EXHAUSTED" : "UPSTREAM_ERROR",
        message: msg,
      },
    });
  }
});

app.get("/data/listings.json", async (req, res) => {
  res.setHeader("Cache-Control", "public, max-age=300");
  if (fs.existsSync(LISTINGS_GZ_PATH) && req.acceptsEncodings("gzip")) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Encoding", "gzip");
    res.setHeader("Vary", "Accept-Encoding");
    return res.sendFile(LISTINGS_GZ_PATH);
  }
  const ok = await ensureListingsData();
  if (!ok || !fs.existsSync(LISTINGS_PATH)) {
    return res.status(503).json({
      error: {
        status: "DATA_UNAVAILABLE",
        message: "Listings dataset is not available yet.",
      },
    });
  }
  return res.sendFile(LISTINGS_PATH);
});

app.use(express.static(DOCS_DIR, { extensions: ["html"] }));

app.get("*", (_req, res) => {
  res.sendFile(path.join(DOCS_DIR, "index.html"));
});

app.use((err, _req, res, _next) => {
  console.error("Unhandled Express error:", err);
  if (res.headersSent) return;
  res.status(err?.status || 500).json({
    error: {
      status: "SERVER_ERROR",
      message: err?.message || "Unexpected server error.",
    },
  });
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

const server = http.createServer(app);
let listenRetries = 0;
const MAX_LISTEN_RETRIES = 40;
let retryTimer = null;
let shuttingDown = false;

function startListening() {
  retryTimer = null;
  if (shuttingDown) return;
  server.listen(PORT);
}

server.on("listening", () => {
  listenRetries = 0;
  const addr = server.address();
  const bindPort = typeof addr === "object" && addr ? addr.port : PORT;
  console.log(`Server listening on http://localhost:${bindPort}`);
  ensureListingsData().catch(() => {});
});

server.on("error", (err) => {
  if (err?.code === "EADDRINUSE" && listenRetries < MAX_LISTEN_RETRIES && !shuttingDown) {
    listenRetries += 1;
    console.warn(`Port ${PORT} busy during restart, retrying (${listenRetries}/${MAX_LISTEN_RETRIES})...`);
    retryTimer = setTimeout(startListening, 250);
    return;
  }
  console.error("Server error:", err);
  process.exit(1);
});

startListening();

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (typeof server.closeAllConnections === "function") {
    server.closeAllConnections();
  }
  if (!server.listening) {
    process.exit(0);
    return;
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 250).unref();
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
process.on("SIGHUP", shutdown);
