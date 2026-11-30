import { describe, expect, it } from "vitest";
import { applyRate, computeSimulation, formatFen, pickTier, splitSegments, splitShares } from "../calc";
import { AC1_CROSS_TIER_PARAMS, DEFAULT_PARAMS } from "../defaults";
import { buildRules } from "../rules";

const rules = buildRules();

function pickRule(params = DEFAULT_PARAMS) {
  const r = rules.find(
    (x) =>
      x.status === "published" &&
      x.dealType === params.dealType &&
      x.memberLevel === params.memberLevel &&
      x.spaceType === params.spaceType &&
      params.leaseMonths >= x.leaseMonthsMin &&
      params.leaseMonths <= x.leaseMonthsMax &&
      (x.leadSource === "ANY" || x.leadSource === params.leadSource),
  );
  if (!r) throw new Error("fixture rule missing");
  return r;
}

describe("calc engine", () => {
  it("keeps money in integer fen with floor rounding", () => {
    expect(applyRate(200000, 500)).toBe(10000);
    expect(applyRate(100001, 7500)).toBe(75000);
    expect(applyRate(1, 1)).toBe(0);
    expect(formatFen(10000)).toBe("100.00");
    expect(formatFen(101)).toBe("1.01");
  });

  it("splits a 7% discount into the 5% allowance part and the 190000 fen rest, at two different rates", () => {
    const rule = pickRule();
    const segs = splitSegments(200000, 7, rule, 6);
    expect(segs).toHaveLength(2);
    // 第 1 档系数 7500/10000：550 × 7500 ÷ 10000 = 412 基点
    expect(segs[0]).toMatchObject({ tierNo: 1, amountFen: 10000, rateBp: 550, commissionFen: 550 });
    expect(segs[1]).toMatchObject({ tierNo: 2, amountFen: 190000, rateBp: 412, commissionFen: 7828 });
    expect(segs[1].rateBp).toBeLessThan(segs[0].rateBp);
    expect(segs.reduce((s, x) => s + x.amountFen, 0)).toBe(200000);
    expect(segs.map((s) => s.widthBp)).toEqual([500, 9500]);
    expect(segs.reduce((s, x) => s + x.commissionFen, 0)).toBe(8378);
  });

  it("reduces the rate of the excess part once the tier allowance is exceeded", () => {
    const rule = pickRule({ ...DEFAULT_PARAMS, memberLevel: "GOLD" });
    const segs = splitSegments(200000, 9, rule, 6);
    expect(segs[0].rateBp).toBe(650);
    expect(segs[1].rateBp).toBe(487); // 650 × 7500 ÷ 10000
    expect(segs[1].rateBp).not.toBe(segs[0].rateBp);
    const deep = splitSegments(200000, 15, rule, 6);
    expect(deep).toHaveLength(2);
    expect(deep[0].amountFen).toBe(10000);
    expect(deep[1].amountFen).toBe(190000);
    expect(deep[1].rateBp).toBe(487);
    const tier3 = splitSegments(200000, 20, rule, 30);
    expect(tier3[0].amountFen).toBe(24000);
    expect(tier3[1].amountFen).toBe(176000);
    expect(tier3[1].rateBp).toBe(325); // 第 3 档系数 5000/10000：650 × 5000 ÷ 10000
  });

  it("keeps the deep rate strictly below the tier rate for every rule on the ladder", () => {
    const levels = ["BASIC", "SILVER", "GOLD", "PLATINUM"] as const;
    levels.forEach((level) => {
      const rule = pickRule({ ...DEFAULT_PARAMS, memberLevel: level });
      [6, 18, 30].forEach((leaseMonths) => {
        const segs = splitSegments(200000, 60, rule, leaseMonths);
        expect(segs).toHaveLength(2);
        expect(segs[1].rateBp).toBeGreaterThan(0);
        expect(segs[1].rateBp).toBeLessThan(segs[0].rateBp);
        expect(segs[0].amountFen + segs[1].amountFen).toBe(200000);
      });
    });
  });

  it("returns a single segment when the discount stays inside the allowance", () => {
    const rule = pickRule();
    const segs = splitSegments(200000, 3, rule, 12);
    expect(segs).toHaveLength(1);
    expect(segs[0].amountFen).toBe(200000);
    expect(segs[0].commissionFen).toBe(applyRate(200000, 550));
  });

  it("matches the brief example: 200000 x 500 / 10000 = 10000 fen", () => {
    const rule = pickRule({ ...DEFAULT_PARAMS, memberLevel: "BASIC" });
    expect(rule.commissionRateBp).toBe(500);
    expect(applyRate(200000, rule.commissionRateBp)).toBe(10000);
  });

  it("picks the ladder step from the lease length", () => {
    const rule = pickRule();
    expect(pickTier(rule.tiers, 6).tierNo).toBe(1);
    expect(pickTier(rule.tiers, 12).tierNo).toBe(1);
    expect(pickTier(rule.tiers, 13).tierNo).toBe(2);
    expect(pickTier(rule.tiers, 24).tierNo).toBe(3);
    expect(pickTier(rule.tiers, 36).tierNo).toBe(3);
    expect(() => pickTier(rule.tiers, 40)).toThrow(/NO_TIER_FOR_PERIOD/);
  });

  it("splits payer and helpers by largest remainder so shares add up exactly", () => {
    expect(splitShares(10000, 0).map((s) => s.amountFen)).toEqual([10000]);
    expect(splitShares(10000, 1).map((s) => s.amountFen)).toEqual([5000, 5000]);
    expect(splitShares(10000, 2).map((s) => s.amountFen)).toEqual([3334, 3333, 3333]);
    expect(splitShares(10001, 2).reduce((a, b) => a + b.amountFen, 0)).toBe(10001);
  });

  it("caps the monthly payable and records the cut", () => {
    const rule = pickRule();
    const res = computeSimulation({ params: { ...DEFAULT_PARAMS, paymentFen: 2000 * 10000 }, rule, versionName: rule.versionName, requestId: "sim-test" });
    expect(res.payableFen).toBe(rule.monthlyCapFen);
    expect(res.capCutFen).toBe(res.commissionFen - rule.monthlyCapFen);
    expect(res.shares.reduce((a, b) => a + b.amountFen, 0)).toBe(rule.monthlyCapFen);
  });

  it("builds one formula row per step with no empty or NaN rows", () => {
    const rule = pickRule(AC1_CROSS_TIER_PARAMS);
    const res = computeSimulation({ params: AC1_CROSS_TIER_PARAMS, rule, versionName: rule.versionName, requestId: "sim-test" });
    expect(res.crossTier).toBe(true);
    expect(res.steps.length).toBeGreaterThanOrEqual(8);
    res.steps.forEach((s, i) => {
      expect(s.stepNo).toBe(i + 1);
      expect(s.formula.trim().length).toBeGreaterThan(0);
      expect(s.formula).not.toMatch(/NaN|undefined|Infinity/);
    });
  });

  it("rejects an exempt amount larger than the payment", () => {
    const rule = pickRule();
    expect(() =>
      computeSimulation({ params: { ...DEFAULT_PARAMS, exemptFen: 300000 }, rule, versionName: rule.versionName, requestId: "x" }),
    ).toThrow(/EXEMPT_EXCEEDS_PAYMENT/);
  });
});