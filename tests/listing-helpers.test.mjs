import test from "node:test";
import assert from "node:assert/strict";
import "../docs/js/listing-helpers.js";

const { listingTypeOf, matchesListingType, listingTypeLabel } = globalThis.ListingHelpers;

test("classifies explicit and inferred sale, lease, and sale/lease listings", () => {
  assert.equal(listingTypeOf({ listing_type: "lease" }), "lease");
  assert.equal(
    listingTypeOf({
      source_url: "https://www.dotproperty.co.th/en/ads/land-for-rent-in-bangkok_123",
      title: "Vacant land for rent on Rama 2",
    }),
    "lease"
  );
  assert.equal(
    listingTypeOf({
      source_url: "https://www.dotproperty.co.th/en/ads/land-for-sale-in-lamphun_456",
      title: "For sale/long-term lease: Prime land in Lamphun",
    }),
    "both"
  );
  assert.equal(
    listingTypeOf({
      source_url: "https://www.dotproperty.co.th/en/ads/land-for-sale-in-ratchaburi_789",
      title: "9 Rai Land for Sale in Ratchaburi",
    }),
    "sale"
  );
  assert.equal(
    listingTypeOf({
      source_url: "https://www.dotproperty.co.th/en/ads/land-for-sale-in-chiang-mai_999",
      title: "J.C. Garden Ville - Land For Rent",
      price_thb: { value: 6060400, status: "verified" },
    }),
    "both"
  );
});

test("matchesListingType filters inclusive and exclusive transaction modes", () => {
  const sale = { listing_type: "sale" };
  const lease = { listing_type: "lease" };
  const both = { listing_type: "both" };

  assert.equal(matchesListingType(sale, ""), true);
  assert.equal(matchesListingType(lease, ""), true);
  assert.equal(matchesListingType(lease, "lease"), true);
  assert.equal(matchesListingType(both, "lease"), true);
  assert.equal(matchesListingType(sale, "lease"), false);
  assert.equal(matchesListingType(sale, "sale"), true);
  assert.equal(matchesListingType(both, "sale"), true);
  assert.equal(matchesListingType(lease, "sale"), false);
  assert.equal(matchesListingType(both, "lease_only"), false);
  assert.equal(matchesListingType(lease, "lease_only"), true);
});

test("listingTypeLabel supports English and Thai labels", () => {
  assert.equal(listingTypeLabel("lease", "en"), "For lease");
  assert.equal(listingTypeLabel("both", "en"), "Sale & lease");
  assert.equal(listingTypeLabel("lease", "th"), "ให้เช่า");
  assert.equal(listingTypeLabel("both", "th"), "ขาย / เช่า");
});
