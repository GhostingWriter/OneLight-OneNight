const fake2dCtx = {
  createRadialGradient: () => ({ addColorStop() {} }),
  fillRect() {},
};
const g = Function('return this')() as any;
g.wx = {
  createOffscreenCanvas: () => ({ width: 64, height: 64, getContext: () => fake2dCtx }),
};

import { FlameEffect, FLAME_VISUAL } from '../miniprogram/src/render/flameEffect';

describe('FlameEffect', () => {
  it('starts hidden, follows the wick and uses restrained lighter scale', () => {
    const effect = new FlameEffect();
    expect(effect.group.name).toBe('runtimeFlame');
    expect(effect.group.visible).toBe(false);
    expect(FLAME_VISUAL.height).toBeLessThan(.30);
    expect(FLAME_VISUAL.width).toBeLessThan(.18);

    effect.update({ x: 1, y: 2, z: 3 } as any, 1 / 60, true);
    expect(effect.group.visible).toBe(true);
    expect(effect.group.position.x).toBeCloseTo(1);
    expect(effect.group.position.y).toBeCloseTo(2);
    expect(effect.group.position.z).toBeCloseTo(3.012);
    expect((effect as any).bodyMaterial.uniforms.uPower.value).toBeGreaterThan(0);
    expect(Math.abs(effect.group.rotation.z)).toBeLessThanOrEqual(FLAME_VISUAL.swayRadians);
  });

  it('contains a blue core and fully hides after extinction', () => {
    const effect = new FlameEffect();
    const shader = (effect as any).bodyMaterial.fragmentShader as string;
    expect(shader).toContain('vec3(0.18, 0.52, 1.0)');
    effect.update({ x: 0, y: 0, z: 0 } as any, .05, true);
    for (let i = 0; i < 8; i++) effect.update({ x: 0, y: 0, z: 0 } as any, .05, false);
    expect(effect.group.visible).toBe(false);
    expect((effect as any).bodyMaterial.uniforms.uPower.value).toBe(0);
  });
});
