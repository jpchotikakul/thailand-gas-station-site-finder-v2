import test from "node:test";
import assert from "node:assert/strict";
import "../docs/js/score.js";

const { band, reweight, summarizeCluster } = globalThis.SiteScore;

test("band maps numeric scores into high, medium, low, and null", () => {
  assert.equal(band(70), "high");
  assert.equal(band(84.2), "high");
  assert.equal(band(69.9), "medium");
  assert.equal(band(45), "medium");
  assert.equal(band(44.9), "low");
  assert.equal(band(null), null);
});

test("summarizeCluster counts score bands, computes average, and builds proportional gradient stops", () => {
  const res = summarizeCluster([
    { score: 78, band: "high" },
    { score: 72, band: "high" },
    { score: 60, band: "medium" },
    { score: 38, band: "low" },
  ]);

  assert.equal(res.total, 4);
  assert.equal(res.high, 2);
  assert.equal(res.medium, 1);
  assert.equal(res.low, 1);
  assert.equal(res.unrated, 0);
  assert.equal(res.avgScore, 62);
  assert.equal(res.dominantBand, "medium");
  assert.deepEqual(res.stops, [
    { band: "high", color: "#3dcc7a", fromPct: 0, toPct: 50 },
    { band: "medium", color: "#e0b33a", fromPct: 50, toPct: 75 },
    { band: "low", color: "#e15b4d", fromPct: 75, toPct: 100 },
  ]);
  assert.match(res.gradient, /^conic-gradient\(#3dcc7a 0% 50%, #e0b33a 50% 75%, #e15b4d 75% 100%\)$/);
});

test("summarizeCluster builds solid green ring when all sites are high potential", () => {
  const res = summarizeCluster([
    { score: 75 },
    { score: 82 },
    { score: 90 },
  ]);
  assert.equal(res.high, 3);
  assert.equal(res.dominantBand, "high");
  assert.equal(res.gradient, "conic-gradient(#3dcc7a 0% 100%)");
});

test("reweight recalculates overall score and completeness from factor scores", () => {
  const listing = {
    scores: {
      factors: {
        traffic: { score: 80, status: "computed" },
        road_access: { score: 60, status: "computed" },
        land_size: { score: 50, status: "imputed_neutral" },
        competition: { score: 70, status: "computed" },
        demand: { score: 80, status: "computed" },
        price_value: { score: 90, status: "computed" },
      },
    },
  };
  const r = reweight(listing, { traffic: 50, road_access: 50, land_size: 0, competition: 0, demand: 0, price_value: 0 });
  assert.equal(r.overall, 70);
  assert.equal(r.band, "high");
  assert.equal(r.completeness, 1);
});
