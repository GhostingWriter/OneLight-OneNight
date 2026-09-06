import { newLighter, strike, refuel, replaceFlint, LighterState } from '../miniprogram/src/domain/lighter';
import { LighterSpec } from '../miniprogram/src/domain/types';

const disposable: LighterSpec = {
  id: 'test-disposable', name: '测试一次性', kind: 'disposable', ticketCost: 0,
  maxStrikes: 80, windImmune: false, blurb: '便利店 2 元档，蓝火，风一吹就怂。',
};
const kerosene: LighterSpec = {
  id: 'brass', name: '黄铜信使', kind: 'kerosene', ticketCost: 7,
  maxStrikes: 0, windImmune: true, blurb: '煤油防风机，开盖一声叮。',
};

test('一次性：无风高成功率，三次强风几乎打不着', () => {
  let s = newLighter(disposable);
  let ok = 0;
  for (let i = 0; i < 100; i++) if (strike(disposable, s, 0, () => 0.5).ok) ok++;
  expect(ok).toBe(100);                    // rand=0.5 恒小于成功率
  let okWind = 0;
  for (let i = 0; i < 100; i++) if (strike(disposable, s, 3, () => 0.01).ok) okWind++;
  expect(okWind).toBe(0);                  // rand=0.01 恒大于强风成功率
});

test('一次性：打满 maxStrikes 次后报废', () => {
  let s = newLighter(disposable);
  for (let i = 0; i < 80; i++) s = strike(disposable, s, 0).state;
  expect(s.dead).toBe(true);
});

test('煤油机：防风但耗油磨石，油尽/石尽打不着，可加油换石', () => {
  let s = newLighter(kerosene);
  expect(strike(kerosene, s, 3).ok).toBe(true);          // 防风
  s = { ...s, oil: 0 };
  expect(strike(kerosene, s, 0).ok).toBe(false);          // 油尽
  s = refuel(s);
  s = { ...s, flint: 0 };
  expect(strike(kerosene, s, 0).ok).toBe(false);          // 石尽（有火花=false）
  s = replaceFlint(s);
  expect(strike(kerosene, s, 0).ok).toBe(true);
});

describe('加固', () => {
  test('一次性报废后：ok=false、sparked=false、state 原引用', () => {
    const s: LighterState = { ...newLighter(disposable), strikes: 80, dead: true };
    const r = strike(disposable, s, 0, () => 0.5);
    expect(r.ok).toBe(false);
    expect(r.sparked).toBe(false);
    expect(r.state).toBe(s);
  });

  test('点火失败也累计 strikes', () => {
    const r = strike(disposable, newLighter(disposable), 0, () => 0.99);
    expect(r.ok).toBe(false);
    expect(r.state.strikes).toBe(1);
  });

  test('报废边界：79 次未死，第 80 次死', () => {
    let s = newLighter(disposable);
    for (let i = 0; i < 79; i++) s = strike(disposable, s, 0, () => 0.5).state;
    expect(s.strikes).toBe(79);
    expect(s.dead).toBe(false);
    s = strike(disposable, s, 0, () => 0.5).state;
    expect(s.strikes).toBe(80);
    expect(s.dead).toBe(true);
  });

  test('煤油消耗钳制到 0；油尽后失败返回原引用', () => {
    let s: LighterState = { ...newLighter(kerosene), oil: 0.3, flint: 1.0 };
    const r = strike(kerosene, s, 0);
    expect(r.ok).toBe(true);
    expect(r.state.oil).toBe(0);
    expect(r.state.flint).toBe(0);
    const r2 = strike(kerosene, r.state, 0);
    expect(r2.ok).toBe(false);
    expect(r2.state).toBe(r.state);
  });

  test('风级衰减：wind1 成功率 0.6，wind2 成功率 0.3', () => {
    const s = newLighter(disposable);
    expect(strike(disposable, s, 1, () => 0.59).ok).toBe(true);
    expect(strike(disposable, s, 1, () => 0.61).ok).toBe(false);
    expect(strike(disposable, s, 2, () => 0.29).ok).toBe(true);
    expect(strike(disposable, s, 2, () => 0.31).ok).toBe(false);
  });

  test('rand 严格小于成功率：rand=0.9 于 wind0（成功率 0.9）不点燃', () => {
    expect(strike(disposable, newLighter(disposable), 0, () => 0.9).ok).toBe(false);
  });

  test('强风失败尝试仍有火花：{ ok: false, sparked: true }', () => {
    const r = strike(disposable, newLighter(disposable), 3, () => 0.5);
    expect(r.ok).toBe(false);
    expect(r.sparked).toBe(true);
  });

  test('refuel/replaceFlint 隔离性：各只改一个字段', () => {
    const s: LighterState = { ...newLighter(kerosene), strikes: 5, oil: 10, flint: 20 };
    const fueled = refuel(s);
    expect(fueled.oil).toBe(100);
    expect(fueled.flint).toBe(20);
    expect(fueled.strikes).toBe(5);
    expect(fueled.dead).toBe(false);
    expect(fueled.specId).toBe('brass');
    const stoned = replaceFlint(s);
    expect(stoned.flint).toBe(100);
    expect(stoned.oil).toBe(10);
    expect(stoned.strikes).toBe(5);
    expect(stoned.dead).toBe(false);
    expect(stoned.specId).toBe('brass');
  });
});
