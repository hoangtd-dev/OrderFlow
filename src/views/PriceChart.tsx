import { layoutChart } from '../analysis/chart';
import { distancePct, edgeFor, formatPct, formatPrice, isNear, type Zone } from '../analysis/setup';
import { LevelTags } from '../components/LevelTags';
import { zoneLabel, zoneTitle } from './SetupOverview';

export interface Band {
  low: number;
  high: number;
  kind: 'value' | 'ob';
}

interface Props {
  zones: Zone[];
  price?: number;
  bands: Band[];
  onOpen: (zone: Zone) => void;
}

export function PriceChart({ zones, price, bands, onOpen }: Props) {
  if (!zones.length) return null;
  const { height, zoneY, yOf } = layoutChart(zones, price);

  return (
    <div class="chart" style={{ height: `${height}px` }}>
      {bands.map((b) => (
        <div key={`${b.kind}${b.low}${b.high}`} class={`band ${b.kind}`} style={{ top: `${yOf(b.high)}px`, height: `${Math.max(2, yOf(b.low) - yOf(b.high))}px` }} aria-hidden="true" />
      ))}
      {zones.map((z, i) => {
        const side = price === undefined ? '' : z.low > price ? 'above' : z.high < price ? 'below' : '';
        const near = price !== undefined && isNear(edgeFor(z, price), price);
        return (
          <button
            type="button"
            key={z.high}
            class={`line ${side} ${near ? 'near' : ''}`}
            style={{ top: `${zoneY[i]}px` }}
            aria-label={`${zoneLabel(z)} ${zoneTitle(z)}`}
            onClick={() => onOpen(z)}
          >
            <span class="line-label">
              <LevelTags labels={z.rows.map((r) => r.label)} />
              <span class="line-price">
                <b>{zoneTitle(z)}</b>
                {price !== undefined && <small>{near ? 'Đang tới' : formatPct(distancePct(edgeFor(z, price), price))}</small>}
              </span>
            </span>
          </button>
        );
      })}
      {price !== undefined && (
        <div class="price-line" style={{ top: `${yOf(price)}px` }}>
          <span>{formatPrice(price)}</span>
        </div>
      )}
    </div>
  );
}
