import test from "node:test";
import assert from "node:assert/strict";
import "../docs/js/brands.js";
import "../docs/js/stations.js";

const StationBrands = globalThis.StationBrands;
const StationCatalog = globalThis.StationCatalog;

test("collectKnownStations deduplicates stations across multiple listings and buckets while keeping richer metadata", () => {
  const listings = [
    {
      id: "a",
      competitors: {
        km10: {
          stations: [
            { name: "fuel", brand: null, lat: 13.75064, lon: 99.92278 },
            { name: "PT", brand: null, lat: 13.79314, lon: 99.92505 },
          ],
        },
        km3: {
          stations: [
            { name: "fuel", brand: null, lat: 13.75064, lon: 99.92278 },
          ],
        },
      },
    },
    {
      id: "b",
      competitors: {
        km10: {
          stations: [
            { name: "PTT Station", brand: "PTT", lat: 13.75064, lon: 99.92278 },
            { name: "Shell", brand: "Shell", lat: 13.80123, lon: 99.95123 },
            { name: "bad", brand: null, lat: null, lon: 100.0 },
          ],
        },
      },
    },
  ];

  const catalog = StationCatalog.collectKnownStations(listings);
  assert.equal(catalog.length, 3);
  const first = catalog.find((s) => s.key === "13.75064,99.92278");
  assert.equal(first.name, "PTT Station");
  assert.equal(first.brand, "PTT");
  assert.equal(first.google_verified, false);
});

test("mergeGoogleResults updates matched stations, adds newly discovered Google Places stations, and syncs listings", () => {
  const listings = [
    {
      id: "site-1",
      competitors: {
        km10: {
          stations: [
            { name: "fuel", brand: null, lat: 13.75064, lon: 99.92278 },
          ],
        },
      },
    },
  ];

  const catalog = StationCatalog.collectKnownStations(listings);
  const stats = StationCatalog.mergeGoogleResults(
    catalog,
    {
      matches: [
        {
          key: "13.75064,99.92278",
          matchedName: "Bangchak Service Station",
          resolvedBrandId: "bangchak",
          resolvedBrandLabel: "Bangchak",
          googlePlaceId: "ChIJ-bc-1",
          googleMapsUri: "https://maps.google.com/?cid=101",
          formattedAddress: "Ratchaburi",
        },
      ],
      discoveredStations: [
        {
          lat: 13.76001,
          lon: 99.93001,
          name: "Shell Rama 2",
          brand: "Shell",
          googlePlaceId: "ChIJ-sh-2",
          googleMapsUri: "https://maps.google.com/?cid=202",
          formattedAddress: "Ratchaburi Rd",
        },
        {
          // duplicate Place ID should not add a duplicate entry
          lat: 13.76001,
          lon: 99.93001,
          name: "Shell Rama 2",
          brand: "Shell",
          googlePlaceId: "ChIJ-sh-2",
        },
      ],
      listings,
    },
    StationBrands.identify
  );

  assert.equal(stats.updatedCount, 1);
  assert.equal(stats.addedCount, 1);
  assert.equal(stats.totalKnown, 2);
  assert.equal(stats.totalVerified, 2);

  const synced = listings[0].competitors.km10.stations[0];
  assert.equal(synced.google_verified, true);
  assert.equal(synced.brand, "Bangchak");
  assert.equal(synced.google_maps_uri, "https://maps.google.com/?cid=101");

  const added = catalog.find((s) => s.google_place_id === "ChIJ-sh-2");
  assert.ok(added);
  assert.equal(added.source, "google_maps");
  assert.equal(added.google_verified, true);
});

test("filterStations supports all, verified-only, off, and viewport bounds", () => {
  const stations = [
    { key: "a", lat: 13.75, lon: 100.5, name: "PTT", google_verified: true },
    { key: "b", lat: 13.76, lon: 100.51, name: "fuel", google_verified: false },
    { key: "c", lat: 18.79, lon: 98.98, name: "Shell", google_verified: true },
  ];

  const bounds = { south: 13.6, west: 100.3, north: 13.9, east: 100.7 };

  const allInView = StationCatalog.filterStations(stations, { mode: "all", bounds });
  assert.equal(allInView.totalKnown, 3);
  assert.equal(allInView.totalVerified, 2);
  assert.equal(allInView.inViewKnown, 2);
  assert.equal(allInView.inViewVerified, 1);
  assert.deepEqual(allInView.items.map((x) => x.key), ["a", "b"]);

  const verifiedInView = StationCatalog.filterStations(stations, { mode: "verified", bounds });
  assert.deepEqual(verifiedInView.items.map((x) => x.key), ["a"]);

  const off = StationCatalog.filterStations(stations, { mode: "off", bounds });
  assert.equal(off.items.length, 0);
});
