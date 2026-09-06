// 进入仪式时的配额/库存消耗（原子性由单进程单页保证，P0 本地档）
// 已知潜伏问题（暂不修）：useQuota 内部 settle 的是 ensureSettled 返回的快照，与
// ensureSettled 曾有的陈旧快照同类；因仪式页单实例且入场已校验，此处可接受。
import { ensureSettled, store } from './context';
import { useQuota } from '../domain/quota';
import { consumeCig } from '../domain/inventory';

// 开发放量开关：true = 每日一支的配额限制与库存消耗全部短路（开发期频繁测试用）。
// 上线前必须改回 false，否则正式用户不受每日一支限制。
export const DEV_UNLIMITED_SMOKING = false;

export async function consumeQuotaForRitual(cigId: string): Promise<boolean> {
  if (DEV_UNLIMITED_SMOKING) return true;   // 放量：不扣配额/库存、不写档
  const save = await ensureSettled();
  if (cigId === 'baiqiao') {
    const quota = useQuota(save.quota, Date.now());
    if (!quota) return false;
    await store.mutate((d) => ({ ...d, quota }));
    return true;
  }
  const inv = consumeCig(save.inventory, cigId);
  if (!inv) return false;
  await store.mutate((d) => ({ ...d, inventory: inv }));
  return true;
}
