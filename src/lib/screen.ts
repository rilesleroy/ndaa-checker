import type Database from "better-sqlite3";
import { CATEGORY_BY_SLUG, DISCLAIMER, RULE_ORDER, categoryLabel, statusLabel } from "./catalog";
import {
  addressSignal,
  countryName,
  isCoveredCountry,
  parseCountry,
  type AddressSignal,
} from "./countries";
import { suggestCategory } from "./bom-map";
import { normalizeName } from "./normalize";
import {
  loadCslIndex,
  matchEntityName,
  matchListed,
  snapshotItems,
  type EntityMatch,
  type ListedRow,
  type NameRec,
} from "./match";
import { snapshotFor, shortHash, type SnapshotRow } from "./queries";
import type {
  Alternative,
  PartInput,
  PartResult,
  PendingEffect,
  ReviewCandidate,
  RuleHit,
  RuleMeta,
  ScreenResponse,
  SnapshotRef,
  Status,
  Summary,
} from "./types";

interface RuleRow {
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
}

interface CategoryRow {
  category_slug: string;
  applicability: string;
  basis: string;
  effective_from: string | null;
  notes: string;
}

interface ScreenContext {
  asOf: string;
  rules: RuleRow[];
  categories: Map<string, CategoryRow>;
  csl: SnapshotRow | null;
  entityMatch: EntityMatch;
  conditional: { snapshot: SnapshotRow | null; items: ListedRow[] };
  producers: { snapshot: SnapshotRow | null; items: ListedRow[] };
  approvals: Record<string, { snapshot: SnapshotRow | null; items: ListedRow[] }>;
}

const TELECOM_CATEGORIES = new Set(["radio", "data_transmission", "communications", "network"]);
const VIDEO_CATEGORIES = new Set(["camera", "gimbal"]);
const FCC_EXEMPT_UNTIL = "2028-01-01";

function ref(snapshot: SnapshotRow | null): SnapshotRef | null {
  if (!snapshot?.content_hash || !snapshot.as_of_date || snapshot.row_count == null) return null;
  return {
    sourceSlug: snapshot.slug,
    sourceName: snapshot.name,
    asOf: snapshot.as_of_date,
    contentHash: snapshot.content_hash,
    rowCount: snapshot.row_count,
    url: snapshot.url,
  };
}

function refs(...snapshots: Array<SnapshotRow | null>): SnapshotRef[] {
  return snapshots.map(ref).filter((item): item is SnapshotRef => Boolean(item));
}

function snapText(snapshot: SnapshotRow | null, fallback: string): string {
  const pointer = ref(snapshot);
  if (!pointer) return fallback;
  return `${pointer.sourceName} snapshot ${pointer.asOf} (sha256 ${shortHash(pointer.contentHash)}, ${pointer.rowCount.toLocaleString("en-US")} rows)`;
}

function namesOf(recs: NameRec[], limit = 3): string {
  const shown = recs.slice(0, limit).map((rec) => {
    const where = rec.countries.length ? rec.countries.join("/") : "no country parsed";
    const list = rec.subsource || "CSL";
    return `${rec.display} (${list}; ${where})`;
  });
  const extra = recs.length - shown.length;
  return extra > 0 ? `${shown.join("; ")}; and ${extra} more` : shown.join("; ");
}

function candidateList(match: EntityMatch): ReviewCandidate[] {
  const fromReview = match.review.map((rec) => ({
    name: rec.display,
    detail: rec.detail,
  }));
  if (match.individualsOnly) {
    fromReview.unshift({
      name: "Individual name only",
      detail: "The only exact Consolidated Screening List hits are individuals. They are not treated as the manufacturer.",
    });
  }
  return fromReview.slice(0, 5);
}

function entityCountries(match: EntityMatch): string[] {
  return [...new Set(match.exact.flatMap((rec) => rec.countries))];
}

function signal(match: EntityMatch, asOf: string): AddressSignal {
  if (match.exact.length === 0) return "unknown";
  return addressSignal(entityCountries(match), asOf);
}

function coveredNote(match: EntityMatch): RuleHit["coveredEntity"] {
  const first = match.exact[0];
  if (!first) return undefined;
  return { name: first.display, listSource: first.subsource || "Consolidated Screening List", countries: entityCountries(match) };
}

function baseHit(rule: RuleRow, status: Status, reason: string, snapshots: SnapshotRef[], review: ReviewCandidate[]): RuleHit {
  return {
    ruleSlug: rule.slug,
    ruleName: rule.name,
    citation: rule.citation,
    version: rule.version,
    sourceUrl: rule.source_url,
    sourceDate: rule.source_date,
    status,
    label: statusLabel(status, rule.slug),
    reason,
    snapshots,
    review: review.length > 0,
    reviewCandidates: review,
  };
}

function categoryFor(ctx: ScreenContext, rule: RuleRow, slug: string): CategoryRow {
  return (
    ctx.categories.get(`${rule.slug}:${rule.version}:${slug}`) ?? {
      category_slug: slug,
      applicability: "unspecified",
      basis: "none",
      effective_from: null,
      notes: "This category is not in the stored map for this rule version, so it is left unknown.",
    }
  );
}

function pendingFrom(effectiveOn: string, hit: RuleHit): PendingEffect {
  return { effectiveOn, status: hit.status, label: hit.label, reason: hit.reason };
}

function evaluateNdaa(ctx: ScreenContext, rule: RuleRow, input: PartInput, slug: string): RuleHit {
  const cat = categoryFor(ctx, rule, slug);
  const snapshots = refs(ctx.csl);
  const review = candidateList(ctx.entityMatch);
  const entity = coveredNote(ctx.entityMatch);
  const csl = snapText(ctx.csl, "No Consolidated Screening List snapshot is loaded.");
  if (rule.effective_from && ctx.asOf < rule.effective_from) {
    return baseHit(rule, "not_applicable", `This rule version is not in effect until ${rule.effective_from}.`, snapshots, review);
  }
  const effective = cat.effective_from;
  if (effective && ctx.asOf < effective && (cat.applicability === "covered" || cat.applicability === "conditional")) {
    const later = evaluateNdaa({ ...ctx, asOf: effective }, rule, input, slug);
    const hit = baseHit(
      rule,
      "not_applicable",
      `This category is not in effect for the stored map until ${effective}. ${cat.notes}`,
      snapshots,
      review,
    );
    hit.pending = pendingFrom(effective, later);
    hit.coveredEntity = entity;
    return hit;
  }
  if (cat.applicability === "unspecified") {
    const hit = baseHit(rule, "unknown", cat.notes, snapshots, review);
    hit.coveredEntity = entity;
    return hit;
  }
  if (cat.applicability === "not_covered" || cat.applicability === "unnamed") {
    const extra = entity
      ? ` The manufacturer exact-matches the Consolidated Screening List (${namesOf(ctx.entityMatch.exact)}). That match does not pull this category into the rule.`
      : "";
    const hit = baseHit(
      rule,
      cat.applicability === "unnamed" ? "unknown" : "not_applicable",
      `${cat.notes}${extra}`,
      snapshots,
      review,
    );
    hit.coveredEntity = entity;
    return hit;
  }
  if (cat.basis === "located") {
    const hit = baseHit(
      rule,
      "unknown",
      `${cat.notes} ${csl}`,
      snapshots,
      review,
    );
    hit.coveredEntity = entity;
    return hit;
  }

  const parsed = parseCountry(input.countryOfOrigin);
  const addr = signal(ctx.entityMatch, ctx.asOf);
  let status: Status = "unknown";
  let reason = "";
  if (parsed.unrecognized) {
    reason = `Country of origin "${input.countryOfOrigin}" was not recognized, so it was not applied. ${csl}`;
  } else if (parsed.ambiguous) {
    reason = `${countryName(parsed.code!)} was stated. The statute names the People's Republic of China and does not say how to code Hong Kong or Macau here, so this result is unknown. ${csl}`;
  } else if (parsed.code && isCoveredCountry(parsed.code, ctx.asOf)) {
    status = "not_compliant";
    reason = `Stated country of origin is ${countryName(parsed.code)}, which is a covered country on ${ctx.asOf}. ${cat.notes}`;
    if (entity) reason += ` Manufacturer exact-matches ${namesOf(ctx.entityMatch.exact)}.`;
  } else if (parsed.code && entity && (addr === "covered" || addr === "mixed" || addr === "unknown")) {
    reason = `Stated country of origin is ${countryName(parsed.code)}, which is not a covered country on ${ctx.asOf}, but the manufacturer exact-matches ${namesOf(ctx.entityMatch.exact)}. Address evidence is ${addr}. Domicile is not resolved, so this result is unknown rather than compliant.`;
    review.push({ name: entity.name, detail: "Stated origin and screening-list addresses need a person to reconcile." });
  } else if (parsed.code) {
    status = "compliant";
    reason = `Stated country of origin is ${countryName(parsed.code)}, which is not a covered country on ${ctx.asOf}. ${cat.notes} No covered-country address set was found on an exact list match. Sub-tier origin is not traced. This is not a clearance of the finished aircraft.`;
  } else if (addr === "covered" && entity) {
    reason = `No country of origin was stated. The manufacturer exact-matches ${namesOf(ctx.entityMatch.exact)}, and every parsed address on those records is in a covered country. An address list is not treated as proof of domicile or manufacture, so this result is unknown. ${csl}`;
    review.push({ name: entity.name, detail: "Covered-country addresses only. Not scored as not compliant without a stated origin or a domicile finding." });
  } else if (entity) {
    reason = `No country of origin was stated. The manufacturer exact-matches ${namesOf(ctx.entityMatch.exact)}. Address evidence is ${addr}, which is not treated as a manufacture or domicile finding. Result is unknown. ${csl}`;
  } else {
    reason = `No country of origin was stated. ${cat.notes} ${csl}`;
  }
  const hit = baseHit(rule, status, reason.trim(), snapshots, review);
  hit.coveredEntity = entity;
  return hit;
}

function evaluateAsda(ctx: ScreenContext, rule: RuleRow, input: PartInput, slug: string): RuleHit {
  const cat = categoryFor(ctx, rule, slug);
  const snapshots = refs(ctx.csl);
  const review = candidateList(ctx.entityMatch);
  const entity = coveredNote(ctx.entityMatch);
  const csl = snapText(ctx.csl, "No Consolidated Screening List snapshot on or before the screening date is loaded.");
  if (rule.effective_from && ctx.asOf < rule.effective_from) {
    return baseHit(
      rule,
      "not_applicable",
      `The federal-funds and operation prohibitions used here date from ${rule.effective_from}. On ${ctx.asOf} they are not yet in effect, so the part is not scored.`,
      snapshots,
      review,
    );
  }
  const effective = cat.effective_from;
  const turnsOn = cat.applicability === "covered" || cat.applicability === "conditional";
  if (effective && ctx.asOf < effective && turnsOn) {
    const later = evaluateAsda({ ...ctx, asOf: effective }, rule, input, slug);
    const primary: Status = cat.applicability === "conditional" ? "unknown" : "not_applicable";
    const hit = baseHit(
      rule,
      primary,
      cat.applicability === "conditional"
        ? `The FASC clause for this category is effective ${effective} and is not yet in effect on ${ctx.asOf}, so the part is not treated as covered or as clear. ${cat.notes}`
        : `This associated element is named by the FASC interim rule effective ${effective}. It is not yet in effect on ${ctx.asOf}, so the category is not applied. This is not a finding that the part is allowed. ${cat.notes}`,
      snapshots,
      review,
    );
    hit.pending = pendingFrom(effective, later);
    hit.coveredEntity = entity;
    return hit;
  }
  if (cat.applicability === "unspecified") {
    const hit = baseHit(rule, "unknown", cat.notes, snapshots, review);
    hit.coveredEntity = entity;
    return hit;
  }
  if (cat.applicability === "not_covered" || cat.applicability === "unnamed") {
    const extra = entity
      ? ` The manufacturer exact-matches the Consolidated Screening List (${namesOf(ctx.entityMatch.exact)}). That does not expand the rule to this category.`
      : "";
    const hit = baseHit(rule, cat.applicability === "unnamed" ? "unknown" : "not_applicable", `${cat.notes}${extra}`, snapshots, review);
    hit.coveredEntity = entity;
    return hit;
  }
  if (cat.applicability === "conditional") {
    if (input.programmableInterface === false) {
      const hit = baseHit(
        rule,
        "not_applicable",
        `You stated this part has no writeable memory, programmable firmware, or bi-directional interface. ${cat.notes}`,
        snapshots,
        review,
      );
      hit.coveredEntity = entity;
      return hit;
    }
    if (input.programmableInterface !== true) {
      const hit = baseHit(
        rule,
        "unknown",
        `The FASC rule includes this category only when the part has writeable memory, programmable firmware, or a bi-directional interface. That fact was not stated, so this result is unknown. ${csl}`,
        snapshots,
        review,
      );
      hit.coveredEntity = entity;
      return hit;
    }
  }
  if (!ctx.csl) {
    const hit = baseHit(rule, "unknown", `${csl} Covered-entity status is unknown.`, snapshots, review);
    return hit;
  }
  if (entity) {
    const hit = baseHit(
      rule,
      "not_compliant",
      `Exact match to ${namesOf(ctx.entityMatch.exact)} on the ${csl}. Category (A) of the covered-foreign-entity definition is the Consolidated Screening List. This category is in effect on ${ctx.asOf}. A match is not a finding about categories (B) through (E) for any unnamed affiliate.`,
      snapshots,
      review,
    );
    hit.coveredEntity = entity;
    return hit;
  }
  const hit = baseHit(
    rule,
    "unknown",
    `No exact manufacturer match on the ${csl}. A miss is not a clearance. DHS determinations and subsidiaries (categories B through E) are not a complete dataset in this tool.`,
    snapshots,
    review,
  );
  return hit;
}

function blueExemption(ctx: ScreenContext, input: PartInput): { item: ListedRow; list: string; snapshot: SnapshotRow } | null {
  for (const slug of ["blue_list", "blue_framework"] as const) {
    const pack = ctx.approvals[slug];
    if (!pack?.snapshot) continue;
    const product = [input.partName, input.partNumber].filter(Boolean).join(" ");
    const matched = matchListed(pack.items, input.manufacturer ?? "", product || input.partName || "", input.partNumber ?? "");
    if (matched.exact && pack.snapshot) return { item: matched.exact, list: pack.snapshot.name, snapshot: pack.snapshot };
  }
  return null;
}

function producerMatch(items: ListedRow[], manufacturer: string): ListedRow | null {
  const query = normalizeName(manufacturer);
  if (!query) return null;
  return items.find((item) => item.normManufacturer === query || (item.extra.aliasNorms ?? []).includes(query)) ?? null;
}

function guardCompliant(hit: RuleHit): RuleHit {
  if (hit.status === "compliant" && hit.review) {
    hit.status = "unknown";
    hit.label = statusLabel("unknown", hit.ruleSlug);
    hit.reason += " A close name was flagged for review, so this is not scored as compliant.";
  }
  return hit;
}

function evaluateFcc(ctx: ScreenContext, rule: RuleRow, input: PartInput, slug: string): RuleHit {
  const cat = categoryFor(ctx, rule, slug);
  const snapshots = refs(ctx.csl, ctx.conditional.snapshot, ctx.producers.snapshot, ctx.approvals.blue_list?.snapshot ?? null, ctx.approvals.blue_framework?.snapshot ?? null);
  const review = candidateList(ctx.entityMatch);
  const entity = coveredNote(ctx.entityMatch);
  if (rule.effective_from && ctx.asOf < rule.effective_from) {
    return baseHit(
      rule,
      "not_applicable",
      `The foreign-produced UAS Covered List category dates from ${rule.effective_from}. It is not in effect on ${ctx.asOf}.`,
      snapshots,
      review,
    );
  }
  const producer = producerMatch(ctx.producers.items, input.manufacturer ?? "");
  const telecomHit =
    producer &&
    !producer.extra.purposeLimited &&
    producer.extra.equipment === "telecommunications" &&
    TELECOM_CATEGORIES.has(slug);
  if (cat.applicability === "unspecified" || cat.applicability === "unnamed" || cat.applicability === "not_covered") {
    let reason = cat.notes;
    if (producer && cat.applicability === "not_covered") {
      reason += ` The manufacturer exact-matches a named Covered List producer (${producer.manufacturer}). That entry is not applied to this category.`;
    }
    if (producer?.extra.purposeLimited && (VIDEO_CATEGORIES.has(slug) || slug === "operating_software")) {
      reason += ` Named Covered List entry, not applied automatically: ${producer.extra.note || producer.manufacturer}.`;
      review.push({ name: producer.manufacturer, detail: "Purpose-limited Covered List entry. Not scored as not compliant on that entry alone." });
    } else if (producer && !telecomHit) {
      reason += ` The manufacturer exact-matches named Covered List producer ${producer.manufacturer}. That entry is not applied to this category.`;
    }
    const status: Status = cat.applicability === "not_covered" ? "not_applicable" : "unknown";
    const hit = baseHit(rule, telecomHit ? "not_compliant" : status, telecomHit ? namedProducerReason(producer!, ctx) : reason, snapshots, review);
    hit.coveredEntity = entity;
    return hit;
  }

  if (telecomHit && producer) {
    const hit = baseHit(rule, "not_compliant", namedProducerReason(producer, ctx), snapshots, review);
    hit.coveredEntity = entity;
    return hit;
  }

  const product = input.partName || "";
  const conditional = matchListed(ctx.conditional.items, input.manufacturer ?? "", product, input.partNumber ?? "");
  for (const item of conditional.review) {
    review.push({ name: `${item.item.manufacturer} ${item.item.productName}`.trim(), detail: item.detail });
  }
  if (conditional.exact) {
    const hit = baseHit(
      rule,
      "exempt",
      `Conditional approval on DA 26-761 Appendix B: ${conditional.exact.manufacturer} ${conditional.exact.productName} (approval date ${conditional.exact.extra.approved || "see the notice"}). ${snapText(ctx.conditional.snapshot, "Conditional-approval snapshot missing.")} The notice says the approval continues only while the onshoring plan is followed and vetting continues. This tool did not verify that condition. This is an exemption from the foreign-production category, not a certification.`,
      snapshots,
      review,
    );
    hit.coveredEntity = entity;
    return hit;
  }

  if (input.toyDrone) {
    const hit = baseHit(
      rule,
      "exempt",
      "You identified this as a toy drone. DA 26-761 exempts foreign-produced toy drones, and toy drones that contain foreign-produced components, as defined in the National Security Determination. This tool did not verify that definition.",
      snapshots,
      review,
    );
    return hit;
  }

  const listed = blueExemption(ctx, input);
  if (listed && ctx.asOf < FCC_EXEMPT_UNTIL) {
    const hit = baseHit(
      rule,
      "exempt",
      `Exemption (a) in DA 26-761: the part matches ${listed.item.manufacturer} ${listed.item.productName} on the loaded ${listed.list} snapshot ${listed.snapshot.as_of_date} (sha256 ${shortHash(listed.snapshot.content_hash)}). The Blue UAS exemption runs until ${FCC_EXEMPT_UNTIL}. A listing is not a clearance of every other part on the aircraft.`,
      snapshots,
      review,
    );
    return hit;
  }

  const parsed = parseCountry(input.countryOfOrigin);
  const addr = signal(ctx.entityMatch, ctx.asOf);
  const buy = Boolean(input.buyAmerican);
  const domestic = parsed.code === "US";
  const foreign = Boolean(parsed.code && parsed.code !== "US");
  const addressConflict = Boolean(entity && addr === "covered" && (domestic || buy));
  const attestationConflict = buy && foreign;
  if (parsed.unrecognized) {
    const hit = baseHit(
      rule,
      "unknown",
      `Country of origin "${input.countryOfOrigin}" was not recognized. Unknown country of origin stays unknown for the foreign-production category.`,
      snapshots,
      review,
    );
    hit.coveredEntity = entity;
    return hit;
  }
  if (addressConflict || attestationConflict) {
    review.push({
      name: entity?.name || "Buy American",
      detail: "Stated facts conflict. Exemption not applied.",
    });
    const hit = baseHit(
      rule,
      "unknown",
      attestationConflict
        ? `Buy American domestic-end-product attestation conflicts with stated country of origin ${countryName(parsed.code!)}. The exemption is not applied. Result is unknown.`
        : `Stated United States origin or a Buy American attestation conflicts with a Consolidated Screening List record whose parsed addresses are only in a covered country (${namesOf(ctx.entityMatch.exact)}). The exemption is not applied. Result is unknown.`,
      snapshots,
      review,
    );
    hit.coveredEntity = entity;
    return hit;
  }
  if (buy && !foreign && ctx.asOf < FCC_EXEMPT_UNTIL) {
    const hit = baseHit(
      rule,
      "exempt",
      `You attested that this part qualifies as a domestic end product under the Buy American standard, 48 CFR § 25.101(a). This tool did not verify the cost or manufacture test. DA 26-761 exempts that class until ${FCC_EXEMPT_UNTIL}.`,
      snapshots,
      review,
    );
    return hit;
  }
  if (domestic) {
    const hit = baseHit(
      rule,
      "compliant",
      `Stated country of origin is the United States, so the Covered List category for UAS and critical components produced in a foreign country does not apply to the facts given. Sub-tier origin was not traced. This is not a certification.${listed ? ` The part is also on a loaded Blue UAS snapshot, but the DA 26-761 Blue UAS exemption date is ${FCC_EXEMPT_UNTIL}.` : ""}`,
      snapshots,
      review,
    );
    hit.coveredEntity = entity;
    return hit;
  }
  if (foreign) {
    const blueGap = !ctx.approvals.blue_list?.snapshot || !ctx.approvals.blue_framework?.snapshot
      ? " Blue List or Blue UAS Framework data is not loaded, so that exemption could not be checked."
      : " No exact Blue List or Framework match was found in the loaded snapshots.";
    const conditionalGap = ctx.conditional.snapshot
      ? ` Conditional approvals were checked against ${snapText(ctx.conditional.snapshot, "")}.`
      : "";
    const expired = listed ? ` A Blue UAS listing was found, and the DA 26-761 exemption for that listing ends ${FCC_EXEMPT_UNTIL}, which is on or before the screening date.` : "";
    const hit = baseHit(
      rule,
      "not_compliant",
      `Stated country of origin is ${countryName(parsed.code!)}, so this is a foreign-produced ${categoryLabel(slug).toLowerCase()} with no exemption found in the loaded data.${expired}${blueGap}${conditionalGap} The Covered List entry is a foreign-production category, not a list of banned companies.`,
      snapshots,
      review,
    );
    hit.coveredEntity = entity;
    return hit;
  }
  const hit = baseHit(
    rule,
    "unknown",
    `Country of origin was not stated. Unknown country of origin stays unknown for the foreign-production category. It is not treated as foreign and it is not treated as domestic. ${snapText(ctx.conditional.snapshot, "No conditional-approval snapshot is loaded.")}`,
    snapshots,
    review,
  );
  hit.coveredEntity = entity;
  return hit;
}

function namedProducerReason(producer: ListedRow, ctx: ScreenContext): string {
  return `Exact match to the named Covered List producer ${producer.manufacturer}. ${producer.extra.note || ""} Included ${producer.extra.approved || "see DA 26-761"}. ${snapText(ctx.producers.snapshot, "")} This entry is separate from the foreign-production UAS category and is not a ban on every product from every company.`.trim();
}

function evaluateApproval(ctx: ScreenContext, rule: RuleRow, input: PartInput): RuleHit {
  const pack = ctx.approvals[rule.slug] ?? { snapshot: null, items: [] };
  const snapshots = refs(pack.snapshot);
  if (!pack.snapshot) {
    const why =
      rule.slug === "green_uas"
        ? "No Green UAS snapshot is loaded. The program is HTML only, and this tool does not scrape it. The result is unknown. No entries were invented."
        : rule.slug === "blue_framework"
          ? "No Blue UAS Framework snapshot is loaded. There is no known bulk download, and this tool does not scrape the portal. The result is unknown. No entries were invented."
          : "No DCMA Blue List snapshot is loaded. There is no known bulk download, and this tool does not scrape the portal. The result is unknown. No entries were invented.";
    return baseHit(rule, "unknown", why, snapshots, []);
  }
  const product = input.partName || "";
  const matched = matchListed(pack.items, input.manufacturer ?? "", product, input.partNumber ?? "");
  const review: ReviewCandidate[] = matched.review.map((item) => ({
    name: `${item.item.manufacturer} ${item.item.productName}`.trim(),
    detail: item.detail,
  }));
  if (matched.exact) {
    const item = matched.exact;
    return baseHit(
      rule,
      "listed",
      `Exact match to ${item.manufacturer} ${item.productName} ${item.partNumber} on the ${snapText(pack.snapshot, "")}. ${statusLabel("listed", rule.slug)}. This means the part is on that program's loaded list. It does not clear the finished aircraft.`,
      snapshots,
      review,
    );
  }
  return baseHit(
    rule,
    "unknown",
    `No exact match on the ${snapText(pack.snapshot, "")}. The part is not shown as listed. That is not a pass or a fail under the procurement rules, and a close spelling is not treated as a listing.`,
    snapshots,
    review,
  );
}

function evaluateRule(ctx: ScreenContext, rule: RuleRow, input: PartInput, slug: string): RuleHit {
  if (rule.logic_key === "ndaa") return guardCompliant(evaluateNdaa(ctx, rule, input, slug));
  if (rule.logic_key === "asda") return evaluateAsda(ctx, rule, input, slug);
  if (rule.logic_key === "fcc_covered") return guardCompliant(evaluateFcc(ctx, rule, input, slug));
  if (rule.logic_key === "approval") return evaluateApproval(ctx, rule, input);
  return baseHit(rule, "unknown", "This rule has no screening logic in this version.", [], []);
}

function alternativesFor(ctx: ScreenContext, input: PartInput, slug: string): { items: Alternative[]; note: string } {
  const loaded = ["blue_list", "blue_framework", "green_uas"].filter((key) => ctx.approvals[key]?.snapshot);
  if (loaded.length === 0) {
    return {
      items: [],
      note: "No Blue List, Blue UAS Framework, or Green UAS snapshot is loaded, so no listed alternatives are offered. This tool does not invent approved parts.",
    };
  }
  if (!slug || slug === "other") {
    return { items: [], note: "No category was set, so listed alternatives were not suggested." };
  }
  const items: Alternative[] = [];
  for (const key of loaded) {
    const pack = ctx.approvals[key]!;
    for (const item of pack.items) {
      if (item.category !== slug) continue;
      items.push({
        listName: pack.snapshot!.name,
        listSlug: key,
        manufacturer: item.manufacturer,
        productName: item.productName,
        partNumber: item.partNumber,
        category: item.category,
        asOf: pack.snapshot!.as_of_date!,
      });
      if (items.length >= 8) break;
    }
    if (items.length >= 8) break;
  }
  if (items.length === 0) {
    return { items: [], note: `No parts in this category are on the loaded approval-list snapshots (${loaded.join(", ")}).` };
  }
  return { items, note: "Alternatives are exact category matches from loaded approval-list snapshots only." };
}

let cachedRules: { key: string; rules: RuleRow[]; categories: Map<string, CategoryRow> } | null = null;

function loadRules(db: Database.Database): { rules: RuleRow[]; categories: Map<string, CategoryRow> } {
  const versionRow = db.prepare("SELECT value FROM meta WHERE key = 'rules_hash'").get() as { value: string } | undefined;
  const key = versionRow?.value ?? "none";
  if (cachedRules?.key === key) return cachedRules;
  const rules = db.prepare("SELECT * FROM rules").all() as RuleRow[];
  const cats = db.prepare("SELECT * FROM rule_categories").all() as Array<CategoryRow & { rule_slug: string; rule_version: string }>;
  const categories = new Map<string, CategoryRow>();
  for (const cat of cats) {
    categories.set(`${cat.rule_slug}:${cat.rule_version}:${cat.category_slug}`, cat);
  }
  cachedRules = { key, rules, categories };
  return cachedRules;
}

export function clearScreenCache(): void {
  cachedRules = null;
}

function orderedRules(rules: RuleRow[]): RuleRow[] {
  return [...rules].sort((a, b) => RULE_ORDER.indexOf(a.slug as (typeof RULE_ORDER)[number]) - RULE_ORDER.indexOf(b.slug as (typeof RULE_ORDER)[number]));
}

function resolveSlug(input: PartInput): { slug: string; note: string } {
  const raw = input.category?.trim() ?? "";
  if (!raw) return { slug: "other", note: "" };
  if (CATEGORY_BY_SLUG.has(raw)) return { slug: raw, note: "" };
  const suggested = suggestCategory(raw);
  if (suggested) return { slug: suggested, note: "" };
  return { slug: "other", note: `Category "${raw}" is not a known category and was not guessed. ` };
}

export function screenParts(db: Database.Database, parts: PartInput[], asOf: string): ScreenResponse {
  const { rules, categories } = loadRules(db);
  const cslPack = loadCslIndex(db, asOf);
  const conditionalSnap = snapshotFor(db, "fcc_conditional", asOf);
  const producerSnap = snapshotFor(db, "fcc_named_producers", asOf);
  const approvals: ScreenContext["approvals"] = {};
  for (const slug of ["blue_list", "blue_framework", "green_uas"]) {
    const snapshot = snapshotFor(db, slug, asOf);
    approvals[slug] = { snapshot, items: snapshot?.id ? snapshotItems(db, snapshot.id) : [] };
  }
  const shared = {
    asOf,
    rules,
    categories,
    csl: cslPack.snapshot,
    conditional: {
      snapshot: conditionalSnap,
      items: conditionalSnap?.id ? snapshotItems(db, conditionalSnap.id) : [],
    },
    producers: {
      snapshot: producerSnap,
      items: producerSnap?.id ? snapshotItems(db, producerSnap.id) : [],
    },
    approvals,
  };
  const ordered = orderedRules(rules);
  const results = parts.map((input) => screenOne({ ...shared, entityMatch: matchEntityName(cslPack.index, input.manufacturer ?? "") }, ordered, input));
  const lists = refs(
    cslPack.snapshot,
    conditionalSnap,
    producerSnap,
    approvals.blue_list?.snapshot ?? null,
    approvals.blue_framework?.snapshot ?? null,
    approvals.green_uas?.snapshot ?? null,
  );
  return {
    asOf,
    screenedAt: new Date().toISOString(),
    results,
    summary: summarize(results),
    lists,
    rules: ordered.map(ruleMeta),
    disclaimer: DISCLAIMER,
  };
}

function screenOne(ctx: ScreenContext, rules: RuleRow[], input: PartInput): PartResult {
  const { slug, note } = resolveSlug(input);
  const results = rules.map((rule) => {
    const hit = evaluateRule(ctx, rule, { ...input, category: slug }, slug);
    if (note) hit.reason = note + hit.reason;
    return hit;
  });
  const alt = alternativesFor(ctx, input, slug);
  return {
    input: { ...input, category: slug },
    results,
    alternatives: alt.items,
    alternativesNote: alt.note,
    review: results.some((hit) => hit.review),
  };
}

function ruleMeta(rule: RuleRow): RuleMeta {
  return {
    slug: rule.slug,
    name: rule.name,
    version: rule.version,
    citation: rule.citation,
    sourceUrl: rule.source_url,
    sourceDate: rule.source_date,
    summary: rule.summary,
  };
}

const PROHIBITION_RULES = new Set(["ndaa", "asda", "fcc_covered"]);

export function summarize(results: PartResult[]): Summary {
  const summary: Summary = {
    total: results.length,
    notCompliant: 0,
    unknown: 0,
    review: 0,
    noProhibitionFlagged: 0,
    listed: 0,
    exempt: 0,
  };
  for (const part of results) {
    const prohibitions = part.results.filter((hit) => PROHIBITION_RULES.has(hit.ruleSlug));
    const statuses = prohibitions.map((hit) => hit.status);
    if (statuses.includes("not_compliant")) summary.notCompliant++;
    else if (statuses.includes("unknown")) summary.unknown++;
    else summary.noProhibitionFlagged++;
    if (part.review) summary.review++;
    if (part.results.some((hit) => hit.status === "listed")) summary.listed++;
    if (part.results.some((hit) => hit.status === "exempt")) summary.exempt++;
  }
  return summary;
}

export function screenPart(db: Database.Database, input: PartInput, asOf: string): PartResult {
  return screenParts(db, [input], asOf).results[0]!;
}
