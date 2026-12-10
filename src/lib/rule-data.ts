import { CATEGORIES } from "./catalog";

export type Applicability = "covered" | "not_covered" | "conditional" | "unspecified" | "unnamed";
export type Basis = "manufactured" | "developed" | "located" | "produced" | "system" | "entity" | "none";

export interface CategoryRule {
  slug: string;
  applicability: Applicability;
  basis: Basis;
  effective_from: string | null;
  notes: string;
}

export interface RuleRecord {
  slug: string;
  version: string;
  name: string;
  citation: string;
  effective_from: string | null;
  effective_to: string | null;
  source_url: string;
  source_date: string;
  summary: string;
  logic_key: string;
  categories: CategoryRule[];
}

const ASDA_FUNDS = "2025-12-22";
const FASC_EFFECTIVE = "2027-01-07";
const FCC_UAS = "2025-12-22";

const NDAA_NOTES: Record<string, Pick<CategoryRule, "applicability" | "basis" | "notes">> = {
  complete_uas: {
    applicability: "covered",
    basis: "system",
    notes:
      "FY2020 §848 covers an unmanned aircraft system manufactured in a covered country, or by an entity domiciled in a covered country. FY2023 §817 added Russia, Iran, and North Korea to the covered countries.",
  },
  flight_controller: {
    applicability: "covered",
    basis: "manufactured",
    notes:
      "FY2020 §848 names flight controllers manufactured in a covered country, or by an entity domiciled in a covered country.",
  },
  radio: {
    applicability: "covered",
    basis: "manufactured",
    notes: "FY2020 §848 names radios manufactured in a covered country, or by an entity domiciled in a covered country.",
  },
  data_transmission: {
    applicability: "covered",
    basis: "manufactured",
    notes:
      "FY2020 §848 names data transmission devices manufactured in a covered country, or by an entity domiciled in a covered country.",
  },
  communications: {
    applicability: "covered",
    basis: "manufactured",
    notes:
      "Screened as a radio or data transmission device, which FY2020 §848 names, when the user classifies the part as a communications system.",
  },
  camera: {
    applicability: "covered",
    basis: "manufactured",
    notes: "FY2020 §848 names cameras manufactured in a covered country, or by an entity domiciled in a covered country.",
  },
  gimbal: {
    applicability: "covered",
    basis: "manufactured",
    notes: "FY2020 §848 names gimbals manufactured in a covered country, or by an entity domiciled in a covered country.",
  },
  ground_control_station: {
    applicability: "covered",
    basis: "developed",
    notes:
      "FY2020 §848 names a ground control system developed in a covered country, or by an entity domiciled in a covered country. The stated country of origin is used as the development location and is not verified.",
  },
  operating_software: {
    applicability: "covered",
    basis: "developed",
    notes:
      "FY2020 §848 names operating software developed in a covered country, or by an entity domiciled in a covered country. The stated country of origin is used as the development location and is not verified.",
  },
  data_storage: {
    applicability: "covered",
    basis: "located",
    notes:
      "FY2020 §848 covers data storage located in, or administered by, a covered country or an entity domiciled there. Country of manufacture does not answer that, so a stated country of origin is not treated as a pass or a fail.",
  },
  network: {
    applicability: "covered",
    basis: "located",
    notes:
      "FY2020 §848 covers network connectivity located in, or administered by, a covered country or an entity domiciled there. Country of manufacture does not answer that.",
  },
  navigation: {
    applicability: "not_covered",
    basis: "none",
    notes:
      "Navigation modules are not named in the FY2020 §848 / FY2023 §817 component list used here. Flight controllers are named. This category is not treated as covered.",
  },
  gnss: {
    applicability: "not_covered",
    basis: "none",
    notes: "A GNSS receiver is not named in the FY2020 §848 / FY2023 §817 component list used here.",
  },
  mission_software: {
    applicability: "not_covered",
    basis: "none",
    notes:
      "Mission planning software is not the operating-software category named in §848. Screen it again as operating software if it runs the aircraft.",
  },
  network_software: {
    applicability: "not_covered",
    basis: "none",
    notes: "Network management software is not named as its own category in the §848 list used here.",
  },
  battery: {
    applicability: "not_covered",
    basis: "none",
    notes: "Batteries are not in the FY2020 §848 / FY2023 §817 component list used here.",
  },
  bms: {
    applicability: "not_covered",
    basis: "none",
    notes: "Battery management systems are not in the FY2020 §848 / FY2023 §817 component list used here.",
  },
  motor: {
    applicability: "not_covered",
    basis: "none",
    notes: "Motors are not in the FY2020 §848 / FY2023 §817 component list used here.",
  },
  esc: {
    applicability: "not_covered",
    basis: "none",
    notes: "Electronic speed controllers are not in the FY2020 §848 / FY2023 §817 component list used here.",
  },
  docking_station: {
    applicability: "not_covered",
    basis: "none",
    notes: "Docking stations are not in the FY2020 §848 / FY2023 §817 component list used here.",
  },
  airframe: {
    applicability: "not_covered",
    basis: "none",
    notes: "Airframes, propellers, and other structure are not critical components under the §848 list used here.",
  },
  other: {
    applicability: "unspecified",
    basis: "none",
    notes: "No specific category was given, so this rule is not scored as compliant or not compliant.",
  },
};

const ASDA_STATUTORY =
  "The American Security Drone Act covers an unmanned aircraft and associated elements consisting of communication links and the components that control the aircraft, when manufactured or assembled by a covered foreign entity. The federal-funds prohibition in §1825 is dated from December 22, 2025.";

const ASDA_FASC =
  "The FASC interim rule, FR Doc. 2026-24845, adds this category to the associated-elements list effective January 7, 2027. A Consolidated Screening List hit is category (A) of the statutory covered-foreign-entity definition. Categories (B) through (E), including subsidiaries, are not fully in this snapshot, so a miss is not a clearance.";

function asdaStatutory(notes: string): Pick<CategoryRule, "applicability" | "basis" | "effective_from" | "notes"> {
  return {
    applicability: "covered",
    basis: "entity",
    effective_from: ASDA_FUNDS,
    notes: `${notes} ${ASDA_STATUTORY}`,
  };
}

function asdaFasc(notes: string): Pick<CategoryRule, "applicability" | "basis" | "effective_from" | "notes"> {
  return {
    applicability: "covered",
    basis: "entity",
    effective_from: FASC_EFFECTIVE,
    notes: `${notes} ${ASDA_FASC}`,
  };
}

const ASDA_NOTES: Record<string, Pick<CategoryRule, "applicability" | "basis" | "effective_from" | "notes">> = {
  complete_uas: asdaStatutory("A complete unmanned aircraft system is the thing the statute restricts."),
  flight_controller: asdaStatutory(
    "A flight controller is a component that controls the unmanned aircraft. The FASC list confirms it and is effective January 7, 2027; the statutory control category is applied from the funds-prohibition date.",
  ),
  navigation: asdaStatutory(
    "The FASC list places navigation modules in the flight control system. They are treated as components that control the aircraft.",
  ),
  radio: asdaStatutory("A radio or C2 link is a communication link named by the statute."),
  data_transmission: asdaStatutory("A data transmission device is a communication link named by the statute."),
  communications: asdaStatutory("A communications system is treated as a communication link named by the statute."),
  ground_control_station: asdaStatutory("A ground control station is a component that controls the unmanned aircraft."),
  operating_software: asdaStatutory(
    "Operating software that controls the aircraft is treated as a component that controls it. Mission-planning software is a separate FASC category.",
  ),
  gnss: asdaFasc("The FASC rule names GNSS receivers inside the communication-system associated element."),
  mission_software: asdaFasc("The FASC rule names mission planning and operating software as an associated element."),
  network_software: asdaFasc("The FASC rule names network management software as an associated element."),
  battery: asdaFasc(
    "The FASC rule names the aircraft battery as an associated element, including batteries without a data interface, because of supply-chain risk described in the preamble.",
  ),
  bms: asdaFasc("The FASC rule names battery management systems as associated elements."),
  motor: asdaFasc("The FASC rule names motors as associated elements."),
  esc: asdaFasc("The FASC rule names electronic speed controllers as associated elements."),
  docking_station: asdaFasc(
    "The FASC rule names docking stations that mechanically or electrically interface with the aircraft and have a communication interface.",
  ),
  camera: {
    applicability: "conditional",
    basis: "entity",
    effective_from: FASC_EFFECTIVE,
    notes:
      "The FASC rule says non-programmable commodity sensors are not associated elements unless they contain writeable memory, programmable firmware, or a bi-directional interface. Cameras are named in that exception. The clause is effective January 7, 2027.",
  },
  gimbal: {
    applicability: "conditional",
    basis: "entity",
    effective_from: FASC_EFFECTIVE,
    notes:
      "The FASC rule says gimbals are associated elements when they contain writeable memory, programmable firmware, or a bi-directional interface. The clause is effective January 7, 2027.",
  },
  data_storage: {
    applicability: "not_covered",
    basis: "none",
    effective_from: null,
    notes:
      "Data storage is not named in the statutory associated-elements phrase or in the FASC list loaded here. The NDAA test for storage is separate.",
  },
  network: {
    applicability: "not_covered",
    basis: "none",
    effective_from: null,
    notes:
      "Network connectivity, as distinct from a radio, a data link, or network management software, is not named in the FASC list loaded here.",
  },
  airframe: {
    applicability: "not_covered",
    basis: "none",
    effective_from: null,
    notes: "Airframes, propellers, and other structure are not associated elements in the statute or the FASC list loaded here.",
  },
  other: {
    applicability: "unspecified",
    basis: "none",
    effective_from: null,
    notes: "No specific category was given, so this rule is not scored as compliant or not compliant.",
  },
};

const FCC_UNNAMED =
  "DA 26-761 incorporates the National Security Determination's definition of UAS critical components by reference. The public notice loaded here does not name this category, so it is not treated as covered and it is not treated as clear.";

const FCC_NOTES: Record<string, Pick<CategoryRule, "applicability" | "basis" | "notes">> = {
  complete_uas: {
    applicability: "covered",
    basis: "produced",
    notes:
      "Since December 22, 2025, the FCC Covered List includes uncrewed aircraft systems produced in a foreign country, with the exemptions stated in DA 26-761. This is not a list of banned companies.",
  },
  flight_controller: {
    applicability: "covered",
    basis: "produced",
    notes:
      "DA 26-761 names flight controllers as UAS critical components in the Blueflite conditional approval. Foreign-produced flight controllers are in the Covered List category unless an exemption applies.",
  },
  data_transmission: {
    applicability: "covered",
    basis: "produced",
    notes: "DA 26-761 names data transmission devices as UAS critical components in the Blueflite conditional approval.",
  },
  communications: {
    applicability: "covered",
    basis: "produced",
    notes: "DA 26-761 names communications systems as UAS critical components in the Blueflite conditional approval.",
  },
  radio: {
    applicability: "covered",
    basis: "produced",
    notes:
      "A radio or C2 link is screened as a communications system, which DA 26-761 names as a UAS critical component.",
  },
  camera: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  gimbal: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  ground_control_station: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  operating_software: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  mission_software: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  network_software: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  navigation: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  gnss: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  data_storage: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  network: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  battery: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  bms: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  motor: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  esc: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  docking_station: { applicability: "unnamed", basis: "none", notes: FCC_UNNAMED },
  airframe: {
    applicability: "not_covered",
    basis: "none",
    notes:
      "Airframes, propellers, and other structure are not uncrewed aircraft systems and are not named as UAS critical components in the Covered List text loaded here.",
  },
  other: {
    applicability: "unspecified",
    basis: "none",
    notes: "No specific category was given, so the foreign-production category is not scored as a pass or a fail.",
  },
};

function expand(
  table: Record<string, Partial<CategoryRule> & Pick<CategoryRule, "applicability" | "basis" | "notes">>,
  defaultEffective: string | null,
): CategoryRule[] {
  return CATEGORIES.map((category) => {
    const row = table[category.slug];
    if (!row) {
      throw new Error(`Missing category ${category.slug} in rule data`);
    }
    return {
      slug: category.slug,
      applicability: row.applicability,
      basis: row.basis,
      effective_from: row.effective_from ?? defaultEffective,
      notes: row.notes,
    };
  });
}

export const RULES: RuleRecord[] = [
  {
    slug: "ndaa",
    version: "2026-12-10",
    name: "NDAA FY2020 §848 and FY2023 §817",
    citation: "Pub. L. 116-92 § 848; Pub. L. 117-263 § 817",
    effective_from: "2019-12-20",
    effective_to: null,
    source_url: "https://www.govinfo.gov/content/pkg/PLAW-117publ263/html/PLAW-117publ263.htm",
    source_date: "2022-12-23",
    logic_key: "ndaa",
    summary:
      "Section 848 of the FY2020 NDAA restricts Department of Defense procurement and operation of unmanned aircraft systems that are manufactured in a covered country or by an entity domiciled there, and systems that use named critical components from those places. The covered country was the People's Republic of China. Section 817 of the FY2023 NDAA, enacted December 23, 2022, adds Russia, Iran, and North Korea. This screen uses that component list and those countries. It does not trace sub-tier origin inside a module. A stated country of origin is the user's fact, not a finding by this tool. Hong Kong and Macau are left unknown rather than coded as China or as not China.",
    categories: expand(NDAA_NOTES, null),
  },
  {
    slug: "asda",
    version: "2026-12-10",
    name: "American Security Drone Act of 2023",
    citation: "Pub. L. 118-31 §§ 1821–1832; 41 CFR § 201-2.101 (FR Doc. 2026-24845)",
    effective_from: ASDA_FUNDS,
    effective_to: null,
    source_url: "https://www.federalregister.gov/d/2026-24845",
    source_date: "2026-12-08",
    logic_key: "asda",
    summary:
      "The American Security Drone Act restricts federal procurement, operation, and use of federal funds for unmanned aircraft systems manufactured or assembled by a covered foreign entity, including associated elements. Enacted December 22, 2023. The operation and federal-funds prohibitions (§§ 1824 and 1825) date from December 22, 2025. Covered foreign entities include the Consolidated Screening List (category A). DHS determinations and subsidiaries (categories B through E) are not a separate dataset here, so absence from the CSL snapshot is not a clearance. The FASC interim rule published December 8, 2026, effective January 7, 2027, lists associated elements including motors, electronic speed controllers, batteries, docking stations, and mission software. Categories are stored separately from the NDAA list because the statutes name different things.",
    categories: expand(ASDA_NOTES, null),
  },
  {
    slug: "fcc_covered",
    version: "2026-12-10",
    name: "FCC Covered List, foreign-produced UAS",
    citation: "DA 26-761 (July 21, 2026); DA 25-1086 (Dec. 22, 2025); 47 U.S.C. § 1601",
    effective_from: FCC_UAS,
    effective_to: null,
    source_url: "https://www.fcc.gov/supplychain/coveredlist",
    source_date: "2026-07-21",
    logic_key: "fcc_covered",
    summary:
      "On December 22, 2025, the FCC Covered List added uncrewed aircraft systems and UAS critical components produced in a foreign country. It is not a list of banned companies. DA 26-761 (July 21, 2026) keeps these exemptions: the DCMA Blue UAS Cleared List, which the notice says includes the Blue UAS Framework list, until January 1, 2028; Buy American domestic end products (48 CFR § 25.101(a)) until January 1, 2028; DoW or DHS conditional approvals, which continue while the onshoring plan is followed; and toy drones as defined in the National Security Determination. Critical-component categories are only those the loaded notice names. Other categories stay unknown. Separate older Covered List entries for named telecommunications and video producers are applied only on an exact producer match, and purpose-limited entries are not automatic fails.",
    categories: expand(FCC_NOTES, FCC_UAS),
  },
  {
    slug: "blue_list",
    version: "2026-12-10",
    name: "DCMA Blue List",
    citation: "DCMA Blue UAS Cleared List",
    effective_from: null,
    effective_to: null,
    source_url: "https://bluelist.dcma.mil",
    source_date: "2026-12-09",
    logic_key: "approval",
    summary:
      "The DCMA Blue List, formerly the Blue UAS Cleared List, has no known bulk download. This tool does not scrape it. A hit means the part is listed on the snapshot you imported. It does not mean the finished aircraft is cleared. If no snapshot is loaded, the result is unknown. No entries are invented.",
    categories: [],
  },
  {
    slug: "blue_framework",
    version: "2026-12-10",
    name: "Blue UAS Framework",
    citation: "Blue UAS Framework approved components",
    effective_from: null,
    effective_to: null,
    source_url: "https://bluelist.appsplatformportals.us/Framework/",
    source_date: "2026-12-09",
    logic_key: "approval",
    summary:
      "The Blue UAS Framework component list has no known bulk download. DA 26-761 footnote says the Blue UAS list used for the FCC exemption is the cleared list plus this framework list. This tool does not scrape it. A hit means the part is listed on an imported snapshot. It does not clear the finished aircraft. If no snapshot is loaded, the result is unknown.",
    categories: [],
  },
  {
    slug: "green_uas",
    version: "2026-12-10",
    name: "Green UAS",
    citation: "AUVSI Green UAS",
    effective_from: null,
    effective_to: null,
    source_url: "https://www.auvsi.org/",
    source_date: "2026-12-09",
    logic_key: "approval",
    summary:
      "AUVSI Green UAS is published as HTML and has no known bulk download. This tool does not scrape it. Import a file to screen against it. A hit means listed on that snapshot, not that a finished aircraft is cleared. If no snapshot is loaded, the result is unknown.",
    categories: [],
  },
];

export function assertRuleCatalog(): void {
  const slugs = new Set(CATEGORIES.map((category) => category.slug));
  for (const rule of RULES) {
    if (rule.logic_key === "approval") continue;
    const seen = new Set(rule.categories.map((category) => category.slug));
    for (const slug of slugs) {
      if (!seen.has(slug)) throw new Error(`${rule.slug} is missing category ${slug}`);
    }
  }
}
