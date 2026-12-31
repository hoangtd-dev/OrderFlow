import type { Case } from '../data/cases';

export function CaseCard({ item }: { item: Case }) {
  return (
    <article class={`case ${item.lean}`}>
      <div class="num">Case {item.id}</div>
      <div class="verdict">{item.verdict}</div>
      <div class="why">{item.detail}</div>
      {item.tags && (
        <div class="chips">
          {item.tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      )}
    </article>
  );
}
