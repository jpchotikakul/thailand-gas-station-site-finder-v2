/* Client-side reweighting. Factor scores are computed in the pipeline and are
   not invented in the browser. Changing the sliders only changes how those
   existing factor scores are averaged, and updates completeness (share of
   weight that came from computed, not imputed, factors). */
(function (global) {
  const DEFAULT_WEIGHTS = {
    traffic: 30,
    road_access: 20,
    land_size: 15,
    competition: 15,
    demand: 10,
    price_value: 10,
  };

  function band(score) {
    if (score == null || Number.isNaN(score)) return null;
    if (score >= 70) return "high";
    if (score >= 45) return "medium";
    return "low";
  }

  function reweight(listing, weights) {
    const src = weights || DEFAULT_WEIGHTS;
    const total = Object.values(src).reduce((a, b) => a + Number(b || 0), 0) || 1;
    const w = {};
    Object.keys(DEFAULT_WEIGHTS).forEach((k) => {
      w[k] = (Number(src[k] || 0) / total) * 100;
    });
    const factors = (listing.scores && listing.scores.factors) || {};
    let overall = 0;
    let computedWeight = 0;
    Object.keys(DEFAULT_WEIGHTS).forEach((k) => {
      const f = factors[k] || {};
      const s = f.score;
      if (s != null) overall += Number(s) * w[k];
      if (f.status === "computed") computedWeight += w[k];
    });
    overall = Math.round((overall / 100) * 10) / 10;
    return {
      overall,
      band: band(overall),
      completeness: Math.round((computedWeight / 100) * 1000) / 1000,
      weights: w,
    };
  }

  const BAND_COLORS = {
    high: "#3dcc7a",
    medium: "#e0b33a",
    low: "#e15b4d",
    none: "#7a8792",
  };

  function summarizeCluster(items, colors = BAND_COLORS) {
    const counts = { high: 0, medium: 0, low: 0, none: 0 };
    let scoreSum = 0;
    let scoreCount = 0;

    for (const item of items || []) {
      const rawScore = item && typeof item === "object" ? item.score : item;
      const numeric = rawScore == null || rawScore === "" ? null : Number(rawScore);
      const validScore = numeric != null && Number.isFinite(numeric) ? numeric : null;
      const b = (item && typeof item === "object" && item.band) || band(validScore);

      if (b === "high" || b === "medium" || b === "low") {
        counts[b] += 1;
      } else {
        counts.none += 1;
      }
      if (validScore != null) {
        scoreSum += validScore;
        scoreCount += 1;
      }
    }

    const total = counts.high + counts.medium + counts.low + counts.none;
    const avgScore = scoreCount > 0 ? Math.round((scoreSum / scoreCount) * 10) / 10 : null;
    const dominantBand = band(avgScore) || (counts.high ? "high" : counts.medium ? "medium" : counts.low ? "low" : "none");

    const stops = [];
    let gradient = `conic-gradient(${colors.none} 0% 100%)`;
    if (total > 0) {
      let cursor = 0;
      const ordered = ["high", "medium", "low", "none"];
      for (const k of ordered) {
        if (!counts[k]) continue;
        const pct = (counts[k] / total) * 100;
        const next = Math.min(100, cursor + pct);
        stops.push({
          band: k,
          color: colors[k],
          fromPct: Math.round(cursor * 10) / 10,
          toPct: Math.round(next * 10) / 10,
        });
        cursor = next;
      }
      if (stops.length === 1) {
        gradient = `conic-gradient(${stops[0].color} 0% 100%)`;
      } else if (stops.length > 1) {
        stops[stops.length - 1].toPct = 100;
        gradient = `conic-gradient(${stops.map((s) => `${s.color} ${s.fromPct}% ${s.toPct}%`).join(", ")})`;
      }
    }

    return {
      total,
      high: counts.high,
      medium: counts.medium,
      low: counts.low,
      unrated: counts.none,
      avgScore,
      dominantBand,
      stops,
      gradient,
    };
  }

  const api = { DEFAULT_WEIGHTS, BAND_COLORS, band, reweight, summarizeCluster };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.SiteScore = api;
})(typeof window !== "undefined" ? window : globalThis);
