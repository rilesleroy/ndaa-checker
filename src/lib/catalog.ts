export const DISCLAIMER =
  "This is a screening result, not a certification and not legal advice. It does not clear a finished aircraft, and it is not a determination by DCMA, the FCC, the FASC, or any other agency.";

export const PRODUCT_NAME = "NDAA Checker";

export interface CategoryDef {
  slug: string;
  label: string;
  group: string;
}

export const CATEGORIES: CategoryDef[] = [
  { slug: "complete_uas", label: "Complete unmanned aircraft system", group: "Aircraft" },
  { slug: "airframe", label: "Airframe, propeller, or other structure", group: "Aircraft" },
  { slug: "flight_controller", label: "Flight controller", group: "Control" },
  { slug: "navigation", label: "Navigation module", group: "Control" },
  { slug: "gnss", label: "GNSS receiver", group: "Control" },
  { slug: "ground_control_station", label: "Ground control station", group: "Control" },
  { slug: "radio", label: "Radio / C2 link", group: "Communications" },
  { slug: "data_transmission", label: "Data transmission device", group: "Communications" },
  { slug: "communications", label: "Communications system", group: "Communications" },
  { slug: "network", label: "Network connectivity", group: "Communications" },
  { slug: "camera", label: "Camera", group: "Payload" },
  { slug: "gimbal", label: "Gimbal", group: "Payload" },
  { slug: "docking_station", label: "Docking station", group: "Ground equipment" },
  { slug: "battery", label: "Battery", group: "Power" },
  { slug: "bms", label: "Battery management system", group: "Power" },
  { slug: "motor", label: "Motor", group: "Power" },
  { slug: "esc", label: "Electronic speed controller", group: "Power" },
  { slug: "operating_software", label: "Operating software", group: "Software" },
  { slug: "mission_software", label: "Mission planning software", group: "Software" },
  { slug: "network_software", label: "Network management software", group: "Software" },
  { slug: "data_storage", label: "Data storage", group: "Software" },
  { slug: "other", label: "Other or unspecified", group: "Other" },
];

export const CATEGORY_BY_SLUG = new Map(CATEGORIES.map((c) => [c.slug, c]));

export function categoryLabel(slug: string | undefined): string {
  if (!slug) return "Unspecified";
  return CATEGORY_BY_SLUG.get(slug)?.label ?? slug;
}

export function statusLabel(status: string, ruleSlug: string): string {
  switch (status) {
    case "not_compliant":
      return "Not compliant";
    case "unknown":
      return "Unknown";
    case "compliant":
      return "Compliant";
    case "not_applicable":
      return "Not applicable";
    case "exempt":
      return "Exemption applies";
    case "listed":
      if (ruleSlug === "blue_list") return "Listed on Blue List";
      if (ruleSlug === "blue_framework") return "Listed on Blue UAS Framework";
      if (ruleSlug === "green_uas") return "Listed on Green UAS";
      return "Listed";
    default:
      return status;
  }
}

export const RULE_ORDER = [
  "ndaa",
  "asda",
  "fcc_covered",
  "blue_list",
  "blue_framework",
  "green_uas",
] as const;
