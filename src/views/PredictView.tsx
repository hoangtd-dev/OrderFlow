import { useCallback, useEffect, useState } from 'preact/hooks';
import type { Context, InboxItem } from '../../shared/schema';
import { fetchInbox, mergeInbox, newCode } from '../analysis/inbox';
import {
  applyContext, defaultChoices, defaultValues, predict, SESSION_LABELS,
  type Choices, type Field, type SessionId, type Values,
} from '../analysis/predict';
import { preparePrompt } from '../analysis/prompt';
import type { Setups } from '../analysis/setup';
import { CopyButton } from '../components/CopyButton';
import { Prediction } from '../components/Prediction';
import { Segmented } from '../components/Segmented';
import { usePersisted } from '../hooks/usePersisted';

interface Edits {
  /** Bản Claude gửi mà các chỉnh sửa này thuộc về. */
  at: string;
  choices: Partial<Choices>;
  values: Partial<Values>;
}

const TREND = { 1: 'Tăng (HH/HL)', 0: 'Chưa rõ', [-1]: 'Giảm (LH/LL)' };
const when = (ms: number) => new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

export function PredictView() {
  const [code] = usePersisted<string>('code', newCode());
  const [results, setResults] = usePersisted<Record<string, InboxItem>>('results', {});
  const [, setSetups] = usePersisted<Setups>('setups', {});
  const [edits, setEdits] = usePersisted<Edits>('predict', { at: '', choices: {}, values: {} });
  const [status, setStatus] = useState('');

  const saved = results['context:BTC'];
  const context = saved?.kind === 'context' ? (saved.data as Context) : undefined;
  const at = saved?.receivedAt ?? '';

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
    if (context) setSetups((all) => applyContext(all, context, at));
  }, [context, at, setSetups]);

  // Claude gửi bản mới thì bỏ các chỉnh sửa của bản cũ.
  const mine = edits.at === at ? edits : { at, choices: {}, values: {} };
  const choices: Choices = { ...defaultChoices(context), ...mine.choices };
  const values: Values = { ...defaultValues(context), ...mine.values };
  const edited = Object.keys(mine.choices).length + Object.keys(mine.values).length > 0;
  const choose = (patch: Partial<Choices>) => setEdits({ ...mine, choices: { ...mine.choices, ...patch } });
  const result = predict(choices, values, context);
  const balance = result.shape === 'balance';

  const input = (field: Field, label: string) => (
    <label class="input">
      <span>{label}</span>
      <input class="field" inputMode="decimal" value={values[field]} onInput={(e) => setEdits({ ...mine, values: { ...mine.values, [field]: e.currentTarget.value } })} />
    </label>
  );

  return (
    <section>
      <CopyButton primary label="Copy lời nhắc cho Claude" text={preparePrompt} />
      <div class="sync">
        <p class="sub" aria-live="polite">
          {status || (context ? `Data tới ${when(context.asOf)} · giá ${Math.round(context.price).toLocaleString('en-US')}` : 'Chưa có data. Gửi lời nhắc cho Claude, hoặc tự nhập bên dưới.')}
        </p>
        <button type="button" class="icon-btn" aria-label="Làm mới" onClick={refresh}>↻</button>
      </div>
      {context && Date.now() - context.asOf > 4 * 3_600_000 && <p class="warn">Data đã cũ hơn 4 giờ, có thể đã sang phiên khác. Copy lời nhắc để cập nhật.</p>}

      <div class="group">
        <b>Phiên</b>
        <Segmented<SessionId>
          label="Phiên"
          value={choices.session}
          options={(Object.keys(SESSION_LABELS) as SessionId[]).map((value) => ({ value, label: SESSION_LABELS[value] }))}
          onChange={(session) => choose({ session })}
        />
      </div>
      <div class="group">
        <b>Loại ngày</b>
        <Segmented label="Loại ngày" value={choices.weekend ? 'end' : 'week'} options={[{ value: 'week', label: 'Ngày thường' }, { value: 'end', label: 'Cuối tuần' }]} onChange={(v) => choose({ weekend: v === 'end' })} />
      </div>
      <div class="group">
        <b>Phiên vừa rồi sập mạnh?</b>
        <Segmented label="Vừa sập mạnh" value={choices.crash ? 'yes' : 'no'} options={[{ value: 'no', label: 'Không' }, { value: 'yes', label: 'Có' }]} onChange={(v) => choose({ crash: v === 'yes' })} />
      </div>

      <Prediction result={result} weekend={choices.weekend} up={Number(values.movePct.replace(',', '.')) >= 0} />

      {choices.crash && (
        <div class="warn">
          Sau một phiên sập mạnh, trong 24h: sập tiếp 41%, đảo lên 49%, không phiên nào mạnh 11%. Phiên kế thường rộng hơn 25–50%. Đi ngang thường bắt đầu sau khoảng 4h.
        </div>
      )}

      {context && (
        <div class="group">
          <b>Xu hướng theo cấu trúc</b>
          <p class="why">1h: {TREND[context.trend1h]} · 4h: {TREND[context.trend4h]}</p>
        </div>
      )}
      <p class="sub note">Đây là tần suất từ 2017 tới nay cho biết phiên êm hay động, không cho biết lên hay xuống.</p>

      <h2>Số liệu (sửa được)</h2>
      <div class="grid2">
        {input('width', 'Độ rộng 4 phiên (×)')}
        {input('movePct', 'Giá đi 24h (%)')}
        {input('prevHigh', 'Đỉnh hôm trước')}
        {input('prevLow', 'Đáy hôm trước')}
        {input('open', 'Giá mở phiên')}
      </div>
      <div class="group">
        <b>{balance || !result.shape ? 'VP hôm trước' : 'VP của nhịp 24h'}</b>
        <div class="cols">
          {balance || !result.shape
            ? [input('vah', 'VAH'), input('poc', 'POC'), input('val', 'VAL')]
            : [input('legVah', 'VAH'), input('legPoc', 'POC'), input('legVal', 'VAL')]}
        </div>
      </div>
      {edited && (
        <button type="button" class="btn" onClick={() => setEdits({ at, choices: {}, values: {} })}>
          Bỏ chỉnh sửa
        </button>
      )}
      {context && <p class="sub note">VAH, POC, VAL và đỉnh đáy hôm trước đã được điền vào Setup ở tab Phân tích (chỉ ô đang trống).</p>}
    </section>
  );
}
