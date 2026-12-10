import { beforeAll, describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { getDb } from "../src/lib/db";
import { clearItemCache } from "../src/lib/match";
import { screenPart } from "../src/lib/screen";
import { setupDatabase } from "../src/lib/seed";
import type { PartInput, PartResult } from "../src/lib/types";

interface GoldPart {
  id: string;
  input: PartInput;
  expect: Record<string, string>;
  review: boolean;
  pending?: Record<string, string>;
  coveredEntity?: boolean;
}

function wipeManualLists(): void {
  const db = getDb();
  const ids = db
    .prepare(
      `SELECT s.id AS id FROM list_snapshots s
       JOIN source_lists l ON l.id = s.source_list_id
       WHERE l.slug IN ('blue_list', 'blue_framework', 'green_uas')`,
    )
    .all() as Array<{ id: number }>;
  for (const row of ids) {
    db.prepare("DELETE FROM listed_items WHERE snapshot_id = ?").run(row.id);
    db.prepare("DELETE FROM list_snapshots WHERE id = ?").run(row.id);
  }
  clearItemCache();
}

function status(part: PartResult, slug: string): string {
  return part.results.find((hit) => hit.ruleSlug === slug)?.status ?? "missing";
}

describe("gold set", () => {
  const file = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/gold/parts.json"), "utf8")) as {
    asOf: string;
    parts: GoldPart[];
  };

  beforeAll(() => {
    setupDatabase();
    wipeManualLists();
  });

  it("has at least 30 real-part cases", () => {
    expect(file.parts.length).toBeGreaterThanOrEqual(30);
  });

  it.each(file.parts.map((part) => [part.id, part] as const))("%s", (_id, part) => {
    const result = screenPart(getDb(), part.input, file.asOf);
    const actual = Object.fromEntries(result.results.map((hit) => [hit.ruleSlug, hit.status]));
    expect(actual).toEqual(part.expect);
    expect(result.review).toBe(part.review);
    for (const [slug, pending] of Object.entries(part.pending ?? {})) {
      expect(result.results.find((hit) => hit.ruleSlug === slug)?.pending?.status).toBe(pending);
    }
    const asda = result.results.find((hit) => hit.ruleSlug === "asda");
    if (part.coveredEntity) expect(asda?.coveredEntity?.name).toBeTruthy();
    if (part.id === "fuzzy-autel" || part.id === "fuzzy-sz-dji") {
      expect(status(result, "asda")).not.toBe("not_compliant");
      expect(result.results.find((hit) => hit.ruleSlug === "asda")?.reason.toLowerCase()).toContain("not");
    }
    if (part.id === "skydio-x10-us") {
      expect(result.results.find((hit) => hit.ruleSlug === "blue_list")?.label).toBe("Unknown");
      expect(result.results.find((hit) => hit.ruleSlug === "blue_list")?.reason.toLowerCase()).toContain("no dcma blue list");
    }
    if (part.id === "holybro-kakute-no-coo") {
      expect(result.results.find((hit) => hit.ruleSlug === "fcc_covered")?.reason.toLowerCase()).toContain("unknown");
    }
    if (part.id === "dji-prop-cn") {
      for (const slug of ["ndaa", "asda", "fcc_covered"]) expect(status(result, slug)).not.toBe("not_compliant");
    }
  });
});
