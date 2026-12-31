import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { AssetId, InboxItem, Lesson, ReadResult, SetupResult } from '../../shared/schema';
import { ASSET_OPTIONS, ASSETS, VISIBLE_ASSETS } from '../analysis/assets';
import { classify } from '../analysis/classify';
import { fetchInbox, mergeInbox, newCode } from '../analysis/inbox';
import { readPrompt, setupPrompt } from '../analysis/prompt';
import { emptySetup, levelsOf, toPrice, today, warningsOf, zonesOf, type Setups, type Zone } from '../analysis/setup';
import { CopyButton } from '../components/CopyButton';
import { Segmented, type Option } from '../components/Segmented';
import { useLivePrice } from '../hooks/useLivePrice';
import { usePersisted } from '../hooks/usePersisted';
import { LevelForm } from './LevelForm';
import type { Band } from './PriceChart';
import { SetupOverview, zoneLabel } from './SetupOverview';
import { ZoneDetail } from './ZoneDetail';

type Step = 'input' | 'table' | 'read';

const DAILY_CALLS = 10;
const STEPS: Option<Step>[] = [
  { value: 'input', label: 'Nhập mức' },
  { value: 'table', label: 'Setup' },
  { value: 'read', label: 'Đọc nến' },
];
const clock = (ms: number) => new Date(ms).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

export function AnalysisView() {
  const [savedAsset, setAsset] = usePersisted<AssetId>('asset', 'BTC');
  const asset = VISIBLE_ASSETS.includes(savedAsset) ? savedAsset : 'BTC';
  const [step, setStep] = usePersisted<Step>('step', 'input');
  const [setups, setSetups] = usePersisted<Setups>('setups', {});
  const [results, setResults] = usePersisted<Record<string, InboxItem>>('results', {});
  const [code] = usePersisted<string>('code', newCode());
  const [usage, setUsage] = usePersisted('usage', { day: today(), count: 0 });
  const [status, setStatus] = useState('');
  const [lessons] = usePersisted<Lesson[]>('lessons', []);
  const approved = lessons.filter((l) => l.status === 'approved').map((l) => l.text);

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

  const zones = zonesOf(result ? result.levels : levelsOf(setup));
  const [vah, val] = [toPrice(setup.vah), toPrice(setup.val)];
  const valueArea = vah !== null && val !== null && setup.day === day ? { low: val, high: vah } : undefined;

  const bands: Band[] = valueArea ? [{ ...valueArea, kind: 'value' }] : [];
  if (setup.day === day)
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

  if (zone) {
    const row = zone.rows[0];
    return (
      <ZoneDetail
        zone={zone}
        price={price}
        prompt={() => readPrompt(asset, day, row.price, zoneLabel(zone), approved)}
        onCopy={countCall}
        onBack={() => history.back()}
      />
    );
  }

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
          <CopyButton primary label="Copy lời nhắc setup" text={() => setupPrompt(asset, { ...setup, day }, approved)} onCopy={countCall} />
          <p class="sub">Dán vào một chat mới trên Claude, rồi quay lại tab Setup.</p>
        </>
      )}

      {step !== 'input' && (
        <div class="sync">
          <span class="sub" aria-live="polite">{status}</span>
          <button type="button" class="link" onClick={refresh}>↻ Làm mới</button>
        </div>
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
          {!result && <p class="sub">Chưa có bảng từ Claude, đang hiện các mức bạn nhập.</p>}
          {zones.length === 0 && <p class="why">Chưa có mức nào. Nhập ở bước "Nhập mức".</p>}
          <SetupOverview zones={zones} price={price} valueArea={valueArea} bands={bands} onOpen={openZone} />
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

      {step === 'read' && (
        <>
          {!read && <p class="why">Chưa có. Vào bước Setup, chạm vào mức giá đang tới rồi copy lời nhắc đọc nến.</p>}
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

    </section>
  );
}
