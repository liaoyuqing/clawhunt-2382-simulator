import { formatFen } from "../lib/calc";
import type { PerPersonShare } from "../lib/types";

export function ShareCards({ shares }: { shares: PerPersonShare[] }) {
  return (
    <div className="share-cards" data-testid="share-cards">
      {shares.map((s) => (
        <div key={s.index} className="share-card" data-testid={"share-card-" + s.index} data-amount-fen={s.amountFen}>
          <div className="share-label">{s.label}</div>
          <div className="share-amount">{s.amountFen} 分</div>
          <div className="share-yuan">{formatFen(s.amountFen)} 元</div>
        </div>
      ))}
    </div>
  );
}
