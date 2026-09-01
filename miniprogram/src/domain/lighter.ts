// 打火机耐久：一次性按次报废；煤油机双消耗（油+火石）且防风
import { LighterSpec } from './types';

export interface LighterState {
  specId: string;
  strikes: number;  // 总击打次数
  oil: number;      // 0-100
  flint: number;    // 0-100
  dead: boolean;    // 一次性打火机到达寿命
}

export function newLighter(spec: LighterSpec): LighterState {
  return { specId: spec.id, strikes: 0, oil: 100, flint: 100, dead: false };
}

export interface StrikeResult { ok: boolean; sparked: boolean; state: LighterState }

export function strike(
  spec: LighterSpec, s: LighterState, windLevel: number,
  rand: () => number = Math.random
): StrikeResult {
  if (spec.kind === 'disposable') {
    if (s.dead) return { ok: false, sparked: false, state: s };
    const chance = Math.max(0, Math.min(0.95, 0.9 - 0.3 * windLevel)); // 三级强风成功率归零
    const ok = rand() < chance;
    const strikes = s.strikes + 1;
    return { ok, sparked: true, state: { ...s, strikes, dead: strikes >= spec.maxStrikes } };
  }
  // kerosene
  if (s.oil <= 0) return { ok: false, sparked: false, state: s };       // 油尽：无火
  if (s.flint <= 0) return { ok: false, sparked: false, state: s };     // 石尽：连火花都没有
  const next: LighterState = { ...s, strikes: s.strikes + 1, oil: Math.max(0, s.oil - 0.4), flint: Math.max(0, s.flint - 1.2) };
  return { ok: true, sparked: true, state: next };                       // 防风：必着
}

export function refuel(s: LighterState): LighterState { return { ...s, oil: 100 }; }
export function replaceFlint(s: LighterState): LighterState { return { ...s, flint: 100 }; }
