import test from "node:test";
import assert from "node:assert/strict";
import "../docs/js/brands.js";
import {
  buildDiscoveredStations,
  haversineMeters,
  needsFuelVerification,
  buildSearchClusters,
  matchStationsWithPlaces,
  extractGroundingChunks,
} from "../lib/google-station-matcher.js";

const StationBrands = globalThis.StationBrands;

test("needsFuelVerification flags generic Fuel stations and skips already-branded stations", () => {
  assert.equal(
    needsFuelVerification({ name: "fuel", brand: null, lat: 13.75, lon: 99.92 }, StationBrands.identify),
    true
  );
  assert.equal(
    needsFuelVerification({ name: "Independent Fuel Station", brand: null, lat: 13.75, lon: 99.92 }, StationBrands.identify),
    true
  );
  assert.equal(
    needsFuelVerification({ name: "PTT Station", brand: null, lat: 13.75, lon: 99.92 }, StationBrands.identify),
    false
  );
  assert.equal(
    needsFuelVerification({ name: "fuel", brand: null, lat: null, lon: 99.92 }, StationBrands.identify),
    false
  );
});

test("haversineMeters computes accurate short-range distance in Thailand", () => {
  const d = haversineMeters(13.75064, 99.92278, 13.75154, 99.92278);
  assert.ok(d > 95 && d < 105, `Expected ~100m, got ${d}`);
});

test("buildSearchClusters groups nearby generic fuel stations to conserve quota", () => {
  const clusters = buildSearchClusters([
    { name: "fuel", lat: 13.7506, lon: 99.9227 },
    { name: "fuel", lat: 13.7520, lon: 99.9235 },
    { name: "Minipump", lat: 13.6985, lon: 99.9083 },
  ]);
  assert.equal(clusters.length, 2);
  assert.equal(clusters[0].count, 2);
  assert.equal(clusters[1].count, 1);
  assert.ok(clusters[0].radius >= 450);
});

test("matchStationsWithPlaces resolves generic Fuel stations one-to-one and identifies brand", () => {
  const fuelStations = [
    { name: "fuel", brand: null, lat: 13.750639, lon: 99.922783 },
    { name: "Independent", brand: null, lat: 13.698525, lon: 99.908336 },
    { name: "fuel", brand: null, lat: 14.200000, lon: 100.500000 }, // too far from any result
  ];

  const googlePlaces = [
    {
      id: "ChIJ123",
      displayName: { text: "สถานีบริการน้ำมัน พีทีที สเตชั่น (PTT Station)", languageCode: "th" },
      location: { latitude: 13.75071, longitude: 99.92282 },
      googleMapsUri: "https://maps.google.com/?cid=123",
      formattedAddress: "Nong Pho, Ratchaburi",
      businessStatus: "OPERATIONAL",
    },
    {
      id: "ChIJ456",
      displayName: { text: "Bangchak Service Station", languageCode: "en" },
      location: { latitude: 13.6987, longitude: 99.9085 },
      googleMapsUri: "https://maps.google.com/?cid=456",
      formattedAddress: "Photharam, Ratchaburi",
      businessStatus: "OPERATIONAL",
    },
  ];

  const matches = matchStationsWithPlaces(fuelStations, googlePlaces, StationBrands.identify, {
    maxDistanceMeters: 350,
  });

  assert.equal(matches.length, 2);
  assert.equal(matches[0].resolvedBrandId, "ptt");
  assert.equal(matches[0].resolvedBrandLabel, "PTT");
  assert.equal(matches[0].googlePlaceId, "ChIJ123");
  assert.equal(matches[0].googleMapsUri, "https://maps.google.com/?cid=123");
  assert.equal(matches[1].resolvedBrandId, "bangchak");
  assert.equal(matches[1].resolvedBrandLabel, "Bangchak");
});

test("buildDiscoveredStations returns unmatched Google Places within viewport bounds", () => {
  const places = [
    {
      id: "ChIJ-matched",
      displayName: { text: "PTT Station" },
      location: { latitude: 13.751, longitude: 100.501 },
      googleMapsUri: "https://maps.google.com/?cid=1",
    },
    {
      id: "ChIJ-new",
      displayName: { text: "Caltex Rama 3" },
      location: { latitude: 13.752, longitude: 100.502 },
      googleMapsUri: "https://maps.google.com/?cid=2",
      formattedAddress: "Rama 3 Rd",
    },
    {
      id: "ChIJ-out",
      displayName: { text: "Shell Far" },
      location: { latitude: 14.5, longitude: 101.0 },
    },
  ];

  const discovered = buildDiscoveredStations(
    places,
    new Set(["ChIJ-matched"]),
    StationBrands.identify,
    { south: 13.7, north: 13.8, west: 100.4, east: 100.6 }
  );

  assert.equal(discovered.length, 1);
  assert.equal(discovered[0].googlePlaceId, "ChIJ-new");
  assert.equal(discovered[0].brand, "Caltex");
  assert.equal(discovered[0].google_verified, true);
});

test("extractGroundingChunks extracts unique Maps URIs, titles, and review snippets", () => {
  const mockResponse = {
    candidates: [
      {
        groundingMetadata: {
          groundingChunks: [
            {
              maps: {
                uri: "https://maps.google.com/?cid=1",
                title: "PTT Station Bang Khae",
                placeId: "places/abc",
                placeAnswerSources: {
                  reviewSnippets: [
                    { reviewId: "r1", googleMapsUri: "https://maps.google.com/?cid=1&r=1", author: "Somchai" },
                  ],
                },
              },
            },
            {
              maps: {
                uri: "https://maps.google.com/?cid=1",
                title: "Duplicate",
              },
            },
            { web: { uri: "https://example.com", title: "Ignored Web Chunk" } },
          ],
        },
      },
    ],
  };

  const chunks = extractGroundingChunks(mockResponse);
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].title, "PTT Station Bang Khae");
  assert.equal(chunks[0].uri, "https://maps.google.com/?cid=1");
  assert.equal(chunks[0].reviewSnippets.length, 1);
});
