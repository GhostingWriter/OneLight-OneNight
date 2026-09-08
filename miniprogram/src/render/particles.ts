// 粒子系统编队：一个 RitualFX 持有全部子系统，按状态机事件驱动
import * as THREE from 'three-platformize';
import { ParticleSystem, getSmokePuffTexture, getFlameCoreTexture } from './particleCore';
import { CigSpec } from '../domain/types';
import { SmokeRibbon } from './smokeRibbon';
import { FlameEffect } from './flameEffect';

const EXHALE_COLOR_B = 0x7a7e88;

export class RitualFX {
  sideStream: ParticleSystem;
  smokeRibbon: SmokeRibbon;
  exhale: ParticleSystem;
  flame: ParticleSystem;
  flameBody: FlameEffect;
  sparks: ParticleSystem;
  ash: ParticleSystem;

  constructor() {
    this.flameAcc = 0;
    this.sideStreamAcc = 0;
    this.flameRequested = false;
    this.flameOrigin = new THREE.Vector3();
    this.power = 1;
    this.ribbonRequested = false;
    this.ribbonOrigin = new THREE.Vector3();
    this.smokeRibbon = new SmokeRibbon();
    this.flameBody = new FlameEffect();
    this.sideStream = new ParticleSystem({
      max: 24, blending: THREE.NormalBlending,
      colorA: 0xc8ccd2, colorB: 0x747780, opacity: 0.030,
      scaleStart: .50, scaleEnd: 2.15, turbulence: 0.10, gravity: -0.22,
      tex: getSmokePuffTexture(),
    });
    this.exhale = new ParticleSystem({
      max: 260, blending: THREE.NormalBlending,
      colorA: 0xd8dae0, colorB: EXHALE_COLOR_B, opacity: 0.23,
      scaleStart: 2.6, scaleEnd: 20, turbulence: 0.38, gravity: -0.20,
      tex: getSmokePuffTexture(),
    });
    this.flame = new ParticleSystem({
      max: 18, blending: THREE.AdditiveBlending,
      colorA: 0xfff2b0, colorB: 0xff6718, opacity: 0.55,
      scaleStart: 0.11, scaleEnd: 0.04, turbulence: 0.06, gravity: -0.05,
      spin: 0, stretch: 0.30, tex: getFlameCoreTexture(),
    });
    this.sparks = new ParticleSystem({
      max: 90, blending: THREE.AdditiveBlending,
      colorA: 0xffe9a8, colorB: 0xff9040, opacity: 0.95,
      scaleStart: 5, scaleEnd: 1, turbulence: 0.15, gravity: 0.6,
    });
    this.ash = new ParticleSystem({
      max: 150, blending: THREE.NormalBlending,
      colorA: 0xa8a49a, colorB: 0x6f6b62, opacity: 0.80,
      scaleStart: 4, scaleEnd: 2, turbulence: 0.25, gravity: 1.2,
    });
    this.sideStream.points.renderOrder = 0;
    this.exhale.points.renderOrder = 0;
    this.ash.points.renderOrder = 0;
    this.flame.points.renderOrder = 1;
    this.sparks.points.renderOrder = 1;
  }

  addTo(scene: THREE.Scene) {
    this.smokeRibbon.addTo(scene);
    this.flameBody.addTo(scene);
    for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) scene.add(p.points);
  }

  setSizeFactor(px: number) {
    for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) p.setSizeFactor(px);
  }

  update(dtSec?: number) {
    const dt = dtSec === undefined ? 1 / 60 : dtSec;
    this.smokeRibbon.update(this.ribbonOrigin, dt, this.ribbonRequested, this.power);
    this.ribbonRequested = false;
    this.flameBody.update(this.flameOrigin, dt, this.flameRequested);
    this.flameRequested = false;
    for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) p.update(dt);
  }

  setPower(p: number) { this.power = p; }

  /** Thin ribbon is the spine; very occasional soft puffs provide volume. */
  emitSideStream(emberTip: THREE.Vector3, dtSec: number) {
    this.ribbonOrigin.copy(emberTip);
    this.ribbonRequested = true;
    this.sideStreamAcc += dtSec * 1.15 * this.power;
    while (this.sideStreamAcc >= 1) {
      const pos = emberTip.clone().add(new THREE.Vector3((Math.random() - .5) * .025, .04, .03));
      this.sideStream.spawn(
        pos,
        new THREE.Vector3((Math.random() - .5) * .025, .11 + Math.random() * .05, (Math.random() - .5) * .018),
        1.8 + Math.random() * .7,
        .32 + Math.random() * .16,
      );
      this.sideStreamAcc -= 1;
    }
  }

  emitExhale(mouth: THREE.Vector3, dir: THREE.Vector3, spec: CigSpec, strength: number) {
    const n = Math.round((16 + 30 * spec.smokeDensity * strength) * this.power);
    for (let i = 0; i < n; i++) {
      const jitter = new THREE.Vector3((Math.random() - 0.5) * 0.17, (Math.random() - 0.5) * 0.09, (Math.random() - 0.5) * 0.11);
      this.exhale.spawn(mouth,
        dir.clone().multiplyScalar(0.62 + Math.random() * 0.30).add(jitter),
        2.1 + Math.random() * 1.2, 0.50 + Math.random() * 0.30);
    }
    const [r, g, b] = spec.smokeTint;
    this.exhale.setColors(new THREE.Color(r, g, b).getHex(), EXHALE_COLOR_B);
  }

  emitFlame(wick: THREE.Vector3, dtSec: number) {
    this.flameOrigin.copy(wick);
    this.flameRequested = true;
    this.flameAcc += dtSec * 5 * this.power;
    while (this.flameAcc >= 1) {
      this.flame.spawn(wick,
        new THREE.Vector3((Math.random() - 0.5) * 0.07, 0.30 + Math.random() * 0.18, (Math.random() - 0.5) * 0.03),
        0.14 + Math.random() * 0.10, 0.36 + Math.random() * 0.24);
      this.flameAcc -= 1;
    }
  }

  emitSparks(wheel: THREE.Vector3) {
    for (let i = 0; i < 14; i++) {
      this.sparks.spawn(wheel,
        new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.9, (Math.random() - 0.5) * 0.4),
        0.3 + Math.random() * 0.25, 0.5 + Math.random() * 0.5);
    }
  }

  emitAshFall(tip: THREE.Vector3, dropped: number) {
    for (let s = 0; s < dropped; s++) {
      for (let i = 0; i < 10; i++) {
        this.ash.spawn(tip,
          new THREE.Vector3((Math.random() - 0.5) * 0.5, -0.2 + Math.random() * 0.3, (Math.random() - 0.5) * 0.3),
          0.9 + Math.random() * 0.6, 0.6 + Math.random() * 0.6);
      }
    }
  }

  dispose() {
    this.smokeRibbon.dispose();
    this.flameBody.dispose();
    for (const p of [this.sideStream, this.exhale, this.flame, this.sparks, this.ash]) p.dispose();
  }

  private flameAcc: number;
  private sideStreamAcc: number;
  private flameRequested: boolean;
  private flameOrigin: THREE.Vector3;
  private power: number;
  private ribbonRequested: boolean;
  private ribbonOrigin: THREE.Vector3;
}
