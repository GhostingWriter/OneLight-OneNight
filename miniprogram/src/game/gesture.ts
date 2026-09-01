// 手势分类器：仪式页唯一输入层，纯函数。
// 「按住吸气」不由 classify 判定：页面在 touchstart 后起 200ms 定时器，
// 定时器回调时用 isStationary 检查（位移 < 12px 即视为按住开始吸气）；
// 松手时若处于按住态 → inhale-end。classify 只负责触摸结束时刻的离散手势。
export interface TouchSample { x: number; y: number; t: number }
export type Gesture =
  | { kind: 'strike' }                                  // 快速上滑（搓轮）
  | { kind: 'exhale'; dx: number; dy: number }          // 滑动离开 = 吐烟
  | { kind: 'flick' };                                  // 轻点 = 弹灰

export function classify(samples: TouchSample[]): Gesture {
  if (samples.length < 2) return { kind: 'flick' };
  const a = samples[0], b = samples[samples.length - 1];
  const dt = b.t - a.t;
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dt < 120 && dist < 12) return { kind: 'flick' };
  // strike 要求陡峭上滑：横向偏移小于纵向位移的一半；明显的斜向滑动归为 exhale
  if (dy < -150 && dt < 350 && Math.abs(dx) * 2 < Math.abs(dy)) return { kind: 'strike' };
  if (dist > 30) return { kind: 'exhale', dx, dy };
  return { kind: 'flick' };  // 其余情形（含按住后的松手，由页面 holding 态接管）
}

/** 按住检测：样本时程 ≥ windowMs 且位移小于阈值（页面定时器回调使用） */
export function isStationary(samples: TouchSample[], windowMs: number, thresholdPx = 12): boolean {
  if (samples.length < 2) return true;
  const a = samples[0], b = samples[samples.length - 1];
  return (b.t - a.t) >= windowMs && Math.hypot(b.x - a.x, b.y - a.y) < thresholdPx;
}
