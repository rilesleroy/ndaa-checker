import fs from "fs";
import path from "path";
import type Database from "better-sqlite3";
import { CATEGORY_BY_SLUG } from "./catalog";
import { sha256File, sha256Text } from "./csl";
import { parseCsv } from "./csv";
import { normalizeName, normalizePartNumber } from "./normalize";

const MANUAL = new Set(["blue_list", "blue_framework", "green_uas"]);

export interface ManualImportResult {
  snapshotId: number;
  rowCount: number;
  contentHash: string;
  skipped: boolean;
}

function headerIndex(header: string[], ...names: string[]): number {
  const wanted = new Set(names);
  return header.findIndex((cell) => wanted.has(cell.trim().toLowerCase().replace(/\s+/g, "_")));
}

export function importManualList(
  db: Database.Database,
  opts: { slug: string; filePath: string; asOf: string; notes?: string },
): ManualImportResult {
  if (!MANUAL.has(opts.slug)) {
    throw new Error(`Manual import supports blue_list, blue_framework, and green_uas. Got ${opts.slug}.`);
  }
  const absolute = path.resolve(opts.filePath);
  const contentHash = sha256File(absolute);
  return loadRows(db, opts.slug, contentHash, absolute, opts.asOf, opts.notes ?? `Manual import of ${path.basename(absolute)}.`, () =>
    parseCsv(fs.readFileSync(absolute, "utf8")),
  );
}

export function importJsonSeed(
  db: Database.Database,
  opts: { slug: string; filePath: string; asOf: string; notes: string },
): ManualImportResult {
  const absolute = path.resolve(opts.filePath);
  const raw = fs.readFileSync(absolute, "utf8");
  const contentHash = sha256Text(raw);
  const parsed = JSON.parse(raw) as {
    items: Array<{
      manufacturer: string;
      aliases?: string[];
      product?: string;
      part_number?: string;
      category?: string;
      approved?: string;
      note?: string;
      equipment?: string;
      purpose_limited?: boolean;
      included?: string;
      entry?: string;
    }>;
  };
  return loadRows(db, opts.slug, contentHash, absolute, opts.asOf, opts.notes, () => {
    const header = ["manufacturer", "product_name", "part_number", "category", "extra"];
    const body = parsed.items.map((item) => [
      item.manufacturer,
      item.product ?? item.equipment ?? item.entry ?? "named entry",
      item.part_number ?? "",
      item.category ?? item.equipment ?? "",
      JSON.stringify({
        aliasNorms: (item.aliases ?? []).map((alias) => normalizeName(alias)).filter(Boolean),
        aliasDisplays: item.aliases ?? [],
        approved: item.approved ?? item.included ?? "",
        note: item.note ?? item.entry ?? "",
        equipment: item.equipment ?? "",
        purposeLimited: Boolean(item.purpose_limited),
      }),
    ]);
    return [header, ...body];
  });
}

function loadRows(
  db: Database.Database,
  slug: string,
  contentHash: string,
  rawLabel: string,
  asOf: string,
  notes: string,
  read: () => string[][],
): ManualImportResult {
  const list = db.prepare("SELECT id FROM source_lists WHERE slug = ?").get(slug) as { id: number } | undefined;
  if (!list) throw new Error(`Unknown source list: ${slug}`);
  const existing = db
    .prepare("SELECT id, row_count FROM list_snapshots WHERE source_list_id = ? AND content_hash = ?")
    .get(list.id, contentHash) as { id: number; row_count: number } | undefined;
  if (existing) return { snapshotId: existing.id, rowCount: existing.row_count, contentHash, skipped: true };

  const table = read();
  const header = table[0]?.map((cell) => cell.trim()) ?? [];
  const manufacturerCol = headerIndex(header, "manufacturer", "maker", "mfr");
  const productCol = headerIndex(header, "product_name", "product", "model", "part_name");
  const partCol = headerIndex(header, "part_number", "pn", "mpn");
  const categoryCol = headerIndex(header, "category", "type");
  const countryCol = headerIndex(header, "country", "country_of_origin", "coo");
  const statusCol = headerIndex(header, "list_status", "status");
  const extraCol = headerIndex(header, "extra");
  if (manufacturerCol < 0) throw new Error("Import file needs a manufacturer column.");

  const insertSnap = db.prepare(
    `INSERT INTO list_snapshots (source_list_id, fetched_at, as_of_date, content_hash, raw_label, row_count, notes)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
  );
  const insertItem = db.prepare(
    `INSERT INTO listed_items (
      snapshot_id, source_slug, manufacturer, product_name, part_number, category, list_status,
      country_codes, extra, norm_manufacturer, norm_product, norm_part_number
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  const result = db.transaction(() => {
    const snap = insertSnap.run(list.id, new Date().toISOString(), asOf, contentHash, rawLabel, notes);
    const snapshotId = Number(snap.lastInsertRowid);
    let kept = 0;
    for (const row of table.slice(1)) {
      const manufacturer = (row[manufacturerCol] ?? "").trim();
      if (!manufacturer) continue;
      const product = productCol >= 0 ? (row[productCol] ?? "").trim() : "";
      const partNumber = partCol >= 0 ? (row[partCol] ?? "").trim() : "";
      if (!product && !partNumber) continue;
      let category = categoryCol >= 0 ? (row[categoryCol] ?? "").trim() : "";
      if (category && !CATEGORY_BY_SLUG.has(category) && !["telecommunications", "video_surveillance", "cybersecurity"].includes(category)) {
        category = category.toLowerCase().replace(/\s+/g, "_");
      }
      const country = countryCol >= 0 ? (row[countryCol] ?? "").trim() : "";
      const listStatus = statusCol >= 0 && row[statusCol]?.trim() ? row[statusCol].trim() : "listed";
      const extra = extraCol >= 0 && row[extraCol] ? row[extraCol] : "{}";
      insertItem.run(
        snapshotId,
        slug,
        manufacturer,
        product,
        partNumber,
        category,
        listStatus,
        country,
        extra,
        normalizeName(manufacturer),
        normalizeName(product),
        normalizePartNumber(partNumber),
      );
      kept++;
    }
    db.prepare("UPDATE list_snapshots SET row_count = ? WHERE id = ?").run(kept, snapshotId);
    return { snapshotId, rowCount: kept };
  })();

  return { ...result, contentHash, skipped: false };
}
