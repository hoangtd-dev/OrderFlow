import {
  actualCalm, defaultDaily, defaultNorm, movePctOf, previousFour, score, toLn, widthOf, type Trial,
} from '../analysis/backtest';
import { defaultValues, predict, SESSION_LABELS, type SessionId } from '../analysis/predict';
import { today } from '../analysis/setup';
import { Prediction } from '../components/Prediction';
import { Segmented } from '../components/Segmented';
import { usePersisted } from '../hooks/usePersisted';

interface Form {
  date: string;
  session: SessionId;
  weekend: boolean;
  text: Record<string, string>;
}

const emptyForm = (): Form => ({ date: '', session: 'asian', weekend: false, text: {} });

export function BacktestView() {
  const [form, setForm] = usePersisted<Form>('backtest-form', emptyForm());
  const [trials, setTrials] = usePersisted<Trial[]>('backtest-trials', []);

  const { session, weekend } = form;
  const get = (key: string, fallback = '') => form.text[key] ?? fallback;
  const before = previousFour(session);
  const norms = before.map((s) => get(`norm-${s}`, defaultNorm(s, weekend)));
  const norm = get(`norm-${session}`, defaultNorm(session, weekend));
  const daily = get('daily', defaultDaily());
  const width = widthOf(before.map((_, i) => get(`range${i}`)), norms);
  const movePct = movePctOf(get('before'), get('open'));

  const values = {
    ...defaultValues(),
    width: width === null ? '' : String(width),
    movePct: movePct === null ? '' : String(movePct),
    open: get('open'), prevHigh: get('prevHigh'), prevLow: get('prevLow'),
    vah: get('vah'), poc: get('poc'), val: get('val'),
    legVah: get('vah'), legPoc: get('poc'), legVal: get('val'),
  };
  const [n, d] = [toLn(norm), toLn(daily)];
  const result = predict({ session, weekend, crash: false }, values, n && d ? { session, weekend, norm: n, dailyNorm: d } : undefined);
  const calm = actualCalm(get('open'), get('high'), get('low'), get('close'), norm);
  const total = score(trials);

  const input = (key: string, label: string, fallback = '') => (
    <label class="input">
      <span>{label}</span>
      <input class="field" inputMode="decimal" value={get(key, fallback)} onInput={(e) => setForm({ ...form, text: { ...form.text, [key]: e.currentTarget.value } })} />
    </label>
  );

  const save = () => {
    if (calm === null || !result.calm) return;
    setTrials([{ id: Date.now(), date: form.date || today(), session, predicted: result.calm.calm, calm }, ...trials]);
    // Giữ lại phiên, ngày và mức bình thường để nhập tiếp ca sau.
    const kept = Object.fromEntries(Object.entries(form.text).filter(([k]) => k === 'daily' || k.startsWith('norm-')));
    setForm({ ...form, text: kept });
  };

  return (
    <section>
      <p class="sub">Tính năng tạm. Bảng tỷ lệ tính từ 2017 tới nay nên đã gồm cả ngày bạn thử: kết quả đẹp hơn thực tế một chút.</p>
      <label class="input">
        <span>Ngày của data</span>
        <input class="field" type="date" value={form.date} onInput={(e) => setForm({ ...form, date: e.currentTarget.value })} />
      </label>
      <div class="group">
        <b>Phiên cần đoán</b>
        <Segmented<SessionId>
          label="Phiên"
          value={session}
          options={(Object.keys(SESSION_LABELS) as SessionId[]).map((value) => ({ value, label: SESSION_LABELS[value] }))}
          onChange={(next) => setForm({ ...form, session: next })}
        />
      </div>
      <div class="group">
        <b>Loại ngày</b>
        <Segmented label="Loại ngày" value={weekend ? 'end' : 'week'} options={[{ value: 'week', label: 'Ngày thường' }, { value: 'end', label: 'Cuối tuần' }]} onChange={(v) => setForm({ ...form, weekend: v === 'end' })} />
      </div>

      <h2>Trước khi phiên mở</h2>
      <div class="group">
        <b>Biên độ 4 phiên trước, % (cũ → mới)</b>
        <div class="grid2">{before.map((s, i) => input(`range${i}`, SESSION_LABELS[s]))}</div>
        <p class="sub">{width === null ? 'Biên độ = đỉnh / đáy − 1.' : `Độ rộng: ${width.toFixed(2)}×`}</p>
      </div>
      <div class="grid2">
        {input('before', 'Giá 24h trước')}
        {input('open', 'Giá mở phiên')}
        {input('prevHigh', 'Đỉnh hôm trước')}
        {input('prevLow', 'Đáy hôm trước')}
      </div>
      <div class="group">
        <b>VP (hôm trước nếu balance, của nhịp 24h nếu imbalance)</b>
        <div class="cols">{[input('vah', 'VAH'), input('poc', 'POC'), input('val', 'VAL')]}</div>
      </div>
      <details class="entry">
        <summary>Mức bình thường (%), đang để số hiện tại</summary>
        <p class="sub">Năm cũ biến động khác bây giờ, nên nhập trung vị biên độ 20 phiên cùng tên trước ngày đó.</p>
        <div class="grid2">
          {before.map((s) => input(`norm-${s}`, SESSION_LABELS[s], defaultNorm(s, weekend)))}
          {input('daily', 'Cả ngày', defaultDaily())}
        </div>
      </details>

      <Prediction result={result} weekend={weekend} up={(movePct ?? 0) >= 0} />

      <h2>Kết quả thật của phiên</h2>
      <div class="cols">{[input('high', 'Đỉnh'), input('low', 'Đáy'), input('close', 'Đóng')]}</div>
      {calm !== null && result.calm && (
        <p class="verdict-line note">
          Thật: {calm ? 'êm' : 'động'} · dự đoán {result.calm.calm >= 50 === calm ? 'đúng' : 'sai'}
        </p>
      )}
      <button type="button" class="btn primary" disabled={calm === null || !result.calm} onClick={save}>Lưu ca này</button>

      {total.n > 0 && (
        <>
          <h2>Đã thử {total.n} ca</h2>
          <p class="why">Đúng {total.hits}/{total.n}. Êm thật {total.actual}%, bảng nói trung bình {total.predicted}%.</p>
          {total.n < 30 && <p class="sub">Dưới 30 ca thì chưa kết luận được gì.</p>}
          <ul class="list">
            {trials.map((t) => (
              <li key={t.id} class="sync">
                <span class="why">{t.date} {SESSION_LABELS[t.session]}: êm {t.predicted}% → {t.calm ? 'êm' : 'động'}</span>
                <button type="button" class="link" onClick={() => setTrials(trials.filter((x) => x.id !== t.id))}>Xoá</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
