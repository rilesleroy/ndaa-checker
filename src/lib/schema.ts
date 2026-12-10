export const SCHEMA_VERSION = "1";

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS source_lists (
  id INTEGER PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  authority TEXT NOT NULL,
  ingest_mode TEXT NOT NULL,
  notes TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS list_snapshots (
  id INTEGER PRIMARY KEY,
  source_list_id INTEGER NOT NULL REFERENCES source_lists(id),
  fetched_at TEXT NOT NULL,
  as_of_date TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  raw_label TEXT NOT NULL,
  row_count INTEGER NOT NULL,
  notes TEXT NOT NULL,
  UNIQUE(source_list_id, content_hash)
);

CREATE TABLE IF NOT EXISTS listed_items (
  id INTEGER PRIMARY KEY,
  snapshot_id INTEGER NOT NULL REFERENCES list_snapshots(id),
  source_slug TEXT NOT NULL,
  manufacturer TEXT NOT NULL,
  product_name TEXT NOT NULL,
  part_number TEXT NOT NULL,
  category TEXT NOT NULL,
  list_status TEXT NOT NULL,
  country_codes TEXT NOT NULL,
  extra TEXT NOT NULL,
  norm_manufacturer TEXT NOT NULL,
  norm_product TEXT NOT NULL,
  norm_part_number TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS entity_names (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES listed_items(id),
  norm_name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  kind TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rules (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL,
  version TEXT NOT NULL,
  name TEXT NOT NULL,
  citation TEXT NOT NULL,
  effective_from TEXT,
  effective_to TEXT,
  source_url TEXT NOT NULL,
  source_date TEXT NOT NULL,
  summary TEXT NOT NULL,
  logic_key TEXT NOT NULL,
  UNIQUE(slug, version)
);

CREATE TABLE IF NOT EXISTS rule_categories (
  id INTEGER PRIMARY KEY,
  rule_slug TEXT NOT NULL,
  rule_version TEXT NOT NULL,
  category_slug TEXT NOT NULL,
  applicability TEXT NOT NULL,
  basis TEXT NOT NULL,
  effective_from TEXT,
  notes TEXT NOT NULL,
  UNIQUE(rule_slug, rule_version, category_slug)
);

CREATE TABLE IF NOT EXISTS signups (
  id INTEGER PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL,
  source TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_items_snapshot ON listed_items(snapshot_id);
CREATE INDEX IF NOT EXISTS idx_items_source_part ON listed_items(source_slug, norm_part_number);
CREATE INDEX IF NOT EXISTS idx_items_source_mfr ON listed_items(source_slug, norm_manufacturer);
CREATE INDEX IF NOT EXISTS idx_entity_norm ON entity_names(norm_name);
CREATE INDEX IF NOT EXISTS idx_entity_item ON entity_names(item_id);
`;
