import { useState } from 'preact/hooks';
import { TabBar, type Tab } from './components/TabBar';
import { AnalysisView } from './views/AnalysisView';
import { BacktestView } from './views/BacktestView';
import { JournalView } from './views/JournalView';
import { LookupView } from './views/LookupView';
import { PredictView } from './views/PredictView';

export function App() {
  // Không nhớ tab cũ: mở app là vào thẳng Phân tích.
  const [tab, setTab] = useState<Tab>('analysis');

  const changeTab = (next: Tab) => {
    setTab(next);
    scrollTo(0, 0);
  };

  return (
    <>
      <main>
        {/* Trang chính bỏ tiêu đề để dành chỗ cho sơ đồ giá */}
        {(tab === 'lookup' || tab === 'journal') && (
          <header>
            <h1>Sổ tay orderflow</h1>
            <p class="sub">Kết luận là khả năng nghiêng về, không phải chắc chắn.</p>
          </header>
        )}
        {tab === 'analysis' && <AnalysisView />}
        {tab === 'predict' && <PredictView />}
        {tab === 'backtest' && <BacktestView />}
        {tab === 'lookup' && <LookupView />}
        {tab === 'journal' && <JournalView />}
      </main>
      <TabBar value={tab} onChange={changeTab} />
    </>
  );
}
