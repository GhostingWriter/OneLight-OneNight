// 虚构品牌目录。命名与真实烟草品牌无关；模型 ID 与 glb/ 源文件一一对应。
import { CigSpec, LighterSpec } from './types';

export const CIGARETTES: CigSpec[] = [
  {
    id: 'baiqiao', name: '白桥', rarity: 'common', ticketCost: 0,
    burnMinutes: 6, puffAccel: 8, ashSegments: 4,
    smokeDensity: 0.4, smokeTint: [0.82, 0.84, 0.88], filterColor: '#6b4d92',   // 深紫罗兰滤嘴（用户参考截图定色，偏浅被否过一次）
    blurb: '便利店的桥头堡，没有惊喜也没有背叛。每日配额默认款。',
  },
  {
    id: 'yehang', name: '夜航', rarity: 'rare', ticketCost: 3,
    burnMinutes: 7, puffAccel: 7, ashSegments: 5,
    smokeDensity: 0.75, smokeTint: [0.62, 0.68, 0.82], filterColor: '#2c3444',
    blurb: '后半夜航班的舷窗色，烟灰白而紧，一口顶三口。',
  },
  {
    id: 'yuanshan', name: '远山', rarity: 'epic', ticketCost: 5,
    burnMinutes: 9, puffAccel: 6, ashSegments: 6,
    smokeDensity: 1.0, smokeTint: [0.55, 0.58, 0.66], filterColor: '#3a4438',
    blurb: '慢燃款，一根能陪你到天亮。图鉴里的山尖。',
  },
];

export const LIGHTERS: LighterSpec[] = [
  {
    id: 'lighter1', name: '星盘合金', kind: 'kerosene', ticketCost: 0,
    maxStrikes: 0, windImmune: true,
    blurb: '深灰合金嵌着一枚金色星盘，长柄一抬，火从夜色里醒来。',
  },
  {
    id: 'lighter2', name: '银色经典', kind: 'kerosene', ticketCost: 3,
    maxStrikes: 0, windImmune: true,
    blurb: '圆角银壳保留最熟悉的比例，拉丝表面把车窗微光收成一线。',
  },
  {
    id: 'lighter3', name: '切面合金', kind: 'kerosene', ticketCost: 5,
    maxStrikes: 0, windImmune: true,
    blurb: '深色机身削出利落切面，边线接住火光，正面仍旧克制。',
  },
  {
    id: 'lighter4', name: '铜芯旧火', kind: 'kerosene', ticketCost: 6,
    maxStrikes: 0, windImmune: true,
    blurb: '老式铜壳、滚花火筒，像从工具箱底翻出的可靠旧物。',
  },
  {
    id: 'brass', name: '黄铜信使', kind: 'kerosene', ticketCost: 7,
    maxStrikes: 0, windImmune: true,
    blurb: '铬钢竹刻壳，黄铜芯。翻盖一声叮，防风孔里那簇火不怕车窗漏风。',
  },
  {
    id: 'engraved', name: '雕花款', kind: 'kerosene', ticketCost: 8,
    maxStrikes: 0, windImmune: true,
    blurb: '金色卷草沿四边起伏，中央留白等一行只属于你的刻字。',
  },
];

export const SCENES = [
  {
    id: 'car-rainy-night', name: '深夜车内',
    windLevel: 0,
    envTint: '#1a1410',        // 仪表盘暖橙
    ambient: '雨打车顶，电台白噪',
    openingCopy: '凌晨的城市睡了，雨刷还没停。',
    sound: 'car-rain.mp3',
  },
];

export const cigById = (id: string): CigSpec => {
  const hit = CIGARETTES.find((c) => c.id === id);
  if (!hit) { console.warn('catalog miss, falling back:', id); return CIGARETTES[0]; }
  return hit;
};
export const lighterById = (id: string): LighterSpec => {
  const hit = LIGHTERS.find((l) => l.id === id);
  if (!hit) { console.warn('catalog miss, falling back:', id); return LIGHTERS[0]; }
  return hit;
};
