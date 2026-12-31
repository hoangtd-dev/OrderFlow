import { CaseCard } from '../components/CaseCard';
import { Segmented, type Option } from '../components/Segmented';
import { BREAKOUT_CASES, POSITION_CASES, SIGNAL_CASES, type Case, type Delta } from '../data/cases';
import { usePersisted } from '../hooks/usePersisted';

type Filter = Delta | 'position' | 'breakout';

const FILTERS: Option<Filter>[] = [
  { value: 'positive', label: 'Δ +' },
  { value: 'negative', label: 'Δ −' },
  { value: 'zero', label: 'Δ 0' },
  { value: 'position', label: 'Vị trí' },
  { value: 'breakout', label: 'Phá vỡ' },
];

function casesFor(filter: Filter): Case[] {
  if (filter === 'position') return POSITION_CASES;
  if (filter === 'breakout') return BREAKOUT_CASES;
  return SIGNAL_CASES.filter((c) => c.delta === filter);
}

export function AllView() {
  const [filter, setFilter] = usePersisted<Filter>('filter', 'positive');

  return (
    <section>
      <div class="filter">
        <Segmented
          label="Nhóm case"
          options={FILTERS}
          value={filter}
          onChange={(next) => {
            setFilter(next);
            scrollTo(0, 0);
          }}
        />
      </div>
      <div class="list">
        {casesFor(filter).map((c) => (
          <CaseCard key={c.id} item={c} />
        ))}
      </div>
    </section>
  );
}
