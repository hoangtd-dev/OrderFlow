import type { ComponentChildren } from 'preact';

export type Tab = 'analysis' | 'predict' | 'backtest' | 'lookup' | 'journal';

const TABS: { value: Tab; label: string; icon: ComponentChildren }[] = [
  { value: 'analysis', label: 'Phân tích', icon: <path d="M4 20V10m5.5 10V4m5.5 16v-7m5.5 7V8" /> },
  { value: 'predict', label: 'Dự đoán', icon: <path d="M4 17 10 11l3.5 3.5L20 8m-5 0h5v5" /> },
  { value: 'backtest', label: 'Backtest', icon: <path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4M12 8v4l3 2" /> },
  {
    value: 'lookup',
    label: 'Tra cứu',
    icon: (
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
  },
  { value: 'journal', label: 'Nhật ký', icon: <path d="M6 3.5h12v17H6zM9.5 8h5M9.5 12h5M9.5 16h3" /> },
];

export function TabBar({ value, onChange }: { value: Tab; onChange: (tab: Tab) => void }) {
  const index = TABS.findIndex((t) => t.value === value);

  return (
    <nav class="tabbar" aria-label="Màn hình">
      <div class="tabbar-inner" style={{ '--tabs': TABS.length }}>
        <span class="tabbar-pill" style={{ transform: `translateX(${index * 100}%)` }} aria-hidden="true" />
        {TABS.map((t) => (
          <button key={t.value} type="button" aria-current={t.value === value ? 'page' : undefined} onClick={() => onChange(t.value)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {t.icon}
            </svg>
            {t.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
