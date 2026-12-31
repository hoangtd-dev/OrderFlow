import { useState } from 'preact/hooks';
import { TabBar, type Tab } from './components/TabBar';
import { AnalysisView } from './views/AnalysisView';
import { ChecklistView } from './views/ChecklistView';
import { JournalView } from './views/JournalView';
import { LookupView } from './views/LookupView';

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
        {tab !== 'analysis' && (
          <header>
            <h1>Sổ tay orderflow</h1>
            <p class="sub">Kết luận là khả năng nghiêng về, không phải chắc chắn.</p>
          </header>
        )}
        {tab === 'analysis' && <AnalysisView />}
        {tab === 'lookup' && <LookupView />}
        {tab === 'check' && <ChecklistView />}
        {tab === 'journal' && <JournalView />}
      </main>
      <TabBar value={tab} onChange={changeTab} />
    </>
  );
}
