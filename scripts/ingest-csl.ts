import fs from "fs";
import path from "path";
import { CSL_URL, ingestCslFile } from "../src/lib/csl";
import { openDatabase, projectRoot } from "../src/lib/db";
import { setupDatabase } from "../src/lib/seed";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index < 0) return undefined;
  return process.argv[index + 1];
}

async function download(url: string, dest: string): Promise<void> {
  const response = await fetch(url, {
    headers: { "user-agent": "NDAAChecker/0.1 (local screening tool; list refresh)" },
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw new Error(`Download failed: ${response.status} ${response.statusText}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const preview = bytes.subarray(0, 200).toString("utf8");
  if (!preview.includes("name") || !preview.includes("source")) {
    throw new Error("Downloaded file does not look like the consolidated screening CSV.");
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, bytes);
}

async function main(): Promise<void> {
  setupDatabase();
  const asOf = arg("--as-of") || new Date().toISOString().slice(0, 10);
  let file = arg("--file");
  const url = arg("--url");
  if (!file && !url) {
    console.log("Usage: npm run ingest-csl -- --file data/snapshots/csl/2026-12-09/consolidated.csv --as-of 2026-12-09");
    console.log("   or: npm run ingest-csl -- --url https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.csv");
    process.exit(1);
  }
  if (url) {
    const target = url === CSL_URL || url.startsWith("https://data.trade.gov/") ? url : "";
    if (!target) throw new Error("Refusing to download a CSL file from a host other than data.trade.gov.");
    file = path.join(projectRoot(), "data/snapshots/csl", asOf, "consolidated.csv");
    console.log(`Downloading ${target}`);
    await download(target, file);
  }
  const db = openDatabase();
  const result = ingestCslFile(db, file!, asOf, `Ingested ${url || file}`);
  db.close();
  console.log(`${result.skipped ? "Already loaded" : "Loaded"} ${result.rowCount} entities. sha256 ${result.contentHash}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
