import { LevelTags } from '../components/LevelTags';
import { distancePct, edgeFor, formatPct, formatPrice, isNear, type Zone } from '../analysis/setup';

interface Props {
  zones: Zone[];
  price?: number;
  valueArea?: { low: number; high: number };
  onOpen: (zone: Zone) => void;
}

export const zoneTitle = (z: Zone) => (z.high === z.low ? formatPrice(z.high) : `${formatPrice(z.low)} – ${formatPrice(z.high)}`);
export const zoneLabel = (z: Zone) => [...new Set(z.rows.map((r) => r.label))].join(' · ');

export function SetupOverview({ zones, price, valueArea, onOpen }: Props) {
  const gap = (z: Zone) => distancePct(edgeFor(z, price!), price!);
  const above = price === undefined ? undefined : [...zones].reverse().find((z) => z.low > price);
  const below = price === undefined ? undefined : zones.find((z) => z.high < price);
  // Vị trí chèn vạch giá: trước vùng đầu tiên nằm trọn hoặc một phần dưới giá.
  const at = price === undefined ? -1 : zones.filter((z) => z.low > price).length;

  const position =
    price === undefined || !valueArea
      ? undefined
      : price > valueArea.high
        ? 'Trên vùng giá trị'
        : price < valueArea.low
          ? 'Dưới vùng giá trị'
          : 'Trong vùng giá trị';

  const nowLine = price !== undefined && (
    <li class="now" key="now">
      <span>Giá {formatPrice(price)}</span>
    </li>
  );

  const items = zones.map((z) => {
    const side = price === undefined ? '' : z.low > price ? 'above' : z.high < price ? 'below' : '';
    const inValue = valueArea && z.high <= valueArea.high && z.low >= valueArea.low;
    const near = price !== undefined && isNear(edgeFor(z, price), price);
    return (
      <li key={z.high}>
        <button type="button" class={`zone ${side} ${inValue ? 'in-value' : ''} ${near ? 'near' : ''}`} onClick={() => onOpen(z)}>
          <span class="zone-main">
            <b>{zoneTitle(z)}</b>
            <LevelTags labels={z.rows.map((r) => r.label)} />
          </span>
          {price !== undefined && <span class="zone-gap">{near ? 'Đang tới' : formatPct(gap(z))}</span>}
          <span class="chevron" aria-hidden="true">›</span>
        </button>
      </li>
    );
  });
  if (nowLine) items.splice(at, 0, nowLine);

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
      <ol class="ladder">{items}</ol>
    </>
  );
}
