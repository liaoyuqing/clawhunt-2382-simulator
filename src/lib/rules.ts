import type { CommissionRule, LeadSource, MemberLevel } from "./types";

/**
 * Mock rule table (one row = one ladder step of one rule version + one parameter combination).
 * Replace this module with the real "commission rule" API call once the S3-COMM backend lands;
 * the shape of CommissionRule is the contract both sides share.
 */
export const LEAD_SOURCES: LeadSource[] = ["REFERRAL", "OUTBOUND", "CHANNEL", "INBOUND"];
export const MEMBER_LEVELS: MemberLevel[] = ["BASIC", "SILVER", "GOLD", "PLATINUM"];

interface RuleSeed {
  versionId: string;
  versionName: string;
  status: CommissionRule["status"];
  effectiveFrom: string;
  effectiveTo: string | null;
  level: MemberLevel;
  leaseMonthsMin: number;
  leaseMonthsMax: number;
  leadSource: CommissionRule["leadSource"];
  baseRateBp: number;
  floorPeriodMonths: number;
}

const SEEDS: RuleSeed[] = [
  { versionId: "ver-2025-pub", versionName: "2025 版（已发布）", status: "published", effectiveFrom: "2025-01-01", effectiveTo: null, level: "BASIC", leaseMonthsMin: 1, leaseMonthsMax: 12, leadSource: "ANY", baseRateBp: 500, floorPeriodMonths: 0 },
  { versionId: "ver-2025-pub", versionName: "2025 版（已发布）", status: "published", effectiveFrom: "2025-01-01", effectiveTo: null, level: "SILVER", leaseMonthsMin: 1, leaseMonthsMax: 12, leadSource: "ANY", baseRateBp: 550, floorPeriodMonths: 0 },
  { versionId: "ver-2025-pub", versionName: "2025 版（已发布）", status: "published", effectiveFrom: "2025-01-01", effectiveTo: null, level: "GOLD", leaseMonthsMin: 1, leaseMonthsMax: 12, leadSource: "ANY", baseRateBp: 650, floorPeriodMonths: 0 },
  { versionId: "ver-2025-pub", versionName: "2025 版（已发布）", status: "published", effectiveFrom: "2025-01-01", effectiveTo: null, level: "PLATINUM", leaseMonthsMin: 1, leaseMonthsMax: 24, leadSource: "ANY", baseRateBp: 700, floorPeriodMonths: 0 },
  { versionId: "ver-2025-pub", versionName: "2025 版（已发布）", status: "published", effectiveFrom: "2025-01-01", effectiveTo: null, level: "SILVER", leaseMonthsMin: 13, leaseMonthsMax: 24, leadSource: "REFERRAL", baseRateBp: 600, floorPeriodMonths: 0 },
  { versionId: "ver-2025-pub", versionName: "2025 版（已发布）", status: "published", effectiveFrom: "2025-01-01", effectiveTo: null, level: "SILVER", leaseMonthsMin: 13, leaseMonthsMax: 24, leadSource: "ANY", baseRateBp: 520, floorPeriodMonths: 0 },
  { versionId: "ver-2026-draft", versionName: "2026 版（草稿 v3）", status: "draft", effectiveFrom: "2026-01-01", effectiveTo: null, level: "BASIC", leaseMonthsMin: 1, leaseMonthsMax: 12, leadSource: "ANY", baseRateBp: 520, floorPeriodMonths: 0 },
  { versionId: "ver-2026-draft", versionName: "2026 版（草稿 v3）", status: "draft", effectiveFrom: "2026-01-01", effectiveTo: null, level: "SILVER", leaseMonthsMin: 1, leaseMonthsMax: 12, leadSource: "ANY", baseRateBp: 580, floorPeriodMonths: 0 },
  { versionId: "ver-2026-draft", versionName: "2026 版（草稿 v3）", status: "draft", effectiveFrom: "2026-01-01", effectiveTo: null, level: "GOLD", leaseMonthsMin: 1, leaseMonthsMax: 12, leadSource: "ANY", baseRateBp: 680, floorPeriodMonths: 0 },
  { versionId: "ver-2026-draft", versionName: "2026 版（草稿 v3）", status: "draft", effectiveFrom: "2026-01-01", effectiveTo: null, level: "PLATINUM", leaseMonthsMin: 1, leaseMonthsMax: 24, leadSource: "ANY", baseRateBp: 720, floorPeriodMonths: 0 },
];

/**
 * Ladder shared by every rule: 1-12 / 13-23 / 24-36 months of tie-up.
 *
 * deepDiscountRateBp is a RATIO OF THE TIER OWN RATE, expressed in basis points of that rate,
 * not an absolute commission rate: the excess part is paid at
 *     commissionRateBp * deepDiscountRateBp / 10000
 * so one ladder serves every rule row whatever its base rate, and the excess part is always
 * strictly cheaper than the allowance part (75% / 60% / 50% of the tier rate).
 */
export const TIER_LADDER = [
  { tierNo: 1, minPeriodMonths: 1, maxPeriodMonths: 13, allowedDiscountPct: 5, deepDiscountRateBp: 7500 },
  { tierNo: 2, minPeriodMonths: 13, maxPeriodMonths: 24, allowedDiscountPct: 8, deepDiscountRateBp: 6000 },
  { tierNo: 3, minPeriodMonths: 24, maxPeriodMonths: 37, allowedDiscountPct: 12, deepDiscountRateBp: 5000 },
];

export function buildRules(): CommissionRule[] {
  const out: CommissionRule[] = [];
  SEEDS.forEach((seed, i) => {
    (["NEW", "RENEW", "EXPAND"] as const).forEach((dealType) => {
      (["OFFICE", "MEETING", "EVENT"] as const).forEach((spaceType) => {
        out.push({
          id: "rule-" + String(i + 1).padStart(2, "0") + "-" + dealType.toLowerCase() + "-" + spaceType.toLowerCase(),
          versionId: seed.versionId,
          versionName: seed.versionName,
          status: seed.status,
          effectiveFrom: seed.effectiveFrom,
          effectiveTo: seed.effectiveTo,
          dealType,
          memberLevel: seed.level,
          spaceType,
          leaseMonthsMin: seed.leaseMonthsMin,
          leaseMonthsMax: seed.leaseMonthsMax,
          leadSource: seed.leadSource,
          commissionRateBp: seed.baseRateBp,
          floorPeriodMonths: seed.floorPeriodMonths,
          helperRateBp: 300,
          tiers: TIER_LADDER.map((t) => ({ ...t })),
          monthlyCapFen: 500000,
          note: "MOCK-RULE/" + seed.versionId + "/" + seed.level + "/" + dealType + "/" + spaceType + "/L" + seed.leaseMonthsMin + "-" + seed.leaseMonthsMax,
        });
      });
    });
  });
  return out;
}

export function draftVersions(rules: CommissionRule[]): { versionId: string; versionName: string }[] {
  const seen = new Map<string, string>();
  rules.filter((r) => r.status === "draft").forEach((r) => seen.set(r.versionId, r.versionName));
  return [...seen.entries()].map(([versionId, versionName]) => ({ versionId, versionName }));
}
