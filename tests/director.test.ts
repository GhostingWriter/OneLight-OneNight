// 导演状态机矩阵：PICK→STRIKE→LIGHT→SMOKE→STUB→ARCHIVE 全链路 + 磨损/随机/3s 超时
// 测试须关闭开发放量开关，否则打火机磨损语义被绕过、下述断言失真
jest.mock('../miniprogram/src/game/ritualEconomy', () => ({ DEV_UNLIMITED_SMOKING: false }));
import { Director, DirectorDeps, StagePhase } from '../miniprogram/src/game/director';
import { newLighter } from '../miniprogram/src/domain/lighter';
import { CigSpec, LighterSpec } from '../miniprogram/src/domain/types';
import { CigState } from '../miniprogram/src/domain/cigarette';

const cig: CigSpec = {
  id: 'baiqiao', name: '白桥', rarity: 'common', ticketCost: 0,
  burnMinutes: 6, puffAccel: 8, ashSegments: 4,
  smokeDensity: 0.4, smokeTint: [0.82, 0.84, 0.88], filterColor: '#e8d9b8', blurb: '',
};
const kerosene: LighterSpec = {
  id: 'brass', name: '黄铜信使', kind: 'kerosene', ticketCost: 7,
  maxStrikes: 0, windImmune: true, blurb: '',
};
const disposable: LighterSpec = {
  id: 'bluebox', name: '蓝盒一次性', kind: 'disposable', ticketCost: 0,
  maxStrikes: 80, windImmune: false, blurb: '',
};

interface Captured {
  deps: DirectorDeps;
  hints: string[];
  phases: StagePhase[];
  finishes: { cig: CigState; seconds: number }[];
}

function makeDeps(overrides: Partial<DirectorDeps> = {}): Captured {
  const hints: string[] = [];
  const phases: StagePhase[] = [];
  const finishes: { cig: CigState; seconds: number }[] = [];
  const deps: DirectorDeps = {
    cigSpec: cig,
    lighterSpec: kerosene,
    initialLighter: newLighter(kerosene),
    onHint: (t) => hints.push(t),
    onPhase: (p) => phases.push(p),
    onFinish: (r) => finishes.push(r),
    ...overrides,
  };
  return { deps, hints, phases, finishes };
}

/** 煤油机（防风必着）直达 SMOKE：flick→STRIKE→strike→LIGHT→inhale-start→SMOKE */
function toSmoke(d: Director) {
  d.onGesture({ kind: 'flick' });
  d.onGesture({ kind: 'strike' });
  d.onGesture({ kind: 'inhale-start' });
}

describe('PICK / STRIKE', () => {
  test('PICK：轻点或上滑都进入 STRIKE', () => {
    const d1 = new Director(makeDeps().deps);
    expect(d1.phase).toBe('PICK');
    d1.onGesture({ kind: 'flick' });
    expect(d1.phase).toBe('STRIKE');

    const d2 = new Director(makeDeps().deps);
    d2.onGesture({ kind: 'strike' });
    expect(d2.phase).toBe('STRIKE');
  });

  test('STRIKE：煤油机（rand 未注入）必着 → LIGHT，火苗亮、油耗扣减', () => {
    const { deps } = makeDeps();
    const d = new Director(deps);
    d.onGesture({ kind: 'flick' });
    d.onGesture({ kind: 'strike' });
    expect(d.phase).toBe('LIGHT');
    expect(d.lighterLit).toBe(true);
    expect(d.lighter.strikes).toBe(1);
    expect(d.lighter.oil).toBeCloseTo(99.6, 5);
    expect(d.lighter.flint).toBeCloseTo(98.8, 5);
  });

  test('STRIKE：一次性 rand=0.99 > 成功率 0.9 → 停留 STRIKE，磨损仍累计', () => {
    const { deps } = makeDeps({
      lighterSpec: disposable,
      initialLighter: newLighter(disposable),
      rand: () => 0.99,
    });
    const d = new Director(deps);
    d.onGesture({ kind: 'flick' });
    d.onGesture({ kind: 'strike' });
    expect(d.phase).toBe('STRIKE');
    expect(d.lighterLit).toBe(false);
    expect(d.lighter.strikes).toBe(1);
  });

  test('STRIKE：油尽（initialLighter 磨损状态被采用）→ 停留 STRIKE 且提示「没火了」', () => {
    const { deps, hints } = makeDeps({ initialLighter: { ...newLighter(kerosene), oil: 0 } });
    const d = new Director(deps);
    d.onGesture({ kind: 'flick' });
    d.onGesture({ kind: 'strike' });
    expect(d.phase).toBe('STRIKE');
    expect(hints.some((h) => h.includes('没火了'))).toBe(true);
  });

  test('initialLighter 整体采用而非重置（存档磨损跨仪式持续）', () => {
    const worn = { ...newLighter(kerosene), strikes: 7, oil: 42, flint: 11 };
    const d = new Director(makeDeps({ initialLighter: worn }).deps);
    expect(d.lighter).toEqual(worn);
  });
});

describe('LIGHT / SMOKE', () => {
  test('LIGHT：按住吸气 → SMOKE，烟支 burning、火苗熄、inhaling', () => {
    const { deps } = makeDeps();
    const d = new Director(deps);
    toSmoke(d);
    expect(d.phase).toBe('SMOKE');
    expect(d.cig.phase).toBe('burning');
    expect(d.lighterLit).toBe(false);
    expect(d.inhaling).toBe(true);
  });

  test('SMOKE：吸气 puffs+1 入 inhaling；呼出回 burning', () => {
    const d = new Director(makeDeps().deps);
    toSmoke(d);
    d.onGesture({ kind: 'inhale-end' });   // 结束点烟那口，回到静置 burning
    d.onGesture({ kind: 'inhale-start' });
    expect(d.cig.puffs).toBe(1);
    expect(d.cig.phase).toBe('inhaling');
    expect(d.inhaling).toBe(true);
    d.onGesture({ kind: 'inhale-end' });
    expect(d.cig.phase).toBe('burning');
    expect(d.inhaling).toBe(false);
  });

  test('SMOKE：下滑吐烟（dy>120）与上滑 strike 都进 STUB；STUB 按住 → ARCHIVE + onFinish 一次', () => {
    const { deps, finishes } = makeDeps();
    const d = new Director(deps);
    toSmoke(d);
    d.onGesture({ kind: 'exhale', dx: 10, dy: 200 });
    expect(d.phase).toBe('STUB');
    d.onGesture({ kind: 'inhale-start' });
    expect(d.phase).toBe('ARCHIVE');
    expect(d.cig.phase).toBe('stubbed');
    expect(finishes).toHaveLength(1);

    const d2 = new Director(makeDeps().deps);
    toSmoke(d2);
    d2.onGesture({ kind: 'strike' });
    expect(d2.phase).toBe('STUB');
  });

  test('SMOKE：燃尽 → ARCHIVE + onFinish，inhaling 复位', () => {
    const { deps, finishes } = makeDeps();
    const d = new Director(deps);
    toSmoke(d);
    expect(d.inhaling).toBe(true);
    d.frame(100000);   // 巨步长直接烧穿
    expect(d.cig.phase).toBe('burnt');
    expect(d.phase).toBe('ARCHIVE');
    expect(finishes).toHaveLength(1);
    expect(finishes[0].seconds).toBeGreaterThanOrEqual(0);
    expect(d.inhaling).toBe(false);
  });

  test('SMOKE：frame(100) 攒出 1 灰段，flickAsh 弹掉 1 段并清零', () => {
    const d = new Director(makeDeps().deps);
    toSmoke(d);
    d.frame(100);      // 白桥 segWindow=90s → 1 段
    expect(d.cig.ashSegments).toBe(1);
    expect(d.flickAsh()).toBe(1);
    expect(d.cig.ashSegments).toBe(0);
    expect(d.flickAsh()).toBe(0);   // 无灰可弹
  });
});

describe('3 秒火苗自熄', () => {
  test('LIGHT 满 3 秒未点烟 → 火苗熄、回 STRIKE；恰 3000ms 不触发', () => {
    const spy = jest.spyOn(Date, 'now');
    let now = 1_700_000_000_000;
    spy.mockImplementation(() => now);
    try {
      const { deps } = makeDeps();
      const d = new Director(deps);
      d.onGesture({ kind: 'flick' });
      d.onGesture({ kind: 'strike' });   // lighterLitSince = now
      expect(d.phase).toBe('LIGHT');

      now += 3000;
      d.frame(0.016);
      expect(d.phase).toBe('LIGHT');     // 边界：恰好 3000 不算超时
      expect(d.lighterLit).toBe(true);

      now += 1;
      d.frame(0.016);
      expect(d.phase).toBe('STRIKE');
      expect(d.lighterLit).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });
});
