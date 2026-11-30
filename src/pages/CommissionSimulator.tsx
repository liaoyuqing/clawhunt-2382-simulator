import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, MessagePlugin, Tag } from "tdesign-react";
import { ParamForm } from "../components/ParamForm";
import { SegmentBar } from "../components/SegmentBar";
import { ShareCards } from "../components/ShareCards";
import { StepList } from "../components/StepList";
import { CopyStatusPanel } from "./CopyStatusPanel";
import { computeSimulation, formatFen } from "../lib/calc";
import { buildCopyText, copyProcess } from "../lib/clipboard";
import { DEFAULT_HEADER, DEFAULT_PARAMS } from "../lib/defaults";
import { useDebouncedEffect } from "../hooks/useDebouncedEffect";
import * as mock from "../lib/mockApi";
import { draftVersions } from "../lib/rules";
import { buildRules } from "../lib/rules";
import { loadSamples, pushSample, MAX_SAMPLES } from "../lib/storage";
import type { SessionRole, SimulationResult, SimulatorParams } from "../lib/types";

export const DEBOUNCE_MS = 500;

export interface CommissionSimulatorProps {
  /** Injected by the IAM shell in production; the page never guesses the role. */
  role: SessionRole;
  debounceMs?: number;
  initialParams?: SimulatorParams;
  /** Tests may inject a deterministic clock for the saved-sample id. */
  now?: () => number;
}

type Phase = "idle" | "pending" | "ready" | "error";

export function CommissionSimulator({ role, debounceMs = DEBOUNCE_MS, initialParams, now = () => Date.now() }: CommissionSimulatorProps) {
  const [params, setParams] = useState<SimulatorParams>(initialParams ?? DEFAULT_PARAMS);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorText, setErrorText] = useState<string>("");
  const [copyState, setCopyState] = useState<"init" | "copying" | "copied" | "failed">("init");
  const [copiedLines, setCopiedLines] = useState<number>(0);
  const [samples, setSamples] = useState(() => loadSamples());
  const [saveNote, setSaveNote] = useState<string>("");
  const inFlight = useRef(0);

  const draftOptions = useMemo(
    () => (role.canPreviewDraft ? draftVersions(buildRules()).map((d) => ({ label: d.versionName, value: d.versionId })) : []),
    [role.canPreviewDraft],
  );

  const runSimulation = useCallback(async () => {
    const ticket = inFlight.current + 1;
    inFlight.current = ticket;
    setPhase("pending");
    try {
      const picked = await mock.selectRule({ params, role: { canPreviewDraft: role.canPreviewDraft } });
      const computed = computeSimulation({ params, rule: picked.matchedRule, versionName: picked.versionName, requestId: picked.requestId });
      if (ticket !== inFlight.current) return;
      setResult(computed);
      setErrorText("");
      setPhase("ready");
    } catch (err) {
      if (ticket !== inFlight.current) return;
      setResult(null);
      setErrorText(err instanceof Error ? err.message : "SIMULATION_FAILED");
      setPhase("error");
    }
  }, [params, role.canPreviewDraft]);

  // 500 ms trailing debounce: a burst of edits triggers exactly one simulation, including
  // the very first one after the page mounts.
  useDebouncedEffect(() => { void runSimulation(); }, [params, role.canPreviewDraft], debounceMs, true);

  // The draft picker disappears for salespeople, so any stale draft pin must be dropped too.
  useEffect(() => {
    if (!role.canPreviewDraft && params.draftVersionId !== null) {
      setParams((p) => ({ ...p, draftVersionId: null }));
    }
  }, [role.canPreviewDraft, params.draftVersionId]);

  const onChange = useCallback((patch: Partial<SimulatorParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
    setCopyState("init");
  }, []);

  const header = useMemo(() => {
    if (!result) return DEFAULT_HEADER;
    return [
      ...DEFAULT_HEADER,
      "请求号：" + result.requestId,
      "命中版本：" + result.versionName + "（" + result.versionStatus + "）",
    ];
  }, [result]);

  const onCopy = useCallback(async () => {
    if (!result) return;
    setCopyState("copying");
    try {
      const text = buildCopyText(result, header);
      await copyProcess(text);
      setCopiedLines(text.split("\n").length);
      setCopyState("copied");
      void MessagePlugin.success("计算过程已复制为纯文本");
    } catch {
      setCopyState("failed");
      void MessagePlugin.error("复制失败，请手动选择文本");
    }
  }, [result, header]);

  const onSave = useCallback(() => {
    if (!result) return;
    const sample = {
      id: "sample-" + String(now()),
      savedAt: "2025-06-30T10:00:00+08:00",
      params: { ...params },
      summary: {
        versionName: result.versionName,
        commissionFen: result.commissionFen,
        payableFen: result.payableFen,
        crossTier: result.crossTier,
      },
    };
    const outcome = pushSample(loadSamples(), sample);
    setSamples(outcome.list);
    if (!outcome.saved) {
      setSaveNote("本地存储不可用，样例未保存");
    } else if (outcome.trimmed) {
      setSaveNote("已保存；超出 " + MAX_SAMPLES + " 条，已丢弃最早一条");
    } else {
      setSaveNote("已保存到浏览器本地（" + outcome.list.length + "/" + MAX_SAMPLES + "）");
    }
  }, [params, result, now]);

  return (
    <div className="simulator-page" data-testid="commission-simulator" data-phase={phase} data-role={role.roleLabel}>
      <header className="page-head">
        <div>
          <h1>工作台 · 提成试算器</h1>
          <p className="page-sub">
            当前身份：<strong data-testid="role-label">{role.roleLabel}</strong>（{role.accountLabel}）· 接口为 mock 数据，仅供试算
          </p>
        </div>
        <div className="page-actions">
          <Button
            theme="primary"
            data-testid="copy-button"
            disabled={!result}
            loading={copyState === "copying"}
            onClick={() => void onCopy()}
          >
            {copyState === "copied" ? "已复制计算过程" : "复制计算过程"}
          </Button>
          <Button theme="default" data-testid="save-button" disabled={!result} onClick={onSave}>
            保存为样例
          </Button>
        </div>
      </header>

      <div className="page-body">
        <section className="panel panel-left" data-testid="panel-params">
          <h2>试算参数</h2>
          <ParamForm params={params} onChange={onChange} draftOptions={draftOptions} canPreviewDraft={role.canPreviewDraft} />
          <CopyStatusPanel state={copyState} lines={copiedLines} />
          <p className="local-note">
            样例仅保存在浏览器本地，最多 {MAX_SAMPLES} 条，不上传服务器。
            {saveNote ? <span data-testid="save-note"> {saveNote}</span> : null}
          </p>
          <p className="local-note" data-testid="sample-count">
            已保存样例：{samples.length} 条
          </p>
        </section>

        <section className="panel panel-right" data-testid="panel-result">
          <h2>试算结果</h2>
          {phase === "pending" || phase === "idle" ? <p className="muted">计算中…</p> : null}
          {phase === "error" ? (
            <p className="error" data-testid="sim-error">
              未命中任何规则：{errorText}
            </p>
          ) : null}
          {phase === "ready" && result ? (
            <div className="result-body" data-testid="result-body" data-request-id={result.requestId}>
              <div className="hit-line" data-testid="hit-version">
                <Tag theme={result.versionStatus === "draft" ? "warning" : "success"} variant="light">
                  {result.versionStatus === "draft" ? "草稿版本" : "已发布版本"}
                </Tag>
                <span data-testid="version-name">{result.versionName}</span>
                <span className="muted">· 规则 {result.ruleId}</span>
              </div>
              <div className="summary-grid">
                <div data-testid="sum-base">可计提基数 <b>{result.baseFen} 分</b></div>
                <div data-testid="sum-rate">加权费率 <b>{(result.blendedRateBp / 100).toFixed(2)}%</b></div>
                <div data-testid="sum-commission">分段合计 <b>{result.commissionFen} 分</b></div>
                <div data-testid="sum-payable">
                  应付提成 <b>{result.payableFen} 分</b>（{formatFen(result.payableFen)} 元）
                </div>
              </div>
              <ConditionalBar result={result} />
              <h3>每人金额</h3>
              <ShareCards shares={result.shares} />
              <h3>逐步计算过程</h3>
              <StepList steps={result.steps} />
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function ConditionalBar({ result }: { result: SimulationResult }) {
  if (result.crossTier) return <SegmentBar segments={result.segments} baseFen={result.baseFen} />;
  const first = result.segments[0];
  const ratePct = first ? first.rateBp / 100 : 0;
  return (
    <div className="single-tier" data-testid="single-tier">
      未跨档：全部金额 {first ? first.amountFen : 0} 分按 {ratePct}% 计提，无超档折扣
    </div>
  );
}