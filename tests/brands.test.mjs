import test from "node:test";
import assert from "node:assert/strict";
import "../docs/js/brands.js";

const StationBrands = globalThis.StationBrands;

test("identifies Thai and English major fuel brands accurately", () => {
  const cases = [
    [{ name: "PTT" }, "ptt"],
    [{ name: "PTT Station" }, "ptt"],
    [{ name: "ป.ต.ท." }, "ptt"],
    [{ name: "ปตท. พุทธสาคร (ขาออก)" }, "ptt"],
    [{ name: "P T T NGV Station" }, "ptt"],
    [{ name: "พีทีที สเตชั่น" }, "ptt"],
    [{ name: "PTT LPG Station" }, "ptt"],
    [{ name: "PT" }, "pt"],
    [{ name: "PT Station" }, "pt"],
    [{ name: "พีที" }, "pt"],
    [{ name: "ปั้มน้ำมันPTสาขาภูกามยาว" }, "pt"],
    [{ name: "พีที + แมกซ์แคมป์" }, "pt"],
    [{ name: "บางจาก" }, "bangchak"],
    [{ name: "Bangchak" }, "bangchak"],
    [{ name: "Banchak Station" }, "bangchak"],
    [{ name: "Inthanin" }, "bangchak"],
    [{ name: "Shell" }, "shell"],
    [{ name: "เชลล์" }, "shell"],
    [{ name: "Shell Express" }, "shell"],
    [{ name: "Caltex" }, "caltex"],
    [{ name: "คาลเท็กซ์" }, "caltex"],
    [{ name: "Esso" }, "esso"],
    [{ name: "เอสโซ่" }, "esso"],
    [{ name: "ESSO LPG Station" }, "esso"],
    [{ name: "Susco" }, "susco"],
    [{ name: "ซัสโก้" }, "susco"],
    [{ name: "ซัสไก้" }, "susco"],
    [{ name: "ปั๊มน้ำมันเชลส์" }, "shell"],
    [{ name: "Jiffy" }, "ptt"],
    [{ name: "Cosmo Fuel Station" }, "cosmo"],
    [{ name: "Pure Station" }, "pure"],
    [{ name: "Petronas" }, "petronas"],
    [{ name: "LPG Station" }, "lpg"],
    [{ name: "Siam Gas Station" }, "lpg"],
    [{ name: "แอล พี จี" }, "lpg"],
    [{ name: "เวิลด์แก๊ส" }, "lpg"],
    [{ name: "สยามแก๊ส" }, "lpg"],
    [{ name: "NGV" }, "ngv"],
    [{ name: "fuel" }, "fuel"],
    [{ name: "Independent Fuel Station" }, "fuel"],
    [{ name: "Minipump" }, "fuel"],
  ];

  for (const [station, expected] of cases) {
    assert.equal(StationBrands.identify(station).id, expected, `Expected ${expected} for ${station.name}`);
  }
});

test("uses station.brand when present and prefers PTT over PT", () => {
  assert.equal(StationBrands.identify({ brand: "Shell", name: "Local station" }).id, "shell");
  assert.equal(StationBrands.identify({ name: "PTT Petrol station" }).id, "ptt");
});

test("markerHtml renders recognizable SVG logo and visible brand label without hover", () => {
  const brand = StationBrands.identify({ name: "ป.ต.ท." });
  const html = StationBrands.markerHtml(brand, { name: "ป.ต.ท.", distance_km: 1.2 });
  assert.match(html, /data-brand="ptt"/);
  assert.match(html, /<svg /);
  assert.match(html, />PTT<\/span>/);
});
