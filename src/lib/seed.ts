import path from "path";
import { createHash } from "crypto";
import type Database from "better-sqlite3";
import { ingestCslFile, sha256Text } from "./csl";
import { openDatabase, projectRoot } from "./db";
import { importJsonSeed } from "./import-list";
import { SCHEMA_SQL, SCHEMA_VERSION } from "./schema";
import { RULES, assertRuleCatalog } from "./rule-data";
import { clearMatchCache, clearItemCache } from "./match";
import { clearScreenCache } from "./screen";

const SOURCES = [
  {
    slug: "csl",
    name: "Consolidated Screening List",
    url: "https://www.trade.gov/consolidated-screening-list",
    authority: "International Trade Administration",
    ingest_mode: "download",
    notes:
      "Category (A) of the American Security Drone Act covered-foreign-entity definition. Download: https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.csv. This is not the full FASC list. Categories (B) through (E) are not included.",
  },
  {
    slug: "fcc_conditional",
    name: "FCC UAS conditional approvals",
    url: "https://www.fcc.gov/supplychain/coveredlist",
    authority: "FCC Public Safety and Homeland Security Bureau",
    ingest_mode: "seed",
    notes: "UAS entries from DA 26-761 Appendix B (July 21, 2026). Routers are omitted. Open-ended while the onshoring plan is followed; that condition is not verified here.",
  },
  {
    slug: "fcc_named_producers",
    name: "FCC Covered List named producers",
    url: "https://www.fcc.gov/supplychain/coveredlist",
    authority: "FCC Public Safety and Homeland Security Bureau",
    ingest_mode: "seed",
    notes:
      "Producer-named entries from DA 26-761 Appendix A, excluding telecommunications-service carriers and the separate foreign-produced UAS category. Purpose-limited video and cybersecurity entries are not automatic fails.",
  },
  {
    slug: "blue_list",
    name: "DCMA Blue List",
    url: "https://bluelist.dcma.mil",
    authority: "Defense Contract Management Agency",
    ingest_mode: "manual",
    notes: "No known bulk download. Import a file with npm run import-list. Nothing is scraped and no entries are shipped.",
  },
  {
    slug: "blue_framework",
    name: "Blue UAS Framework",
    url: "https://bluelist.appsplatformportals.us/Framework/",
    authority: "Defense Innovation Unit / DCMA",
    ingest_mode: "manual",
    notes: "No known bulk download. DA 26-761 treats this list, together with the cleared list, as the Blue UAS list for the FCC exemption. Import a file. Nothing is scraped.",
  },
  {
    slug: "green_uas",
    name: "Green UAS",
    url: "https://www.auvsi.org/",
    authority: "AUVSI",
    ingest_mode: "manual",
    notes: "Published as HTML. No known bulk download. Import a file. Nothing is scraped.",
  },
];

function rulesHash(): string {
  return sha256Text(JSON.stringify(RULES));
}

export function setupDatabase(file?: string): void {
  assertRuleCatalog();
  const db = openDatabase(file);
  const hasMeta = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'meta'").get();
  const version = hasMeta
    ? (db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string } | undefined)
    : undefined;
  if (!hasMeta || version?.value !== SCHEMA_VERSION) {
    db.exec(`
      DROP TABLE IF EXISTS entity_names;
      DROP TABLE IF EXISTS listed_items;
      DROP TABLE IF EXISTS list_snapshots;
      DROP TABLE IF EXISTS rule_categories;
      DROP TABLE IF EXISTS rules;
      DROP TABLE IF EXISTS signups;
      DROP TABLE IF EXISTS source_lists;
      DROP TABLE IF EXISTS meta;
    `);
    db.exec(SCHEMA_SQL);
    db.prepare("INSERT INTO meta (key, value) VALUES ('schema_version', ?)").run(SCHEMA_VERSION);
  } else if (!db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'rules'").get()) {
    db.exec(SCHEMA_SQL);
  }
  seedSources(db);
  seedRules(db);
  const cslPath = path.join(projectRoot(), "data/snapshots/csl/2026-12-09/consolidated.csv");
  const csl = ingestCslFile(
    db,
    cslPath,
    "2026-12-09",
    "Seed snapshot dated December 9, 2026, from the trade.gov consolidated CSV. Kept in the repo so a local run does not need a download.",
  );
  const conditional = importJsonSeed(db, {
    slug: "fcc_conditional",
    filePath: path.join(projectRoot(), "data/seeds/fcc-conditional-approvals.json"),
    asOf: "2026-07-21",
    notes: "DA 26-761 Appendix B UAS conditional approvals.",
  });
  const producers = importJsonSeed(db, {
    slug: "fcc_named_producers",
    filePath: path.join(projectRoot(), "data/seeds/fcc-named-producers.json"),
    asOf: "2026-07-21",
    notes: "DA 26-761 Appendix A named producer entries used for telecommunications equipment.",
  });
  db.close();
  clearMatchCache();
  clearItemCache();
  clearScreenCache();
  console.log(
    `Setup complete. CSL ${csl.skipped ? "already loaded" : "loaded"} (${csl.rowCount} entities, ${csl.contentHash.slice(0, 12)}). Conditional approvals ${conditional.rowCount}. Named producers ${producers.rowCount}.`,
  );
}

function seedSources(db: Database.Database): void {
  const stmt = db.prepare(
    `INSERT INTO source_lists (slug, name, url, authority, ingest_mode, notes)
     VALUES (@slug, @name, @url, @authority, @ingest_mode, @notes)
     ON CONFLICT(slug) DO UPDATE SET
       name = excluded.name,
       url = excluded.url,
       authority = excluded.authority,
       ingest_mode = excluded.ingest_mode,
       notes = excluded.notes`,
  );
  for (const source of SOURCES) stmt.run(source);
}

function seedRules(db: Database.Database): void {
  const hash = rulesHash();
  const current = db.prepare("SELECT value FROM meta WHERE key = 'rules_hash'").get() as { value: string } | undefined;
  if (current?.value === hash) return;
  const insertRule = db.prepare(
    `INSERT INTO rules (slug, version, name, citation, effective_from, effective_to, source_url, source_date, summary, logic_key)
     VALUES (@slug, @version, @name, @citation, @effective_from, @effective_to, @source_url, @source_date, @summary, @logic_key)`,
  );
  const insertCat = db.prepare(
    `INSERT INTO rule_categories (rule_slug, rule_version, category_slug, applicability, basis, effective_from, notes)
     VALUES (@rule_slug, @rule_version, @category_slug, @applicability, @basis, @effective_from, @notes)`,
  );
  db.transaction(() => {
    db.exec("DELETE FROM rule_categories; DELETE FROM rules;");
    for (const rule of RULES) {
      insertRule.run({
        slug: rule.slug,
        version: rule.version,
        name: rule.name,
        citation: rule.citation,
        effective_from: rule.effective_from,
        effective_to: rule.effective_to,
        source_url: rule.source_url,
        source_date: rule.source_date,
        summary: rule.summary,
        logic_key: rule.logic_key,
      });
      for (const category of rule.categories) {
        insertCat.run({
          rule_slug: rule.slug,
          rule_version: rule.version,
          category_slug: category.slug,
          applicability: category.applicability,
          basis: category.basis,
          effective_from: category.effective_from,
          notes: category.notes,
        });
      }
    }
    db.prepare(
      `INSERT INTO meta (key, value) VALUES ('rules_hash', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ).run(hash);
  })();
  console.log(`Loaded ${RULES.length} rules (${hash.slice(0, 12)}).`);
}

export function rulesFingerprint(): string {
  return createHash("sha256").update(JSON.stringify(RULES)).digest("hex");
}
