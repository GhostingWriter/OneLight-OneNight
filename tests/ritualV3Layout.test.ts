import { RITUAL_V3_SHOTS } from '../miniprogram/src/render/ritualV3Layout';

describe('Ritual V3 preview-driven layout', () => {
  test('opening keeps cigarette and lighter in-frame without ashtray', () => {
    const s = RITUAL_V3_SHOTS.OPENING;
    expect(s.cig).toBeDefined();
    expect(s.lighter).toBeDefined();
    expect(s.ashtray).toBeUndefined();
    expect(s.cig!.screen[0]).toBeGreaterThan(.2);
    expect(s.lighter!.screen[0]).toBeGreaterThan(.6);
  });

  test('pick makes lighter hero while cigarette retreats to edge', () => {
    const s = RITUAL_V3_SHOTS.PICK;
    expect(s.cig!.screen[0]).toBeLessThan(.15);
    expect(s.lighter!.screen[0]).toBeGreaterThan(.45);
    expect(s.lighter!.screen[0]).toBeLessThan(.7);
  });

  test('strike centers the wheel and uses a close-up scale', () => {
    const s = RITUAL_V3_SHOTS.STRIKE;
    expect(s.lighter!.anchor).toBe('wheel');
    expect(s.lighter!.screen[0]).toBeCloseTo(.53, 2);
    expect(s.lighter!.scale).toBeGreaterThan(1.35);
  });

  test('light centers wick and strongly foreshortens cigarette', () => {
    const s = RITUAL_V3_SHOTS.LIGHT;
    expect(s.lighter!.anchor).toBe('wick');
    expect(s.lighter!.screen[0]).toBeCloseTo(.5, 2);
    expect(s.cig!.rotX).toBeGreaterThan(.85);
    expect(s.cig!.screen[1]).toBeLessThan(s.lighter!.screen[1]);
  });

  test('smoke removes lighter from frame and keeps ashtray absent', () => {
    const s = RITUAL_V3_SHOTS.SMOKE;
    expect(s.lighter!.screen[0]).toBeGreaterThan(1);
    expect(s.ashtray).toBeUndefined();
    expect(s.cig!.scale).toBeGreaterThanOrEqual(1);
  });

  test('stub is the first authored shot with an ashtray', () => {
    expect(RITUAL_V3_SHOTS.OPENING.ashtray).toBeUndefined();
    expect(RITUAL_V3_SHOTS.PICK.ashtray).toBeUndefined();
    expect(RITUAL_V3_SHOTS.STRIKE.ashtray).toBeUndefined();
    expect(RITUAL_V3_SHOTS.LIGHT.ashtray).toBeUndefined();
    expect(RITUAL_V3_SHOTS.SMOKE.ashtray).toBeUndefined();
    expect(RITUAL_V3_SHOTS.STUB.ashtray).toBeDefined();
  });
});
