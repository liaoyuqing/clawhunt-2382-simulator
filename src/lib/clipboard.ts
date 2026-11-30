import type { SimulationResult } from "./types";

/**
 * The single source of truth for what the copy button puts on the clipboard.
 * The page renders the very same result.steps rows, so text and screen agree line by line.
 */
export function buildCopyText(result: SimulationResult, header: string[]): string {
  const lines: string[] = [];
  header.forEach((h) => lines.push(h));
  lines.push("—— 逐步计算过程 ——");
  result.steps.forEach((s) => lines.push(s.stepNo + ". " + s.label + "：" + s.formula));
  lines.push("—— 合计 ——");
  const yuan = Math.floor(result.payableFen / 100) + "." + String(result.payableFen % 100).padStart(2, "0");
  lines.push("应付提成：" + result.payableFen + " 分（" + yuan + " 元）");
  lines.push("人数：" + (result.helperCount + 1) + " 人（本人 + 协助 " + result.helperCount + " 人）");
  return lines.join("\n");
}

export type CopyWriter = (text: string) => Promise<void>;

/**
 * Prefer the async Clipboard API, fall back to execCommand where it is blocked.
 * Resolves only after the text has actually been handed to the clipboard sink.
 */
export async function copyProcess(text: string, writer?: CopyWriter): Promise<"clipboard-api" | "exec-command"> {
  if (writer) {
    await writer(text);
    return "clipboard-api";
  }
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    await navigator.clipboard.writeText(text);
    return "clipboard-api";
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "readonly");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(area);
  if (!ok) throw new Error("COPY_FAILED");
  return "exec-command";
}
