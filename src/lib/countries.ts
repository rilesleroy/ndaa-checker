const NAMES: Record<string, string> = {
  us: "US",
  usa: "US",
  "united states": "US",
  "united states of america": "US",
  cn: "CN",
  china: "CN",
  prc: "CN",
  "peoples republic of china": "CN",
  "people s republic of china": "CN",
  ru: "RU",
  russia: "RU",
  "russian federation": "RU",
  ir: "IR",
  iran: "IR",
  "islamic republic of iran": "IR",
  kp: "KP",
  "north korea": "KP",
  dprk: "KP",
  "democratic peoples republic of korea": "KP",
  kr: "KR",
  "south korea": "KR",
  "republic of korea": "KR",
  tw: "TW",
  taiwan: "TW",
  hk: "HK",
  "hong kong": "HK",
  mo: "MO",
  macau: "MO",
  macao: "MO",
  de: "DE",
  germany: "DE",
  fr: "FR",
  france: "FR",
  jp: "JP",
  japan: "JP",
  il: "IL",
  israel: "IL",
  gb: "GB",
  uk: "GB",
  "united kingdom": "GB",
  au: "AU",
  australia: "AU",
  ca: "CA",
  canada: "CA",
  ch: "CH",
  switzerland: "CH",
  nl: "NL",
  netherlands: "NL",
  "the netherlands": "NL",
  se: "SE",
  sweden: "SE",
  fi: "FI",
  finland: "FI",
  no: "NO",
  norway: "NO",
  it: "IT",
  italy: "IT",
  es: "ES",
  spain: "ES",
  pl: "PL",
  poland: "PL",
  ua: "UA",
  ukraine: "UA",
  tr: "TR",
  turkey: "TR",
  turkiye: "TR",
  in: "IN",
  india: "IN",
  mx: "MX",
  mexico: "MX",
  br: "BR",
  brazil: "BR",
  sg: "SG",
  singapore: "SG",
  my: "MY",
  malaysia: "MY",
  th: "TH",
  thailand: "TH",
  vn: "VN",
  vietnam: "VN",
  ph: "PH",
  philippines: "PH",
  id: "ID",
  indonesia: "ID",
  nz: "NZ",
  "new zealand": "NZ",
  at: "AT",
  austria: "AT",
  be: "BE",
  belgium: "BE",
  cz: "CZ",
  czechia: "CZ",
  "czech republic": "CZ",
  hu: "HU",
  hungary: "HU",
  ro: "RO",
  romania: "RO",
  ee: "EE",
  estonia: "EE",
  lt: "LT",
  lithuania: "LT",
  lv: "LV",
  latvia: "LV",
  ie: "IE",
  ireland: "IE",
  pt: "PT",
  portugal: "PT",
  dk: "DK",
  denmark: "DK",
  gr: "GR",
  greece: "GR",
  sk: "SK",
  slovakia: "SK",
  si: "SI",
  slovenia: "SI",
  bg: "BG",
  bulgaria: "BG",
  hr: "HR",
  croatia: "HR",
  ae: "AE",
  "united arab emirates": "AE",
  sa: "SA",
  "saudi arabia": "SA",
  qa: "QA",
  qatar: "QA",
  kw: "KW",
  kuwait: "KW",
  za: "ZA",
  "south africa": "ZA",
  ar: "AR",
  argentina: "AR",
  cl: "CL",
  chile: "CL",
  co: "CO",
  colombia: "CO",
  pk: "PK",
  pakistan: "PK",
  bd: "BD",
  bangladesh: "BD",
  lk: "LK",
  "sri lanka": "LK",
  ke: "KE",
  kenya: "KE",
  ng: "NG",
  nigeria: "NG",
  eg: "EG",
  egypt: "EG",
  ma: "MA",
  morocco: "MA",
  by: "BY",
  belarus: "BY",
  kz: "KZ",
  kazakhstan: "KZ",
  uz: "UZ",
  uzbekistan: "UZ",
  sy: "SY",
  syria: "SY",
  lb: "LB",
  lebanon: "LB",
  iq: "IQ",
  iraq: "IQ",
  ye: "YE",
  yemen: "YE",
  cu: "CU",
  cuba: "CU",
  ve: "VE",
  venezuela: "VE",
  mm: "MM",
  myanmar: "MM",
  kh: "KH",
  cambodia: "KH",
  la: "LA",
  laos: "LA",
};

const KNOWN = new Set(Object.values(NAMES));

export const COVERED_COUNTRY_CODES = ["CN", "RU", "IR", "KP"] as const;

export const NDAA_EXPANSION_DATE = "2022-12-23";
export const NDAA_ENACTED = "2019-12-20";

export function coveredCountryCodes(asOf: string): string[] {
  if (asOf < NDAA_ENACTED) return [];
  if (asOf < NDAA_EXPANSION_DATE) return ["CN"];
  return ["CN", "RU", "IR", "KP"];
}

export function isCoveredCountry(code: string, asOf: string): boolean {
  return coveredCountryCodes(asOf).includes(code);
}

export function countryName(code: string): string {
  const names: Record<string, string> = {
    CN: "China",
    RU: "Russia",
    IR: "Iran",
    KP: "North Korea",
    US: "the United States",
    HK: "Hong Kong",
    MO: "Macau",
    TW: "Taiwan",
    DE: "Germany",
    FR: "France",
    KR: "South Korea",
    JP: "Japan",
    IL: "Israel",
    GB: "the United Kingdom",
    AU: "Australia",
    CA: "Canada",
  };
  return names[code] ?? code;
}

export interface ParsedCountry {
  code: string | null;
  unrecognized: boolean;
  ambiguous: boolean;
}

export function parseCountry(input: string | null | undefined): ParsedCountry {
  if (!input || !input.trim()) return { code: null, unrecognized: false, ambiguous: false };
  const key = input
    .trim()
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/'/g, "")
    .replace(/\s+/g, " ");
  const code = NAMES[key];
  if (!code) {
    if (/^[a-z]{2}$/.test(key) && KNOWN.has(key.toUpperCase())) {
      const upper = key.toUpperCase();
      return { code: upper, unrecognized: false, ambiguous: upper === "HK" || upper === "MO" };
    }
    return { code: null, unrecognized: true, ambiguous: false };
  }
  return { code, unrecognized: false, ambiguous: code === "HK" || code === "MO" };
}

export function countriesInAddress(address: string): string[] {
  const found = new Set<string>();
  for (const chunk of address.split(";")) {
    const parts = chunk
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    for (let i = parts.length - 1; i >= Math.max(0, parts.length - 3); i--) {
      const parsed = parseCountry(parts[i]);
      if (parsed.code && !parsed.unrecognized) {
        found.add(parsed.code);
        break;
      }
    }
  }
  return [...found];
}

export type AddressSignal = "covered" | "noncovered" | "mixed" | "unknown";

export function addressSignal(codes: string[], asOf: string): AddressSignal {
  const unique = [...new Set(codes)];
  if (unique.length === 0) return "unknown";
  const covered = unique.filter((code) => isCoveredCountry(code, asOf));
  if (covered.length === unique.length) return "covered";
  if (covered.length === 0) return "noncovered";
  return "mixed";
}
