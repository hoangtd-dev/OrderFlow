import type { predict } from '../analysis/predict';

const INSIDE = ['Nằm trong range', 'Quét giả rồi quay lại', 'Phá ra, giữ một lúc rồi quay lại', 'Phá thật'];
const OUTSIDE = ['Ở ngoài, không về mép', 'Về mép rồi bật ra', 'Quay vào vùng'];
const POSITION = ['ngoài mép gần', 'giữa mép gần và POC', 'đã qua POC'];
const pct = (n: number) => `${n.toFixed(1).replace('.', ',')}%`;

function Rates({ rows }: { rows: [string, number][] }) {
  return (
    <ul class="rates">
      {rows.map(([label, value]) => (
        <li key={label}>
          <span>{label}</span>
          <b>{value}%</b>
          <i style={{ width: `${value}%` }} />
        </li>
      ))}
    </ul>
  );
}

export function Prediction({ result, weekend, up }: { result: ReturnType<typeof predict>; weekend: boolean; up: boolean }) {
  const balance = result.shape === 'balance';
  return (
    <>
      <h2>Dự đoán</h2>
      {!result.calm && <p class="why">Nhập "Độ rộng 4 phiên" để có dự đoán.</p>}
      {result.calm && (
        <div class="case">
          <p class="num">4 phiên trước {result.calm.label}</p>
          <p class="verdict">Êm {result.calm.calm}% · Động {100 - result.calm.calm}%</p>
          <p class="why">Biên độ hay gặp khoảng {pct(result.calm.rangePct)} (bình thường {pct(result.normPct)}).</p>
          <p class="sub">{result.calm.n} lần, sai số ±{result.calm.margin} điểm.{weekend && ' Bảng gộp cả ngày thường và cuối tuần.'}</p>
        </div>
      )}
      {result.previous && (
        <p class="why note">
          Hôm trước {result.previous.label}: {pct(result.previous.rangePct)} ({result.previous.ratio.toFixed(1)}× ngày thường).
          {result.previous.cell
            ? ` Cùng độ rộng và hôm trước như vậy: êm ${result.previous.cell.calm}% ±${result.previous.cell.margin} (${result.previous.cell.n} lần).`
            : ' Quá ít lần tương tự để tính.'}
        </p>
      )}

      {result.shape && (
        <>
          <h2>{balance ? 'Balance' : `${result.shape === 'imbalance mạnh' ? 'Imbalance mạnh' : 'Imbalance'} ${up ? 'tăng' : 'giảm'}`}</h2>
          {result.inside && (
            <>
              <p class="sub">Mở trong vùng giá trị hôm trước · {result.inside.n} lần</p>
              <Rates rows={INSIDE.map((label, i) => [label, result.inside!.rates[i]])} />
              <p class="sub">Delta và volume lúc phá mép không giúp biết thật hay giả.</p>
            </>
          )}
          {result.outside && (
            <>
              <p class="sub">Mở {result.outside.side} · {result.outside.n} lần</p>
              <Rates rows={OUTSIDE.map((label, i) => [label, result.outside!.rates[i]])} />
            </>
          )}
          {result.leg && (
            <>
              <p class="sub">Mở {POSITION[result.leg.at]} ({result.leg.up ? 'VAH' : 'VAL'} là mép gần) · {result.leg.n} lần</p>
              <Rates rows={[[`Tạo ${result.leg.up ? 'đỉnh' : 'đáy'} mới trong phiên`, result.leg.extreme], ...(result.leg.at < 2 ? [['Về POC của nhịp', result.leg.poc] as [string, number]] : [])]} />
            </>
          )}
          {!result.inside && !result.outside && !result.leg && <p class="why">Nhập giá mở phiên và VAH, POC, VAL để đọc phản ứng với VP.</p>}
        </>
      )}
    </>
  );
}
