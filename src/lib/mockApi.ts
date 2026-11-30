import { buildRules } from "./rules";
import type { CommissionRule, SimulatorParams } from "./types";

/**
 * Mock transport. Every call is served from memory: no fetch, no XHR, no third-party SDK.
 * Swap `createSimulation` for a real fetch behind the same signature once the backend exists.
 */
export type CreateSimulationResponse = {
  requestId: string;
  matchedRule: CommissionRule;
  versionName: string;
};

export interface CreateSimulationRequest {
  params: SimulatorParams;
  role: { canPreviewDraft: boolean };
}

let seq = 0;
const CALL_LOG: SimulatorParams[] = [];

export function resetMockState(): void {
  seq = 0;
  CALL_LOG.length = 0;
}

export function mockCallCount(): number {
  return CALL_LOG.length;
}

export function mockCallLog(): SimulatorParams[] {
  return CALL_LOG.slice();
}

function pad(n: number, w = 4): string {
  return String(n).padStart(w, "0");
}

export async function selectRule(req: CreateSimulationRequest): Promise<CreateSimulationResponse> {
  const { params, role } = req;
  CALL_LOG.push({ ...params });
  seq += 1;
  const allowDraft = role.canPreviewDraft;
  const candidates = buildRules().filter((r) => {
    if (r.status === "draft" && !allowDraft) return false;
    if (r.dealType !== params.dealType) return false;
    if (r.memberLevel !== params.memberLevel) return false;
    if (r.spaceType !== params.spaceType) return false;
    if (params.leaseMonths < r.leaseMonthsMin || params.leaseMonths > r.leaseMonthsMax) return false;
    if (r.leadSource !== "ANY" && r.leadSource !== params.leadSource) return false;
    // Draft versions have no go-live date yet, so their effectiveFrom is not a filter for a preview.
    if (r.status === "published" && params.signedDate < r.effectiveFrom) return false;
    if (r.effectiveTo !== null && params.signedDate > r.effectiveTo) return false;
    return true;
  });
  const pinned = params.draftVersionId && allowDraft ? candidates.filter((r) => r.versionId === params.draftVersionId) : [];
  const pool = pinned.length > 0 ? pinned : candidates;
  if (pool.length === 0) {
    throw new Error("NO_RULE_MATCHED");
  }
  // Deterministic ordering: pinned draft first, then newest effective version, then the tightest lease band.
  const ordered = pool.slice().sort((a, b) => {
    if (a.versionId !== b.versionId) return b.versionId.localeCompare(a.versionId) * -1;
    if (a.leaseMonthsMin !== b.leaseMonthsMin) return b.leaseMonthsMin - a.leaseMonthsMin;
    return a.id.localeCompare(b.id);
  });
  const matchedRule = ordered[0];
  return {
    requestId: "sim-" + pad(seq),
    matchedRule,
    versionName: matchedRule.versionName,
  };
}