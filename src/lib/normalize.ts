const SUFFIXES = new Set([
  "incorporated",
  "corporation",
  "company",
  "companies",
  "limited",
  "ltd",
  "llc",
  "inc",
  "co",
  "corp",
  "gmbh",
  "sarl",
  "sa",
  "ag",
  "plc",
  "pty",
  "bv",
  "nv",
  "kk",
  "srl",
  "spa",
  "lp",
  "llp",
  "kft",
  "oy",
  "ab",
  "aps",
  "sas",
  "kg",
  "ohg",
  "the",
]);

export function normalizeName(input: string | null | undefined): string {
  if (!input) return "";
  let text = input.normalize("NFKC").toLowerCase().replace(/&/g, " and ");
  text = text.replace(/[^a-z0-9]+/g, " ").trim();
  let tokens = text.split(/\s+/).filter(Boolean);
  if (tokens[0] === "the") tokens = tokens.slice(1);
  while (tokens.length > 1 && SUFFIXES.has(tokens[tokens.length - 1]!)) {
    tokens.pop();
  }
  return tokens.join(" ");
}

export function collapseSpaces(normalized: string): string {
  return normalized.replace(/ /g, "");
}

export function normalizePartNumber(input: string | null | undefined): string {
  if (!input) return "";
  return input.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  if (Math.abs(a.length - b.length) > 4) return Math.abs(a.length - b.length);
  const row = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) row[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j]!;
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + cost);
      prev = tmp;
    }
  }
  return row[b.length]!;
}

export function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  if (max === 0) return 1;
  return 1 - levenshtein(a, b) / max;
}
