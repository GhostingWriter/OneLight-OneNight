import { SaveData } from '../domain/persist';

export type HomeMode = 'ready' | 'quota-used' | 'cig-unavailable' | 'lighter-unavailable';
export type HomeAction = 'start' | 'ashtray' | 'cig-locker' | 'lighter-locker';

export interface HomePresentation {
  mode: HomeMode;
  action: HomeAction;
  label: string;
  copy: string;
  canStart: boolean;
}

export function deriveHomeMode(save: SaveData, unlimited = false): HomePresentation {
  // 真机评审模式必须允许连续进入仪式，不受当天额度、库存或打火机磨损阻断。
  if (unlimited) {
    return { mode: 'ready', action: 'start', label: '开始今晚', copy: '烟和火都在。慢一点。', canStart: true };
  }
  if (save.quota.dayUsed) {
    return { mode: 'quota-used', action: 'ashtray', label: '查看今晚烟蒂', copy: '今晚已经点过火了。余烬还在。', canStart: false };
  }
  const cigId = save.inventory.activeCigId;
  if (cigId !== 'baiqiao' && (save.inventory.cigCounts[cigId] || 0) <= 0) {
    return { mode: 'cig-unavailable', action: 'cig-locker', label: '去选一支', copy: '这一格空了，换一支再开始。', canStart: false };
  }
  const lighter = save.inventory.lighters.find((item) => item.specId === save.inventory.activeLighterId);
  if (!lighter || lighter.dead || lighter.oil <= 0 || lighter.flint <= 0) {
    return { mode: 'lighter-unavailable', action: 'lighter-locker', label: '去换火 · 加油', copy: '火已经熄了，先照看打火机。', canStart: false };
  }
  return { mode: 'ready', action: 'start', label: '开始今晚', copy: '烟和火都在。慢一点。', canStart: true };
}
