import { useCallback, useEffect, useState } from 'preact/hooks';
import type { InboxItem } from '../../shared/schema';
import { addTrials, evaluate, evaluateDay, score, type Trial } from '../analysis/backtest';
import { fetchInbox, mergeInbox, newCode } from '../analysis/inbox';
import { SESSION_LABELS } from '../analysis/predict';
import { backtestPrompt } from '../analysis/prompt';
import { CopyButton } from '../components/CopyButton';
import { Prediction } from '../components/Prediction';
import { Segmented } from '../components/Segmented';
import { usePersisted } from '../hooks/usePersisted';

const price = (n: number) => Math.round(n).toLocaleString('en-US');

export function BacktestView() {
  const [code] = usePersisted<string>('code', newCode());
  const [results, setResults] = usePersisted<Record<string, InboxItem>>('results', {});
  const [date, setDate] = usePersisted<string>('backtest-date', '');
  const [trials, setTrials] = usePersisted<Trial[]>('backtest-days', []);
  const [status, setStatus] = useState('');
  /** Số phiên coi như đã qua: 0–3 là đoán phiên tương ứng, 4 là xem cả ngày. */
  const [step, setStep] = usePersisted<string>('backtest-step', '0');

  const saved = results['backtest:BTC'];
  const backtest = saved?.kind === 'backtest' && saved.data.from ? saved.data : undefined;

  const refresh = useCallback(async () => {
    try {
      const items = await fetchInbox(code);
      setResults((all) => mergeInbox(all, items));
      setStatus('');
    } catch {
      setStatus('Không lấy được kết quả mới, đang hiện bản lưu trên máy.');
    }
  }, [code, setResults]);

  useEffect(() => {
    refresh();
    const onShow = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [refresh]);

  useEffect(() => {
    if (backtest) setTrials((all) => addTrials(all, backtest));
  }, [saved?.receivedAt, setTrials]);

  const total = score(trials);
  const whole = backtest && evaluateDay(backtest);
  return (
    <section>
      <p class="sub">Tính năng tạm. Bảng tỷ lệ tính từ 2017 tới nay nên đã gồm cả ngày bạn thử: kết quả đẹp hơn thực tế một chút.</p>
      <label class="input">
        <span>Ngày đã có data (đoán cho ngày kế tiếp)</span>
        <input class="field" type="date" min="2017-11-01" value={date} onInput={(e) => setDate(e.currentTarget.value)} />
      </label>
      <div class="group">
        <b>Phiên muốn đoán</b>
        <Segmented
          label="Phiên muốn đoán"
          value={step}
          options={[...Object.values(SESSION_LABELS), 'Cả ngày'].map((label, i) => ({ value: String(i), label }))}
          onChange={setStep}
        />
      </div>
      <div class="group">
        {date ? <CopyButton primary label="Copy lời nhắc cho Claude" text={() => backtestPrompt(date, Number(step))} /> : <p class="why">Chọn ngày trước.</p>}
      </div>
      <div class="sync">
        <p class="sub" aria-live="polite">{status || (backtest ? `Đang xem ngày ${backtest.day}, đã qua ${backtest.done} phiên` : 'Chưa có kết quả.')}</p>
        <button type="button" class="icon-btn" aria-label="Làm mới" onClick={refresh}>↻</button>
      </div>

      {whole && (
        <div class="case lesson">
          <p class="num">Cả ngày · đoán lúc mở ngày · 4 phiên trước {whole.prediction.label}</p>
          <p class="verdict">Êm {whole.prediction.calm}% · Động {100 - whole.prediction.calm}%</p>
          <p class="why">Biên độ ngày hay gặp khoảng {whole.prediction.rangePct.toFixed(1).replace('.', ',')}%.</p>
          <p class="sub">{whole.prediction.n} ngày, sai số ±{whole.prediction.margin} điểm.</p>
          {whole.actual && (
            <p class="why">
              Thật: {whole.actual.calm ? 'êm' : 'động'} · cao {price(whole.actual.high)} · thấp {price(whole.actual.low)} · đóng {price(whole.actual.close)}
              {' · '}<b>{whole.prediction.calm >= 50 === whole.actual.calm ? 'đúng' : 'sai'}</b>
            </p>
          )}
        </div>
      )}

      {backtest && evaluate(backtest).map(({ context: c, actual: a, result }) => (
        <details key={c.session} class="entry lesson" open={!a}>
          <summary>
            <b>{SESSION_LABELS[c.session]}</b> êm {result.calm?.calm}% → {a ? (a.calm ? 'êm' : 'động') : 'đang đoán'}
            <span class="num">{a && result.calm && (result.calm.calm >= 50 === a.calm ? 'đúng' : 'sai')}</span>
          </summary>
          <p>{a ? `Mở ${price(c.open)} · cao ${price(a.high)} · thấp ${price(a.low)} · đóng ${price(a.close)}` : `Giá lúc mở ${price(c.open)}`}</p>
          {a && result.shape === 'balance' && <p>Với VP hôm trước: <b>{a.balance}</b></p>}
          {a?.leg && result.shape !== 'balance' && (
            <p>{a.leg.extreme ? 'Có' : 'Không'} tạo {c.leg!.up ? 'đỉnh' : 'đáy'} mới · {a.leg.poc ? 'có' : 'không'} về POC của nhịp</p>
          )}
          <Prediction result={result} weekend={c.weekend} up={c.movePct >= 0} />
          {c.crash && <p class="sub">Phiên liền trước là cú sập mạnh.</p>}
        </details>
      ))}

      {total.n > 0 && (
        <>
          <h2>Đã thử {total.n} phiên</h2>
          <p class="why">Đúng {total.hits}/{total.n}. Êm thật {total.actual}%, bảng nói trung bình {total.predicted}%.</p>
          {total.n < 30 && <p class="sub">Dưới 30 phiên thì chưa kết luận được gì.</p>}
          <button type="button" class="btn" onClick={() => { setTrials([]); setResults(({ 'backtest:BTC': _, ...rest }) => rest); }}>
            Xoá kết quả đã thử
          </button>
        </>
      )}
    </section>
  );
}
