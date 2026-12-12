// Spec 024: los textos de rango de LoL usan divisiones y LP; CS2 y R6 siguen en «pts» (RF-2, RF-3, RF-9).
import { describe, expect, it } from 'vitest';
import { rankDistanceText } from '@/shared/utils/copy';
import { formatRankGain, rankGainSinceFirst } from './rankProgress';

describe('textos de rango (spec 024)', () => {
  it('la diferencia de LoL se dice en divisiones y LP', () => {
    expect(rankDistanceText('lol', 0)).toBe('Δ 0 LP');
    expect(rankDistanceText('lol', 20)).toBe('Δ 20 LP');
    expect(rankDistanceText('lol', 200)).toBe('Δ 2 div.');
    expect(rankDistanceText('lol', 215)).toBe('Δ 2 div. 15 LP');
    expect(rankDistanceText('lol', 550, true)).toBe('Δ 550 LP');
  });

  it('el progreso de LoL se mide en LP aunque cambie de división', () => {
    const first = { tier: 'Gold', division: 'I', points: 90, normalized: 50 };
    const current = { tier: 'Platinum', division: 'IV', points: 10, normalized: 53 };
    const gain = rankGainSinceFirst({ currentRank: current, rankHistory: [first] }, 'lol');
    expect(formatRankGain(gain, 'lol')).toBe('▲ +20 LP desde la primera lectura');
  });

  it('CS2 y R6 no cambian', () => {
    expect(rankDistanceText('cs2', 17)).toBe('Δ 17 pts');
    expect(formatRankGain(-3, 'r6')).toBe('▼ −3 pts desde la primera lectura');
  });
});
