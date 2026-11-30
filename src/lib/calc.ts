import type {
  CalcStep,
  CommissionRule,
  DiscountTier,
  Fen,
  PerPersonShare,
  SegmentLine,
  SimulatorParams,
  SimulationResult,
} from "./types";

/**
 * Commission engine. Pure functions only: no clock, no I/O, no randomness, so every number in
 * the UI can be recomputed by hand and asserted in a unit test.
 *
 * Money is integer fen everywhere. Ratios are basis points (1 bp = 1/10000), so the only
 * division in the whole engine is `Math.floor(x * rateBp / 10000)` at the end of a step.
 */

export const BP_DENOMINATOR = 10000;

/** A portion of the base contributes floor(amountFen * rateBp / 10000) fen. */
export function applyRate(amountFen: Fen, rateBp: number): Fen {
  return Math.floor((amountFen * rateBp) / BP_DENOMINATOR);
}

export function commissionableBase(params: SimulatorParams): Fen {
  const base = params.paymentFen - params.exemptFen;
  if (base < 0) throw new Error("EXEMPT_EXCEEDS_PAYMENT");
  return base;
}

/** The ladder step that owns this lease length; throws when the rule has no step for it. */
export function pickTier(tiers: DiscountTier[], leaseMonths: number): DiscountTier {
  const hit = tiers.find((t) => leaseMonths >= t.minPeriodMonths && leaseMonths < t.maxPeriodMonths);
  if (!hit) throw new Error("NO_TIER_FOR_PERIOD");
  return hit;
}

/**
 * Split the base into a full-rate part and a deep-discount part.
 *
 *   allowance = tier.allowedDiscountPct        (e.g. 5% for a 1-12 month tie-up)
 *   p         = min(discountPct, allowance) / allowance   (0..1, in basis points below)
 *   tier1Fen  = floor(base * p)                (discount inside the allowance, full rate)
 *   tier2Fen  = base - tier1Fen                (discount beyond the allowance, reduced rate)
 *
 * With a 7% discount on a 1-12 month rule the split is 160000 / 40000 fen: 5 / 7 and 2 / 7 of
 * the base. Segments always add up to the base, and the bar widths follow the same numbers.
 */
export function splitSegments(baseFen: Fen, discountPct: number, rule: CommissionRule, leaseMonths: number): SegmentLine[] {
  if (discountPct < 0 || discountPct > 100) throw new Error("DISCOUNT_OUT_OF_RANGE");
  const tier = pickTier(rule.tiers, leaseMonths);
  const allowance = tier.allowedDiscountPct;
  if (allowance <= 0) throw new Error("TIER_HAS_NO_ALLOWANCE");
  const inside = Math.min(discountPct, allowance);
  const isDeep = discountPct > allowance;
  // Exact percentage share as a fraction: discountPct/100 of the base, computed with integers.
  const shareBp = Math.floor((inside * BP_DENOMINATOR) / 100);
  let firstFen = baseFen;
  let secondFen = 0;
  if (!isDeep) {
    firstFen = baseFen;
    secondFen = 0;
  } else if (inside <= 0) {
    firstFen = 0;
    secondFen = baseFen;
  } else {
    firstFen = Math.floor((baseFen * shareBp) / BP_DENOMINATOR);
    secondFen = baseFen - firstFen;
  }
  const make = (tierNo: number, amountFen: Fen, rateBp: number, label: string): SegmentLine => ({
    tierNo,
    amountFen,
    rateBp,
    commissionFen: applyRate(amountFen, rateBp),
    allowedDiscountPct: allowance,
    widthBp: baseFen === 0 ? 0 : Math.floor((amountFen * BP_DENOMINATOR) / baseFen),
    label,
  });
  const segTier1 = make(1, firstFen, rule.commissionRateBp, "档内折扣（0–" + allowance + "%）");
  const segTier2 = make(2, secondFen, Math.min(rule.commissionRateBp, tier.deepDiscountRateBp), "超档折扣（超过 " + allowance + "% 的部分）");
  const parts = [];
  if (firstFen > 0) parts.push(segTier1);
  if (secondFen > 0) parts.push(segTier2);
  if (parts.length === 0) parts.push(segTier1);
  return parts;
}

export function blendedRateBp(baseFen: Fen, segments: SegmentLine[]): number {
  if (baseFen === 0) return 0;
  const commission = segments.reduce((s, x) => s + x.commissionFen, 0);
  return Math.round((commission * BP_DENOMINATOR) / baseFen);
}

/** Largest-remainder split: integer shares that always add up to the payable amount. */
export function splitShares(amountFen: Fen, helperCount: number): PerPersonShare[] {
  if (helperCount < 0 || helperCount > 2) throw new Error("HELPER_COUNT_OUT_OF_RANGE");
  const parties = helperCount + 1;
  if (amountFen < 0) throw new Error("NEGATIVE_AMOUNT");
  const baseShare = Math.floor(amountFen / parties);
  const remainder = amountFen - baseShare * parties;
  const shares: PerPersonShare[] = [];
  for (let i = 0; i < parties; i += 1) {
    shares.push({
      index: i + 1,
      label: i === 0 ? "本人（主谈）" : "协助人 " + i,
      amountFen: baseShare + (i < remainder ? 1 : 0),
    });
  }
  return shares;
}

export function formatFen(fen: Fen): string {
  const sign = fen < 0 ? "-" : "";
  const abs = Math.abs(fen);
  return sign + String(Math.floor(abs / 100)) + "." + String(abs % 100).padStart(2, "0");
}

export interface StepArgs {
  params: SimulatorParams;
  rule: CommissionRule;
  tier: DiscountTier;
  baseFen: Fen;
  segments: SegmentLine[];
  rawCommissionFen: Fen;
  capCutFen: Fen;
  payableFen: Fen;
  helperTotalFen: Fen;
  shares: PerPersonShare[];
}

export function buildSteps(args: StepArgs): CalcStep[] {
  const { params, rule, tier, baseFen, segments, rawCommissionFen, capCutFen, payableFen, helperTotalFen, shares } = args;
  const steps: CalcStep[] = [];
  let n = 0;
  const push = (label: string, formula: string) => {
    n += 1;
    steps.push({ stepNo: n, label, formula });
  };

  const allowance = tier.allowedDiscountPct;
  const inside = Math.min(params.discountPct, allowance);
  const excess = Math.max(0, params.discountPct - allowance);
  push("可计提基数", params.paymentFen + " − " + params.exemptFen + " = " + baseFen + " 分");
  push("命中规则", rule.id + " | " + rule.versionName + " | 费率 " + rule.commissionRateBp + " 基点");
  push("租期分档", "第 " + tier.tierNo + " 档 " + tier.minPeriodMonths + "–" + tier.maxPeriodMonths + " 个月，档内折扣上限 " + allowance + "%，超档费率 " + tier.deepDiscountRateBp + " 基点");
  push("折扣分解", "档内 " + inside + "%，超出 " + excess + "%（超档上限部分按超档费率计提）");
  segments.forEach((seg) => {
    push(seg.label, seg.amountFen + " × " + seg.rateBp + " ÷ 10000 = " + seg.commissionFen + " 分");
  });
  const chain = segments.map((s) => String(s.commissionFen)).join(" + ");
  push("分段合计", chain + " = " + rawCommissionFen + " 分");
  const blended = baseFen === 0 ? 0 : Math.round((rawCommissionFen * BP_DENOMINATOR) / baseFen);
  push("加权费率", rawCommissionFen + " × 10000 ÷ " + baseFen + " ≈ " + blended + " 基点");
  push("月度上限校验", "上限 " + rule.monthlyCapFen + " 分，超出 " + capCutFen + " 分，应付 " + payableFen + " 分");
  push("协助人合计", payableFen + " × " + params.helperCount + " × " + rule.helperRateBp + " ÷ 10000 = " + helperTotalFen + " 分");
  const shareTotal = shares.reduce((a, b) => a + b.amountFen, 0);
  shares.forEach((s) => {
    const label = s.index === 1 ? "本人所得" : "协助人 " + (s.index - 1) + " 所得";
    push(label, s.amountFen + " 分（合计 " + shareTotal + " 分）");
  });
  return steps;
}

export interface ComputeArgs {
  params: SimulatorParams;
  rule: CommissionRule;
  versionName: string;
  requestId: string;
}

export function computeSimulation(args: ComputeArgs): SimulationResult {
  const { params, rule, versionName, requestId } = args;
  const baseFen = commissionableBase(params);
  const tier = pickTier(rule.tiers, params.leaseMonths);
  const segments = splitSegments(baseFen, params.discountPct, rule, params.leaseMonths);
  const rawCommissionFen = segments.reduce((s, x) => s + x.commissionFen, 0);
  const capCutFen = Math.max(0, rawCommissionFen - rule.monthlyCapFen);
  const payableFen = Math.min(rawCommissionFen, rule.monthlyCapFen);
  const shares = splitShares(payableFen, params.helperCount);
  const helperTotalFen = payableFen - shares[0].amountFen;
  const steps = buildSteps({ params, rule, tier, baseFen, segments, rawCommissionFen, capCutFen, payableFen, helperTotalFen, shares });
  return {
    requestId,
    versionId: rule.versionId,
    versionName,
    versionStatus: rule.status,
    ruleId: rule.id,
    matchedRuleNote: rule.note,
    exemptFen: params.exemptFen,
    baseFen,
    discountPct: params.discountPct,
    allowancePct: tier.allowedDiscountPct,
    excessPct: Math.max(0, params.discountPct - tier.allowedDiscountPct),
    commissionRateBp: rule.commissionRateBp,
    blendedRateBp: blendedRateBp(baseFen, segments),
    commissionFen: rawCommissionFen,
    capCutFen,
    payableFen,
    segments,
    crossTier: segments.length > 1,
    helperCount: params.helperCount,
    helperTotalFen,
    shares,
    steps,
    roundingMode: "FLOOR",
    generatedAt: "2025-06-30T10:00:00+08:00",
  };
}
