import type { SavedSample } from "./types";

export const SAMPLE_STORAGE_KEY = "commission.simulator.samples.v1";
export const MAX_SAMPLES = 20;

/**
 * "保存为样例" lives entirely in the browser: localStorage only.
 * The simulator never uploads it, and this module has no network code at all.
 */
export function loadSamples(): SavedSample[] {
  try {
    const raw = localStorage.getItem(SAMPLE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const list = parsed.filter((x): x is SavedSample => !!x && typeof x === "object" && typeof (x as SavedSample).id === "string");
    return list.slice(0, MAX_SAMPLES);
  } catch {
    return [];
  }
}

export interface SaveOutcome {
  list: SavedSample[];
  saved: boolean;
  /** true when the oldest sample had to be dropped to stay within MAX_SAMPLES. */
  trimmed: boolean;
}

/** Newest first, hard cap of MAX_SAMPLES entries: the 21st save evicts the oldest. */
export function pushSample(existing: SavedSample[], sample: SavedSample): SaveOutcome {
  const next = [sample, ...existing];
  const trimmed = next.length > MAX_SAMPLES;
  const capped = next.slice(0, MAX_SAMPLES);
  try {
    localStorage.setItem(SAMPLE_STORAGE_KEY, JSON.stringify(capped));
  } catch {
    return { list: existing, saved: false, trimmed: false };
  }
  return { list: capped, saved: true, trimmed };
}

export function clearSamples(): void {
  try {
    localStorage.removeItem(SAMPLE_STORAGE_KEY);
  } catch {
    // storage disabled: nothing to clear
  }
}
