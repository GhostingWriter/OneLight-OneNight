import { RITUAL_SHOTS } from '../miniprogram/src/render/ritualShots';

describe('Ritual V3 shot choreography', () => {
  test('all screen-space targets stay normalized when intended to remain visible', () => {
    Object.entries(RITUAL_SHOTS).forEach(([name, shot]) => {
      [shot.cig, shot.ashtray].filter(Boolean).forEach((pose: any) => {
        expect(pose.screen[0]).toBeGreaterThanOrEqual(0);
        expect(pose.screen[0]).toBeLessThanOrEqual(1);
        expect(pose.screen[1]).toBeGreaterThanOrEqual(0);
        expect(pose.screen[1]).toBeLessThanOrEqual(1);
      });
      if (shot.lighter && name !== 'SMOKE_HERO' && name !== 'STUB_REVEAL' && name !== 'STUB_CONTACT' && name !== 'ARCHIVE') {
        expect(shot.lighter.screen[0]).toBeGreaterThanOrEqual(0);
        expect(shot.lighter.screen[0]).toBeLessThanOrEqual(1);
        expect(shot.lighter.screen[1]).toBeGreaterThanOrEqual(0);
        expect(shot.lighter.screen[1]).toBeLessThanOrEqual(1);
      }
    });
  });

  test('opening establishes both objects before PICK makes the lighter dominant', () => {
    expect(RITUAL_SHOTS.OPENING.cig).toBeDefined();
    expect(RITUAL_SHOTS.OPENING.lighter).toBeDefined();
    expect(RITUAL_SHOTS.OPENING.ashtray).toBeUndefined();
    expect(RITUAL_SHOTS.PICK_OBJECT.cig!.scale).toBeLessThan(RITUAL_SHOTS.OPENING.cig!.scale);
    expect(RITUAL_SHOTS.PICK_OBJECT.lighter!.scale).toBeGreaterThan(RITUAL_SHOTS.OPENING.lighter!.scale);
  });

  test('strike frames the wheel as the action rather than the full prop', () => {
    expect(RITUAL_SHOTS.STRIKE_CLOSEUP.lighter!.anchor).toBe('wheel');
    expect(RITUAL_SHOTS.STRIKE_CLOSEUP.lighter!.scale).toBeGreaterThan(1);
  });

  test('LIGHT centers the flame and foreshortens cigarette into camera depth', () => {
    const light = RITUAL_SHOTS.LIGHT_COMPOSE;
    expect(light.lighter!.anchor).toBe('wick');
    expect(light.lighter!.screen[0]).toBeCloseTo(.5, 2);
    expect(light.cig!.rotX).toBeGreaterThan(.9);
    expect(light.cig!.screen[0]).toBeGreaterThan(.5);
  });

  test('contact is a tighter, stiffer version of LIGHT for physical magnetism', () => {
    const compose = RITUAL_SHOTS.LIGHT_COMPOSE;
    const contact = RITUAL_SHOTS.LIGHT_CONTACT;
    expect(contact.stiffness).toBeGreaterThan(compose.stiffness);
    expect(Math.abs(contact.cig!.screen[0] - contact.lighter!.screen[0])).toBeLessThan(.05);
    expect(Math.abs(contact.cig!.screen[1] - contact.lighter!.screen[1])).toBeLessThan(.06);
  });

  test('SMOKE gives the cigarette the hero frame and sends lighter fully away', () => {
    const smoke = RITUAL_SHOTS.SMOKE_HERO;
    expect(smoke.cig!.scale).toBeGreaterThan(1);
    expect(smoke.lighter!.screen[0]).toBeGreaterThan(1);
    expect(smoke.lighter!.scale).toBeLessThan(.5);
    expect(smoke.ashtray).toBeUndefined();
  });

  test('ashtray enters only for the ending choreography', () => {
    expect(RITUAL_SHOTS.OPENING.ashtray).toBeUndefined();
    expect(RITUAL_SHOTS.PICK_OBJECT.ashtray).toBeUndefined();
    expect(RITUAL_SHOTS.STRIKE_CLOSEUP.ashtray).toBeUndefined();
    expect(RITUAL_SHOTS.LIGHT_COMPOSE.ashtray).toBeUndefined();
    expect(RITUAL_SHOTS.SMOKE_HERO.ashtray).toBeUndefined();
    expect(RITUAL_SHOTS.STUB_REVEAL.ashtray).toBeDefined();
    expect(RITUAL_SHOTS.STUB_CONTACT.ashtray).toBeDefined();
  });
});
