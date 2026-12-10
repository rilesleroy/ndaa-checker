import { CATEGORY_BY_SLUG, categoryLabel } from "./catalog";
import type { PartInput } from "./types";

export const COLUMN_FIELDS = [
  { key: "manufacturer", label: "Manufacturer" },
  { key: "partName", label: "Part name" },
  { key: "partNumber", label: "Part number" },
  { key: "category", label: "Category" },
  { key: "countryOfOrigin", label: "Country of origin" },
  { key: "supplier", label: "Supplier" },
] as const;

export type ColumnKey = (typeof COLUMN_FIELDS)[number]["key"] | "ignore";

const HEADER_RULES: Array<[Exclude<ColumnKey, "ignore">, RegExp]> = [
  ["manufacturer", /^(mfr|manufacturer|maker|brand|oem)$/],
  ["partNumber", /^(pn|p\/n|part number|part no|part #|sku|mpn|model number)$/],
  ["partName", /^(part name|item|description|component|product|model|part|name)$/],
  ["category", /^(category|type|class|kind)$/],
  ["countryOfOrigin", /^(coo|country|country of origin|origin|made in)$/],
  ["supplier", /^(supplier|vendor|distributor)$/],
];

export function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/\./g, "").replace(/\s+/g, " ");
}

export function suggestColumnMap(headers: string[]): ColumnKey[] {
  const used = new Set<string>();
  return headers.map((header) => {
    const key = normalizeHeader(header);
    for (const [field, pattern] of HEADER_RULES) {
      if (used.has(field)) continue;
      if (pattern.test(key)) {
        used.add(field);
        return field;
      }
    }
    return "ignore";
  });
}

const CATEGORY_RULES: Array<[string, RegExp]> = [
  ["esc", /\b(esc|electronic speed)\b/],
  ["flight_controller", /\b(flight controller|flight control|autopilot)\b/],
  ["ground_control_station", /\b(ground control|gcs)\b/],
  ["docking_station", /\bdock/],
  ["mission_software", /\bmission planning\b/],
  ["network_software", /\bnetwork management\b/],
  ["operating_software", /\b(operating software|firmware)\b/],
  ["data_storage", /\b(data storage|microsd|memory card|ssd)\b/],
  ["gnss", /\b(gnss|gps)\b/],
  ["navigation", /\bnavigation module\b|\bnavigation\b/],
  ["data_transmission", /\b(data link|data transmission|video link)\b/],
  ["communications", /\b(communications|lte|telemetry)\b/],
  ["radio", /\b(radio|c2 link|c2)\b/],
  ["camera", /\bcamera\b/],
  ["gimbal", /\bgimbal\b/],
  ["bms", /\b(bms|battery management)\b/],
  ["battery", /\bbatter/],
  ["motor", /\bmotor\b/],
  ["airframe", /\b(propeller|prop|airframe|frame)\b/],
  ["complete_uas", /\b(complete drone|unmanned aircraft|uas|uav|drone|aircraft)\b/],
  ["network", /\bnetwork\b/],
];

export function suggestCategory(value: string | undefined | null): string | null {
  const text = (value ?? "").trim().toLowerCase();
  if (!text) return null;
  if (CATEGORY_BY_SLUG.has(text)) return text;
  const underscored = text.replace(/\s+/g, "_");
  if (CATEGORY_BY_SLUG.has(underscored)) return underscored;
  for (const [slug, pattern] of CATEGORY_RULES) {
    if (pattern.test(text)) return slug;
  }
  return null;
}

export function distinctCategoryValues(rows: string[][], categoryIndex: number): string[] {
  const values = new Set<string>();
  if (categoryIndex < 0) return [];
  for (const row of rows) {
    const value = (row[categoryIndex] ?? "").trim();
    if (value) values.add(value);
  }
  return [...values];
}

export function applyColumnMap(
  rows: string[][],
  headers: string[],
  columnMap: ColumnKey[],
  categoryMap: Record<string, string>,
): PartInput[] {
  const index: Partial<Record<Exclude<ColumnKey, "ignore">, number>> = {};
  headers.forEach((_, i) => {
    const field = columnMap[i];
    if (field && field !== "ignore" && index[field] === undefined) index[field] = i;
  });
  return rows
    .map((row) => {
      const read = (field: Exclude<ColumnKey, "ignore">) => {
        const i = index[field];
        return i === undefined ? "" : (row[i] ?? "").trim();
      };
      const rawCategory = read("category");
      const mapped = rawCategory ? categoryMap[rawCategory] || suggestCategory(rawCategory) || "other" : "other";
      const part: PartInput = {
        manufacturer: read("manufacturer"),
        partName: read("partName"),
        partNumber: read("partNumber"),
        category: mapped,
        countryOfOrigin: read("countryOfOrigin"),
        supplier: read("supplier"),
      };
      return part;
    })
    .filter((part) => part.manufacturer || part.partName || part.partNumber);
}

export function categoryChoices(): Array<{ slug: string; label: string }> {
  return [...CATEGORY_BY_SLUG.values()].map((category) => ({ slug: category.slug, label: category.label }));
}

export function mappedCategoryLabel(slug: string): string {
  return categoryLabel(slug);
}
