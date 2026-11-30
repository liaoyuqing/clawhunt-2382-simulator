import { describe, expect, it } from "vitest";
import { computeSimulation } from "../calc";
import { buildCopyText, copyProcess } from "../clipboard";
import { AC1_CROSS_TIER_PARAMS } from "../defaults";
import { buildRules } from "../rules";
import type { SimulationResult } from "../types";

function fixture(): SimulationResult {
  const rule = buildRules().find(
    (r) => r.status === "published" && r.memberLevel === "SILVER" && r.dealType === "NEW" && r.spaceType === "OFFICE" && r.leaseMonthsMin === 1,
  );
  if (!rule) throw new Error("fixture rule missing");
  return computeSimulation({ params: AC1_CROSS_TIER_PARAMS, rule, versionName: rule.versionName, requestId: "sim-0001" });
}

describe("copy text", () => {
  it("serialises every step as one numbered line", () => {
    const res = fixture();
    const text = buildCopyText(res, ["HEADER-A"]);
    const lines = text.split("\n");
    const stepLines = lines.filter((l) => /^\d+\. /.test(l));
    expect(stepLines).toHaveLength(res.steps.length);
    res.steps.forEach((s, i) => {
      expect(stepLines[i]).toBe(s.stepNo + ". " + s.label + "：" + s.formula);
    });
  });

  it("uses the injected writer and only resolves after it ran", async () => {
    const seen: string[] = [];
    const mode = await copyProcess("hello", async (t) => {
      await Promise.resolve();
      seen.push(t);
    });
    expect(mode).toBe("clipboard-api");
    expect(seen).toEqual(["hello"]);
  });
});