import { TabBar, type Tab } from './components/TabBar';
import { usePersisted } from './hooks/usePersisted';
import { AnalysisView } from './views/AnalysisView';
import { AllView } from './views/AllView';
import { ChecklistView } from './views/ChecklistView';
import { FindView } from './views/FindView';
import { JournalView } from './views/JournalView';

export function App() {
  const [tab, setTab] = usePersisted<Tab>('tab', 'find');

  const changeTab = (next: Tab) => {
    setTab(next);
    scrollTo(0, 0);
  };

  return (
    <>
      <main>
        <header>
          <h1>Sổ tay orderflow</h1>
          <p class="sub">Kết luận là khả năng nghiêng về, không phải chắc chắn.</p>
        </header>
        {tab === 'find' && <FindView />}
        {tab === 'all' && <AllView />}
        {tab === 'check' && <ChecklistView />}
        {tab === 'analysis' && <AnalysisView />}
        {tab === 'journal' && <JournalView />}
      </main>
      <TabBar value={tab} onChange={changeTab} />
    </>
  );
}
