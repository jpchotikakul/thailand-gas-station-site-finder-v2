import test from "node:test";
import assert from "node:assert/strict";
import { enrichCollectedListing, buildProvinceNormalizer, mergeAndDeduplicateListings } from "../lib/source-collectors.js";
import {
  fillMissingCoordinatesFromDistrict,
  mergeSamNpaRecords,
  parseKrungthaiNpaAsset,
  parseSamLocation,
  parseSamNpaDetailCoords,
  parseSamNpaListHtml,
  parseSamNpaMapHtml,
  parseSamNpaResultCount,
} from "../lib/npa-collectors.js";

test("parseKrungthaiNpaAsset maps price, area, place, pin, and detail link", () => {
  const item = parseKrungthaiNpaAsset({
    collGrpId: 253142,
    shrProvinceName: "จังหวัดบึงกาฬ",
    shrAmphurName: "อำเภอเมืองบึงกาฬ",
    shrTambonName: "ตำบลบึงกาฬ",
    calSumAreaCollGrpId: "1-0-11",
    sumAreaNum: 1644,
    collCateName: "ที่ดินเปล่า",
    priceNumber: "2672000",
    collCode: "67NE010100690",
    collDesc: "ที่ดิน โฉนด 8806",
    lat: "18.358900",
    lon: "103.637756",
    listImg: [{ fileName: "img/85408873-0a05-4233-9b04-1206e231d192" }],
    shareURL: "https://npa.krungthai.com/propertyDetail/253142",
  });
  assert.equal(item.source, "Krungthai NPA");
  assert.equal(item.source_url, "https://npa.krungthai.com/propertyDetail/253142");
  assert.equal(item.salePrice, 2672000);
  assert.equal(item.area.sqm, 1644);
  assert.equal(item.rawProvince, "บึงกาฬ");
  assert.equal(item.district, "เมืองบึงกาฬ");
  assert.equal(item.subdistrict, "บึงกาฬ");
  assert.equal(item.lat, 18.3589);
  assert.equal(item.coordPrecision, "listing");
  assert.equal(item.photos[0], "https://npa.krungthai.com/image/product/img/85408873-0a05-4233-9b04-1206e231d192");
});

test("SAM list and map records merge area with a listing pin", () => {
  const html = `
    <h5>ผลการค้นหา <span>641</span> รายการ</h5>
    <div class="col-md-12 full_blog">
      <div onclick='gotoDetail(17153)'>
        <img src="https://www.sam.or.th/site/images/npa/17153/land.jpg">
        ประเภททรัพย์สิน : <span>ที่ดินเปล่า</span>
        รหัสทรัพย์สิน: <span>LL0099</span>
        สถานที่ตั้ง : <span>อ.เมืองบุรีรัมย์ จ.บุรีรัมย์</span>
        พื้นที่/เนื้อที่: <span>11 ไร่ 1 งาน 92.0 ตร.ว.</span>
        ราคาประกาศขาย : 3,250,000 บาท
      </div>
    </div>`;
  assert.equal(parseSamNpaResultCount(html), 641);
  const list = parseSamNpaListHtml(html);
  assert.equal(list.length, 1);
  assert.equal(list[0].source_url, "https://sam.or.th/site/npa/detail.php?id=17153");
  assert.equal(list[0].district, "เมืองบุรีรัมย์");
  assert.equal(list[0].rawProvince, "บุรีรัมย์");
  assert.equal(list[0].salePrice, 3250000);
  assert.equal(list[0].area.sqm, 18368);
  assert.equal(list[0].area.rai, 11.48);

  const mapHtml = `
    getMarkerContent("LL0099", "17153", "land.jpg", "ที่ดินเปล่า", "อ. เมืองบุรีรัมย์ จ.บุรีรัมย์", "3,250,000 บาท", "ซื้อตรง", "1");
    var marker17153 = new google.maps.Marker({
      position: new google.maps.LatLng(15.059834, 103.079234),
      map: map
    });`;
  const mapItems = parseSamNpaMapHtml(mapHtml);
  assert.equal(mapItems[0].lat, 15.059834);
  const merged = mergeSamNpaRecords(list, mapItems);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].lat, 15.059834);
  assert.equal(merged[0].coordPrecision, "listing");
  assert.equal(merged[0].area.sqm, list[0].area.sqm);

  assert.deepEqual(parseSamLocation("ตำบล ถลุงเหล็ก อำเภอ เมืองบุรีรัมย์ จังหวัด บุรีรัมย์"), {
    subdistrict: "ถลุงเหล็ก",
    district: "เมืองบุรีรัมย์",
    rawProvince: "บุรีรัมย์",
  });
});

test("SAM detail coordinates stay distinct when the listing id is in the query string", () => {
  const point = parseSamNpaDetailCoords(`<a href="show_map.php?lat=15.059834&lng=103.079234">map</a>
    ที่ตั้ง : <span>ถนน สายบุรีรัมย์ ตำบล ถลุงเหล็ก อำเภอ เมืองบุรีรัมย์ จังหวัด บุรีรัมย์</span>`);
  assert.equal(point.lat, 15.059834);
  assert.equal(point.lon, 103.079234);
  assert.equal(point.subdistrict, "ถลุงเหล็ก");

  const first = {
    id: "sam-npa:1",
    source: "SAM NPA",
    source_url: "https://sam.or.th/site/npa/detail.php?id=1",
  };
  const second = {
    id: "sam-npa:2",
    source: "SAM NPA",
    source_url: "https://sam.or.th/site/npa/detail.php?id=2",
  };
  const tracked = {
    id: "dotproperty:a",
    source: "DotProperty",
    source_url: "https://www.dotproperty.co.th/en/ads/a?utm_source=newsletter",
  };
  const sameAd = {
    id: "dotproperty:a2",
    source: "DotProperty",
    source_url: "https://www.dotproperty.co.th/en/ads/a?utm_medium=email",
  };
  const merged = mergeAndDeduplicateListings([first], [second, tracked, sameAd]);
  assert.equal(merged.added, 2);
  assert.equal(merged.listings.length, 3);
  assert.ok(merged.listings.some((row) => row.id === "sam-npa:2"));
});

test("a missing pin is geocoded from the district and flagged approximate", async () => {
  const [item] = await fillMissingCoordinatesFromDistrict(
    [{
      id: "sam-npa:1",
      source: "SAM NPA",
      source_url: "https://sam.or.th/site/npa/detail.php?id=1",
      title: "ที่ดินเปล่า",
      rawProvince: "บุรีรัมย์",
      district: "เมืองบุรีรัมย์",
      lat: null,
      lon: null,
      salePrice: 1000000,
      area: { sqm: 1600, rai: 1, display: "1 rai" },
    }],
    async () => ({ lat: 14.9482653, lon: 103.0549304 }),
    { delayMs: 0 }
  );
  assert.equal(item.coordPrecision, "locality");
  assert.equal(item.lat, 14.9482653);

  const normalizer = buildProvinceNormalizer([
    { province: "Buriram", province_th: "บุรีรัมย์", price_per_rai: { value: 2000000 } },
  ]);
  const enriched = enrichCollectedListing(item, { provinceNormalizer: normalizer, knownStations: [] });
  assert.equal(enriched.province, "Buriram");
  assert.equal(enriched.coordinates.status, "estimated");
  assert.equal(enriched.coordinates.precision, "locality");
  assert.match(enriched.coordinates.note, /Approximate location/);
});
