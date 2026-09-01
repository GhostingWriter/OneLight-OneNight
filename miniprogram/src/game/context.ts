// 全局存档上下文：App 级单例，页面共享
import { GameStore, SaveData } from '../domain/persist';
import { wxStorage } from '../storage/wxStorage';
import { settle } from '../domain/quota';

export const store = new GameStore(wxStorage);

/** 进入任意页面先调：跨天结算（克制发烟票）后返回最新存档 */
export async function ensureSettled(): Promise<SaveData> {
  const d = await store.load();
  const quota = settle(d.quota, Date.now());
  if (quota === d.quota) return d;
  // 在 mutate 内重算：load 到 mutate 执行之间存档可能已被变更，不能用陈旧快照覆盖
  return store.mutate((x) => ({ ...x, quota: settle(x.quota, Date.now()) }));
}
