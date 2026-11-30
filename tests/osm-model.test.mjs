import test from "node:test";
import assert from "node:assert/strict";
import { buildTrafficProxy, scoreDemand, scoreRoad } from "../lib/osm-model.js";

test("road, demand and traffic proxies match the published DotProperty method", () => {
  const rec = {
    coordinates: { value: { lat: 13.74, lon: 100.5 } },
    road: {
      highway: { value: "primary" },
      lanes: { value: null },
      distance_m: { value: 4.4 },
    },
    frontage_m: { value: null },
    generators: {
      status: "estimated",
      industrial_10km: { count: 8 },
      malls_5km: { count: 0 },
      supermarkets_5km: { count: 0 },
      convenience_3km: { count: 1 },
      restaurants_3km: { count: 0 },
      ev_chargers_5km: { count: 0 },
      schools_5km: { count: 8 },
      hospitals_5km: { count: 1 },
      attractions_10km: { count: 2 },
      hotels_5km: { count: 1 },
      towns_10km: { count: 2 },
    },
    intersection_proxy: { major_roads_within_800m: 6 },
  };
  assert.equal(scoreRoad(rec).score, 88.7);
  assert.equal(scoreDemand(rec).score, 72);
  const withFrontage = { ...rec, frontage_m: { value: 200 } };
  assert.equal(scoreRoad(withFrontage).score, 89.3);
  const traffic = buildTrafficProxy(rec);
  assert.equal(traffic.status, "estimated");
  assert.ok(traffic.score > 0 && traffic.score <= 100);
  assert.match(traffic.note, /not an official traffic count/);
});
