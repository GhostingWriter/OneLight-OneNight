// 仪式链导演：PICK → STRIKE → LIGHT → SMOKE → STUB → ARCHIVE
// 输入 = 手势事件 + 每帧 tick；输出 = 舞台指令 + UI 提示文案
import { CigState, initialCig, light, inhaleStart, inhaleEnd, tick, flick, stubOut } from '../domain/cigarette';
import { LighterState, strike as strikeLighter } from '../domain/lighter';
import { CigSpec, LighterSpec } from '../domain/types';
import { DEV_UNLIMITED_SMOKING } from './ritualEconomy';

export type StagePhase = 'PICK' | 'STRIKE' | 'LIGHT' | 'SMOKE' | 'STUB' | 'ARCHIVE';

export interface DirectorDeps {
  cigSpec: CigSpec;
  lighterSpec: LighterSpec;
  initialLighter: LighterState;   // 存档中的打火机磨损状态（耐久跨仪式持续）
  rand?: () => number;            // 可注入随机源（测试确定性）
  onHint: (text: string) => void;
  onPhase: (p: StagePhase) => void;
  onFinish: (result: { cig: CigState; seconds: number }) => void;
}

export class Director {
  phase: StagePhase;       // 类字段初始化器入构造函数（ES2022 类字段真机不支持，全项目禁用）
  cig: CigState;
  lighter: LighterState;
  lighterLit: boolean;     // 打火机火苗是否在燃
  inhaling: boolean;
  private startTs: number;
  private lighterLitSince: number;

  constructor(private deps: DirectorDeps) {
    this.phase = 'PICK';
    this.cig = initialCig;
    this.lighterLit = false;
    this.inhaling = false;
    this.startTs = 0;
    this.lighterLitSince = 0;
    this.lighter = deps.initialLighter;
    this.enter('PICK');
  }

  private enter(p: StagePhase) {
    this.phase = p;
    this.deps.onPhase(p);
    const hints: Record<StagePhase, string> = {
      PICK: '选好烟了。拿出打火机',
      STRIKE: '在火石轮上快速上滑 · 搓出火来',
      LIGHT: '把烟凑近火苗，按住吸气点燃',
      SMOKE: '按住 · 深吸一口\n轻点 · 弹灰\n滑向烟灰缸 · 掐灭',
      STUB: '在烟灰缸里按住旋转 · 掐灭它',
      ARCHIVE: '今天的额度用完了，早点休息。',
    };
    this.deps.onHint(hints[p]);
  }

  /** 手势事件入口 */
  onGesture(g: { kind: string; dx?: number; dy?: number }) {
    switch (this.phase) {
      case 'PICK':
        if (g.kind === 'flick' || g.kind === 'strike') this.enter('STRIKE');
        break;
      case 'STRIKE':
        if (g.kind === 'strike') this.doStrike();
        break;
      case 'LIGHT':
        if (g.kind === 'inhale-start') {
          this.cig = light(this.cig);
          this.inhaling = true;
          this.extinguishLighterAfterFill();
          this.enter('SMOKE');
          this.startTs = Date.now();
        }
        break;
      case 'SMOKE':
        if (g.kind === 'inhale-start' && this.cig.phase === 'burning') {
          this.cig = inhaleStart(this.cig); this.inhaling = true;
        }
        if (g.kind === 'inhale-end') { this.cig = inhaleEnd(this.cig); this.inhaling = false; }
        if (g.kind === 'flick') this.doFlick();
        if (g.kind === 'exhale') { /* 吐烟方向由页面取 dx/dy 交给 FX */ }
        if (g.kind === 'strike' || (g.kind === 'exhale' && (g.dy === undefined ? 0 : g.dy) > 120)) this.enter('STUB');   // ?? 真机不支持，手写兜底
        break;
      case 'STUB':
        if (g.kind === 'inhale-start') {
          this.cig = stubOut(this.cig);
          this.enter('ARCHIVE');
          this.deps.onFinish({ cig: this.cig, seconds: Math.round((Date.now() - this.startTs) / 1000) });
        }
        break;
    }
  }

  private doStrike() {
    const r = strikeLighter(this.deps.lighterSpec, this.lighter, 0 /* P0 车内 windLevel=0 */, this.deps.rand);
    this.lighter = r.state;
    // 开发放量：打火机不磨损（油/火石/寿命每次搓火后回满），避免开发期频繁测试耗尽
    if (DEV_UNLIMITED_SMOKING) {
      this.lighter = { specId: this.lighter.specId, strikes: this.deps.lighterSpec.maxStrikes, oil: 100, flint: 100, dead: false };
    }
    if (r.ok) { this.lighterLit = true; this.lighterLitSince = Date.now(); this.enter('LIGHT'); }
    else if (!r.sparked) {
      this.deps.onHint('打火机没火了——回仓库换一个或加点油');   // 油尽/石尽/报废：有别于搓空（可继续重试）
    }
    // 失败：停在 STRIKE；失败时页面仍触发火星 FX（搓空也有火花）
  }

  private extinguishLighterAfterFill() { this.lighterLit = false; }

  private doFlick() { /* 结果由页面读取 director.cig 前后差值驱动灰屑 FX */ }

  /** 每帧推进（页面循环调用） */
  frame(dtSec: number) {
    if (this.phase === 'SMOKE' || this.phase === 'LIGHT') {
      this.cig = tick(this.cig, this.deps.cigSpec, dtSec);
      if (this.cig.phase === 'burnt') {
        this.inhaling = false;
        this.enter('ARCHIVE');
        this.deps.onFinish({ cig: this.cig, seconds: Math.round((Date.now() - this.startTs) / 1000) });
      }
    }
    // 火苗 3 秒未点烟自熄：回搓轮（点不着就得再搓，仪式感）
    if (this.phase === 'LIGHT' && Date.now() - this.lighterLitSince > 3000) {
      this.lighterLit = false;
      this.enter('STRIKE');
    }
  }

  flickAsh(): number {
    const before = this.cig.ashSegments;
    this.cig = flick(this.cig).state;
    return before - this.cig.ashSegments;
  }
}
