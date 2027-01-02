/** Bước 1: dự báo phiên êm. Tiêu chí ghi trong gia-thuyet.md. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadBars } from './data.js';
import { buildSamples } from './features.js';
import { auc, bootstrap, brier, walkForward, wilson, type Prediction } from './model.js';

const YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];
const all = walkForward(buildSamples(await loadBars()), YEARS);
const f = (v: number, d = 4) => v.toFixed(d);
const out: string[] = [];
const table = (head: string[], body: (string | number)[][]) => out.push(`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...body.map((r) => `| ${r.join(' | ')} |`), '');
const diff = (l: Prediction[]) => brier(l, 'model') - brier(l, 'base');

const row = (name: string, l: Prediction[]) => {
  const ci = bootstrap(l, [(x) => brier(x, 'base'), (x) => brier(x, 'model'), diff, (x) => auc(x, 'base'), (x) => auc(x, 'model'), (x) => auc(x, 'model') - auc(x, 'base')]);
  const cell = (v: number, i: number, d: number) => `${f(v, d)} [${f(ci[i][0], d)}; ${f(ci[i][1], d)}]`;
  const k = l.reduce((s, p) => s + p.sample.y, 0);
  return [name, l.length, `${((100 * k) / l.length).toFixed(0)}% [${wilson(k, l.length).map((v) => (100 * v).toFixed(0)).join('–')}]`, cell(brier(l, 'base'), 0, 4), cell(brier(l, 'model'), 1, 4), cell(diff(l), 2, 4), cell(auc(l, 'base'), 3, 3), cell(auc(l, 'model'), 4, 3), cell(auc(l, 'model') - auc(l, 'base'), 5, 3)];
};
const wins = YEARS.filter((y) => diff(all.filter((p) => p.sample.year === y)) < 0);
out.push(`Năm mô hình có Brier thấp hơn mốc: **${wins.length}/${YEARS.length}** (${wins.join(', ') || 'không năm nào'}). Tiêu chí: từ 5. **${wins.length >= 5 ? 'ĐẠT' : 'TRƯỢT'}**.`, '');
table(['Năm', 'Số mẫu', 'Tỷ lệ êm', 'Brier mốc', 'Brier mô hình', 'Chênh (âm là tốt hơn)', 'AUC mốc', 'AUC mô hình', 'Chênh AUC'], [...YEARS.map((y) => row(String(y), all.filter((p) => p.sample.year === y))), row('**Gộp 2019–2026**', all), row('Gộp 2019–2022', all.filter((p) => p.sample.year < 2023)), row('Gộp 2023–2026', all.filter((p) => p.sample.year >= 2023))]);

// Calibration: 10 khoảng xác suất bằng nhau về độ rộng
const bins = (key: 'model' | 'base') => Array.from({ length: 10 }, (_, b) => {
  const l = all.filter((p) => Math.min(9, Math.floor(p[key] * 10)) === b);
  const k = l.reduce((s, p) => s + p.sample.y, 0);
  return { b, n: l.length, mean: l.reduce((s, p) => s + p[key], 0) / l.length, rate: k / l.length, ci: l.length ? wilson(k, l.length) : [0, 0] };
}).filter((x) => x.n);
out.push('## Calibration (gộp 2019–2026)', '', '![Calibration](calibration.svg)', '');
for (const [name, key] of [['Mô hình', 'model'], ['Mốc', 'base']] as const) {
  out.push(`**${name}**`, '');
  table(['Khoảng dự báo', 'Số mẫu', 'Dự báo trung bình', 'Thực tế [khoảng tin cậy 95%]'], bins(key).map((x) => [`${x.b * 10}–${x.b * 10 + 10}%`, x.n, `${(100 * x.mean).toFixed(1)}%`, `${(100 * x.rate).toFixed(1)}% [${(100 * x.ci[0]).toFixed(0)}–${(100 * x.ci[1]).toFixed(0)}]`]));
}
const X = (v: number) => 60 + v * 360;
const Y = (v: number) => 400 - v * 360;
const series = (key: 'model' | 'base', color: string) => {
  const l = bins(key).filter((x) => x.n >= 30);
  return `<polyline fill="none" stroke="${color}" stroke-width="2" points="${l.map((x) => `${X(x.mean)},${Y(x.rate)}`).join(' ')}"/>` + l.map((x) => `<line x1="${X(x.mean)}" x2="${X(x.mean)}" y1="${Y(x.ci[0])}" y2="${Y(x.ci[1])}" stroke="${color}"/><circle cx="${X(x.mean)}" cy="${Y(x.rate)}" r="4" fill="${color}"><title>n=${x.n}</title></circle>`).join('');
};
const ticks = [0, 0.2, 0.4, 0.6, 0.8, 1];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="450" viewBox="0 0 440 450" font-family="system-ui,sans-serif" font-size="12" fill="#52514e"><rect width="440" height="450" fill="#fcfcfb"/>${ticks.map((t) => `<line x1="60" x2="420" y1="${Y(t)}" y2="${Y(t)}" stroke="#e5e4e0"/><text x="52" y="${Y(t) + 4}" text-anchor="end">${t * 100}%</text><text x="${X(t)}" y="418" text-anchor="middle">${t * 100}%</text>`).join('')}<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="#8a897f" stroke-dasharray="4 4"/>${series('base', '#eb6834')}${series('model', '#2a78d6')}<text x="240" y="438" text-anchor="middle">Xác suất dự báo phiên êm</text><text transform="translate(14 220) rotate(-90)" text-anchor="middle">Tỷ lệ thực tế</text><circle cx="76" cy="20" r="4" fill="#2a78d6"/><text x="86" y="24">Mô hình</text><circle cx="166" cy="20" r="4" fill="#eb6834"/><text x="176" y="24">Mốc</text><text x="236" y="24">Nét đứt: hoàn hảo</text></svg>`;
mkdirSync('research', { recursive: true });
writeFileSync('research/calibration.svg', svg);
mkdirSync('research/.cache', { recursive: true });
writeFileSync('research/.cache/buoc-1.md', out.join('\n') + '\n');
console.log(out.join('\n'));
