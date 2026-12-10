import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { applyColumnMap, suggestColumnMap, suggestCategory } from "../src/lib/bom-map";
import { parseCsv } from "../src/lib/csv";
import { normalizeName } from "../src/lib/normalize";
import { getDb } from "../src/lib/db";
import { importManualList } from "../src/lib/import-list";
import { clearItemCache } from "../src/lib/match";
import { buildScreeningPdf } from "../src/lib/pdf";
import { screenPart, screenParts } from "../src/lib/screen";
import { setupDatabase } from "../src/lib/seed";
import { addSignup } from "../src/lib/signup";
import { assertRuleCatalog } from "../src/lib/rule-data";

const AS_OF = "2026-12-10";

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

function inflatePdf(pdf: Buffer): string {
  const chunks: Buffer[] = [pdf];
  const marker = Buffer.from("stream");
  let cursor = 0;
  while (cursor < pdf.length) {
    const start = pdf.indexOf(marker, cursor);
    if (start < 0) break;
    let dataStart = start + marker.length;
    if (pdf[dataStart] === 0x0d && pdf[dataStart + 1] === 0x0a) dataStart += 2;
    else if (pdf[dataStart] === 0x0a) dataStart += 1;
    const end = pdf.indexOf("endstream", dataStart);
    if (end < 0) break;
    let slice = pdf.subarray(dataStart, end);
    if (slice[slice.length - 1] === 0x0a) slice = slice.subarray(0, -1);
    if (slice[slice.length - 1] === 0x0d) slice = slice.subarray(0, -1);
    try {
      chunks.push(zlib.inflateSync(slice));
    } catch {
      // not a compressed stream
    }
    cursor = end + "endstream".length;
  }
  const raw = Buffer.concat(chunks).toString("latin1");
  return raw.replace(/<([0-9a-fA-F\s]+)>/g, (_match, hex: string) => {
    const cleaned = hex.replace(/\s+/g, "");
    if (cleaned.length < 2 || cleaned.length % 2) return "";
    return Buffer.from(cleaned, "hex").toString("latin1");
  });
}

describe("engine", () => {
  beforeAll(() => {
    setupDatabase();
    wipeManualLists();
  });
  afterAll(() => {
    wipeManualLists();
  });

  it("normalizes company suffixes", () => {
    expect(normalizeName("Huawei Technologies Co., Ltd.")).toBe("huawei technologies");
    expect(normalizeName("T-MOTOR")).toBe("t motor");
    expect(normalizeName("Air6 System GmbH")).toBe("air6 system");
  });

  it("stores a category map for every rule that has one", () => {
    assertRuleCatalog();
    const count = getDb().prepare("SELECT COUNT(*) AS n FROM rule_categories").get() as { n: number };
    expect(count.n).toBeGreaterThan(60);
  });

  it("maps messy BOM headers and does not invent a category", () => {
    const headers = ["Mfr", "Item", "P/N", "Type", "COO", "Vendor"];
    expect(suggestColumnMap(headers)).toEqual(["manufacturer", "partName", "partNumber", "category", "countryOfOrigin", "supplier"]);
    expect(suggestCategory("Flight controller")).toBe("flight_controller");
    expect(suggestCategory("mystery widget")).toBeNull();
    const parts = applyColumnMap([["DJI", "Mavic 3", "", "Complete drone", "CN", "shop"]], headers, suggestColumnMap(headers), {
      "Complete drone": "complete_uas",
    });
    expect(parts[0]?.category).toBe("complete_uas");
    expect(parts[0]?.supplier).toBe("shop");
  });

  it("returns not compliant for a foreign-made flight controller with no exemption, and unknown when origin is missing", () => {
    const db = getDb();
    const foreign = screenPart(db, { manufacturer: "Holybro", partName: "Kakute H7", category: "flight_controller", countryOfOrigin: "CN" }, AS_OF);
    const missing = screenPart(db, { manufacturer: "Holybro", partName: "Kakute H7", category: "flight_controller" }, AS_OF);
    expect(foreign.results.find((hit) => hit.ruleSlug === "fcc_covered")?.status).toBe("not_compliant");
    expect(missing.results.find((hit) => hit.ruleSlug === "fcc_covered")?.status).toBe("unknown");
    expect(foreign.results.every((hit) => hit.version && hit.sourceUrl)).toBe(true);
    expect(foreign.results.find((hit) => hit.ruleSlug === "fcc_covered")?.snapshots.some((snap) => snap.contentHash.length === 64)).toBe(true);
  });

  it("does not treat a CSL miss as compliant under the drone act", () => {
    const part = screenPart(getDb(), { manufacturer: "No Such Aero LLC", partName: "ZZZ-999", category: "flight_controller" }, AS_OF);
    expect(part.results.find((hit) => hit.ruleSlug === "asda")?.status).toBe("unknown");
    expect(part.results.find((hit) => hit.ruleSlug === "asda")?.reason.toLowerCase()).toContain("not a clearance");
  });

  it("keeps a fuzzy name off the covered-entity result", () => {
    const part = screenPart(getDb(), { manufacturer: "Autel Robotcs", partName: "EVO II", category: "complete_uas" }, AS_OF);
    const asda = part.results.find((hit) => hit.ruleSlug === "asda");
    expect(asda?.status).toBe("unknown");
    expect(asda?.review).toBe(true);
    expect(part.results.every((hit) => hit.status !== "listed")).toBe(true);
  });

  it("flags the FASC motor date and applies it on the effective date", () => {
    const db = getDb();
    const before = screenPart(db, { manufacturer: "T-Motor", partName: "MN5008", category: "motor", countryOfOrigin: "CN" }, AS_OF);
    const onDate = screenPart(db, { manufacturer: "T-Motor", partName: "MN5008", category: "motor", countryOfOrigin: "CN" }, "2027-01-07");
    expect(before.results.find((hit) => hit.ruleSlug === "asda")?.status).toBe("not_applicable");
    expect(before.results.find((hit) => hit.ruleSlug === "asda")?.pending?.status).toBe("not_compliant");
    expect(onDate.results.find((hit) => hit.ruleSlug === "asda")?.status).toBe("not_compliant");
    expect(before.results.find((hit) => hit.ruleSlug === "ndaa")?.status).toBe("not_applicable");
  });

  it("imports a manual Blue List fixture and refuses a fuzzy listing", () => {
    const db = getDb();
    const file = path.join(process.cwd(), "tests/fixtures/blue-list-not-official.csv");
    const imported = importManualList(db, { slug: "blue_list", filePath: file, asOf: "2026-12-01", notes: "Test fixture, not an official list." });
    expect(imported.rowCount).toBe(1);
    clearItemCache();
    const exact = screenPart(db, { manufacturer: "ModalAI", partName: "VOXL 2", category: "flight_controller", countryOfOrigin: "US" }, AS_OF);
    const fuzzy = screenPart(db, { manufacturer: "ModalAI", partName: "VOXL", category: "flight_controller", countryOfOrigin: "US" }, AS_OF);
    const blue = exact.results.find((hit) => hit.ruleSlug === "blue_list");
    expect(blue?.status).toBe("listed");
    expect(blue?.label).toBe("Listed on Blue List");
    expect(blue?.reason.toLowerCase()).toContain("finished aircraft");
    expect(fuzzy.results.find((hit) => hit.ruleSlug === "blue_list")?.status).not.toBe("listed");
    expect(fuzzy.results.find((hit) => hit.ruleSlug === "blue_list")?.review).toBe(true);
    expect(exact.results.find((hit) => hit.ruleSlug === "fcc_covered")?.status).toBe("exempt");
    wipeManualLists();
    const cleared = screenPart(db, { manufacturer: "ModalAI", partName: "VOXL 2", category: "flight_controller", countryOfOrigin: "US" }, AS_OF);
    expect(cleared.results.find((hit) => hit.ruleSlug === "blue_list")?.status).toBe("unknown");
  });

  it("screens a sample sheet without storing it", () => {
    const text = fs.readFileSync(path.join(process.cwd(), "examples/sample-bom.csv"), "utf8");
    const table = parseCsv(text);
    const headers = table[0] ?? [];
    const rows = table.slice(1);
    const map = suggestColumnMap(headers);
    const categoryMap: Record<string, string> = {};
    for (const row of rows) {
      const raw = row[3] ?? "";
      categoryMap[raw] = suggestCategory(raw) ?? "other";
    }
    const parts = applyColumnMap(rows, headers, map, categoryMap);
    expect(parts.length).toBeGreaterThanOrEqual(20);
    const report = screenParts(getDb(), parts, AS_OF);
    expect(report.summary.total).toBe(parts.length);
    expect(report.summary.notCompliant).toBeGreaterThan(0);
    expect(report.summary.unknown).toBeGreaterThan(0);
    expect(report.disclaimer.toLowerCase()).toContain("not a certification");
    const tables = getDb().prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('bom', 'bom_line')").all();
    expect(tables).toEqual([]);
  });

  it("builds a PDF that identifies itself as a screening result", async () => {
    const report = screenParts(getDb(), [{ manufacturer: "Holybro", partName: "Kakute H7", category: "flight_controller", countryOfOrigin: "CN" }], AS_OF);
    const pdf = Buffer.from(await buildScreeningPdf(report, { droneModel: "Bench quad", configuration: "Kakute only" }));
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    const text = inflatePdf(pdf).toLowerCase();
    expect(text).toContain("not a certification");
    expect(text).toContain("bench quad");
  });

  it("stores a signup locally and does not require a second row", () => {
    const db = getDb();
    const email = `builder-${Date.now()}@example.test`;
    expect(addSignup(db, email, "test").status).toBe("saved");
    expect(addSignup(db, email, "test").status).toBe("exists");
    expect(addSignup(db, "not-an-email", "test").status).toBe("invalid");
  });
});
