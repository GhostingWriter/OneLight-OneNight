import { TouchSample } from './gesture';

export type RitualHotspotId = 'lighter' | 'wheel' | 'wick' | 'cigarette' | 'ember' | 'ashtray';

export interface RitualHotspot {
  id: RitualHotspotId;
  x: number;
  y: number;
  radius: number;
}

export function hitTestHotspot(hotspots: RitualHotspot[], x: number, y: number, allowed?: RitualHotspotId[]): RitualHotspot | null {
  let best: RitualHotspot | null = null;
  let bestRatio = Infinity;
  hotspots.forEach((spot) => {
    if (allowed && allowed.indexOf(spot.id) < 0) return;
    const dx = x - spot.x, dy = y - spot.y;
    const ratio = Math.sqrt(dx * dx + dy * dy) / Math.max(1, spot.radius);
    if (ratio <= 1 && ratio < bestRatio) { best = spot; bestRatio = ratio; }
  });
  return best;
}

export function pointInHotspot(spot: RitualHotspot | null, x: number, y: number, scale = 1): boolean {
  if (!spot) return false;
  const dx = x - spot.x, dy = y - spot.y;
  return dx * dx + dy * dy <= spot.radius * spot.radius * scale * scale;
}

export function accumulatedTurn(samples: TouchSample[], center: { x: number; y: number }): number {
  if (samples.length < 3) return 0;
  let total = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const a = Math.atan2(samples[i - 1].y - center.y, samples[i - 1].x - center.x);
    const b = Math.atan2(samples[i].y - center.y, samples[i].x - center.x);
    let delta = b - a;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    total += delta;
  }
  return Math.abs(total);
}
