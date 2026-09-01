// 烟支燃烧状态机：所有渲染与交互由本状态驱动（真因果）
import { CigSpec } from './types';

export type Phase = 'unlit' | 'burning' | 'inhaling' | 'stubbed' | 'burnt';
export interface CigState {
  phase: Phase;
  burn: number;        // 0-1 纸体已燃比例
  ashProgress: number; // 当前段进度 0-1
  ashSegments: number; // 已成段数
  puffs: number;       // 口数
}
export const initialCig: CigState = { phase: 'unlit', burn: 0, ashProgress: 0, ashSegments: 0, puffs: 0 };

export function light(s: CigState): CigState {
  return s.phase === 'unlit' ? { ...s, phase: 'burning' } : s;
}
export function inhaleStart(s: CigState): CigState {
  if (s.phase !== 'burning') return s;
  return { ...s, phase: 'inhaling', puffs: s.puffs + 1 };
}
export function inhaleEnd(s: CigState): CigState {
  return s.phase === 'inhaling' ? { ...s, phase: 'burning' } : s;
}

export function tick(s: CigState, spec: CigSpec, dtSec: number): CigState {
  if (!(dtSec > 0)) return s;   // 非正/NaN 步长不推进（调用方仍应钳制 dt）
  if (s.phase !== 'burning' && s.phase !== 'inhaling') return s;
  const total = spec.burnMinutes * 60;
  const rate = s.phase === 'inhaling' ? spec.puffAccel : 1;
  const burn = Math.min(1, s.burn + (dtSec * rate) / total);
  const segWindow = total / rate / spec.ashSegments;
  let ashProgress = s.ashProgress + dtSec / segWindow;
  let ashSegments = s.ashSegments;
  while (ashProgress >= 1 && ashSegments < spec.ashSegments) {
    ashProgress -= 1; ashSegments += 1;
  }
  if (ashSegments >= spec.ashSegments) ashProgress = 0; // 灰满不再计
  if (burn >= 1) return { ...s, burn: 1, ashSegments, ashProgress: 0, phase: 'burnt' };
  return { ...s, burn, ashProgress, ashSegments };
}

export function flick(s: CigState): { state: CigState; dropped: number } {
  if (s.ashSegments === 0) return { state: s, dropped: 0 };
  return { state: { ...s, ashSegments: 0, ashProgress: 0 }, dropped: s.ashSegments };
}

export function stubOut(s: CigState): CigState {
  if (s.phase === 'burning' || s.phase === 'inhaling') return { ...s, phase: 'stubbed' };
  return s;
}
