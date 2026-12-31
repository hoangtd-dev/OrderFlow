import { findCase, type SignalCase } from '../data/cases';

/** Ngưỡng phân loại nến 5p. Dùng chung cho app và script Pine. */
export const RULES = {
  weakVolume: 0.8, // dưới mức này (so trung bình 20 nến) là yếu
  strongVolume: 1.5, // từ mức này là mạnh
  zeroDelta: 0.1, // |delta| dưới 10% volume là gần 0
  flatBody: 0.5, // thân nến dưới 0,5 lần thân trung bình là đứng yên
};

export interface Candle {
  open: number;
  close: number;
  volume: number;
  delta: number;
  avgVolume: number;
  avgBody: number;
}

export function classify(c: Candle): { item: SignalCase; deltaPct: number; volumeRatio: number } {
  const deltaShare = c.volume > 0 ? c.delta / c.volume : 0;
  const volumeRatio = c.volume / c.avgVolume;
  const body = c.close - c.open;
  const item = findCase(
    Math.abs(deltaShare) < RULES.zeroDelta ? 'zero' : deltaShare > 0 ? 'positive' : 'negative',
    body === 0 || Math.abs(body) < RULES.flatBody * c.avgBody ? 'flat' : body > 0 ? 'up' : 'down',
    volumeRatio >= RULES.strongVolume ? 'strong' : volumeRatio < RULES.weakVolume ? 'weak' : 'medium',
  );
  return { item, deltaPct: deltaShare * 100, volumeRatio };
}
