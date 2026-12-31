import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Analysis, History, Lesson, LessonStatus, Trade } from '../../shared/schema';
import { ASSETS } from '../analysis/assets';
import { classify } from '../analysis/classify';
import { newCode } from '../analysis/inbox';
import { emptyHistory, fetchHistory, mergeTrades, priceMove, pushTrade, rMultiple, setLessonStatus, type Trades } from '../analysis/journal';
import { reviewPrompt, tradesPrompt } from '../analysis/prompt';
import { formatPrice, today } from '../analysis/setup';
import { CopyButton } from '../components/CopyButton';
import { Segmented, type Option } from '../components/Segmented';
import { usePersisted } from '../hooks/usePersisted';
import { TradeForm } from './TradeForm';

type Part = 'trades' | 'history' | 'review';
const PARTS: Option<Part>[] = [
  { value: 'trades', label: 'Lệnh' },
  { value: 'history', label: 'Lịch sử' },
  { value: 'review', label: 'Tổng kết' },
];

const daysAgo = (n: number) => today(new Date(Date.now() - n * 86_400_000));
const formatR = (r: number) => `${r > 0 ? '+' : ''}${r.toFixed(2)}R`;
const tone = (move: number | null) => (!move ? 'wait' : move > 0 ? 'up' : 'down');
const outcome = (t: Trade) => {
  const [move, r] = [priceMove(t), rMultiple(t)];
  if (move === null) return 'Đang mở';
  return r !== null ? formatR(r) : `${move > 0 ? '+' : ''}${formatPrice(move)} giá`;
};

function AnalysisEntry({ item }: { item: Analysis }) {
  const time = new Date(item.receivedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  return (
    <details class="entry">
      <summary>
        <b>{ASSETS[item.data.asset].label}</b> {item.kind === 'setup' ? 'Bảng setup' : `Đọc nến tại ${formatPrice(item.data.level)}`}
        <span class="num">{time}</span>
      </summary>
      {item.kind === 'setup' ? (
        <ul>
          {item.data.levels.map((l) => (
            <li key={`${l.label}${l.price}`}>
              <b>{formatPrice(l.price)}</b> {l.label}: giữ thì {l.hold}; thủng thì {l.fail}
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p>{item.data.view}</p>
          <p class="sub">Chờ: {item.data.waitFor}</p>
          <p class="sub">Case: {item.data.candles.map((c) => classify(c).item.id).join(' → ')}</p>
        </>
      )}
    </details>
  );
}

export function JournalView() {
  const [part, setPart] = usePersisted<Part>('journal', 'trades');
  const [code] = usePersisted<string>('code', newCode());
  const [trades, setTrades] = usePersisted<Trades>('trades', {});
  const [history, setHistory] = usePersisted<History>('history', emptyHistory);
  const [, setLessons] = usePersisted<Lesson[]>('lessons', history.lessons);
  const [editing, setEditing] = useState<string | null>(null); // id lệnh, hoặc 'new'
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(today());

  /** Đẩy các lệnh chưa gửi, rồi lấy lịch sử 30 ngày. */
  const sync = useCallback(
    async (current: Trades) => {
      setStatus('Đang đồng bộ...');
      try {
        for (const t of Object.values(current).filter((t) => t.dirty || t.deleted)) {
          await pushTrade(code, t);
          setTrades((saved) => {
            // Người dùng sửa tiếp trong lúc đang gửi thì giữ bản mới, gửi ở lần sau.
            if (JSON.stringify(saved[t.id]) !== JSON.stringify(t)) return saved;
            const next = { ...saved };
            if (t.deleted) delete next[t.id];
            else next[t.id] = { ...t, dirty: false };
            return next;
          });
        }
        const data = await fetchHistory(code, daysAgo(30), today());
        setHistory(data);
        setLessons(data.lessons);
        setTrades((saved) => mergeTrades(saved, data.trades));
        setStatus('Đã đồng bộ');
      } catch (error) {
        const reason = error instanceof Error && error.message.includes('Neon') ? error.message : 'Không kết nối được server.';
        setStatus(`${reason} Dữ liệu vẫn lưu trên máy.`);
      }
    },
    [code, setHistory, setLessons, setTrades],
  );

  const latest = useRef(trades);
  latest.current = trades;
  useEffect(() => {
    sync(latest.current);
    // Quay lại từ app Claude thì tự lấy lệnh vừa được ghi.
    const onShow = () => document.visibilityState === 'visible' && sync(latest.current);
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [sync]);

  const change = (next: Trades) => {
    setTrades(next);
    setEditing(null);
    sync(next);
  };
  const save = (t: Trade) => change({ ...trades, [t.id]: { ...t, dirty: true } });
  const remove = (id: string) => {
    if (confirm('Xoá lệnh này?')) change({ ...trades, [id]: { ...trades[id], deleted: true } });
  };

  const judge = async (id: number, next: LessonStatus) => {
    try {
      await setLessonStatus(code, id, next);
      const lessons = history.lessons.filter((l) => l.id !== id || next !== 'rejected').map((l) => (l.id === id ? { ...l, status: next } : l));
      setHistory({ ...history, lessons });
      setLessons(lessons);
    } catch {
      setStatus('Chưa lưu được, thử lại khi có mạng.');
    }
  };

  if (editing)
    return (
      <section>
        <h2>{editing === 'new' ? 'Lệnh mới' : 'Sửa lệnh'}</h2>
        <TradeForm trade={trades[editing]} onSave={save} onCancel={() => setEditing(null)} />
      </section>
    );

  const list = Object.values(trades).filter((t) => !t.deleted).sort((a, b) => `${b.day} ${b.time ?? ''}`.localeCompare(`${a.day} ${a.time ?? ''}`));
  const days = [...new Set(history.analyses.map((a) => a.day))].sort().reverse();
  const inRange = list.filter((t) => t.day >= from && t.day <= to);
  const moves = inRange.map(priceMove).filter((m): m is number => m !== null);
  const results = inRange.map(rMultiple).filter((r): r is number => r !== null);
  const total = results.reduce((sum, r) => sum + r, 0);

  return (
    <section>
      <div class="group">
        <Segmented label="Mục" options={PARTS} value={part} onChange={setPart} />
      </div>
      <div class="sync">
        <span class="sub" aria-live="polite">{status}</span>
        <button type="button" class="link" onClick={() => sync(trades)}>↻ Đồng bộ</button>
      </div>

      {part === 'trades' && (
        <>
          <CopyButton primary label="Copy lời nhắc ghi lệnh" text={() => tradesPrompt(today())} />
          <p class="sub">Dán vào Claude, đính kèm ảnh hoặc chữ của các fill. Quay lại đây là thấy lệnh.</p>
          <button type="button" class="btn" onClick={() => setEditing('new')}>+ Nhập tay</button>
          <div class="list">
            {list.map((t) => {
              return (
                <article key={t.id} class={`case ${tone(priceMove(t))}`}>
                  <div class="num">
                    {t.day} {t.time} · {ASSETS[t.asset].label}
                    {t.caseId ? ` · Case ${t.caseId}` : ''}
                    {t.dirty ? ' · chưa gửi' : ''}
                  </div>
                  <div class="verdict">
                    {t.side === 'long' ? 'Mua' : 'Bán'} {formatPrice(t.entry)} · {outcome(t)}
                  </div>
                  <div class="why">
                    {t.stop === undefined ? 'Chưa có cắt lỗ (bấm Sửa để tính R)' : `Cắt lỗ ${formatPrice(t.stop)}`}
                    {t.exit !== undefined && ` · Thoát ${formatPrice(t.exit)}`}
                  </div>
                  {t.reason && <div class="why">{t.reason}</div>}
                  <button type="button" class="link" onClick={() => setEditing(t.id)}>Sửa</button>
                  <button type="button" class="link" onClick={() => remove(t.id)}>Xoá</button>
                </article>
              );
            })}
          </div>
        </>
      )}

      {part === 'history' && (
        <>
          <p class="sub">Phân tích 30 ngày gần nhất.</p>
          {days.length === 0 && <p class="why">Chưa có phân tích nào được lưu.</p>}
          {days.map((day) => (
            <div key={day}>
              <h2>{day}</h2>
              {history.analyses.filter((a) => a.day === day).map((a) => <AnalysisEntry key={a.receivedAt} item={a} />)}
            </div>
          ))}
        </>
      )}

      {part === 'review' && (
        <>
          <div class="cols group">
            <input class="field" type="date" aria-label="Từ ngày" value={from} onInput={(e) => setFrom(e.currentTarget.value)} />
            <input class="field" type="date" aria-label="Đến ngày" value={to} onInput={(e) => setTo(e.currentTarget.value)} />
          </div>
          <p class="why">
            {inRange.length} lệnh, {moves.length} đã đóng: {moves.filter((m) => m > 0).length} lãi, {moves.filter((m) => m < 0).length} lỗ. Tổng{' '}
            <b>{formatR(total)}</b> trên {results.length} lệnh có cắt lỗ (chưa trừ phí).
          </p>
          <CopyButton primary label="Copy lời nhắc tổng kết" text={() => reviewPrompt(from, to)} />
          <p class="sub">Không tốn lượt TradingView. Dán vào Claude rồi quay lại bấm Đồng bộ.</p>

          <h2>Bài học</h2>
          {history.lessons.length === 0 && <p class="why">Chưa có.</p>}
          {history.lessons.map((l) => (
            <div key={l.id} class={`case ${l.status === 'approved' ? 'up' : 'wait'} lesson`}>
              <div class="why">{l.text}</div>
              <div class="num">{l.status === 'approved' ? 'Đang dùng trong lời nhắc' : 'Chờ bạn duyệt'}</div>
              {l.status !== 'approved' && <button type="button" class="link" onClick={() => judge(l.id, 'approved')}>Duyệt</button>}
              <button type="button" class="link" onClick={() => judge(l.id, 'rejected')}>Bỏ</button>
            </div>
          ))}
          {history.reviews.map((r) => (
            <p key={`${r.from}${r.to}`} class="why group">
              <b>{r.from} → {r.to}:</b> {r.summary}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
