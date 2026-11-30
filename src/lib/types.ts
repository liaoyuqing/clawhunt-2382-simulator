/** Money is always an integer number of fen (1 yuan = 100 fen). No floats in business math. */
export type Fen = number;

export interface SimulatorParams {
  signedDate: string;
  dealType: DealType;
  memberLevel: MemberLevel;
  spaceType: SpaceType;
  leaseMonths: number;
  leadSource: LeadSource;
  discountPct: number;
  paymentFen: Fen;
  exemptFen: Fen;
  priorMonthPaymentFen: Fen;
  contractAccruedFen: Fen;
  helperCount: number;
  draftVersionId: string | null;
}

export type DealType = "NEW" | "RENEW" | "EXPAND";
export type MemberLevel = "BASIC" | "SILVER" | "GOLD" | "PLATINUM";
export type SpaceType = "OFFICE" | "MEETING" | "EVENT";
export type LeadSource = "REFERRAL" | "OUTBOUND" | "CHANNEL" | "INBOUND";
export type RuleStatus = "published" | "draft";

/**
 * One ladder step. [minPeriodMonths, maxPeriodMonths) is matched against lease months;
 * allowedDiscountPct is the deepest discount the step tolerates, and deepDiscountRateBp is the
 * commission rate applied to the part of the base that sits beyond that allowance.
 */
export interface DiscountTier {
  tierNo: number;
  minPeriodMonths: number;
  maxPeriodMonths: number;
  allowedDiscountPct: number;
  deepDiscountRateBp: number;
}

export interface CommissionRule {
  id: string;
  versionId: string;
  versionName: string;
  status: RuleStatus;
  effectiveFrom: string;
  effectiveTo: string | null;
  dealType: DealType;
  memberLevel: MemberLevel;
  spaceType: SpaceType;
  leaseMonthsMin: number;
  leaseMonthsMax: number;
  leadSource: LeadSource | "ANY";
  commissionRateBp: number;
  floorPeriodMonths: number;
  helperRateBp: number;
  tiers: DiscountTier[];
  monthlyCapFen: Fen;
  note: string;
}

export interface SegmentLine {
  tierNo: number;
  /** Portion of the commissionable base placed in this tier, in fen. Segments always add up to the base. */
  amountFen: Fen;
  /** Commission rate used for this portion, in basis points. */
  rateBp: number;
  /** Commission produced by this portion, in fen. */
  commissionFen: Fen;
  allowedDiscountPct: number;
  /** Share of the base, in basis points, used to size the bar segment. */
  widthBp: number;
  label: string;
}

export type RoundingMode = "FLOOR";

export interface SimulationResult {
  requestId: string;
  versionId: string;
  versionName: string;
  versionStatus: RuleStatus;
  ruleId: string;
  matchedRuleNote: string;
  exemptFen: Fen;
  baseFen: Fen;
  discountPct: number;
  allowancePct: number;
  /** fen of the base carried by the allowance segment (tier rate) */
  allowanceFen: Fen;
  /** fen of the base carried by the excess segment (deep rate); allowanceFen + restFen === baseFen */
  restFen: Fen;
  excessPct: number;
  /** deep rate actually applied to the excess segment = floor(commissionRateBp * ladder ratio / 10000) */
  deepRateBp: number;
  commissionRateBp: number;
  blendedRateBp: number;
  commissionFen: Fen;
  capCutFen: Fen;
  payableFen: Fen;
  segments: SegmentLine[];
  crossTier: boolean;
  helperCount: number;
  helperTotalFen: Fen;
  shares: PerPersonShare[];
  steps: CalcStep[];
  roundingMode: RoundingMode;
  generatedAt: string;
}

export interface PerPersonShare {
  index: number;
  label: string;
  amountFen: Fen;
}

export interface CalcStep {
  stepNo: number;
  label: string;
  /** The literal one-line formula shown to the user and copied to the clipboard. */
  formula: string;
}

export interface SessionRole {
  /** Salesperson sees the published rules only; rule editors may preview drafts. */
  canPreviewDraft: boolean;
  roleLabel: string;
  accountLabel: string;
}

export interface SavedSample {
  id: string;
  savedAt: string;
  params: SimulatorParams;
  summary: {
    versionName: string;
    commissionFen: Fen;
    payableFen: Fen;
    crossTier: boolean;
  };
}
