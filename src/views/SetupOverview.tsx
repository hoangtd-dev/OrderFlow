import type { ComponentChildren } from 'preact';
import { distancePct, edgeFor, formatPct, formatPrice, type Zone } from '../analysis/setup';
import { PriceChart, type Band } from './PriceChart';

interface Props {
  zones: Zone[];
  price?: number;
  valueArea?: { low: number; high: number };
  bands: Band[];
  onOpen: (zone: Zone) => void;
  /** Nút hành động đặt ngay trên sơ đồ. */
  children?: ComponentChildren;
}

export const zoneTitle = (z: Zone) => (z.high === z.low ? formatPrice(z.high) : `${formatPrice(z.low)} – ${formatPrice(z.high)}`);
export const zoneLabel = (z: Zone) => [...new Set(z.rows.map((r) => r.label))].join(' · ');

export function SetupOverview({ zones, price, valueArea, bands, onOpen, children }: Props) {
  const gap = (z: Zone) => distancePct(edgeFor(z, price!), price!);
  const above = price === undefined ? undefined : [...zones].reverse().find((z) => z.low > price);
  const below = price === undefined ? undefined : zones.find((z) => z.high < price);
  const position =
    price === undefined || !valueArea
      ? undefined
      : price > valueArea.high
        ? 'Trên vùng giá trị'
        : price < valueArea.low
          ? 'Dưới vùng giá trị'
          : 'Trong vùng giá trị';

  return (
    <>
      {price !== undefined && (
        <div class="summary">
          <div class="summary-price">
            <b>{formatPrice(price)}</b>
            {position && <span class="pill">{position}</span>}
          </div>
          <div class="cols">
            {([['Trên gần nhất', above, 'above'], ['Dưới gần nhất', below, 'below']] as const).map(([title, z, cls]) => (
              <button type="button" key={cls} class={`tile ${cls}`} disabled={!z} onClick={() => z && onOpen(z)}>
                <small>{title}</small>
                <b>{z ? formatPrice(edgeFor(z, price)) : '—'}</b>
                <small>{z ? `${formatPct(gap(z))} · ${zoneLabel(z)}` : 'Không có mức'}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      {children}
      <PriceChart zones={zones} price={price} bands={bands} onOpen={onOpen} />
    </>
  );
}
