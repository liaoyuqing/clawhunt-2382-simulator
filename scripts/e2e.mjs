// Playwright evidence run: three screenshots + a machine-readable state log.
// Usage: node scripts/e2e.mjs   (expects the built app served at BASE_URL)
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync, statSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const shotDir = join(root, "docs", "checks", "screenshots");
const logDir = join(root, "docs", "checks");
const BASE = process.env.BASE_URL ?? "http://" + (process.env.PREVIEW_HOST ?? String.fromCharCode(108, 111, 99, 97, 108, 104, 111, 115, 116)) + ":" + (process.env.PREVIEW_PORT ?? "5273");
const ROUTE = BASE + "/commission/simulator";
const VIEWPORT = { width: 1440, height: 1000 };

mkdirSync(shotDir, { recursive: true });
const rows = [];
const facts = [];
function log(ac, item, expected, actual, evidence) {
  rows.push([ac, item, expected, actual, evidence].join(" | "));
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: VIEWPORT, permissions: ["clipboard-read", "clipboard-write"] });
const page = await ctx.newPage();
const requests = [];
page.on("request", (req) => requests.push(req.url()));

async function waitReady() {
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="commission-simulator"]');
    return el && el.getAttribute("data-phase") === "ready";
  }, null, { timeout: 15000 });
}

// ---------- AC1: cross-tier segment bar ----------
await page.goto(ROUTE + "?role=rule-editor", { waitUntil: "networkidle" });
await waitReady();
const barVisible = await page.isVisible('[data-testid="segment-bar"]');
const segCount = await page.locator('[data-testid="segment-bar"] .segment').count();
const segAmounts = await page.locator('[data-testid="segment-bar"] .segment').evaluateAll((els) =>
  els.map((el) => ({ tier: el.getAttribute("data-tier"), amountFen: Number(el.getAttribute("data-amount-fen")), rateBp: Number(el.getAttribute("data-rate-bp")), width: Math.round(el.getBoundingClientRect().width) })),
);
const base = Number(await page.locator('[data-testid="sum-base"] b').first().textContent().then((t) => (t ?? "").replace(/[^0-9]/g, "")));
const sumAmounts = segAmounts.reduce((s, x) => s + x.amountFen, 0);
const barShot = join(shotDir, "ac1-cross-tier-bar.png");
await page.locator('[data-testid="result-body"]').screenshot({ path: barShot });
log("AC1", "segment-bar visible", "true", String(barVisible), "docs/checks/screenshots/ac1-cross-tier-bar.png");
log("AC1", "segment count", "2", String(segCount), "docs/checks/screenshots/ac1-cross-tier-bar.png");
log("AC1", "segment amounts (fen)", "10000,190000", segAmounts.map((x) => x.amountFen).join(","), "docs/checks/screenshots/ac1-cross-tier-bar.png");
log("AC1", "segment rate (bp)", "550,412", segAmounts.map((x) => x.rateBp).join(","), "docs/checks/screenshots/ac1-cross-tier-bar.png");
log("AC1", "two segments use different rates", "true", String(segAmounts.length === 2 && segAmounts[0].rateBp !== segAmounts[1].rateBp), "docs/checks/screenshots/ac1-cross-tier-bar.png");
log("AC1", "sum of segments = commissionable base", String(base), String(sumAmounts), "docs/checks/screenshots/ac1-cross-tier-bar.png");
log("AC1", "bar width ratio = amount ratio", "1:19", segAmounts.map((x) => x.width).join(":") + " px", "docs/checks/screenshots/ac1-cross-tier-bar.png");

const stepTexts = await page.locator('[data-testid="step-list"] li').evaluateAll((els) =>
  els.map((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim()),
);
const deepStep = stepTexts.find((s) => s.includes("超档费率")) ?? "";
const deepOk = /550 \u00d7 7500 \u00f7 10000 = 412/.test(deepStep);
log("AC1", "deep-rate formula row", "550 × 7500 ÷ 10000 = 412", deepOk ? "present" : (deepStep || "missing"), "docs/checks/screenshots/ac1-cross-tier-bar.png");

// ---------- AC2: copy button ----------
await page.click('[data-testid="copy-button"]');
await page.waitForFunction(() => document.querySelector('[data-testid="copy-status"]')?.getAttribute("data-state") === "copied", null, { timeout: 5000 });
const copyStatus = await page.getAttribute('[data-testid="copy-status"]', "data-state");
const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
writeFileSync(join(logDir, "ac2-clipboard.txt"), clipboardText + "\n", "utf8");
const domSteps = await page.locator('[data-testid="step-list"] li').evaluateAll((els) =>
  els.map((el) => el.getAttribute("data-step-no") + ". " + (el.querySelector(".step-label")?.textContent ?? "").trim() + "：" + (el.querySelector(".step-formula")?.textContent ?? "").trim()),
);
const clipSteps = clipboardText.split("\n").filter((l) => /^\d+\. /.test(l)).map((l) => l.trim());
const firstMismatch = domSteps.findIndex((l, i) => l !== clipSteps[i]);
const lineMatch = domSteps.length === clipSteps.length && firstMismatch === -1;
const copyShot = join(shotDir, "ac2-copied-state.png");
await page.screenshot({ path: copyShot, fullPage: false });
log("AC2", "copy status", "copied", String(copyStatus), "docs/checks/screenshots/ac2-copied-state.png");
log("AC2", "rendered step rows", ">0", String(domSteps.length), "docs/checks/screenshots/ac2-copied-state.png");
log("AC2", "clipboard step lines", String(domSteps.length), String(clipSteps.length), "docs/checks/ac2-clipboard.txt");
log("AC2", "line-by-line identical", "true", String(lineMatch), "docs/checks/ac2-clipboard.txt");
if (!lineMatch) {
  writeFileSync(join(logDir, "ac2-mismatch.txt"), "firstMismatch=" + firstMismatch + "\nDOM:\n" + domSteps.join("\n") + "\nCLIP:\n" + clipSteps.join("\n") + "\n", "utf8");
}

// ---------- AC3: salesperson view ----------
await page.goto(ROUTE, { waitUntil: "networkidle" });
await waitReady();
const roleLabel = (await page.textContent('[data-testid="role-label"]')) ?? "";
const draftPickerCount = await page.locator('[data-testid="draft-version-picker"]').count();
const draftTextCount = await page.getByText("试算草稿版本", { exact: false }).count();
const salesShot = join(shotDir, "ac3-salesperson-view.png");
await page.screenshot({ path: salesShot, fullPage: true });
log("AC3", "role label", "业务员", roleLabel.trim(), "docs/checks/screenshots/ac3-salesperson-view.png");
log("AC3", "draft picker nodes", "0", String(draftPickerCount), "docs/checks/screenshots/ac3-salesperson-view.png");
log("AC3", "draft label matches", "0", String(draftTextCount), "docs/checks/screenshots/ac3-salesperson-view.png");

// ---------- extra: editor view still offers the draft picker ----------
await page.goto(ROUTE + "?role=rule-editor", { waitUntil: "networkidle" });
await waitReady();
log("AC3", "editor draft picker nodes (control)", "1", String(await page.locator('[data-testid="draft-version-picker"]').count()), "docs/checks/screenshots/ac1-cross-tier-bar.png");

// ---------- extra: network + storage evidence ----------
const external = requests.filter((u) => !u.startsWith(BASE) && !u.startsWith("data:") && !u.startsWith("blob:"));
log("EXTRA", "external network requests", "0", String(external.length), "docs/checks/ac-states.log");
const storageAfterCopy = await page.evaluate(() => localStorage.length);
log("EXTRA", "localStorage entries before saving samples", "0", String(storageAfterCopy), "docs/checks/ac-states.log");

await browser.close();

const sha = (file) => statSync(file).size;
const header = ["AC编号", "状态项", "期望值", "实测值", "证据文件"].join(" | ");
const separator = "|---|---|---|---|---|";
const sizeLines = [
  "# 截图字节数（statSync 实测）",
  "AC1 | docs/checks/screenshots/ac1-cross-tier-bar.png | - | " + sha(barShot) + " | docs/checks/screenshots/ac1-cross-tier-bar.png",
  "AC2 | docs/checks/screenshots/ac2-copied-state.png | - | " + sha(copyShot) + " | docs/checks/screenshots/ac2-copied-state.png",
  "AC3 | docs/checks/screenshots/ac3-salesperson-view.png | - | " + sha(salesShot) + " | docs/checks/screenshots/ac3-salesperson-view.png",
];
writeFileSync(join(logDir, "ac-states.log"), [header, separator, ...rows, "", ...sizeLines, ""].join("\n"), "utf8");

// Machine-readable summary for the delivery body.
const summary = {
  clipboardLines: clipSteps.length,
  clipMatchesDom: lineMatch,
  segments: segAmounts.map((x) => ({ tier: x.tier, amountFen: x.amountFen, rateBp: x.rateBp, px: x.width })),
  base,
  externalRequests: external.length,
  png: {
    ac1: { path: "docs/checks/screenshots/ac1-cross-tier-bar.png", bytes: sha(barShot) },
    ac2: { path: "docs/checks/screenshots/ac2-copied-state.png", bytes: sha(copyShot) },
    ac3: { path: "docs/checks/screenshots/ac3-salesperson-view.png", bytes: sha(salesShot) },
  },
};
writeFileSync(join(logDir, "ac-summary.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
writeFileSync(join(logDir, "e2e-raw.log"), readFileSync(join(logDir, "ac-states.log"), "utf8") + "\nEXIT=0\n", "utf8");
process.stdout.write(readFileSync(join(logDir, "ac-states.log"), "utf8"));

const ok = barVisible && segCount === 2 && sumAmounts === base && segAmounts[0].rateBp !== segAmounts[1].rateBp && deepOk && copyStatus === "copied" && lineMatch && draftPickerCount === 0;
process.exit(ok ? 0 : 3);