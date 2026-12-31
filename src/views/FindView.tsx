import { CaseCard } from '../components/CaseCard';
import { Segmented, type Option } from '../components/Segmented';
import { findCase, type Delta, type Price, type Volume } from '../data/cases';
import { usePersisted } from '../hooks/usePersisted';

const DELTAS: Option<Delta>[] = [
  { value: 'positive', label: 'Dương' },
  { value: 'zero', label: 'Gần 0' },
  { value: 'negative', label: 'Âm' },
];
const PRICES: Option<Price>[] = [
  { value: 'up', label: 'Tăng' },
  { value: 'flat', label: 'Đứng yên' },
  { value: 'down', label: 'Giảm' },
];
const VOLUMES: Option<Volume>[] = [
  { value: 'strong', label: 'Mạnh' },
  { value: 'medium', label: 'Trung bình' },
  { value: 'weak', label: 'Yếu' },
];

export function FindView() {
  const [delta, setDelta] = usePersisted<Delta>('delta', 'positive');
  const [price, setPrice] = usePersisted<Price>('price', 'up');
  const [volume, setVolume] = usePersisted<Volume>('volume', 'strong');

  return (
    <section>
      <div class="group">
        <b>Delta</b>
        <Segmented label="Delta" options={DELTAS} value={delta} onChange={setDelta} />
      </div>
      <div class="group">
        <b>Giá</b>
        <Segmented label="Giá" options={PRICES} value={price} onChange={setPrice} />
      </div>
      <div class="group">
        <b>Volume</b>
        <Segmented label="Volume" options={VOLUMES} value={volume} onChange={setVolume} />
      </div>
      <div class="result" aria-live="polite">
        <CaseCard item={findCase(delta, price, volume)} />
      </div>
      <h2>Ngưỡng gợi ý</h2>
      <p class="why">
        Delta mạnh: từ 20% volume của nến.
        <br />
        Volume mạnh: từ 1,5 lần trung bình 20 nến.
        <br />
        Volume trung bình: từ 0,8 đến dưới 1,5 lần.
        <br />
        Volume yếu: dưới 0,8 lần.
        <br />
        Giá đi mạnh: thân nến từ 1,5 lần trung bình.
      </p>
    </section>
  );
}
