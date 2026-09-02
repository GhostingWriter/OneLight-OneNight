// particleCore 单元测试（node 环境，无需 GL：ShaderMaterial/uniforms 均为纯 JS）
// 注意：tests/ 目录无法直接 resolve three-platformize（依赖装在 miniprogram/node_modules），
// 故仅相对导入 particleCore（其内部可正常解析），并用鸭子类型对象代替 THREE.Vector3。
const fake2dCtx = {
  createRadialGradient: () => ({ addColorStop() {} }),
  fillRect() {},
};
// jest node 环境运行时存在全局对象，但 tsconfig types 未含 node 类型，故用 Function 取之
const g = Function('return this')() as any;
g.wx = {
  createOffscreenCanvas: () => ({ getContext: () => fake2dCtx }),
};

import { ParticleSystem } from '../miniprogram/src/render/particleCore';

const v3 = (x: number, y: number, z: number) => ({ x, y, z } as any);
const cfg = (max = 4) => ({ // 1 = THREE.NormalBlending
  max, blending: 1 as any, colorA: 0xcfd2d8, colorB: 0x6a6e78,
  opacity: 0.35, scaleStart: 6, scaleEnd: 42, turbulence: 0.5, gravity: -0.35,
});

describe('ParticleSystem', () => {
  it('(a) 初始属性：birth=-1e6（视为早已死亡）、life=1', () => {
    const ps = new ParticleSystem(cfg(4));
    const a = (ps as any).attrs;
    for (let i = 0; i < 4; i++) {
      expect(a.birth[i]).toBe(-1e6);
      expect(a.life[i]).toBe(1);
    }
  });

  it('(b) spawn 写入槽 0 且游标前进到 1', () => {
    const ps = new ParticleSystem(cfg(4));
    ps.spawn(v3(1, 2, 3), v3(0, 0.6, 0), 4, 0.8);
    const a = (ps as any).attrs;
    expect([a.pos[0], a.pos[1], a.pos[2]]).toEqual([1, 2, 3]); // 整数在 Float32 下精确
    expect(a.vel[0]).toBe(0);
    expect(a.vel[1]).toBeCloseTo(0.6); // Float32Array 存储有精度舍入
    expect(a.vel[2]).toBe(0);
    expect(a.life[0]).toBe(4);
    expect(a.size[0]).toBeCloseTo(0.8);
    expect(a.birth[0]).toBeGreaterThanOrEqual(0);
    expect(a.seed[0]).toBeGreaterThanOrEqual(0);
    expect((ps as any).cursor).toBe(1);
  });

  it('(c) max 次 spawn 后游标回绕到 0，再 spawn 覆盖最旧槽位', () => {
    const ps = new ParticleSystem(cfg(3));
    for (let i = 0; i < 3; i++) ps.spawn(v3(i, i, i), v3(0, 1, 0), 1, 1);
    expect((ps as any).cursor).toBe(0);
    ps.spawn(v3(9, 9, 9), v3(0, 1, 0), 1, 1); // 第 4 次落回槽 0，覆盖最旧粒子
    const a = (ps as any).attrs;
    expect([a.pos[0], a.pos[1], a.pos[2]]).toEqual([9, 9, 9]);
  });

  it('(d) update(dt) 单调推进 uTime，spawn 的 birth 取自同一时钟', () => {
    const ps = new ParticleSystem(cfg(4));
    expect((ps as any).mat.uniforms.uTime.value).toBe(0);
    ps.update(0.5);
    expect((ps as any).mat.uniforms.uTime.value).toBeCloseTo(0.5);
    ps.update(0.25);
    expect((ps as any).mat.uniforms.uTime.value).toBeCloseTo(0.75);
    ps.spawn(v3(1, 2, 3), v3(0, 0.6, 0), 4, 0.8);
    expect((ps as any).attrs.birth[0]).toBeCloseTo(0.75); // 单调时钟：birth=当前粒子时间，与 Date.now 解耦
  });

  it('(e) setWind(1,2) 反映到 uWind uniform', () => {
    const ps = new ParticleSystem(cfg(4));
    ps.setWind(1, 2);
    const w = (ps as any).mat.uniforms.uWind.value;
    expect(w.x).toBe(1);
    expect(w.y).toBe(2);
  });

  it('(f) setSizeFactor 设置 uSizeFactor（默认 300）', () => {
    const ps = new ParticleSystem(cfg(4));
    expect((ps as any).mat.uniforms.uSizeFactor.value).toBe(300);
    ps.setSizeFactor(888.5);
    expect((ps as any).mat.uniforms.uSizeFactor.value).toBe(888.5);
  });

  it('(g) setColors 更新 uColorA/uColorB uniform', () => {
    const ps = new ParticleSystem(cfg(4));
    ps.setColors(0x112233, 0x445566);
    const a = (ps as any).mat.uniforms.uColorA.value;
    const b = (ps as any).mat.uniforms.uColorB.value;
    expect(a.r).toBeCloseTo(0x11 / 255); // 本版 Color.setHex 为原生 /255，无色彩管理转换
    expect(a.g).toBeCloseTo(0x22 / 255);
    expect(a.b).toBeCloseTo(0x33 / 255);
    expect(b.r).toBeCloseTo(0x44 / 255);
    expect(b.g).toBeCloseTo(0x55 / 255);
    expect(b.b).toBeCloseTo(0x66 / 255);
  });
});
