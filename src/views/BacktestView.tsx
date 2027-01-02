import { useCallback, useEffect, useState } from 'preact/hooks';
import type { InboxItem } from '../../shared/schema';
import { addTrials, evaluate, score, type Trial } from '../analysis/backtest';
import { fetchInbox, mergeInbox, newCode } from '../analysis/inbox';
import { SESSION_LABELS } from '../analysis/predict';
import { backtestPrompt } from '../analysis/prompt';
import { CopyButton } from '../components/CopyButton';
import { Prediction } from '../components/Prediction';
import { usePersisted } from '../hooks/usePersisted';

const price = (n: number) => Math.round(n).toLocaleString('en-US');

export function BacktestView() {
  const [code] = usePersisted<string>('code', newCode());
  const [results, setResults] = usePersisted<Record<string, InboxItem>>('results', {});
  const [date, setDate] = usePersisted<string>('backtest-date', '');
  const [trials, setTrials] = usePersisted<Trial[]>('backtest-days', []);
  const [status, setStatus] = useState('');

  const saved = results['backtest:BTC'];
  const backtest = saved?.kind === 'backtest' ? saved.data : undefined;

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

  return (
    <section>
      <p class="sub">Tính năng tạm. Bảng tỷ lệ tính từ 2017 tới nay nên đã gồm cả ngày bạn thử: kết quả đẹp hơn thực tế một chút.</p>
      <label class="input">
        <span>Ngày cần phân tích (ngày giao dịch, bắt đầu từ phiên Á)</span>
        <input class="field" type="date" min="2017-11-01" value={date} onInput={(e) => setDate(e.currentTarget.value)} />
      </label>
      <div class="group">
        {date ? <CopyButton primary label="Copy lời nhắc cho Claude" text={() => backtestPrompt(date)} /> : <p class="why">Chọn ngày trước.</p>}
      </div>
      <div class="sync">
        <p class="sub" aria-live="polite">{status || (backtest ? `Đang xem ngày ${backtest.day}` : 'Chưa có kết quả.')}</p>
        <button type="button" class="icon-btn" aria-label="Làm mới" onClick={refresh}>↻</button>
      </div>

      {backtest && evaluate(backtest).map(({ context: c, actual: a, result }) => (
        <details key={c.session} class="entry lesson">
          <summary>
            <b>{SESSION_LABELS[c.session]}</b> êm {result.calm?.calm}% → {a.calm ? 'êm' : 'động'}
            <span class="num">{result.calm && (result.calm.calm >= 50 === a.calm ? 'đúng' : 'sai')}</span>
          </summary>
          <p>Mở {price(c.open)} · cao {price(a.high)} · thấp {price(a.low)} · đóng {price(a.close)}</p>
          {result.shape === 'balance' && <p>Với VP hôm trước: <b>{a.balance}</b></p>}
          {result.shape !== 'balance' && a.leg && (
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
