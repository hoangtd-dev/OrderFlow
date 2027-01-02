import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { AssetId, InboxItem, Lesson, ReadResult, SetupResult } from '../../shared/schema';
import { ASSET_OPTIONS, ASSETS, VISIBLE_ASSETS } from '../analysis/assets';
import { markTouched, setupFor, type Range } from '../analysis/carry';
import { classify } from '../analysis/classify';
import { applyContext } from '../analysis/predict';
import { fetchHistory } from '../analysis/journal';
import { fetchRanges } from '../analysis/price';
import { countReads, type Usage } from '../analysis/usage';
import { fetchInbox, mergeInbox, newCode } from '../analysis/inbox';
import { readPrompt, setupPrompt } from '../analysis/prompt';
import { edgeFor, levelsOf, mergeRows, nearestZone, toPrice, today, warningsOf, zonesOf, type Setups, type Zone } from '../analysis/setup';
import { ChecklistView } from './ChecklistView';
import { CopyButton } from '../components/CopyButton';
import { useLivePrice } from '../hooks/useLivePrice';
import { usePersisted } from '../hooks/usePersisted';
import { LevelForm } from './LevelForm';
import type { Band } from './PriceChart';
import { SetupOverview, zoneLabel, zoneTitle } from './SetupOverview';
import { ZoneDetail } from './ZoneDetail';

type Step = 'input' | 'table' | 'read' | 'check';

const DAILY_CALLS = 10;
const STEPS: { value: Step; label: string }[] = [
  { value: 'input', label: 'Nhập mức' },
  { value: 'table', label: 'Setup' },
  { value: 'read', label: 'Đọc nến' },
  { value: 'check', label: 'Vào lệnh' },
];
const clock = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

export function AnalysisView() {
  const [savedAsset, setAsset] = usePersisted<AssetId>('asset', 'BTC');
  const asset = VISIBLE_ASSETS.includes(savedAsset) ? savedAsset : 'BTC';
  const [step, setStep] = useState<Step>('table');
  const [setups, setSetups] = usePersisted<Setups>('setups', {});
  const [results, setResults] = usePersisted<Record<string, InboxItem>>('results', {});
  const [code] = usePersisted<string>('code', newCode());
  const [usage, setUsage] = usePersisted<Usage>('usage', { day: today(), reads: [] });
  const [status, setStatus] = useState('');
  const [lessons] = usePersisted<Lesson[]>('lessons', []);
  const approved = lessons.filter((l) => l.status === 'approved').map((l) => l.text);

  const day = today();
  // Mỗi ngày một setup riêng: sang ngày mới thì bắt đầu từ trống.
  // Riêng mức khung 1h trở lên được mang sang cho tới khi giá chạm.
  const setup = setupFor(setups[asset], day);
  const used = usage.day === day ? (usage.reads?.length ?? 0) : 0;

  // Số liệu Claude chuẩn bị ở tab Dự đoán cũng điền vào setup.
  const prepared = results[`context:${asset}`];
  useEffect(() => {
    if (prepared?.kind === 'context') setSetups((all) => applyContext(all, prepared.data, prepared.receivedAt));
  }, [prepared?.receivedAt, setSetups]);

  const savedSetup = results[`setup:${asset}`];
  const savedRead = results[`read:${asset}`];
  // Chỉ hiện kết quả của đúng ngày hôm nay, tránh đọc nhầm bảng cũ.
  const result = savedSetup?.data.day === day ? (savedSetup.data as SetupResult) : undefined;
  const read = savedRead?.data.day === day ? (savedRead.data as ReadResult) : undefined;

  const refresh = useCallback(async () => {
    setStatus('Đang lấy kết quả...');
    try {
      const items = await fetchInbox(code);
      setResults((saved) => mergeInbox(saved, items));
      const now = today();
      setUsage((u) => countReads(u, items, now));
      setStatus(`Cập nhật lúc ${clock(Date.now())}`);
      // Redis chỉ giữ lần đọc mới nhất; Neon (nếu có) cho biết đủ các lần trong ngày.
      const history = await fetchHistory(code, now, now).catch(() => null);
      if (history) setUsage((u) => countReads(u, history.analyses, now));
    } catch {
      setStatus('Không lấy được kết quả mới, đang hiện bản lưu trên máy.');
    }
  }, [code, setResults, setUsage]);

  useEffect(() => {
    refresh();
    // Quay lại từ app Claude thì tự lấy kết quả.
    const onShow = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [refresh]);

  const rows = mergeRows(levelsOf(setup), result?.levels);
  const zones = zonesOf(rows);
  const [vah, val] = [toPrice(setup.vah), toPrice(setup.val)];
  const valueArea = vah !== null && val !== null ? { low: val, high: vah } : undefined;

  const bands: Band[] = valueArea ? [{ ...valueArea, kind: 'value' }] : [];
  for (const b of setup.blocks) {
    const [low, high] = [toPrice(b.low), toPrice(b.high)];
    if (low !== null && high !== null && low < high) bands.push({ low, high, kind: 'ob' });
  }

  // Trang chi tiết dùng history để nút Back của điện thoại quay lại đúng chỗ.
  const [opened, setOpened] = useState<number | null>(null);
  const scroll = useRef(0);
  // Chỉ gọi API giá khi đang xem sơ đồ ở bước Setup.
  const live = useLivePrice(asset, step === 'table' && opened === null);
  const openZone = (z: Zone) => {
    scroll.current = scrollY;
    history.pushState({ zone: z.high }, '');
    setOpened(z.high);
  };
  useEffect(() => {
    const onPop = () => setOpened(null);
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);
  useLayoutEffect(() => scrollTo(0, opened === null ? scroll.current : 0), [opened]);
  // Ưu tiên giá trực tiếp; mất kết nối thì dùng giá gần nhất đã có.
  const price = live.quote?.price ?? read?.candles[read.candles.length - 1].close ?? result?.price;
  const warnings = warningsOf(setup, price);
  const zone = zones.find((z) => z.high === opened);

  const applyTouches = useCallback(
    (ranges: Range[], current?: number) =>
      setSetups((all) => {
        const before = setupFor(all[asset], day);
        const after = markTouched(before, ranges, current);
        return after === before ? all : { ...all, [asset]: after };
      }),
    [asset, day, setSetups],
  );
  // Chạm giá lúc đang xem sơ đồ.
  const livePrice = live.live ? live.quote?.price : undefined;
  useEffect(() => {
    if (step === 'table' && livePrice !== undefined) applyTouches([], livePrice);
  }, [step, livePrice, applyTouches]);
  // Chạm giá lúc app đóng (chỉ BTC): xét đỉnh/đáy từ mức được nhập sớm nhất, một lần khi vào Setup.
  useEffect(() => {
    if (step !== 'table') return;
    const current = setupFor(setups[asset], day);
    const times = [...current.supports, ...current.resistances, ...current.blocks].filter((x) => x.since && !x.touched).map((x) => x.since!);
    if (times.length) fetchRanges(asset, Math.min(...times)).then((ranges) => applyTouches(ranges)).catch(() => {});
  }, [asset, day, step]);

  if (zone) return <ZoneDetail zone={zone} price={price} onBack={() => history.back()} />;

  const near = price === undefined ? undefined : nearestZone(zones, price);

  return (
    <section>
      <div class="toolbar">
        <select class="pick" aria-label="Tài sản" value={asset} onChange={(e) => setAsset(e.currentTarget.value as AssetId)}>
          {ASSET_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <select class="pick" aria-label="Màn hình phân tích" value={step} onChange={(e) => setStep(e.currentTarget.value as Step)}>
          {STEPS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <span class={used >= DAILY_CALLS ? 'quota full' : 'quota'} title="Lượt TradingView hôm nay">
          TV {used}/{DAILY_CALLS}
        </span>
        <button type="button" class="icon-btn" aria-label="Làm mới" onClick={refresh}>↻</button>
      </div>
      <p class="sub status" aria-live="polite">{status}</p>
      {ASSETS[asset].note && <p class="sub">{ASSETS[asset].note}</p>}

      {step === 'input' && (
        <>
          <LevelForm setup={setup} onChange={(next) => setSetups({ ...setups, [asset]: next })} />
          {warnings.length > 0 && (
            <ul class="warn">
              {warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
          <CopyButton primary label="Copy lời nhắc setup" text={() => setupPrompt(asset, { ...setup, day }, price, approved)} />
          <p class="sub">Claude đọc lại 7 ngày trước, không tốn lượt TradingView. Đã có bảng thì mức mới thêm vẫn hiện ngay trên sơ đồ; copy lại nếu muốn Claude nhận định mức đó.</p>
        </>
      )}

      {step === 'table' && (
        <>
          {price !== undefined && (
            <p class={live.live ? 'feed live' : 'feed'}>
              {live.live
                ? `Giá trực tiếp · ${clock(live.quote!.at)}${asset === 'GOLD' ? ' · spot, có thể lệch OANDA' : ''}`
                : live.quote
                  ? `Giá cũ lúc ${clock(live.quote.at)}`
                  : 'Chưa lấy được giá trực tiếp, đang dùng giá trong kết quả của Claude'}
            </p>
          )}
          {zones.length === 0 && <p class="why">Chưa setup cho hôm nay ({day}). Vào "Nhập mức" để bắt đầu.</p>}
          {zones.length > 0 && !result && <p class="sub">Chưa có bảng từ Claude, đang hiện các mức bạn nhập.</p>}
          {result?.recap && (
            <div class="recap">
              <b>Từ các ngày trước</b>
              <p>{result.recap}</p>
            </div>
          )}
          <SetupOverview zones={zones} price={price} valueArea={valueArea} bands={bands} onOpen={openZone}>
            {near && price !== undefined && (
              <div class="read-action">
                <CopyButton
                  primary
                  label="Đọc nến · copy lời nhắc"
                  text={() => readPrompt(asset, day, rows, { price: edgeFor(near, price), label: zoneLabel(near) }, price, approved)}
                 
                />
                <p class="sub">
                  Vùng gần nhất: <b>{zoneLabel(near)} {zoneTitle(near)}</b>. Tốn 1 lượt TradingView.
                </p>
              </div>
            )}
          </SetupOverview>
          {read && (
            <button type="button" class="btn" onClick={() => setStep('read')}>
              Xem kết quả đọc nến lúc {clock(Date.parse(savedRead.receivedAt))}
            </button>
          )}
          <button type="button" class="btn" onClick={() => setStep('input')}>+ Thêm mức</button>
          <button type="button" class="btn" onClick={() => setStep('check')}>Checklist vào lệnh</button>
          {result && result.missing.length > 0 && (
            <details class="warn">
              <summary>{result.missing.length} điều cần bổ sung</summary>
              <ul>
                {result.missing.map((m) => <li key={m}>{m}</li>)}
              </ul>
            </details>
          )}
        </>
      )}

      {step === 'check' && <ChecklistView key={asset} asset={asset} />}

      {step === 'read' && (
        <>
          {!read && <p class="why">Chưa có. Vào bước Setup và bấm "Đọc nến · copy lời nhắc".</p>}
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
              <button type="button" class="btn" onClick={() => { setStep('check'); scrollTo(0, 0); }}>Checklist vào lệnh</button>
            </>
          )}
        </>
      )}

    </section>
  );
}
