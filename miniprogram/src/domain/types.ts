// 烟支参数规格（驱动渲染表现与会话时长）
export interface CigSpec {
  id: string;
  name: string;
  rarity: 'common' | 'rare' | 'epic';
  ticketCost: number;        // 0 = 每日配额默认款，不消耗库存
  burnMinutes: number;       // 静置烧完的总时长
  puffAccel: number;         // 吸气时燃烧加速倍率
  ashSegments: number;       // 烟灰分节数上限
  smokeDensity: number;      // 0-1 吐烟粒子密度系数
  smokeTint: [number, number, number]; // 吐烟色调 RGB 0-1
  filterColor: string;       // 滤嘴色（css 色，渲染映射用）
  blurb: string;             // 图鉴文案
}

export interface LighterSpec {
  id: string;
  name: string;
  kind: 'disposable' | 'kerosene';
  ticketCost: number;
  maxStrikes: number;        // 一次性打火机寿命次数
  windImmune: boolean;       // 煤油防风机为 true
  blurb: string;
}
