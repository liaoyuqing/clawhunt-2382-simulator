/** Small readout used by the e2e screenshot and by the copy state assertions. */
export function CopyStatusPanel({ state, lines }: { state: string; lines: number }) {
  return (
    <div className="copy-status" data-testid="copy-status" data-state={state} data-lines={lines}>
      复制状态：{state === "copied" ? "已复制 " + lines + " 行纯文本" : state}
    </div>
  );
}
