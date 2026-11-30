import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CommissionSimulator, DEBOUNCE_MS } from "../CommissionSimulator";
import { clipboardLog } from "../../test/setup";
import { AC1_CROSS_TIER_PARAMS, DEFAULT_PARAMS } from "../../lib/defaults";
import { mockCallCount } from "../../lib/mockApi";
import { computeSimulation } from "../../lib/calc";
import { buildRules } from "../../lib/rules";
import * as mockApi from "../../lib/mockApi";
import type { SegmentLine, SessionRole } from "../../lib/types";

const SALES: SessionRole = { canPreviewDraft: false, roleLabel: "业务员", accountLabel: "mock-sales" };
const EDITOR: SessionRole = { canPreviewDraft: true, roleLabel: "规则编辑者", accountLabel: "mock-editor" };

function ruleForCrossSample() {
  const r = buildRules().find(
    (x) => x.status === "published" && x.memberLevel === "SILVER" && x.dealType === "NEW" && x.spaceType === "OFFICE" && x.leaseMonthsMin === 1,
  );
  if (!r) throw new Error("fixture rule missing");
  return r;
}

beforeEach(() => {
  localStorage.clear();
  clipboardLog.length = 0;
});

describe("auto simulation", () => {
  it("debounces 500 ms and fires exactly one simulation for a burst of edits", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const spy = vi.spyOn(mockApi, "selectRule");
    render(<CommissionSimulator role={SALES} />);

    const payment = screen.getByTestId("panel-params").querySelector('[data-field="paymentFen"] input') as HTMLInputElement;
    for (const v of ["2100", "2200", "2300", "2400", "2500"]) {
      fireEvent.change(payment, { target: { value: v } });
      await act(async () => {
        vi.advanceTimersByTime(100);
      });
    }
    expect(spy).toHaveBeenCalledTimes(0);

    await act(async () => {
      vi.advanceTimersByTime(DEBOUNCE_MS);
    });
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));

    fireEvent.change(payment, { target: { value: "260" } });
    await act(async () => {
      vi.advanceTimersByTime(DEBOUNCE_MS);
    });
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(mockCallCount()).toBe(2);
  });
});

describe("role visibility", () => {
  it("never renders the draft version picker for a salesperson", () => {
    render(<CommissionSimulator role={SALES} />);
    expect(screen.queryByTestId("draft-version-picker")).toBeNull();
    expect(screen.queryByText("试算草稿版本")).toBeNull();
    expect(screen.queryByText("2026 版（草稿 v3）")).toBeNull();
    expect(screen.getByTestId("role-label").textContent).toBe("业务员");
  });

  it("renders the draft version picker for a rule editor", () => {
    render(<CommissionSimulator role={EDITOR} />);
    expect(screen.getByTestId("draft-version-picker")).toBeTruthy();
    expect(screen.getByText("试算草稿版本")).toBeTruthy();
  });
});

describe("copy button", () => {
  it("writes text that matches the rendered steps line by line", async () => {
    render(<CommissionSimulator role={SALES} />);
    fireEvent.click(screen.getByTestId("save-button"));
    await act(async () => {
      await new Promise((r) => setTimeout(r, DEBOUNCE_MS + 300));
    });
    const body = await screen.findByTestId("result-body", {}, { timeout: 4000 });
    const rows = Array.from(body.querySelectorAll('[data-testid="step-list"] li')) as HTMLLIElement[];
    expect(rows.length).toBeGreaterThan(0);

    await act(async () => {
      fireEvent.click(screen.getByTestId("copy-button"));
      await Promise.resolve();
    });
    await waitFor(() => expect(clipboardLog).toHaveLength(1));

    const copied = clipboardLog[0].split("\n");
    const copiedSteps = copied.filter((l) => /^\d+\. /.test(l));
    expect(copiedSteps).toHaveLength(rows.length);
    rows.forEach((row, i) => {
      const no = row.getAttribute("data-step-no");
      const label = (row.querySelector(".step-label") as HTMLElement).textContent ?? "";
      const formula = (row.querySelector(".step-formula") as HTMLElement).textContent ?? "";
      expect(copiedSteps[i].trim()).toBe((no + ". " + label.trim() + "：" + formula.trim()).trim());
      expect(copied.map((x) => x.trim())).toContain((no + ". " + label.trim() + "：" + formula.trim()).trim());
    });
    expect(screen.getByTestId("copy-status").getAttribute("data-state")).toBe("copied");
  });
});

describe("cross-tier bar", () => {
  it("gives every bar segment the amount and rate returned by the mock", async () => {
    const rule = ruleForCrossSample();
    const expected = computeSimulation({ params: AC1_CROSS_TIER_PARAMS, rule, versionName: rule.versionName, requestId: "sim-0001" });
    expect(expected.crossTier).toBe(true);
    expect(expected.segments).toHaveLength(2);
    expect(expected.segments[0].amountFen).toBe(10000);
    expect(expected.segments[1].amountFen).toBe(190000);

    render(<CommissionSimulator role={SALES} initialParams={AC1_CROSS_TIER_PARAMS} />);
    fireEvent.click(screen.getByTestId("save-button"));
    await act(async () => {
      await new Promise((r) => setTimeout(r, DEBOUNCE_MS + 300));
    });
    const bar = await screen.findByTestId("segment-bar", {}, { timeout: 4000 });
    const rendered = Array.from(bar.querySelectorAll(".segment")) as HTMLElement[];
    expect(rendered).toHaveLength(expected.segments.length);
    rendered.forEach((el, i) => {
      const seg: SegmentLine = expected.segments[i];
      expect(el.getAttribute("data-tier")).toBe(String(seg.tierNo));
      expect(el.getAttribute("data-amount-fen")).toBe(String(seg.amountFen));
      expect(el.getAttribute("data-rate-bp")).toBe(String(seg.rateBp));
      expect(el.textContent).toContain(seg.amountFen + " 分");
    });
    const total = rendered.reduce((s, el) => s + Number(el.getAttribute("data-amount-fen")), 0);
    expect(total).toBe(expected.baseFen);
  });
});

describe("saved samples", () => {
  it("stops at 20 entries in localStorage and never touches the network", async () => {
    const fetchSpy = vi.fn();
    const xhrOpen = vi.fn();
    Object.defineProperty(globalThis, "fetch", { configurable: true, writable: true, value: fetchSpy });
    Object.defineProperty(window, "XMLHttpRequest", {
      configurable: true,
      value: class FakeXhr {
        open(...a: unknown[]) {
          xhrOpen(...a);
        }
        send() {
          /* no-op */
        }
      },
    });

    const tick = { n: 1_000 };
    render(<CommissionSimulator role={SALES} initialParams={DEFAULT_PARAMS} now={() => (tick.n += 1)} />);
    await screen.findByTestId("result-body", {}, { timeout: 4000 });
    expect((screen.getByTestId("save-button") as HTMLButtonElement).disabled).toBe(false);
    for (let i = 0; i < 21; i += 1) {
      await act(async () => {
        fireEvent.click(screen.getByTestId("save-button"));
      });
    }
    const stored = JSON.parse(localStorage.getItem("commission.simulator.samples.v1") as string) as unknown[];
    expect(stored).toHaveLength(20);
    expect(screen.getByTestId("save-note").textContent).toContain("已丢弃最早一条");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(xhrOpen).not.toHaveBeenCalled();
  });
});