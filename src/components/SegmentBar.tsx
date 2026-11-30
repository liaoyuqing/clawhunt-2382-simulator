import { formatFen } from "../lib/calc";
import type { SegmentLine } from "../lib/types";

interface Props {
  segments: SegmentLine[];
  baseFen: number;
}

/**
 * Stacked bar for a tier-crossing calculation: each segment is sized by amountFen / baseFen and
 * labelled with its own amount and rate, exactly as returned by the mock service.
 */
export function SegmentBar({ segments, baseFen }: Props) {
  return (
    <div className="segment-bar-block" data-testid="segment-bar" data-segment-count={segments.length}>
      <div className="segment-bar-caption">
        阶梯分段（基数 {baseFen} 分；每段宽度 = 本段金额 ÷ 基数）
      </div>
      <div className="segment-bar" role="img" aria-label="阶梯分段条形图">
        {segments.map((seg) => (
          <div
            key={seg.tierNo}
            className={"segment segment-" + seg.tierNo}
            data-testid={"segment-" + seg.tierNo}
            data-tier={seg.tierNo}
            data-amount-fen={seg.amountFen}
            data-rate-bp={seg.rateBp}
            style={{ flexGrow: seg.widthBp, flexBasis: 0 }}
            title={seg.label}
          >
            <span className="segment-amount" title={seg.amountFen + " 分（" + formatFen(seg.amountFen) + " 元）"}>
              {seg.amountFen} 分
            </span>
            <span className="segment-rate" title={"费率 " + (seg.rateBp / 100).toFixed(2) + "%"}>
              费率 {(seg.rateBp / 100).toFixed(2)}%
            </span>
          </div>
        ))}
      </div>
      <ul className="segment-legend">
        {segments.map((seg) => (
          <li key={seg.tierNo} data-testid={"legend-" + seg.tierNo}>
            {seg.label}：{seg.amountFen} 分 × {seg.rateBp} ÷ 10000 =
            {seg.commissionFen} 分
          </li>
        ))}
      </ul>
    </div>
  );
}
