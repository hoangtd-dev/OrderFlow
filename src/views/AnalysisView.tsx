import { useCallback, useEffect, useState } from 'preact/hooks';
import { ASSET_IDS } from '../../shared/assets';
import type { AssetId, InboxItem, ReadResult, SetupResult } from '../../shared/schema';
import { ASSETS } from '../analysis/assets';
import { classify } from '../analysis/classify';
import { connectorUrl, fetchInbox, mergeInbox, newCode } from '../analysis/inbox';
import { PINE_SCRIPT } from '../analysis/pine';
import { readPrompt, setupPrompt } from '../analysis/prompt';
import { distancePct, emptySetup, isNear, levelsOf, today, warningsOf, type Level, type Setups } from '../analysis/setup';
import { CopyButton } from '../components/CopyButton';
import { Segmented, type Option } from '../components/Segmented';
import { usePersisted } from '../hooks/usePersisted';
import { LevelForm } from './LevelForm';

type Step = 'input' | 'table' | 'read';

const DAILY_CALLS = 10;
const STEPS: Option<Step>[] = [
  { value: 'input', label: 'Nhập mức' },
  { value: 'table', label: 'Setup' },
  { value: 'read', label: 'Đọc nến' },
];
const ASSET_OPTIONS = ASSET_IDS.map((id) => ({ value: id, label: ASSETS[id].label }));
const clock = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

export function AnalysisView() {
  const [asset, setAsset] = usePersisted<AssetId>('asset', 'BTC');
  const [step, setStep] = usePersisted<Step>('step', 'input');
  const [setups, setSetups] = usePersisted<Setups>('setups', {});
  const [results, setResults] = usePersisted<Record<string, InboxItem>>('results', {});
  const [code] = usePersisted<string>('code', newCode());
  const [usage, setUsage] = usePersisted('usage', { day: today(), count: 0 });
  const [status, setStatus] = useState('');

  const day = today();
  const setup = setups[asset] ?? emptySetup(day);
  const used = usage.day === day ? usage.count : 0;
  const setUsed = (count: number) => setUsage({ day, count: Math.max(0, count) });
  const countCall = () => setUsed(used + 1);

  const savedSetup = results[`setup:${asset}`];
  const savedRead = results[`read:${asset}`];
  // Chỉ hiện kết quả của đúng ngày hôm nay, tránh đọc nhầm bảng cũ.
  const result = savedSetup?.data.day === day ? (savedSetup.data as SetupResult) : undefined;
  const read = savedRead?.data.day === day ? (savedRead.data as ReadResult) : undefined;
  const price = read?.candles[read.candles.length - 1].close ?? result?.price;

  const refresh = useCallback(async () => {
    setStatus('Đang lấy kết quả...');
    try {
      const items = await fetchInbox(code);
      setResults((saved) => mergeInbox(saved, items));
      setStatus(`Cập nhật lúc ${clock(Date.now())}`);
    } catch {
      setStatus('Không lấy được kết quả mới, đang hiện bản lưu trên máy.');
    }
  }, [code, setResults]);

  useEffect(() => {
    refresh();
    // Quay lại từ app Claude thì tự lấy kết quả.
    const onShow = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [refresh]);

  const rows: (Level | SetupResult['levels'][number])[] = result ? [...result.levels].sort((a, b) => b.price - a.price) : levelsOf(setup);
  const warnings = warningsOf(setup, price);

  return (
    <section>
      <div class="group">
        <Segmented label="Tài sản" options={ASSET_OPTIONS} value={asset} onChange={setAsset} />
      </div>
      <div class="group">
        <Segmented label="Bước" options={STEPS} value={step} onChange={setStep} />
      </div>
      {ASSETS[asset].note && <p class="sub note">{ASSETS[asset].note}</p>}
      <div class="usage">
        <span>
          Lượt TradingView hôm nay: <b>{used}/{DAILY_CALLS}</b> (ước tính)
        </span>
        <button type="button" class="icon-btn" aria-label="Bớt một lượt" onClick={() => setUsed(used - 1)}>−</button>
        <button type="button" class="icon-btn" aria-label="Thêm một lượt" onClick={() => setUsed(used + 1)}>+</button>
      </div>

      {setup.day !== day && (
        <div class="warn">
          Mức đang nhập là của ngày {setup.day}.
          <button type="button" class="btn" onClick={() => setSetups({ ...setups, [asset]: { ...setup, day } })}>Vẫn dùng cho hôm nay</button>
          <button type="button" class="btn" onClick={() => setSetups({ ...setups, [asset]: emptySetup(day) })}>Xoá, nhập mới</button>
        </div>
      )}

      {step === 'input' && (
        <>
          <LevelForm setup={setup} onChange={(next) => setSetups({ ...setups, [asset]: next })} />
          {warnings.length > 0 && (
            <ul class="warn">
              {warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
          <CopyButton primary label="Copy lời nhắc setup" text={() => setupPrompt(asset, { ...setup, day })} onCopy={countCall} />
          <p class="sub">Dán vào một chat mới trên Claude, rồi quay lại tab Setup.</p>
        </>
      )}

      {step !== 'input' && (
        <>
          <button type="button" class="btn" onClick={refresh}>Lấy kết quả mới</button>
          <p class="sub" aria-live="polite">{status}</p>
        </>
      )}

      {step === 'table' && (
        <>
          {result && <p class="sub">Giá lúc lập bảng: {result.price} · {clock(Date.parse(savedSetup.receivedAt))}</p>}
          {!result && <p class="sub">Chưa có bảng từ Claude, đang hiện các mức bạn nhập.</p>}
          {rows.length === 0 && <p class="why">Chưa có mức nào. Nhập ở bước "Nhập mức".</p>}
          <div class="list">
            {rows.map((row) => (
              <article key={`${row.label}${row.price}`} class={price && isNear(row.price, price) ? 'level near' : 'level'}>
                <div class="level-head">
                  <b>{row.price}</b>
                  <span>{row.label}</span>
                  {price && <span class="num">{distancePct(row.price, price).toFixed(2)}%</span>}
                </div>
                {'fail' in row && (
                  <dl>
                    <dt>Giữ</dt><dd>{row.hold}</dd>
                    <dt>Thủng</dt><dd>{row.fail}</dd>
                  </dl>
                )}
                <CopyButton label="Copy lời nhắc đọc nến" text={() => readPrompt(asset, day, row.price, row.label)} onCopy={countCall} />
              </article>
            ))}
          </div>
          {result && result.missing.length > 0 && (
            <ul class="warn">
              {result.missing.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
        </>
      )}

      {step === 'read' && (
        <>
          {!read && <p class="why">Chưa có. Vào bước Setup, bấm "Copy lời nhắc đọc nến" ở mức giá đang tới.</p>}
          {read && (
            <>
              <h2>Tại {read.level}</h2>
              <p class="verdict-line">{read.view}</p>
              <p class="why">Chờ: {read.waitFor}</p>
              <table class="candles">
                <thead>
                  <tr><th>Giờ</th><th>Đóng</th><th>Δ%</th><th>Vol</th><th>Case</th></tr>
                </thead>
                <tbody>
                  {read.candles.map((c) => {
                    const { item, deltaPct, volumeRatio } = classify(c);
                    return (
                      <tr key={c.t} class={item.lean}>
                        <td>{clock(c.t * 1000)}</td>
                        <td>{c.close}</td>
                        <td>{deltaPct.toFixed(0)}</td>
                        <td>{volumeRatio.toFixed(1)}×</td>
                        <td><b>{item.id}</b> {item.verdict}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p class="sub">Delta ước tính từ nến 1 phút. Đây là nhận định, bạn tự quyết định.</p>
            </>
          )}
        </>
      )}

      <h2>Cài đặt một lần</h2>
      <CopyButton label="Copy script TradingView (không tốn lượt)" text={() => PINE_SCRIPT} />
      <p class="sub">Dán vào Pine Editor rồi "Add to chart" trên khung 5p để xem delta và case ngay trên biểu đồ.</p>
      <CopyButton label="Copy địa chỉ connector Claude" text={() => connectorUrl(code)} />
      <p class="sub">claude.ai → Settings → Connectors → Add custom connector. Giữ kín địa chỉ này.</p>
    </section>
  );
}
