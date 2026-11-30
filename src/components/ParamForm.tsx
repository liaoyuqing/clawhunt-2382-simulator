import { Button, DatePicker, InputNumber, Radio, Select } from "tdesign-react";
import type { LeadSource, MemberLevel, SimulatorParams, SpaceType } from "../lib/types";

export const DEAL_TYPE_OPTIONS = [
  { label: "新签", value: "NEW" },
  { label: "续约", value: "RENEW" },
  { label: "扩租", value: "EXPAND" },
];
export const MEMBER_LEVEL_OPTIONS = [
  { label: "基础会员", value: "BASIC" },
  { label: "银卡会员", value: "SILVER" },
  { label: "金卡会员", value: "GOLD" },
  { label: "铂金会员", value: "PLATINUM" },
];
export const SPACE_TYPE_OPTIONS = [
  { label: "独立办公", value: "OFFICE" },
  { label: "会议空间", value: "MEETING" },
  { label: "活动场地", value: "EVENT" },
];
export const LEAD_SOURCE_OPTIONS = [
  { label: "内部转介绍", value: "REFERRAL" },
  { label: "外拓获客", value: "OUTBOUND" },
  { label: "渠道合作", value: "CHANNEL" },
  { label: "自然到访", value: "INBOUND" },
];

export interface ParamFormProps {
  params: SimulatorParams;
  onChange: (patch: Partial<SimulatorParams>) => void;
  draftOptions: { label: string; value: string }[];
  canPreviewDraft: boolean;
}

interface RowProps {
  label: string;
  hint?: string;
  field: string;
  children: React.ReactNode;
}

function Row({ label, hint, field, children }: RowProps) {
  return (
    <div className="form-row" data-field={field}>
      <label className="form-label">
        {label}
        {hint ? <span className="form-hint">{hint}</span> : null}
      </label>
      <div className="form-control">{children}</div>
    </div>
  );
}

export function ParamForm({ params, onChange, draftOptions, canPreviewDraft }: ParamFormProps) {
  return (
    <form className="param-form" data-testid="param-form" onSubmit={(e) => e.preventDefault()}>
      <Row label="签约日期" field="signedDate">
        <DatePicker
          value={params.signedDate}
          format="YYYY-MM-DD"
          onChange={(v) => onChange({ signedDate: String(v ?? "") })}
        />
      </Row>
      <Row label="交易类型" field="dealType">
        <Radio.Group
          value={params.dealType}
          options={DEAL_TYPE_OPTIONS}
          onChange={(v) => onChange({ dealType: v as SimulatorParams["dealType"] })}
        />
      </Row>
      <Row label="会员等级" field="memberLevel">
        <Select
          value={params.memberLevel}
          options={MEMBER_LEVEL_OPTIONS}
          onChange={(v) => onChange({ memberLevel: v as MemberLevel })}
        />
      </Row>
      <Row label="空间类型" field="spaceType">
        <Select
          value={params.spaceType}
          options={SPACE_TYPE_OPTIONS}
          onChange={(v) => onChange({ spaceType: v as SpaceType })}
        />
      </Row>
      <Row label="租期（月）" field="leaseMonths">
        <InputNumber min={1} max={36} theme="normal" value={params.leaseMonths} onChange={(v) => onChange({ leaseMonths: Number(v ?? 1) })} />
      </Row>
      <Row label="线索来源" field="leadSource">
        <Select
          value={params.leadSource}
          options={LEAD_SOURCE_OPTIONS}
          onChange={(v) => onChange({ leadSource: v as LeadSource })}
        />
      </Row>
      <Row label="折扣率" hint="%" field="discountPct">
        <InputNumber min={0} max={100} value={params.discountPct} onChange={(v) => onChange({ discountPct: Number(v ?? 0) })} />
      </Row>
      <Row label="本笔回款" hint="分" field="paymentFen">
        <InputNumber min={0} value={params.paymentFen} onChange={(v) => onChange({ paymentFen: Number(v ?? 0) })} />
      </Row>
      <Row label="其中不计提金额" hint="分" field="exemptFen">
        <InputNumber min={0} value={params.exemptFen} onChange={(v) => onChange({ exemptFen: Number(v ?? 0) })} />
      </Row>
      <Row label="当月此前累计回款" hint="分" field="priorMonthPaymentFen">
        <InputNumber min={0} value={params.priorMonthPaymentFen} onChange={(v) => onChange({ priorMonthPaymentFen: Number(v ?? 0) })} />
      </Row>
      <Row label="合同已计提合计" hint="分" field="contractAccruedFen">
        <InputNumber min={0} value={params.contractAccruedFen} onChange={(v) => onChange({ contractAccruedFen: Number(v ?? 0) })} />
      </Row>
      <Row label="协助人数" hint="0–2" field="helperCount">
        <Radio.Group
          value={String(params.helperCount)}
          options={[
            { label: "0", value: "0" },
            { label: "1", value: "1" },
            { label: "2", value: "2" },
          ]}
          onChange={(v) => onChange({ helperCount: Number(v) })}
        />
      </Row>
      {canPreviewDraft ? (
        <Row label="试算草稿版本" field="draftVersionId">
          <div data-testid="draft-version-picker">
            <Select
              placeholder="使用正式发布版本"
              clearable
              value={params.draftVersionId ?? undefined}
              options={[{ label: "使用正式发布版本", value: "" }, ...draftOptions]}
              onChange={(v) => onChange({ draftVersionId: v ? String(v) : null })}
            />
            <div className="form-hint">仅规则编辑者可见；业务员视图不渲染此控件。</div>
          </div>
        </Row>
      ) : null}
      <div className="form-actions">
        <Button theme="default" data-testid="param-form-submit" type="button">
          参数已自动试算
        </Button>
      </div>
    </form>
  );
}
