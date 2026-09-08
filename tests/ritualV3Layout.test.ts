import { RITUAL_V3_SHOTS } from '../miniprogram/src/render/ritualV3Layout';

describe('Ritual V3 real-device layout', () => {
  test('opening keeps both props quiet and ashtray absent', () => {
    const s = RITUAL_V3_SHOTS.OPENING;
    expect(s.cig).toBeDefined();
    expect(s.lighter).toBeDefined();
    expect(s.ashtray).toBeUndefined();
    expect(s.cig!.scale).toBeLessThan(.5);
    expect(s.lighter!.scale).toBeLessThan(.7);
  });

  test('pick makes lighter hero while cigarette retreats to edge', () => {
    const s = RITUAL_V3_SHOTS.PICK;
    expect(s.cig!.screen[0]).toBeLessThan(.10);
    expect(s.lighter!.screen[0]).toBeGreaterThan(.45);
    expect(s.lighter!.screen[0]).toBeLessThan(.7);
  });

  test('strike centers the real wheel without filling the whole screen', () => {
    const s = RITUAL_V3_SHOTS.STRIKE;
    expect(s.lighter!.anchor).toBe('wheel');
    expect(s.lighter!.screen[0]).toBeCloseTo(.54, 2);
    expect(s.lighter!.scale).toBeGreaterThan(1.0);
    expect(s.lighter!.scale).toBeLessThan(1.25);
  });

  test('light centers wick and strongly foreshortens cigarette', () => {
    const s = RITUAL_V3_SHOTS.LIGHT;
    expect(s.lighter!.anchor).toBe('wick');
    expect(s.lighter!.screen[0]).toBeCloseTo(.5, 2);
    expect(s.cig!.rotX).toBeGreaterThan(1.1);
    expect(s.cig!.scale).toBeLessThan(.7);
  });

  test('smoke removes lighter, keeps ashtray absent and avoids giant cigarette', () => {
    const s = RITUAL_V3_SHOTS.SMOKE;
    expect(s.lighter!.screen[0]).toBeGreaterThan(1);
    expect(s.ashtray).toBeUndefined();
    expect(s.cig!.scale).toBeGreaterThan(.6);
    expect(s.cig!.scale).toBeLessThan(.85);
    expect(s.cig!.screen[0]).toBeLessThan(.5);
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
