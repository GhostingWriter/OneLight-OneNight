// 仪式导演 V2：只接受语义动作；触摸手势与兜底按钮都在页面层转换为同一协议。
import { CigState, initialCig, light, inhaleStart, inhaleEnd, tick, flick, stubOut } from '../domain/cigarette';
import { LighterState, strike as strikeLighter } from '../domain/lighter';
import { CigSpec, LighterSpec } from '../domain/types';
import { DEV_UNLIMITED_SMOKING } from './ritualEconomy';

export type StagePhase = 'PICK' | 'STRIKE' | 'LIGHT' | 'SMOKE' | 'STUB' | 'ARCHIVE';
export type FinishReason = 'stubbed' | 'burned-out' | 'ended-early';

export type RitualAction =
  | { type: 'pickLighter' }
  | { type: 'strike' }
  | { type: 'lightStart' }
  | { type: 'lightCommit' }
  | { type: 'inhaleStart' }
  | { type: 'inhaleEnd' }
  | { type: 'flickAsh' }
  | { type: 'exhale'; dx: number; dy: number }
  | { type: 'beginStub' }
  | { type: 'stubTurn'; radians: number }
  | { type: 'stubCommit' };

export interface RitualActionResult {
  accepted: boolean;
  ashDropped?: number;
}

export interface DirectorFinish {
  cig: CigState;
  seconds: number;
  reason: FinishReason;
  endedEarly: boolean;
}

export interface DirectorDeps {
  cigSpec: CigSpec;
  lighterSpec: LighterSpec;
  initialLighter: LighterState;
  rand?: () => number;
  onHint: (text: string) => void;
  onPhase: (p: StagePhase) => void;
  onFinish: (result: DirectorFinish) => void;
}

export class Director {
  phase: StagePhase;
  cig: CigState;
  lighter: LighterState;
  lighterLit: boolean;
  inhaling: boolean;
  stubTurn: number;
  private startTs: number;
  private lighterLitSince: number;
  private finished: boolean;

  constructor(private deps: DirectorDeps) {
    this.phase = 'PICK';
    this.cig = initialCig;
    this.lighter = deps.initialLighter;
    this.lighterLit = false;
    this.inhaling = false;
    this.stubTurn = 0;
    this.startTs = 0;
    this.lighterLitSince = 0;
    this.finished = false;
    this.enter('PICK');
  }

  private enter(phase: StagePhase) {
    this.phase = phase;
    this.deps.onPhase(phase);
    const hints: Record<StagePhase, string> = {
      PICK: '碰一下打火机，把它拿到手边',
      STRIKE: '从火石轮向上快速划过',
      LIGHT: '把烟头拖近火苗，停一会儿',
      SMOKE: '短点弹灰 · 按住吸气 · 松开呼出',
      STUB: '把烟放进烟灰缸，按住熄灭',
      ARCHIVE: '火熄了，今晚留下一个句号',
    };
    this.deps.onHint(hints[phase]);
  }

  onAction(action: RitualAction): RitualActionResult {
    if (this.finished || this.phase === 'ARCHIVE') return { accepted: false };
    if (this.phase === 'PICK') {
      if (action.type !== 'pickLighter') return { accepted: false };
      this.enter('STRIKE');
      return { accepted: true };
    }
    if (this.phase === 'STRIKE') {
      if (action.type !== 'strike') return { accepted: false };
      this.doStrike();
      return { accepted: true };
    }
    if (this.phase === 'LIGHT') {
      if (action.type === 'lightStart') return { accepted: true };
      if (action.type !== 'lightCommit') return { accepted: false };
      this.cig = light(this.cig);
      // Lighting is not an inhale. Keeping this false prevents the just-lit
      // cigarette from getting stuck in an artificial held-breath state.
      this.inhaling = false;
      this.lighterLit = false;
      this.startTs = Date.now();
      this.enter('SMOKE');
      return { accepted: true };
    }
    if (this.phase === 'SMOKE') {
      if (action.type === 'inhaleStart' && this.cig.phase === 'burning') {
        this.cig = inhaleStart(this.cig);
        this.inhaling = true;
        return { accepted: true };
      }
      if (action.type === 'inhaleEnd') {
        this.cig = inhaleEnd(this.cig);
        this.inhaling = false;
        return { accepted: true };
      }
      if (action.type === 'flickAsh') {
        const before = this.cig.ashSegments;
        this.cig = flick(this.cig).state;
        return { accepted: true, ashDropped: before - this.cig.ashSegments };
      }
      if (action.type === 'exhale') return { accepted: true };
      if (action.type === 'beginStub') {
        this.inhaling = false;
        this.cig = inhaleEnd(this.cig);
        this.stubTurn = 0;
        this.enter('STUB');
        return { accepted: true };
      }
      return { accepted: false };
    }
    if (this.phase === 'STUB') {
      if (action.type === 'stubTurn') {
        this.stubTurn += Math.abs(action.radians);
        return { accepted: true };
      }
      if (action.type === 'stubCommit') {
        if (this.stubTurn < Math.PI) return { accepted: false };
        this.cig = stubOut(this.cig);
        this.finish('stubbed');
        return { accepted: true };
      }
    }
    return { accepted: false };
  }

  finishEarly(): boolean {
    if (this.finished || (this.phase !== 'SMOKE' && this.phase !== 'STUB')) return false;
    this.cig = inhaleEnd(this.cig);
    this.cig = stubOut(this.cig);
    this.inhaling = false;
    this.finish('ended-early');
    return true;
  }

  private doStrike() {
    const result = strikeLighter(this.deps.lighterSpec, this.lighter, 0, this.deps.rand);
    this.lighter = result.state;
    if (DEV_UNLIMITED_SMOKING) {
      this.lighter = { specId: this.lighter.specId, strikes: this.deps.lighterSpec.maxStrikes, oil: 100, flint: 100, dead: false };
    }
    if (result.ok) {
      this.lighterLit = true;
      this.lighterLitSince = Date.now();
      this.enter('LIGHT');
    } else if (!result.sparked) {
      this.deps.onHint('打火机没火了——回藏品室换一只或加油');
    }
  }

  private finish(reason: FinishReason) {
    if (this.finished) return;
    this.finished = true;
    this.inhaling = false;
    this.lighterLit = false;
    this.enter('ARCHIVE');
    const elapsed = this.startTs > 0 ? Math.round((Date.now() - this.startTs) / 1000) : 0;
    this.deps.onFinish({ cig: this.cig, seconds: Math.max(0, elapsed), reason: reason, endedEarly: reason === 'ended-early' });
  }

  frame(dtSec: number) {
    if (this.phase === 'SMOKE' || this.phase === 'LIGHT') {
      this.cig = tick(this.cig, this.deps.cigSpec, dtSec);
      if (this.cig.phase === 'burnt') this.finish('burned-out');
    }
    if (this.phase === 'LIGHT' && Date.now() - this.lighterLitSince > 3000) {
      this.lighterLit = false;
      this.enter('STRIKE');
    }
  }
}
