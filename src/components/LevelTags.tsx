const kindOf = (label: string) =>
  label === 'POC' ? 'poc'
  : /^(VAH|VAL)$/.test(label) ? 'value'
  : label.startsWith('OB') ? 'ob'
  : label.startsWith('Kháng') ? 'resistance'
  : label.startsWith('Hỗ') ? 'support'
  : 'other';

/** Mỗi loại mức một màu để quét mắt là nhận ra. */
export function LevelTags({ labels }: { labels: string[] }) {
  return (
    <span class="tags">
      {[...new Set(labels)].map((label) => (
        <span key={label} class={`tag ${kindOf(label)}`}>{label}</span>
      ))}
    </span>
  );
}
