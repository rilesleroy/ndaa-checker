import type Database from "better-sqlite3";
import { collapseSpaces, normalizeName, normalizePartNumber, similarity } from "./normalize";
import { snapshotFor, type SnapshotRow } from "./queries";

export interface NameRec {
  itemId: number;
  norm: string;
  display: string;
  countries: string[];
  type: string;
  subsource: string;
  url: string;
}

interface NameIndex {
  snapshotId: number;
  byNorm: Map<string, NameRec[]>;
  byCollapsed: Map<string, NameRec[]>;
  byToken: Map<string, NameRec[]>;
}

const indexes = new Map<number, NameIndex>();

export function clearMatchCache(): void {
  indexes.clear();
}

function push(map: Map<string, NameRec[]>, key: string, rec: NameRec) {
  const bucket = map.get(key);
  if (bucket) bucket.push(rec);
  else map.set(key, [rec]);
}

export function entityIndex(db: Database.Database, snapshotId: number): NameIndex {
  const cached = indexes.get(snapshotId);
  if (cached) return cached;
  const rows = db
    .prepare(
      `SELECT n.item_id, n.norm_name, n.display_name, i.country_codes, i.extra
       FROM entity_names n
       JOIN listed_items i ON i.id = n.item_id
       WHERE i.snapshot_id = ?`,
    )
    .all(snapshotId) as Array<{
    item_id: number;
    norm_name: string;
    display_name: string;
    country_codes: string;
    extra: string;
  }>;
  const index: NameIndex = {
    snapshotId,
    byNorm: new Map(),
    byCollapsed: new Map(),
    byToken: new Map(),
  };
  for (const row of rows) {
    let extra: { type?: string; subsource?: string; url?: string } = {};
    try {
      extra = JSON.parse(row.extra) as typeof extra;
    } catch {
      extra = {};
    }
    const rec: NameRec = {
      itemId: row.item_id,
      norm: row.norm_name,
      display: row.display_name,
      countries: row.country_codes ? row.country_codes.split(",").filter(Boolean) : [],
      type: extra.type ?? "",
      subsource: extra.subsource ?? "",
      url: extra.url ?? "",
    };
    push(index.byNorm, rec.norm, rec);
    push(index.byCollapsed, collapseSpaces(rec.norm), rec);
    const token = rec.norm.split(" ")[0];
    if (token) push(index.byToken, token, rec);
  }
  indexes.set(snapshotId, index);
  return index;
}

export interface EntityMatch {
  exact: NameRec[];
  review: Array<NameRec & { detail: string }>;
  individualsOnly: boolean;
}

function dedupeItems(recs: NameRec[]): NameRec[] {
  const seen = new Set<number>();
  const out: NameRec[] = [];
  for (const rec of recs) {
    if (seen.has(rec.itemId)) continue;
    seen.add(rec.itemId);
    out.push(rec);
  }
  return out;
}

export function matchEntityName(index: NameIndex | null, manufacturer: string): EntityMatch {
  const empty = { exact: [], review: [], individualsOnly: false };
  const query = normalizeName(manufacturer);
  if (!index || query.length < 2) return empty;
  const exactAll = dedupeItems(index.byNorm.get(query) ?? []);
  const entities = exactAll.filter((rec) => rec.type !== "Individual");
  const individualsOnly = exactAll.length > 0 && entities.length === 0;
  if (entities.length > 0) {
    return { exact: entities, review: [], individualsOnly: false };
  }

  const review: Array<NameRec & { detail: string }> = [];
  const seen = new Set<number>();
  const add = (rec: NameRec, detail: string) => {
    if (seen.has(rec.itemId) || rec.type === "Individual") return;
    seen.add(rec.itemId);
    review.push({ ...rec, detail });
  };

  if (query.length >= 6) {
    for (const rec of index.byCollapsed.get(collapseSpaces(query)) ?? []) {
      if (rec.norm !== query) add(rec, "Same letters with different spacing. Not treated as a match.");
    }
    if (review.length < 5) {
      const token = query.split(" ")[0] ?? "";
      for (const rec of index.byToken.get(token) ?? []) {
        if (rec.norm !== query && rec.norm.startsWith(`${query} `)) {
          add(rec, "Name continues past the text you entered. Not treated as a match.");
        }
        if (review.length >= 5) break;
      }
    }
  }

  if (review.length < 5 && query.length >= 8) {
    const first = query.split(" ")[0] ?? "";
    const keys = new Set<string>([first]);
    if (first.length >= 5) {
      let checked = 0;
      for (const key of index.byToken.keys()) {
        if (key[0] !== first[0] || Math.abs(key.length - first.length) > 1) continue;
        checked++;
        if (checked > 4000) break;
        if (similarity(key, first) >= 0.8) keys.add(key);
        if (keys.size > 8) break;
      }
    }
    for (const key of keys) {
      for (const rec of index.byToken.get(key) ?? []) {
        if (rec.norm === query || seen.has(rec.itemId)) continue;
        if (Math.abs(rec.norm.length - query.length) > 2) continue;
        const score = similarity(query, rec.norm);
        if (score >= 0.9) add(rec, `Close spelling (${Math.round(score * 100)}%). Not treated as a match.`);
        if (review.length >= 5) break;
      }
      if (review.length >= 5) break;
    }
  }

  return { exact: [], review: review.slice(0, 5), individualsOnly };
}

export interface ListedRow {
  id: number;
  manufacturer: string;
  productName: string;
  partNumber: string;
  category: string;
  normManufacturer: string;
  normProduct: string;
  normPartNumber: string;
  extra: {
    aliasNorms?: string[];
    aliasDisplays?: string[];
    approved?: string;
    note?: string;
    equipment?: string;
    purposeLimited?: boolean;
  };
}

const itemCache = new Map<number, ListedRow[]>();

export function snapshotItems(db: Database.Database, snapshotId: number): ListedRow[] {
  const cached = itemCache.get(snapshotId);
  if (cached) return cached;
  const rows = db
    .prepare(
      `SELECT id, manufacturer, product_name, part_number, category, norm_manufacturer, norm_product, norm_part_number, extra
       FROM listed_items WHERE snapshot_id = ?`,
    )
    .all(snapshotId) as Array<{
    id: number;
    manufacturer: string;
    product_name: string;
    part_number: string;
    category: string;
    norm_manufacturer: string;
    norm_product: string;
    norm_part_number: string;
    extra: string;
  }>;
  const items = rows.map((row) => {
    let extra: ListedRow["extra"] = {};
    try {
      extra = JSON.parse(row.extra) as ListedRow["extra"];
    } catch {
      extra = {};
    }
    return {
      id: row.id,
      manufacturer: row.manufacturer,
      productName: row.product_name,
      partNumber: row.part_number,
      category: row.category,
      normManufacturer: row.norm_manufacturer,
      normProduct: row.norm_product,
      normPartNumber: row.norm_part_number,
      extra,
    };
  });
  itemCache.set(snapshotId, items);
  return items;
}

export function clearItemCache(): void {
  itemCache.clear();
}

function manufacturerHit(item: ListedRow, maker: string): boolean {
  if (!maker) return false;
  if (item.normManufacturer === maker) return true;
  return (item.extra.aliasNorms ?? []).includes(maker);
}

function productHit(item: ListedRow, product: string): boolean {
  if (!item.normProduct || !product) return false;
  if (item.normProduct === product) return true;
  const stored = item.normProduct.split(" ");
  const query = product.split(" ");
  if (stored.length >= 2) {
    for (let i = 0; i <= query.length - stored.length; i++) {
      if (stored.every((token, offset) => query[i + offset] === token)) return true;
    }
    return false;
  }
  const token = stored[0] ?? "";
  if (token.length < 2) return false;
  return query.includes(token) && query.length <= 6;
}

export interface ListMatch {
  exact: ListedRow | null;
  review: Array<{ item: ListedRow; detail: string }>;
}

export function matchListed(items: ListedRow[], manufacturer: string, product: string, partNumber: string): ListMatch {
  const maker = normalizeName(manufacturer);
  const prod = normalizeName(product);
  const pn = normalizePartNumber(partNumber);
  const review: Array<{ item: ListedRow; detail: string }> = [];

  if (pn.length >= 5) {
    const byPart = items.filter((item) => item.normPartNumber && item.normPartNumber === pn);
    const compatible = byPart.filter((item) => !maker || manufacturerHit(item, maker));
    if (compatible.length === 1) return { exact: compatible[0]!, review: [] };
    if (compatible.length > 1) return { exact: compatible[0]!, review: [] };
    if (byPart.length > 0 && maker) {
      review.push({
        item: byPart[0]!,
        detail: "Part number matches a listed row but the manufacturer does not. Not treated as a listing.",
      });
    }
  }

  if (maker && prod) {
    const exact = items.find((item) => manufacturerHit(item, maker) && productHit(item, prod));
    if (exact) return { exact, review: [] };
    for (const item of items) {
      if (!manufacturerHit(item, maker) || !item.normProduct) continue;
      if (Math.abs(item.normProduct.length - prod.length) > 4) continue;
      if (item.normProduct.length >= 4 && similarity(item.normProduct, prod) >= 0.9) {
        review.push({
          item,
          detail: "Manufacturer matches and the model name is close. Not treated as a listing.",
        });
        if (review.length >= 3) break;
      }
    }
  }

  if (maker && review.length === 0) {
    const sameMaker = items.filter((item) => manufacturerHit(item, maker));
    if (sameMaker.length > 0) {
      const note = sameMaker[0]?.extra.note;
      review.push({
        item: sameMaker[0]!,
        detail:
          note ||
          "Manufacturer matches a listed row, but the model or part number does not. Not treated as a listing or an exemption.",
      });
    }
  }

  return { exact: null, review: review.slice(0, 3) };
}

export function loadCslIndex(db: Database.Database, asOf: string): { snapshot: SnapshotRow | null; index: NameIndex | null } {
  const snapshot = snapshotFor(db, "csl", asOf);
  if (!snapshot?.id) return { snapshot: null, index: null };
  return { snapshot, index: entityIndex(db, snapshot.id) };
}
