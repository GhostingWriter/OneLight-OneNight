jest.mock('../miniprogram/src/game/ritualEconomy', () => ({ DEV_UNLIMITED_SMOKING: false }));
import { Director, DirectorDeps, DirectorFinish, StagePhase } from '../miniprogram/src/game/director';
import { newLighter } from '../miniprogram/src/domain/lighter';
import { CigSpec, LighterSpec } from '../miniprogram/src/domain/types';

const cig: CigSpec = {
  id: 'baiqiao', name: '白桥', rarity: 'common', ticketCost: 0,
  burnMinutes: 6, puffAccel: 8, ashSegments: 4,
  smokeDensity: .4, smokeTint: [.82, .84, .88], filterColor: '#6b4d92', blurb: '',
};
const kerosene: LighterSpec = { id: 'brass', name: '黄铜信使', kind: 'kerosene', ticketCost: 7, maxStrikes: 0, windImmune: true, blurb: '' };
const disposable: LighterSpec = { id: 'test-disposable', name: '测试一次性', kind: 'disposable', ticketCost: 0, maxStrikes: 80, windImmune: false, blurb: '' };

interface Captured { deps: DirectorDeps; hints: string[]; phases: StagePhase[]; finishes: DirectorFinish[] }
function makeDeps(overrides: Partial<DirectorDeps> = {}): Captured {
  const hints: string[] = [], phases: StagePhase[] = [], finishes: DirectorFinish[] = [];
  const deps: DirectorDeps = {
    cigSpec: cig, lighterSpec: kerosene, initialLighter: newLighter(kerosene),
    onHint: (text) => hints.push(text), onPhase: (phase) => phases.push(phase), onFinish: (result) => finishes.push(result),
    ...overrides,
  };
  return { deps, hints, phases, finishes };
}
function toSmoke(director: Director) {
  director.onAction({ type: 'pickLighter' });
  director.onAction({ type: 'strike' });
  director.onAction({ type: 'lightCommit' });
}

describe('语义动作协议', () => {
  test('PICK 只接受 pickLighter，不能再由任意手势推进', () => {
    const director = new Director(makeDeps().deps);
    expect(director.onAction({ type: 'strike' }).accepted).toBe(false);
    expect(director.phase).toBe('PICK');
    expect(director.onAction({ type: 'pickLighter' }).accepted).toBe(true);
    expect(director.phase).toBe('STRIKE');
  });

  test('STRIKE：煤油机必着并保留磨损', () => {
    const director = new Director(makeDeps().deps);
    director.onAction({ type: 'pickLighter' });
    director.onAction({ type: 'strike' });
    expect(director.phase).toBe('LIGHT');
    expect(director.lighterLit).toBe(true);
    expect(director.lighter.strikes).toBe(1);
    expect(director.lighter.oil).toBeCloseTo(99.6, 5);
  });

  test('一次性打火失败停在 STRIKE，尝试仍计磨损', () => {
    const director = new Director(makeDeps({ lighterSpec: disposable, initialLighter: newLighter(disposable), rand: () => .99 }).deps);
    director.onAction({ type: 'pickLighter' }); director.onAction({ type: 'strike' });
    expect(director.phase).toBe('STRIKE');
    expect(director.lighter.strikes).toBe(1);
  });

  test('耗尽打火机不推进并给出回藏品室提示', () => {
    const captured = makeDeps({ initialLighter: { ...newLighter(kerosene), oil: 0 } });
    const director = new Director(captured.deps);
    director.onAction({ type: 'pickLighter' }); director.onAction({ type: 'strike' });
    expect(director.phase).toBe('STRIKE');
    expect(captured.hints.some((text) => text.includes('没火了'))).toBe(true);
  });

  test('采用传入的跨会话磨损，不重置打火机', () => {
    const worn = { ...newLighter(kerosene), strikes: 7, oil: 42, flint: 11 };
    expect(new Director(makeDeps({ initialLighter: worn }).deps).lighter).toEqual(worn);
  });
});

describe('SMOKE / STUB / ARCHIVE', () => {
  test('lightCommit 点燃后保持 burning idle，用户再按住才吸气', () => {
    const director = new Director(makeDeps().deps);
    toSmoke(director);
    expect(director.phase).toBe('SMOKE');
    expect(director.cig.phase).toBe('burning');
    expect(director.inhaling).toBe(false);
    director.onAction({ type: 'inhaleStart' });
    expect(director.inhaling).toBe(true);
    expect(director.cig.puffs).toBe(1);
    expect(director.cig.phase).toBe('inhaling');
    director.onAction({ type: 'inhaleEnd' });
    expect(director.inhaling).toBe(false);
    expect(director.cig.phase).toBe('burning');
  });

  test('flickAsh 通过动作结果返回掉落数量', () => {
    const director = new Director(makeDeps().deps); toSmoke(director); director.frame(100);
    const result = director.onAction({ type: 'flickAsh' });
    expect(result.ashDropped).toBe(1);
    expect(director.cig.ashSegments).toBe(0);
  });

  test('掐灭必须先 beginStub，再 stubCommit，且只归档一次', () => {
    const captured = makeDeps(); const director = new Director(captured.deps); toSmoke(director);
    expect(director.onAction({ type: 'stubCommit' }).accepted).toBe(false);
    director.onAction({ type: 'beginStub' });
    expect(director.phase).toBe('STUB');
    expect(director.onAction({ type: 'stubCommit' }).accepted).toBe(false);
    expect(director.phase).toBe('STUB');
    director.onAction({ type: 'stubTurn', radians: Math.PI });
    director.onAction({ type: 'stubCommit' });
    director.onAction({ type: 'stubCommit' });
    expect(director.phase).toBe('ARCHIVE');
    expect(captured.finishes).toHaveLength(1);
    expect(captured.finishes[0].reason).toBe('stubbed');
    expect(captured.finishes[0].endedEarly).toBe(false);
  });

  test('点燃后提前退出标记 endedEarly，重复调用无效', () => {
    const captured = makeDeps(); const director = new Director(captured.deps); toSmoke(director);
    expect(director.finishEarly()).toBe(true);
    expect(director.finishEarly()).toBe(false);
    expect(captured.finishes).toHaveLength(1);
    expect(captured.finishes[0].reason).toBe('ended-early');
    expect(captured.finishes[0].endedEarly).toBe(true);
  });

  test('燃尽自动归档为 burned-out', () => {
    const captured = makeDeps(); const director = new Director(captured.deps); toSmoke(director);
    director.frame(100000);
    expect(director.phase).toBe('ARCHIVE');
    expect(captured.finishes[0].reason).toBe('burned-out');
  });
});

describe('火苗超时', () => {
  test('超过 3 秒未点烟回到 STRIKE，边界 3000ms 不触发', () => {
    const spy = jest.spyOn(Date, 'now'); let now = 1_700_000_000_000; spy.mockImplementation(() => now);
    try {
      const director = new Director(makeDeps().deps);
      director.onAction({ type: 'pickLighter' }); director.onAction({ type: 'strike' });
      now += 3000; director.frame(.016); expect(director.phase).toBe('LIGHT');
      now += 1; director.frame(.016); expect(director.phase).toBe('STRIKE'); expect(director.lighterLit).toBe(false);
    } finally { spy.mockRestore(); }
  });
});
