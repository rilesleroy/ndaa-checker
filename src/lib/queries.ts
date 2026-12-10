import type Database from "better-sqlite3";

export interface SnapshotRow {
  id: number;
  slug: string;
  name: string;
  url: string;
  authority: string;
  ingest_mode: string;
  source_notes: string;
  as_of_date: string | null;
  content_hash: string | null;
  row_count: number | null;
  raw_label: string | null;
  fetched_at: string | null;
  snapshot_notes: string | null;
}

export function listSources(db: Database.Database): SnapshotRow[] {
  return db
    .prepare(
      `SELECT l.slug, l.name, l.url, l.authority, l.ingest_mode, l.notes AS source_notes,
              s.id, s.as_of_date, s.content_hash, s.row_count, s.raw_label, s.fetched_at,
              s.notes AS snapshot_notes
       FROM source_lists l
       LEFT JOIN list_snapshots s ON s.id = (
         SELECT id FROM list_snapshots
         WHERE source_list_id = l.id
         ORDER BY as_of_date DESC, id DESC
         LIMIT 1
       )
       ORDER BY l.id`,
    )
    .all() as SnapshotRow[];
}

export function snapshotFor(db: Database.Database, slug: string, asOf: string): SnapshotRow | null {
  const row = db
    .prepare(
      `SELECT l.slug, l.name, l.url, l.authority, l.ingest_mode, l.notes AS source_notes,
              s.id, s.as_of_date, s.content_hash, s.row_count, s.raw_label, s.fetched_at,
              s.notes AS snapshot_notes
       FROM list_snapshots s
       JOIN source_lists l ON l.id = s.source_list_id
       WHERE l.slug = ? AND s.as_of_date <= ?
       ORDER BY s.as_of_date DESC, s.id DESC
       LIMIT 1`,
    )
    .get(slug, asOf) as SnapshotRow | undefined;
  return row ?? null;
}

export function shortHash(hash: string | null | undefined): string {
  if (!hash) return "none";
  return hash.slice(0, 12);
}
