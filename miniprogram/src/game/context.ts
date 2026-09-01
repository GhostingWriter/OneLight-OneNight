// 全局存档上下文：App 级单例，页面共享
import { GameStore, SaveData } from '../domain/persist';
import { wxStorage } from '../storage/wxStorage';
import { settle } from '../domain/quota';

export const store = new GameStore(wxStorage);

/** 进入任意页面先调：跨天结算（克制发烟票）后返回最新存档 */
export async function ensureSettled(): Promise<SaveData> {
  const d = await store.load();
  const quota = settle(d.quota, Date.now());
  if (quota !== d.quota) return store.mutate((x) => ({ ...x, quota }));
  return d;
}
