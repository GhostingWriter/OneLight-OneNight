import { classify, isStationary, TouchSample } from '../miniprogram/src/game/gesture';

const T = (x: number, y: number, t: number): TouchSample => ({ x, y, t });

test('快速上滑 = 搓轮（strike）', () => {
  const r = classify([T(100, 500, 0), T(100, 480, 40), T(102, 300, 160), T(103, 260, 200)]);
  expect(r.kind).toBe('strike');
});

test('轻点（位移小、时程短）= 弹灰', () => {
  const r = classify([T(100, 100, 0), T(101, 101, 60)]);
  expect(r.kind).toBe('flick');
});

test('滑动结束且位移明显 = 吐烟（带方向）', () => {
  const r = classify([T(100, 400, 0), T(160, 300, 80), T(230, 180, 180)]);
  expect(r.kind).toBe('exhale');
  // 判别联合类型 narrowing：expect(kind) 已保证此处为 exhale
  if (r.kind === 'exhale') expect(Math.abs(r.dx)).toBeGreaterThan(50);
});

test('isStationary：按住 200ms 不动 = 吸气；中途滑走不算', () => {
  expect(isStationary([T(100, 100, 0), T(101, 101, 220)], 200)).toBe(true);
  expect(isStationary([T(100, 100, 0), T(150, 140, 120), T(180, 160, 240)], 200)).toBe(false);
});
