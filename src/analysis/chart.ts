import type { Zone } from './setup';

export interface ChartLayout {
  height: number;
  /** Tung độ (px) của từng vùng, cùng thứ tự với zones (cao xuống thấp). */
  zoneY: number[];
  /** Đổi giá bất kỳ sang tung độ, khớp với các đường đã vẽ. */
  yOf: (price: number) => number;
}

const PAD = 34;

/**
 * Đặt các vùng theo đúng tỷ lệ giá, rồi giãn những vùng quá sát để nhãn không đè nhau.
 * Giá khác (giá hiện tại, mép dải) được nội suy giữa các đường nên thứ tự trên/dưới luôn đúng.
 */
export function layoutChart(zones: Zone[], price?: number, minHeight = 400, gap = 42): ChartLayout {
  const prices = zones.map((z) => (z.high + z.low) / 2);
  const all = price === undefined ? prices : [...prices, price];
  const [max, min] = [Math.max(...all), Math.min(...all)];
  const height = Math.max(minHeight, PAD * 2 + gap * Math.max(0, zones.length - 1));
  const inner = height - PAD * 2;
  const linear = (p: number) => (max === min ? height / 2 : PAD + ((max - p) / (max - min)) * inner);

  const zoneY = prices.map(linear);
  for (let i = 1; i < zoneY.length; i++) zoneY[i] = Math.max(zoneY[i], zoneY[i - 1] + gap);
  // Giãn xuống có thể tràn đáy: đẩy ngược lên từ dưới.
  for (let i = zoneY.length - 1; i >= 0; i--)
    zoneY[i] = Math.min(zoneY[i], i === zoneY.length - 1 ? height - PAD : zoneY[i + 1] - gap);

  // Các điểm neo (giá, y) để nội suy; hai đầu trục là giá cao nhất và thấp nhất.
  const anchors = prices.map((p, i) => [p, zoneY[i]]);
  if (!anchors.length || max > anchors[0][0]) anchors.unshift([max, anchors.length ? Math.min(PAD, anchors[0][1] - gap / 2) : linear(max)]);
  const last = anchors[anchors.length - 1];
  if (min < last[0]) anchors.push([min, Math.max(height - PAD, last[1] + gap / 2)]);

  const yOf = (p: number) => {
    if (p >= anchors[0][0]) return anchors[0][1];
    for (let i = 1; i < anchors.length; i++) {
      const [[p1, y1], [p2, y2]] = [anchors[i - 1], anchors[i]];
      if (p >= p2) return y1 + ((p1 - p) / (p1 - p2)) * (y2 - y1);
    }
    return anchors[anchors.length - 1][1];
  };

  return { height, zoneY, yOf };
}
