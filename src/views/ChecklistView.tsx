import { usePersisted } from '../hooks/usePersisted';

const CONDITIONS = [
  'Giá đang ở vùng quan trọng',
  'Nến đã đóng',
  'Xác định được case số mấy',
  'Nến sau xác nhận đúng hướng',
  'Biết mức giá nào chứng minh mình sai',
  'Lời ít nhất gấp 2 lần lỗ, sau phí',
];

export function ChecklistView() {
  // session: đóng app là xoá, tránh dùng nhầm dấu tick của lệnh trước.
  const [done, setDone] = usePersisted<boolean[]>('checks', [], 'session');
  const count = CONDITIONS.filter((_, i) => done[i]).length;
  const ok = count === CONDITIONS.length;

  const toggle = (index: number) => setDone(CONDITIONS.map((_, i) => (i === index ? !done[i] : !!done[i])));

  return (
    <section>
      <h2>Trước khi vào lệnh</h2>
      {CONDITIONS.map((text, i) => (
        <label key={text} class="check">
          <input type="checkbox" checked={!!done[i]} onChange={() => toggle(i)} />
          <span>{text}</span>
        </label>
      ))}
      <div class={ok ? 'gate ok' : 'gate'} aria-live="polite">
        {ok ? `Đủ ${count}/${CONDITIONS.length} điều kiện` : `Không vào lệnh · mới đạt ${count}/${CONDITIONS.length}`}
      </div>
      <button type="button" class="reset" onClick={() => setDone([])}>
        Bỏ chọn tất cả
      </button>
    </section>
  );
}
