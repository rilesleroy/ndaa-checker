import { openDatabase } from "../src/lib/db";
import { importManualList } from "../src/lib/import-list";
import { setupDatabase } from "../src/lib/seed";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index < 0) return undefined;
  return process.argv[index + 1];
}

setupDatabase();
const slug = arg("--source");
const file = arg("--file");
const asOf = arg("--as-of");
if (!slug || !file || !asOf) {
  console.log("Usage: npm run import-list -- --source blue_list --file ./blue.csv --as-of 2026-12-01");
  console.log("Sources: blue_list, blue_framework, green_uas");
  console.log("CSV columns: manufacturer, product_name, part_number, category, country");
  process.exit(1);
}
const db = openDatabase();
const result = importManualList(db, { slug, filePath: file, asOf, notes: arg("--notes") });
db.close();
console.log(`${result.skipped ? "Already loaded" : "Imported"} ${result.rowCount} rows into ${slug}. sha256 ${result.contentHash}`);
