import { useState } from 'preact/hooks';
import { ASSET_IDS } from '../../shared/assets';
import type { AssetId, Trade } from '../../shared/schema';
import { ASSETS } from '../analysis/assets';
import { newCode } from '../analysis/inbox';
import { stopWarning } from '../analysis/journal';
import { today, toPrice } from '../analysis/setup';
import { Segmented } from '../components/Segmented';

const PRICES = [
  ['entry', 'Giá vào *'],
  ['stop', 'Cắt lỗ'],
  ['target', 'Chốt lời'],
  ['exit', 'Giá thoát'],
  ['size', 'Khối lượng'],
  ['fee', 'Phí'],
] as const;

type Draft = Record<(typeof PRICES)[number][0] | 'caseId' | 'reason' | 'note', string>;

export function TradeForm({ trade, onSave, onCancel }: { trade?: Trade; onSave: (t: Trade) => void; onCancel: () => void }) {
  const [asset, setAsset] = useState<AssetId>(trade?.asset ?? 'BTC');
  const [side, setSide] = useState<Trade['side']>(trade?.side ?? 'long');
  const [day, setDay] = useState(trade?.day ?? today());
  const [draft, setDraft] = useState<Draft>(() => {
    const s = (v?: number) => (v === undefined ? '' : String(v));
    return {
      entry: s(trade?.entry), stop: s(trade?.stop), target: s(trade?.target), exit: s(trade?.exit),
      size: s(trade?.size), fee: s(trade?.fee), caseId: s(trade?.caseId), reason: trade?.reason ?? '', note: trade?.note ?? '',
    };
  });
  const set = (key: keyof Draft, value: string) => setDraft({ ...draft, [key]: value });

  const [entry, stop] = [toPrice(draft.entry), toPrice(draft.stop)];
  const caseId = Number(draft.caseId);
  const caseOk = !draft.caseId || (Number.isInteger(caseId) && caseId >= 1 && caseId <= 40);
  const warning = entry !== null && stop !== null ? stopWarning({ side, entry, stop }) : null;
  const valid = entry !== null && caseOk && !!day;

  const save = () => {
    if (!valid) return;
    const optional = (text: string) => toPrice(text) ?? undefined;
    onSave({
      id: trade?.id ?? newCode(), time: trade?.time, day, asset, side, entry, stop: stop ?? undefined,
      target: optional(draft.target), exit: optional(draft.exit), size: optional(draft.size), fee: optional(draft.fee),
      caseId: draft.caseId ? caseId : undefined, reason: draft.reason.trim(), note: draft.note.trim(),
    });
  };

  return (
    <div class="group">
      <Segmented label="Tài sản" options={ASSET_IDS.map((id) => ({ value: id, label: ASSETS[id].label }))} value={asset} onChange={setAsset} />
      <div class="group">
        <Segmented label="Hướng" options={[{ value: 'long', label: 'Mua (Long)' }, { value: 'short', label: 'Bán (Short)' }]} value={side} onChange={setSide} />
      </div>
      <div class="group">
        <input class="field" type="date" aria-label="Ngày" value={day} onInput={(e) => setDay(e.currentTarget.value)} />
        <div class="grid2">
          {PRICES.map(([key, label]) => (
            <input key={key} class="field" inputMode="decimal" aria-label={label} placeholder={label} value={draft[key]} onInput={(e) => set(key, e.currentTarget.value)} />
          ))}
        </div>
        <input class="field" inputMode="numeric" aria-label="Số case" placeholder="Số case (1–40)" value={draft.caseId} onInput={(e) => set('caseId', e.currentTarget.value)} />
        <textarea class="field" rows={2} maxLength={300} placeholder="Lý do vào lệnh" value={draft.reason} onInput={(e) => set('reason', e.currentTarget.value)} />
        <textarea class="field" rows={2} maxLength={300} placeholder="Nhìn lại sau lệnh" value={draft.note} onInput={(e) => set('note', e.currentTarget.value)} />
      </div>
      {warning && <p class="warn">{warning}</p>}
      {!caseOk && <p class="warn">Số case từ 1 đến 40.</p>}
      <button type="button" class="btn primary" disabled={!valid} onClick={save}>Lưu lệnh</button>
      <button type="button" class="btn" onClick={onCancel}>Huỷ</button>
    </div>
  );
}
