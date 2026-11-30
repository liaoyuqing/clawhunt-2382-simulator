import type { SimulatorParams } from "./types";

/**
 * Sample values from the brief: 2000.00 yuan payment with no exempt amount, a 7% discount that
 * crosses the 5% allowance of the 1-12 month ladder step, and one helper. Fictitious test data.
 */
export const DEFAULT_PARAMS: SimulatorParams = {
  signedDate: "2025-06-30",
  dealType: "NEW",
  memberLevel: "SILVER",
  spaceType: "OFFICE",
  leaseMonths: 12,
  leadSource: "REFERRAL",
  discountPct: 7,
  paymentFen: 200000,
  exemptFen: 0,
  priorMonthPaymentFen: 0,
  contractAccruedFen: 0,
  helperCount: 1,
  draftVersionId: null,
};

/** Cross-tier sample used by the unit test and the AC1 evidence run (two helpers). */
export const AC1_CROSS_TIER_PARAMS: SimulatorParams = {
  ...DEFAULT_PARAMS,
  leaseMonths: 6,
  helperCount: 2,
};

export const DEFAULT_HEADER = ["工作台 · 提成试算（mock 数据）"];
