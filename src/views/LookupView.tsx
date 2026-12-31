import { Segmented, type Option } from '../components/Segmented';
import { usePersisted } from '../hooks/usePersisted';
import { AllView } from './AllView';
import { FindView } from './FindView';

type Mode = 'find' | 'all';
const MODES: Option<Mode>[] = [
  { value: 'find', label: 'Tra nhanh' },
  { value: 'all', label: 'Tất cả case' },
];

export function LookupView() {
  const [mode, setMode] = usePersisted<Mode>('lookup', 'find');

  return (
    <>
      <div class="group">
        <Segmented label="Kiểu tra cứu" options={MODES} value={mode} onChange={setMode} />
      </div>
      {mode === 'find' ? <FindView /> : <AllView />}
    </>
  );
}
