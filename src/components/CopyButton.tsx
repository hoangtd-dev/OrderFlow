import { useState } from 'preact/hooks';

interface Props {
  label: string;
  text: () => string;
  onCopy?: () => void;
  primary?: boolean;
}

export function CopyButton({ label, text, onCopy, primary }: Props) {
  const [done, setDone] = useState(false);
  const [manual, setManual] = useState('');

  const copy = async () => {
    const value = text();
    try {
      await navigator.clipboard.writeText(value);
      setManual('');
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      setManual(value); // không có quyền clipboard (vd chạy qua http): cho chép tay
    }
    onCopy?.();
  };

  return (
    <>
      <button type="button" class={primary ? 'btn primary' : 'btn'} onClick={copy}>
        {done ? 'Đã chép ✓' : label}
      </button>
      {manual && <textarea class="field" rows={6} readOnly value={manual} onFocus={(e) => e.currentTarget.select()} />}
    </>
  );
}
