import { initialCig, light, inhaleStart, inhaleEnd, tick, flick, stubOut, CigState } from '../miniprogram/src/domain/cigarette';
import { CigSpec } from '../miniprogram/src/domain/types';

const spec: CigSpec = {
  id: 'baiqiao', name: '白桥', rarity: 'common', ticketCost: 0,
  burnMinutes: 6, puffAccel: 8, ashSegments: 4,
  smokeDensity: 0.4, smokeTint: [0.82, 0.84, 0.88], filterColor: '#e8d9b8',
  blurb: '便利店的桥头堡，没有惊喜也没有背叛。',
};

test('未点燃时 tick 不燃烧', () => {
  const s = tick(initialCig, spec, 10);
  expect(s.burn).toBe(0);
});

test('点燃后静置按 burnMinutes 推进', () => {
  let s = light(initialCig);
  s = tick(s, spec, 60); // 1 分钟 = 1/6 进度
  expect(s.burn).toBeCloseTo(1 / 6, 3);
});

test('吸气加速燃烧并计口数', () => {
  let s = light(initialCig);
  s = inhaleStart(s);
  s = tick(s, spec, 3);
  expect(s.puffs).toBe(1);
  expect(s.burn).toBeGreaterThan(3 / 360);
  s = inhaleEnd(s);
  expect(s.phase).toBe('burning');
});

test('烟灰按段生长，弹灰一次全落', () => {
  let s = light(initialCig);
  s = tick(s, spec, 100); // 100/360 ≈ 0.28 > 1/4 段阈值
  expect(s.ashSegments).toBe(1);
  const r = flick(s);
  expect(r.dropped).toBe(1);
  expect(r.state.ashSegments).toBe(0);
  expect(flick(r.state).dropped).toBe(0); // 无灰可弹
});

test('烧尽自动 burnt，掐灭进入 stubbed', () => {
  let s = light(initialCig);
  s = tick(s, spec, 360 * 60);
  expect(s.phase).toBe('burnt');
  let s2 = light(initialCig);
  s2 = stubOut(s2);
  expect(s2.phase).toBe('stubbed');
});
