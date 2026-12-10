export type Status =
  | "compliant"
  | "not_compliant"
  | "unknown"
  | "listed"
  | "not_applicable"
  | "exempt";

export interface PartInput {
  manufacturer?: string;
  partName?: string;
  partNumber?: string;
  category?: string;
  countryOfOrigin?: string;
  supplier?: string;
  buyAmerican?: boolean;
  programmableInterface?: boolean | null;
  toyDrone?: boolean;
}

export interface SnapshotRef {
  sourceSlug: string;
  sourceName: string;
  asOf: string;
  contentHash: string;
  rowCount: number;
  url: string;
}

export interface ReviewCandidate {
  name: string;
  detail: string;
}

export interface PendingEffect {
  effectiveOn: string;
  status: Status;
  label: string;
  reason: string;
}

export interface CoveredEntityNote {
  name: string;
  listSource: string;
  countries: string[];
}

export interface RuleHit {
  ruleSlug: string;
  ruleName: string;
  citation: string;
  version: string;
  sourceUrl: string;
  sourceDate: string;
  status: Status;
  label: string;
  reason: string;
  snapshots: SnapshotRef[];
  review: boolean;
  reviewCandidates: ReviewCandidate[];
  pending?: PendingEffect;
  coveredEntity?: CoveredEntityNote;
}

export interface Alternative {
  listName: string;
  listSlug: string;
  manufacturer: string;
  productName: string;
  partNumber: string;
  category: string;
  asOf: string;
}

export interface PartResult {
  input: PartInput;
  results: RuleHit[];
  alternatives: Alternative[];
  alternativesNote: string;
  review: boolean;
}

export interface RuleMeta {
  slug: string;
  name: string;
  version: string;
  citation: string;
  sourceUrl: string;
  sourceDate: string;
  summary: string;
}

export interface Summary {
  total: number;
  notCompliant: number;
  unknown: number;
  review: number;
  noProhibitionFlagged: number;
  listed: number;
  exempt: number;
}

export interface ScreenResponse {
  asOf: string;
  screenedAt: string;
  results: PartResult[];
  summary: Summary;
  lists: SnapshotRef[];
  rules: RuleMeta[];
  disclaimer: string;
}
