import { distancePct, edgeFor, formatPct, formatPrice, type Zone } from '../analysis/setup';
import { LevelTags } from '../components/LevelTags';
import { zoneTitle } from './SetupOverview';

interface Props {
  zone: Zone;
  price?: number;
  onBack: () => void;
}

export function ZoneDetail({ zone, price, onBack }: Props) {
  return (
    <section class="detail">
      <button type="button" class="back" onClick={onBack}>‹ Setup</button>
      <h2 class="detail-title">{zoneTitle(zone)}</h2>
      <LevelTags labels={zone.rows.map((r) => r.label)} />
      {price !== undefined && <p class="sub">Cách giá {formatPct(distancePct(edgeFor(zone, price), price))}</p>}
      {zone.rows.map((row) => (
        <article class="scenario" key={`${row.label}${row.price}`}>
          <h3>
            {row.label} <span>{formatPrice(row.price)}</span>
          </h3>
          {row.hold || row.fail ? (
            <dl>
              <div class="if hold">
                <dt>Nếu giữ</dt>
                <dd>{row.hold}</dd>
              </div>
              <div class="if fail">
                <dt>Nếu thủng / vượt</dt>
                <dd>{row.fail}</dd>
              </div>
            </dl>
          ) : (
            <p class="sub">Chưa có nhận định. Copy lại lời nhắc setup để Claude bổ sung.</p>
          )}
        </article>
      ))}
    </section>
  );
}
