import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import type Database from "better-sqlite3";
import { countriesInAddress } from "./countries";
import { parseCsv } from "./csv";
import { normalizeName } from "./normalize";

export const CSL_URL = "https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.csv";

export function sha256File(filePath: string): string {
  const hash = createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

export function sha256Text(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function sourceId(db: Database.Database, slug: string): number {
  const row = db.prepare("SELECT id FROM source_lists WHERE slug = ?").get(slug) as { id: number } | undefined;
  if (!row) throw new Error(`Unknown source list: ${slug}`);
  return row.id;
}

export function ingestCslFile(
  db: Database.Database,
  filePath: string,
  asOf: string,
  notes = "Consolidated Screening List CSV snapshot.",
): { snapshotId: number; rowCount: number; contentHash: string; skipped: boolean } {
  const absolute = path.resolve(filePath);
  const contentHash = sha256File(absolute);
  const listId = sourceId(db, "csl");
  const existing = db
    .prepare("SELECT id, row_count FROM list_snapshots WHERE source_list_id = ? AND content_hash = ?")
    .get(listId, contentHash) as { id: number; row_count: number } | undefined;
  if (existing) {
    return { snapshotId: existing.id, rowCount: existing.row_count, contentHash, skipped: true };
  }

  const rows = parseCsv(fs.readFileSync(absolute, "utf8"));
  const header = rows[0];
  if (!header) throw new Error("CSL file is empty");
  const col = (name: string) => {
    const index = header.indexOf(name);
    if (index < 0) throw new Error(`CSL file is missing the ${name} column`);
    return index;
  };
  const nameCol = col("name");
  const altCol = col("alt_names");
  const addrCol = col("addresses");
  const sourceCol = col("source");
  const typeCol = col("type");
  const urlCol = col("source_list_url");
  const idCol = header.indexOf("_id");
  const programsCol = header.indexOf("programs");

  const insertSnap = db.prepare(
    `INSERT INTO list_snapshots (source_list_id, fetched_at, as_of_date, content_hash, raw_label, row_count, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertItem = db.prepare(
    `INSERT INTO listed_items (
      snapshot_id, source_slug, manufacturer, product_name, part_number, category, list_status,
      country_codes, extra, norm_manufacturer, norm_product, norm_part_number
    ) VALUES (?, 'csl', ?, '', '', '', 'on_list', ?, ?, ?, '', '')`,
  );
  const insertName = db.prepare(
    `INSERT INTO entity_names (item_id, norm_name, display_name, kind) VALUES (?, ?, ?, ?)`,
  );

  const dataRows = rows.slice(1);
  const loaded = db.transaction(() => {
    const snap = insertSnap.run(listId, new Date().toISOString(), asOf, contentHash, absolute, dataRows.length, notes);
    const snapshotId = Number(snap.lastInsertRowid);
    let kept = 0;
    for (const row of dataRows) {
      const display = (row[nameCol] ?? "").trim();
      const norm = normalizeName(display);
      if (!display || !norm) continue;
      const altRaw = row[altCol] ?? "";
      const aliases = altRaw
        .split(";")
        .map((part) => part.trim())
        .filter(Boolean);
      const countries = countriesInAddress(row[addrCol] ?? "");
      const extra = {
        type: (row[typeCol] ?? "").trim(),
        subsource: (row[sourceCol] ?? "").trim(),
        programs: programsCol >= 0 ? (row[programsCol] ?? "").trim() : "",
        url: (row[urlCol] ?? "").trim(),
        sourceId: idCol >= 0 ? (row[idCol] ?? "").trim() : "",
      };
      const item = insertItem.run(snapshotId, display, countries.join(","), JSON.stringify(extra), norm);
      const itemId = Number(item.lastInsertRowid);
      const seen = new Set<string>();
      insertName.run(itemId, norm, display, "primary");
      seen.add(norm);
      for (const alias of aliases) {
        const aliasNorm = normalizeName(alias);
        if (!aliasNorm || seen.has(aliasNorm)) continue;
        seen.add(aliasNorm);
        insertName.run(itemId, aliasNorm, alias, "alias");
      }
      kept++;
    }
    db.prepare("UPDATE list_snapshots SET row_count = ? WHERE id = ?").run(kept, snapshotId);
    return { snapshotId, rowCount: kept };
  })();

  return { ...loaded, contentHash, skipped: false };
}
