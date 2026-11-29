import fs from "node:fs";
import path from "node:path";
import { formatCollectSummary } from "../lib/source-collectors.js";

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
if (!report.ok) process.exit(1);
