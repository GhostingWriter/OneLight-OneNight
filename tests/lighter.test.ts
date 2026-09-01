import { newLighter, strike, refuel, replaceFlint, LighterState } from '../miniprogram/src/domain/lighter';
import { LighterSpec } from '../miniprogram/src/domain/types';

const disposable: LighterSpec = {
  id: 'bluebox', name: '蓝盒一次性', kind: 'disposable', ticketCost: 0,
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
