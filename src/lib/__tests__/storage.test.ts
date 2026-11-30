import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_PARAMS } from "../defaults";
import { loadSamples, MAX_SAMPLES, pushSample, SAMPLE_STORAGE_KEY } from "../storage";
import type { SavedSample } from "../types";

function sample(i: number): SavedSample {
  return {
    id: "sample-" + i,
    savedAt: "2025-06-30T10:00:00+08:00",
    params: DEFAULT_PARAMS,
    summary: { versionName: "2025 版（已发布）", commissionFen: 200000, payableFen: 200000, crossTier: true },
  };
}

beforeEach(() => localStorage.clear());

describe("saved samples (browser local only)", () => {
  it("keeps the newest sample first", () => {
    let list: SavedSample[] = [];
    [1, 2, 3].forEach((i) => {
      list = pushSample(list, sample(i)).list;
    });
    expect(list.map((s) => s.id)).toEqual(["sample-3", "sample-2", "sample-1"]);
  });

  it("truncates to at most 20 entries and drops the oldest", () => {
    let list: SavedSample[] = [];
    let last = { trimmed: false };
    for (let i = 1; i <= 25; i += 1) {
      const out = pushSample(list, sample(i));
      list = out.list;
      last = out;
    }
    expect(MAX_SAMPLES).toBe(20);
    expect(list).toHaveLength(20);
    expect(list[0].id).toBe("sample-25");
    expect(list[19].id).toBe("sample-6");
    expect(list.some((s) => s.id === "sample-5")).toBe(false);
    expect(last.trimmed).toBe(true);
    const persisted = JSON.parse(localStorage.getItem(SAMPLE_STORAGE_KEY) as string) as SavedSample[];
    expect(persisted).toHaveLength(20);
    expect(loadSamples()).toHaveLength(20);
  });

  it("survives corrupted storage instead of throwing", () => {
    localStorage.setItem(SAMPLE_STORAGE_KEY, "{not json");
    expect(loadSamples()).toEqual([]);
    localStorage.setItem(SAMPLE_STORAGE_KEY, JSON.stringify([{ nope: 1 }]));
    expect(loadSamples()).toEqual([]);
  });
});
