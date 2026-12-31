import { useEffect, useState } from 'preact/hooks';
import type { AssetId } from '../../shared/schema';
import { fetchQuote, isStale, SOURCES, type Quote } from '../analysis/price';

/** Lấy giá định kỳ khi được bật và app đang mở trên màn hình. live = false nghĩa là giá cũ hoặc đang mất kết nối. */
export function useLivePrice(asset: AssetId, enabled: boolean) {
  const [state, setState] = useState<{ asset: AssetId; quote?: Quote; live: boolean }>({ asset, live: false });

  useEffect(() => {
    const source = SOURCES[asset];
    if (!source || !enabled) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let run = 0;

    const poll = async () => {
      const mine = ++run;
      clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      try {
        const quote = await fetchQuote(source);
        if (stopped || mine !== run) return;
        setState({ asset, quote, live: !isStale(quote) });
      } catch {
        if (stopped || mine !== run) return;
        setState((s) => ({ ...s, asset, live: false }));
      }
      timer = setTimeout(poll, source.everyMs);
    };

    poll();
    document.addEventListener('visibilitychange', poll);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [asset, enabled]);

  // Vừa đổi tài sản thì không dùng giá của tài sản trước.
  return state.asset === asset ? state : { asset, quote: undefined, live: false };
}
