import { RITUAL_SHOTS } from '../miniprogram/src/render/ritualShots';

describe('Ritual V3 choreography', () => {
  test('every interaction shot keeps screen coordinates normalized unless intentionally exiting', () => {
    const inFrame = ['OPENING', 'PICK_OBJECT', 'STRIKE_CLOSEUP', 'LIGHT_COMPOSE', 'LIGHT_CONTACT', 'SMOKE_HERO', 'STUB_REVEAL', 'STUB_CONTACT'] as const;
    for (const name of inFrame) {
      const shot = RITUAL_SHOTS[name];
      for (const pose of [shot.cig, shot.ashtray]) {
        if (!pose) continue;
        expect(pose.screen[0]).toBeGreaterThanOrEqual(0);
        expect(pose.screen[0]).toBeLessThanOrEqual(1);
        expect(pose.screen[1]).toBeGreaterThanOrEqual(0);
        expect(pose.screen[1]).toBeLessThanOrEqual(1);
      }
    }
  });

  test('LIGHT is a centered flame composition with a foreshortened cigarette', () => {
    const light = RITUAL_SHOTS.LIGHT_COMPOSE;
    expect(light.lighter && light.lighter.anchor).toBe('wick');
    expect(light.lighter && light.lighter.screen[0]).toBeCloseTo(.5, 2);
    expect(light.cig && light.cig.rotX).toBeGreaterThan(.8);
  });

  test('SMOKE hands the frame from lighter to cigarette', () => {
    const smoke = RITUAL_SHOTS.SMOKE_HERO;
    expect(smoke.cig && smoke.cig.scale).toBeGreaterThan(1);
    expect(smoke.lighter && smoke.lighter.screen[0]).toBeGreaterThan(1);
    expect(smoke.lighter && smoke.lighter.scale).toBeLessThan(.5);
  });

  test('ashtray only enters when ending the ritual', () => {
    expect(RITUAL_SHOTS.OPENING.ashtray).toBeUndefined();
    expect(RITUAL_SHOTS.PICK_OBJECT.ashtray).toBeUndefined();
    expect(RITUAL_SHOTS.STRIKE_CLOSEUP.ashtray).toBeUndefined();
    expect(RITUAL_SHOTS.LIGHT_COMPOSE.ashtray).toBeUndefined();
    expect(RITUAL_SHOTS.SMOKE_HERO.ashtray).toBeUndefined();
    expect(RITUAL_SHOTS.STUB_REVEAL.ashtray).toBeDefined();
  });
});
