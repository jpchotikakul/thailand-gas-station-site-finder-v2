import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCompetitorBuckets,
  buildProvinceNormalizer,
  enrichCollectedListing,
  collectSourceWarning,
  evaluateCollectSanity,
  formatCollectSummary,
  formatCollectWarningAnnotations,
  coordinatePlotIssue,
  mergeAndDeduplicateListings,
  parseAreaFromText,
  parseDotPropertyRentItems,
  parseFrontageFromText,
  parseThaiPrice,
  parseThaihometownDetailHtml,
  parseThaihometownListHtml,
  parseThailandPropertyDetailHtml,
  parseThailandPropertyListHtml,
  recomputeMeta,
} from "../lib/source-collectors.js";

test("parseAreaFromText handles Thai rai/ngan/sqwah, dash notation, and sqm", () => {
  const a1 = parseAreaFromText("ขายที่ดิน เนื้อที่ 1 ไร่ 2 งาน 67.7 ตร.วา");
  assert.equal(a1.sqm, 2670.8);
  assert.ok(Math.abs(a1.rai - 1.669) < 0.002);

  const a2 = parseAreaFromText("Urgent 5-2-40 ไร่ on highway");
  assert.equal(a2.sqm, 5 * 1600 + 2 * 400 + 40 * 4);

  const a3 = parseAreaFromText("Land area: 1,648 m² / 1 Rai 12 Sq.W.");
  assert.equal(a3.sqm, 1648);
});

test("parseThaiPrice and parseFrontageFromText extract sale, lease, and frontage", () => {
  const p = parseThaiPrice("ให้เช่าที่ดิน 45,000 บาท/เดือน หน้ากว้าง 40 เมตร");
  assert.equal(p.lease, 45000);
  assert.equal(parseFrontageFromText("หน้ากว้าง 40 เมตร"), 40);

  const s = parseThaiPrice("ราคาขาย 12.5 ล้านบาท");
  assert.equal(s.sale, 12500000);
});

test("parseDotPropertyRentItems parses JSON-LD ItemList with monthly lease", () => {
  const html = `<script type="application/ld+json">${JSON.stringify({
    "@type": "ItemList",
    itemListElement: [
      {
        "@type": "ListItem",
        item: {
          "@type": "RealEstateListing",
          name: "ที่ดินบางพลี ให้เช่า 8 ไร่",
          url: "https://www.dotproperty.co.th/en/ads/land-for-rent-test_123",
          description: "ขนาด 8 ไร่ ให้เช่า",
          about: {
            address: { streetAddress: "Sisa-chorakhe-noi", addressLocality: "Bang-sao-thong", addressRegion: "Samut-prakan" },
            geo: { latitude: 13.6776, longitude: 100.7976 },
          },
          offers: { price: "30000", priceSpecification: { unitCode: "MON", price: 30000 } },
        },
      },
      { "@type": "ListItem", item: { "@type": "RealEstateListing", url: "https://www.dotproperty.co.th/en/ads/b_2", name: "2 ไร่" } },
      { "@type": "ListItem", item: { "@type": "RealEstateListing", url: "https://www.dotproperty.co.th/en/ads/b_3", name: "3 ไร่" } },
    ],
  })}</script>`;

  const items = parseDotPropertyRentItems(html);
  assert.equal(items.length, 3);
  assert.equal(items[0].leasePrice, 30000);
  assert.equal(items[0].salePrice, null);
  assert.equal(items[0].lat, 13.6776);
  assert.equal(items[0].area.rai, 8);
});

test("Thailand-Property and Thaihometown parsers extract coords, area, price, and location", () => {
  const tpUrls = parseThailandPropertyListHtml('<a href="https://www.thailand-property.com/ads/land-1">1</a>');
  assert.deepEqual(tpUrls, ["https://www.thailand-property.com/ads/land-1"]);

  const tpHtml = `
    <script type="application/ld+json">${JSON.stringify({
      "@type": "Product",
      name: "Land for sale in Mai Khao, Phuket",
      image: "https://img.thailand-property.com/a.jpg",
      description: "Land in Mai Khao, Thalang with price at ฿ 15,000,000",
      offers: { price: "15000000" },
    })}</script>
    <div>Land area: 1,648 m<sup>2</sup> / 1 Rai 12 Sq.W.</div>
    <script>var latitude = 8.121013; var longitude = 98.305718;</script>`;
  const tp = parseThailandPropertyDetailHtml(tpHtml, "https://www.thailand-property.com/ads/land-for-sale-in-mai-khao-phuket_1");
  assert.equal(tp.source, "Thailand-Property");
  assert.equal(tp.salePrice, 15000000);
  assert.equal(tp.lat, 8.121013);
  assert.equal(tp.area.sqm, 1648);

  const thtList = parseThaihometownListHtml('<a href="https://www.thaihometown.com/land/test-5312960">x</a>');
  assert.equal(thtList[0].url, "https://www.thaihometown.com/land/5312960");

  const thtDetailHtml = `
    <title>ขายที่ดิน เนื้อที่ 2 ไร่ ในเมือง พิษณุโลก</title>
    <meta name="description" content="ที่ตั้ง : ต.ในเมือง อ.เมืองพิษณุโลก จ.พิษณุโลก เนื้อที่ : 2 ไร่">
    <div>ราคา : 4,000,000 บาท</div>
    <a href="https://maps.google.com/?q=16.82370699,100.28044868">Map</a>
    <img src="https://www.thaihometown.com/photo/image_file183/5312960/5312960-1.jpg">`;
  const tht = parseThaihometownDetailHtml(thtDetailHtml, "https://www.thaihometown.com/land/5312960");
  assert.equal(tht.source, "Thaihometown");
  assert.equal(tht.salePrice, 4000000);
  assert.equal(tht.rawProvince, "พิษณุโลก");
  assert.equal(tht.lat, 16.82370699);
  assert.equal(tht.area.rai, 2);
});

test("enrichment, deduplication, and meta recomputation preserve integrity", () => {
  const existing = [
    {
      id: "dotproperty:existing_1",
      source: "DotProperty",
      source_url: "https://www.dotproperty.co.th/en/ads/existing_1",
      province: "Phuket",
      province_th: "ภูเก็ต",
      coordinates: { value: { lat: 8.12101, lon: 98.30571 }, status: "listing_pin" },
      price_thb: { value: 15000000, status: "verified" },
      area_rai: { value: 1.03, status: "calculated" },
      price_per_rai: { value: 14563107, status: "calculated" },
      scores: { overall: 72 },
    },
  ];
  const normalizer = buildProvinceNormalizer(existing);
  const knownStations = [{ lat: 8.125, lon: 98.31, name: "PTT Mai Khao", brand: "PTT" }];
  const comp = buildCompetitorBuckets(8.121013, 98.305718, knownStations);
  assert.equal(comp.km1.count, 1);

  const dupItem = enrichCollectedListing(
    {
      id: "thailand-property:dup_1",
      source: "Thailand-Property",
      source_url: "https://www.thailand-property.com/ads/dup_1",
      title: "Land for sale in Mai Khao, Phuket",
      rawProvince: "Phuket",
      lat: 8.121013,
      lon: 98.305718,
      salePrice: 15000000,
      area: { sqm: 1648, rai: 1.03, display: "1 rai" },
    },
    { provinceNormalizer: normalizer, knownStations }
  );

  const newLease = enrichCollectedListing(
    {
      id: "dotproperty:lease_1",
      source: "DotProperty",
      source_url: "https://www.dotproperty.co.th/en/ads/lease_1",
      title: "Land for rent 4 rai",
      rawProvince: "Phuket",
      lat: 7.9,
      lon: 98.35,
      leasePrice: 45000,
      area: { sqm: 6400, rai: 4, display: "4 rai (6,400 sqm)" },
    },
    { provinceNormalizer: normalizer, knownStations }
  );

  const merged = mergeAndDeduplicateListings(existing, [dupItem, newLease]);
  assert.equal(merged.deduplicated, 1);
  assert.equal(merged.added, 1);
  assert.equal(merged.listings.length, 2);
  assert.ok(merged.listings[0].also_listed_at.includes("https://www.thailand-property.com/ads/dup_1"));

  const meta = recomputeMeta({}, merged.listings);
  assert.equal(meta.listings_count, 2);
  assert.equal(meta.listing_types.lease, 1);
  assert.equal(meta.listing_types.sale, 1);
});

test("a failed source keeps its previous listings and does not fail the publish", () => {
  const existing = [
    {
      id: "dotproperty:keep",
      source: "DotProperty",
      source_url: "https://www.dotproperty.co.th/en/ads/keep",
    },
    {
      id: "thaihometown:keep",
      source: "Thaihometown",
      source_url: "https://www.thaihometown.com/land/1",
    },
  ];
  const incoming = [
    {
      id: "thailand-property:new",
      source: "Thailand-Property",
      source_url: "https://www.thailand-property.com/ads/new",
    },
  ];
  const merged = mergeAndDeduplicateListings(existing, incoming);
  assert.equal(merged.added, 1);
  assert.equal(merged.listings.length, 3);
  assert.ok(merged.listings.some((row) => row.id === "dotproperty:keep"));
  assert.ok(merged.listings.some((row) => row.id === "thaihometown:keep"));

  const sources = [
    { name: "DotProperty Rent", count: 0, error: "blocked by a bot challenge (HTTP 403)" },
    { name: "Thailand-Property", count: 1 },
    { name: "Thaihometown", count: 0 },
  ];
  const partial = evaluateCollectSanity({
    previousCount: existing.length,
    newCount: merged.listings.length,
    sources,
  });
  assert.equal(partial.ok, true);
  assert.deepEqual(partial.failures, []);
  assert.deepEqual(partial.warnings.map((warning) => warning.name), ["DotProperty Rent", "Thaihometown"]);
  assert.equal(partial.warnings[0].reason, "blocked by a bot challenge (HTTP 403)");
  assert.equal(partial.warnings[1].reason, "returned no listings");
  assert.equal(collectSourceWarning(sources[1]), null);

  const summary = formatCollectSummary({
    ok: true,
    written: true,
    previousCount: existing.length,
    newCount: merged.listings.length,
    added: merged.added,
    deduplicated: 0,
    sources,
    warnings: partial.warnings,
    failures: [],
  });
  assert.match(summary, /\*\*DotProperty Rent\*\*: blocked by a bot challenge \(HTTP 403\)/);
  assert.match(summary, /\*\*Thaihometown\*\*: returned no listings/);
  assert.match(summary, /\| Thailand-Property \| 1 \| ok \|/);
  assert.match(summary, /kept the listings already stored/);
  assert.match(summary, /was updated/);
  assert.doesNotMatch(summary, /was not changed/);

  assert.deepEqual(formatCollectWarningAnnotations(partial.warnings), [
    "::warning::DotProperty Rent failed: blocked by a bot challenge (HTTP 403)",
    "::warning::Thaihometown failed: returned no listings",
  ]);
});

test("evaluateCollectSanity still rejects a merged count below half", () => {
  const healthy = [
    { name: "DotProperty Rent", count: 10 },
    { name: "Thailand-Property", count: 4 },
    { name: "Thaihometown", count: 3 },
  ];

  assert.equal(evaluateCollectSanity({
    previousCount: 4409,
    newCount: 4410,
    sources: healthy,
  }).ok, true);

  assert.equal(evaluateCollectSanity({
    previousCount: 10,
    newCount: 5,
    sources: healthy,
  }).ok, true, "exactly 50% of the previous count is kept");

  const drop = evaluateCollectSanity({
    previousCount: 4409,
    newCount: 2000,
    sources: [
      { name: "DotProperty Rent", count: 0, error: "blocked by a bot challenge (HTTP 403)" },
      { name: "Thailand-Property", count: 4 },
      { name: "Thaihometown", count: 3 },
    ],
  });
  assert.equal(drop.ok, false);
  assert.equal(drop.warnings.length, 1);
  assert.match(drop.warnings[0].reason, /HTTP 403/);
  assert.match(drop.failures.join("\n"), /below 50%/);

  const summary = formatCollectSummary({
    ok: false,
    written: false,
    previousCount: 4409,
    newCount: 2000,
    added: 0,
    deduplicated: 0,
    sources: [
      { name: "DotProperty Rent", count: 0, error: "blocked by a bot challenge (HTTP 403)" },
      { name: "Thailand-Property", count: 12 },
    ],
    warnings: drop.warnings,
    failures: drop.failures,
  });
  assert.match(summary, /\*\*DotProperty Rent\*\*: blocked by a bot challenge \(HTTP 403\)/);
  assert.match(summary, /\| Thailand-Property \| 12 \| ok \|/);
  assert.match(summary, /below 50%/);
  assert.match(summary, /was not changed/);
});

test("merge drops pins outside Thailand, including rows carried over from a failed source", () => {
  assert.equal(coordinatePlotIssue(null, null), null);
  assert.equal(coordinatePlotIssue(null, 100.5), null);
  assert.equal(coordinatePlotIssue(13.75, 100.5), null);
  assert.equal(coordinatePlotIssue(5.6, 97.3), null);
  assert.equal(coordinatePlotIssue(20.5, 105.7), null);
  assert.equal(coordinatePlotIssue(13.761812, 13.761812), "outside-thailand");
  assert.equal(coordinatePlotIssue(0, 0), "null-island");
  assert.equal(coordinatePlotIssue("", ""), "null-island");
  assert.equal(coordinatePlotIssue(99.81, 13.54), "swapped");
  assert.equal(coordinatePlotIssue(13.7, null), "incomplete");
  assert.equal(coordinatePlotIssue("not-a-number", 100.5), "invalid");
  assert.equal(coordinatePlotIssue(91, 100), "invalid");

  // DotProperty failed this run, so nothing new arrives from it. The Africa pin
  // is an existing row that would otherwise be carried over and plotted again.
  const existing = [
    {
      id: "dotproperty:africa",
      source: "DotProperty",
      source_url: "https://www.dotproperty.co.th/en/ads/africa",
      province: "Phuket",
      coordinates: { value: { lat: 13.761812, lon: 13.761812 }, status: "listing_pin" },
    },
    {
      id: "dotproperty:keep",
      source: "DotProperty",
      source_url: "https://www.dotproperty.co.th/en/ads/keep",
      province: "Phuket",
      coordinates: { value: { lat: 7.88, lon: 98.39 }, status: "listing_pin" },
    },
    {
      id: "dotproperty:nocoord",
      source: "DotProperty",
      source_url: "https://www.dotproperty.co.th/en/ads/nocoord",
      coordinates: { value: null, status: "unavailable" },
    },
  ];
  const incoming = [
    {
      id: "krungthai-npa:zero",
      source: "Krungthai NPA",
      source_url: "https://npa.krungthai.com/propertyDetail/1",
      coordinates: { value: { lat: 0, lon: 0 }, status: "listing_pin" },
    },
    {
      id: "sam-npa:swapped",
      source: "SAM NPA",
      source_url: "https://sam.or.th/site/npa/detail.php?id=1",
      province: "Ratchaburi",
      coordinates: { value: { lat: 99.81, lon: 13.54 }, status: "listing_pin" },
    },
    {
      id: "thaihometown:blank-lon",
      source: "Thaihometown",
      source_url: "https://www.thaihometown.com/land/3",
      coordinates: { value: { lat: 13.7, lon: null }, status: "listing_pin" },
    },
    {
      id: "thaihometown:ok",
      source: "Thaihometown",
      source_url: "https://www.thaihometown.com/land/2",
      coordinates: { value: { lat: 16.82, lon: 100.28 }, status: "listing_pin" },
    },
  ];

  const merged = mergeAndDeduplicateListings(existing, incoming);
  assert.equal(merged.droppedOutsideThailand, 4);
  assert.deepEqual(merged.droppedCoordinateReasons, {
    "outside-thailand": 1,
    "null-island": 1,
    swapped: 1,
    incomplete: 1,
  });
  assert.deepEqual(merged.listings.map((row) => row.id), [
    "dotproperty:keep",
    "dotproperty:nocoord",
    "thaihometown:ok",
  ]);
  assert.equal(merged.added, 1);
  assert.ok(merged.listings.some((row) => row.id === "dotproperty:keep"));
  assert.equal(merged.listings.find((row) => row.id === "dotproperty:keep").province, "Phuket");

  const summary = formatCollectSummary({
    ok: true,
    written: true,
    previousCount: existing.length,
    newCount: merged.listings.length,
    added: merged.added,
    deduplicated: 0,
    droppedOutsideThailand: merged.droppedOutsideThailand,
    droppedCoordinateReasons: merged.droppedCoordinateReasons,
    sources: [
      { name: "DotProperty Rent", count: 0, error: "blocked by a bot challenge (HTTP 403)" },
      { name: "Thaihometown", count: 1 },
    ],
    warnings: [{ name: "DotProperty Rent", reason: "blocked by a bot challenge (HTTP 403)" }],
    failures: [],
  });
  assert.match(summary, /Dropped for coordinates outside Thailand: 4 \(1 incomplete, 1 null-island, 1 outside-thailand, 1 swapped\)/);
  assert.match(summary, /carried-over rows/);
  assert.match(summary, /kept the listings already stored/);
});

test("Thailand-Property transit suffixes strip cleanly and normalize to Bangkok", () => {
  const normalizer = buildProvinceNormalizer([
    { province: "Bangkok", province_th: "กรุงเทพมหานคร", price_per_rai: { value: 25000000 } },
    { province: "Bangkok Near BTS Chong Nonsi", province_th: null },
  ]);
  assert.deepEqual(normalizer.normalize("Bangkok Near BTS Chong Nonsi"), {
    province: "Bangkok",
    province_th: "กรุงเทพมหานคร",
  });

  const html = `
    <script type="application/ld+json">${JSON.stringify({
      "@type": "Product",
      name: "Land for rent in Khlong Tan Nuea, Bangkok near BTS Phrom Phong",
      description: "Land listing in Khlong Tan Nuea, Watthana near BTS Phrom Phong with price at ฿ 120,000",
      offers: { price: "120000" },
    })}</script>
    <script>var latitude = 13.732; var longitude = 100.569;</script>`;
  const parsed = parseThailandPropertyDetailHtml(
    html,
    "https://www.thailand-property.com/ads/land-for-rent-in-khlong-tan-nuea-bangkok-near-bts-phrom-phong_1"
  );
  assert.equal(parsed.rawProvince, "Bangkok");
  assert.equal(parsed.district, "Watthana");
  assert.equal(parsed.subdistrict, "Khlong Tan Nuea");
});

