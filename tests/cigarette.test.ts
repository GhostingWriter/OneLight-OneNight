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

describe('加固', () => {
  test('超大 dt 单次 tick：直接烧尽，灰满 4 段且进度归零', () => {
    const s = tick(light(initialCig), spec, 3600);
    expect(s.burn).toBe(1);
    expect(s.phase).toBe('burnt');
    expect(s.ashSegments).toBe(4);
    expect(s.ashProgress).toBe(0);
  });

  test('非正/NaN 步长不推进：返回原引用', () => {
    const lit = light(initialCig);
    expect(tick(lit, spec, 0)).toBe(lit);
    expect(tick(lit, spec, -5)).toBe(lit);
    expect(tick(lit, spec, NaN)).toBe(lit);
  });

  test('两个 180s tick 恰好烧尽：burn 精确到 1 → burnt，灰 4 段', () => {
    let s = light(initialCig);
    s = tick(s, spec, 180);
    expect(s.phase).toBe('burning');
    expect(s.ashSegments).toBe(2);
    s = tick(s, spec, 180);
    expect(s.phase).toBe('burnt');
    expect(s.burn).toBe(1);
    expect(s.ashSegments).toBe(4);
    expect(s.ashProgress).toBe(0);
  });

  test('灰满（ashSegments=4）中途状态下：ashProgress 不再累计，燃烧继续', () => {
    // 线性 tick 路径下灰总进度恒为 4*burn，灰满必然伴随烧尽（上一测试）；
    // burn<1 且灰满只能来自持久化/外部构造状态，此处钉住该分支契约。
    let s: CigState = { ...light(initialCig), burn: 0.5, ashSegments: 4, ashProgress: 0 };
    s = tick(s, spec, 1);
    expect(s.ashSegments).toBe(4);
    expect(s.ashProgress).toBe(0);
    expect(s.burn).toBeGreaterThan(0.5);
    expect(s.burn).toBeLessThan(1);
    expect(s.phase).toBe('burning');
  });

  test('吸气中掐灭 → stubbed', () => {
    const s = stubOut(inhaleStart(light(initialCig)));
    expect(s.phase).toBe('stubbed');
  });

  test('无操作返回原引用：已燃再 light、未燃 stubOut', () => {
    const lit = light(initialCig);
    expect(light(lit)).toBe(lit);
    expect(stubOut(initialCig)).toBe(initialCig);
  });

  test('线性性：60 次 1s tick 与 1 次 60s tick 的 burn 一致（误差 < 1e-9）', () => {
    let stepped = light(initialCig);
    for (let i = 0; i < 60; i++) stepped = tick(stepped, spec, 1);
    const burst = tick(light(initialCig), spec, 60);
    expect(Math.abs(stepped.burn - burst.burn)).toBeLessThan(1e-9);
  });
});
