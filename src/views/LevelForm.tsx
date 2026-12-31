import type { OrderBlock, Setup } from '../analysis/setup';

function PriceInput({ label, value, onInput }: { label: string; value: string; onInput: (v: string) => void }) {
  return (
    <input class="field" inputMode="decimal" aria-label={label} placeholder={label} value={value} onInput={(e) => onInput(e.currentTarget.value)} />
  );
}

export function LevelForm({ setup, onChange }: { setup: Setup; onChange: (s: Setup) => void }) {
  const set = (patch: Partial<Setup>) => onChange({ ...setup, ...patch });

  const list = (key: 'supports' | 'resistances', title: string) => (
    <div class="group">
      <b>{title}</b>
      {setup[key].map((value, i) => (
        <div class="row" key={i}>
          <PriceInput label={`${title} ${i + 1}`} value={value} onInput={(v) => set({ [key]: setup[key].map((x, j) => (j === i ? v : x)) })} />
          <button type="button" class="icon-btn" aria-label={`Xoá ${title} ${i + 1}`} onClick={() => set({ [key]: setup[key].filter((_, j) => j !== i) })}>
            ×
          </button>
        </div>
      ))}
      <button type="button" class="btn" onClick={() => set({ [key]: [...setup[key], ''] })}>
        + Thêm {title.toLowerCase()}
      </button>
    </div>
  );

  const block = (i: number, patch: Partial<OrderBlock>) => set({ blocks: setup.blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)) });

  return (
    <>
      <div class="group">
        <b>Volume Profile hôm trước</b>
        <div class="cols">
          <PriceInput label="VAH" value={setup.vah} onInput={(vah) => set({ vah })} />
          <PriceInput label="POC" value={setup.poc} onInput={(poc) => set({ poc })} />
          <PriceInput label="VAL" value={setup.val} onInput={(val) => set({ val })} />
        </div>
      </div>
      {list('resistances', 'Kháng cự')}
      {list('supports', 'Hỗ trợ')}
      <div class="group">
        <b>Order block (nếu có)</b>
        {setup.blocks.map((b, i) => (
          <div class="block" key={i}>
            <div class="cols">
              <select class="field" aria-label="Loại" value={b.side} onChange={(e) => block(i, { side: e.currentTarget.value as OrderBlock['side'] })}>
                <option value="buy">Mua</option>
                <option value="sell">Bán</option>
              </select>
              <select class="field" aria-label="Khung" value={b.tf} onChange={(e) => block(i, { tf: e.currentTarget.value })}>
                {['5m', '15m', '1h', '4h', '1D'].map((tf) => (
                  <option key={tf}>{tf}</option>
                ))}
              </select>
              <button type="button" class="icon-btn" aria-label="Xoá order block" onClick={() => set({ blocks: setup.blocks.filter((_, j) => j !== i) })}>
                ×
              </button>
            </div>
            <div class="cols">
              <PriceInput label="Giá dưới" value={b.low} onInput={(low) => block(i, { low })} />
              <PriceInput label="Giá trên" value={b.high} onInput={(high) => block(i, { high })} />
            </div>
          </div>
        ))}
        <button type="button" class="btn" onClick={() => set({ blocks: [...setup.blocks, { side: 'buy', tf: '15m', low: '', high: '' }] })}>
          + Thêm order block
        </button>
      </div>
      <div class="group">
        <b>Ghi chú</b>
        <textarea class="field" rows={3} placeholder="Xu hướng 4h/1D, giờ ra tin..." value={setup.notes} onInput={(e) => set({ notes: e.currentTarget.value })} />
      </div>
      <p class="sub">Số lẻ dùng dấu chấm (2650.5).</p>
    </>
  );
}
