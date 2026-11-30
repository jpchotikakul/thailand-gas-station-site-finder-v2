import fs from "node:fs";
import path from "node:path";
import { formatCollectSummary, formatCollectWarningAnnotations } from "../lib/source-collectors.js";

const reportPath = path.resolve(process.argv[2] || "collect-report.json");

function publish(markdown) {
  const text = markdown.endsWith("\n") ? markdown : `${markdown}\n`;
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  }
  process.stdout.write(text);
}

if (!fs.existsSync(reportPath)) {
  publish([
    "## Listings collection",
    "",
    "Collector did not write a report, so per-source counts are unavailable and the sanity check could not pass.",
    "",
  ].join("\n"));
  process.exit(1);
}

const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
publish(report.summary || formatCollectSummary(report));
const warnings = Array.isArray(report.warnings)
  ? report.warnings
  : (report.sources || [])
      .filter((source) => !(Number(source.count) > 0) || source.error)
      .map((source) => ({ name: source.name, reason: source.error || "returned no listings" }));
for (const line of formatCollectWarningAnnotations(warnings)) {
  process.stdout.write(`${line}\n`);
}
if (!report.ok) process.exit(1);
