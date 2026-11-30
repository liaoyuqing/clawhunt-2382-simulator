import type { CalcStep } from "../lib/types";

/** One step per row. The copy button serialises exactly these rows. */
export function StepList({ steps }: { steps: CalcStep[] }) {
  return (
    <ol className="step-list" data-testid="step-list">
      {steps.map((s) => (
        <li key={s.stepNo} className="step-row" data-step-no={s.stepNo}>
          <span className="step-no">{s.stepNo}.</span>
          <span className="step-label">{s.label}</span>
          <code className="step-formula">{s.formula}</code>
        </li>
      ))}
    </ol>
  );
}
