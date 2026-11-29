import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const gzPath = path.resolve("docs/data/listings.json.gz");
const jsonPath = path.resolve("docs/data/listings.json");

if (!fs.existsSync(gzPath)) {
  if (!fs.existsSync(jsonPath)) {
    console.error("Collector did not write docs/data/listings.json.gz or docs/data/listings.json.");
    process.exit(1);
  }
  const raw = fs.readFileSync(jsonPath);
  fs.writeFileSync(gzPath, zlib.gzipSync(raw, { level: 9 }));
  console.log("Gzipped docs/data/listings.json to docs/data/listings.json.gz.");
}

let parsed;
try {
  parsed = JSON.parse(zlib.gunzipSync(fs.readFileSync(gzPath)).toString("utf8"));
} catch (err) {
  console.error("docs/data/listings.json.gz is not valid gzipped JSON:", err.message);
  process.exit(1);
}

const count = Array.isArray(parsed?.listings) ? parsed.listings.length : 0;
if (count < 1) {
  console.error("docs/data/listings.json.gz does not contain a listings array.");
  process.exit(1);
}

console.log(`docs/data/listings.json.gz is valid (${count} listings).`);

if (fs.existsSync(jsonPath)) {
  fs.unlinkSync(jsonPath);
  console.log("Removed uncompressed docs/data/listings.json so it is not committed.");
}
