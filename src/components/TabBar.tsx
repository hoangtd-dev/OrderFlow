import type { ComponentChildren } from 'preact';

export type Tab = 'find' | 'all' | 'check' | 'analysis' | 'journal';

const TABS: { value: Tab; label: string; icon: ComponentChildren }[] = [
  {
    value: 'find',
    label: 'Tra case',
    icon: (
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
  },
  {
    value: 'all',
    label: 'Tất cả',
    icon: (
      <>
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" />
        <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" />
      </>
    ),
  },
  {
    value: 'check',
    label: 'Vào lệnh',
    icon: (
      <>
        <circle cx="12" cy="12" r="8.5" />
        <path d="m8.2 12.2 2.6 2.6 5-5.2" />
      </>
    ),
  },
  { value: 'analysis', label: 'Phân tích', icon: <path d="M4 20V10m5.5 10V4m5.5 16v-7m5.5 7V8" /> },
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
