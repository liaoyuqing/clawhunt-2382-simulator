import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PARAMS } from "../defaults";
import { mockCallCount, resetMockState, selectRule } from "../mockApi";

beforeEach(() => resetMockState());

describe("mock rule selection", () => {
  it("plans a two-tier sample: 7% discount hits the 0-5% and 5-10% tiers", async () => {
    const picked = await selectRule({ params: DEFAULT_PARAMS, role: { canPreviewDraft: false } });
    expect(picked.requestId).toBe("sim-0001");
    expect(picked.matchedRule.status).toBe("published");
    expect(picked.matchedRule.tiers.map((t) => t.tierNo)).toEqual([1, 2, 3]);
  });

  it("never returns a draft to a salesperson, even when one is pinned", async () => {
    const picked = await selectRule({ params: { ...DEFAULT_PARAMS, draftVersionId: "ver-2026-draft" }, role: { canPreviewDraft: false } });
    expect(picked.matchedRule.status).toBe("published");
    expect(picked.matchedRule.versionId).toBe("ver-2025-pub");
  });

  it("lets a rule editor pin a draft version", async () => {
    const picked = await selectRule({ params: { ...DEFAULT_PARAMS, draftVersionId: "ver-2026-draft" }, role: { canPreviewDraft: true } });
    expect(picked.matchedRule.status).toBe("draft");
    expect(picked.matchedRule.versionId).toBe("ver-2026-draft");
  });

  it("counts every call so debounce assertions can watch the transport", async () => {
    expect(mockCallCount()).toBe(0);
    await selectRule({ params: DEFAULT_PARAMS, role: { canPreviewDraft: false } });
    await selectRule({ params: DEFAULT_PARAMS, role: { canPreviewDraft: false } });
    expect(mockCallCount()).toBe(2);
  });

  it("raises NO_RULE_MATCHED when no rule covers the parameters", async () => {
    await expect(selectRule({ params: { ...DEFAULT_PARAMS, leaseMonths: 30, memberLevel: "SILVER" }, role: { canPreviewDraft: false } })).rejects.toThrow(/NO_RULE_MATCHED/);
  });
});
