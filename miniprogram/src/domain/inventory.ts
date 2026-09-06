// 库存：配额默认款（白桥）不计数；special 款按支数；打火机按个体状态
import { LighterState } from './lighter';
import { newLighter } from './lighter';
import { cigById, lighterById } from './catalog';

export interface Inventory {
  cigCounts: Record<string, number>;
  lighters: LighterState[];
  activeCigId: string;       // 本次仪式选定的烟款
  activeLighterId: string;
}

export function initialInventory(): Inventory {
  return {
    cigCounts: {},
    lighters: [newLighter(lighterById('lighter1'))],
    activeCigId: 'baiqiao',
    activeLighterId: 'lighter1',
  };
}

export function buyCig(inv: Inventory, specId: string, tickets: number)
  : { inventory: Inventory; tickets: number } | null {
  const spec = cigById(specId);
  if (spec.ticketCost <= 0 || tickets < spec.ticketCost) return null;
  return {
    inventory: { ...inv, cigCounts: { ...inv.cigCounts, [specId]: (inv.cigCounts[specId] || 0) + 1 } },
    tickets: tickets - spec.ticketCost,
  };
}

export function consumeCig(inv: Inventory, specId: string): Inventory | null {
  const n = inv.cigCounts[specId] || 0;
  if (specId === 'baiqiao') return inv;      // 配额款由 quota 管控，不走库存
  if (n <= 0) return null;
  return { ...inv, cigCounts: { ...inv.cigCounts, [specId]: n - 1 } };
}

export function buyLighter(inv: Inventory, specId: string, tickets: number)
  : { inventory: Inventory; tickets: number } | null {
  const spec = lighterById(specId);
  if (spec.ticketCost <= 0 || tickets < spec.ticketCost) return null;
  if (inv.lighters.some((l) => l.specId === specId)) return null;   // 已拥有
  return {
    inventory: { ...inv, lighters: [...inv.lighters, newLighter(spec)], activeLighterId: specId },
    tickets: tickets - spec.ticketCost,
  };
}

// 测试放量发放（DEV_UNLIMITED_SMOKING 配套）：不验票不扣票。打火机顺带激活（换装即所得）
export function grantLighter(inv: Inventory, specId: string): Inventory {
  const spec = lighterById(specId);
  const owned = inv.lighters.some((l) => l.specId === specId);
  return {
    ...inv,
    lighters: owned ? inv.lighters : [...inv.lighters, newLighter(spec)],
    activeLighterId: specId,
  };
}

// 测试放量发放：烟支 +1 支（不在此处动 activeCigId——选中语义归 UI 层 mutate）
export function grantCig(inv: Inventory, specId: string): Inventory {
  return { ...inv, cigCounts: { ...inv.cigCounts, [specId]: (inv.cigCounts[specId] || 0) + 1 } };
}

export function setActive(inv: Inventory, lighterId: string): Inventory {
  if (!inv.lighters.some((l) => l.specId === lighterId)) return inv;
  return { ...inv, activeLighterId: lighterId };
}
