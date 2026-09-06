// 存档：单一 key、版本化；wx 实现经适配器注入，领域层保持纯净
import { QuotaState, freshQuota } from './quota';
import { Inventory, initialInventory } from './inventory';
import { LIGHTERS, lighterById } from './catalog';
import { newLighter } from './lighter';

export interface AshEntry {
  day: string; ts: number; cigId: string; lighterId: string;
  puffs: number; seconds: number; sceneId: string; giftedBy?: string;
  endedEarly?: boolean;       // 旧记录缺省为完整结束；可选字段保持 v1 存档向后兼容
}

export interface SaveData {
  version: 1;
  ageConfirmed: boolean;
  quota: QuotaState;
  inventory: Inventory;
  ashtray: AshEntry[];
  settings: { soundOn: boolean };
}

export interface StorageAdapter {
  get(key: string): Promise<any | null>;
  set(key: string, value: unknown): Promise<void>;
}

const KEY = 'jiegehuo_save';

export function defaultSave(now = Date.now()): SaveData {
  return {
    version: 1,
    ageConfirmed: false,
    quota: freshQuota(now),
    inventory: initialInventory(),
    ashtray: [],
    settings: { soundOn: true },
  };
}

export class GameStore {
  private cache: SaveData | null;   // 类字段初始化器是 ES2022 语法，IDE 产物不降级，真机 SyntaxError——一律入构造函数
  private chain: Promise<unknown>;
  constructor(private adapter: StorageAdapter) {
    this.cache = null;
    this.chain = Promise.resolve();
  }

  async load(): Promise<SaveData> {
    if (this.cache) return this.cache;
    const raw = await this.adapter.get(KEY);
    // 未知版本：丢弃旧档回默认（P0 只有 v1；未来版本在 defaultSave 前插入迁移链）
    if (raw && raw.version === 1) this.cache = normalizeV1(raw);
    else this.cache = defaultSave();
    return this.cache!;
  }

  async save(d: SaveData): Promise<void> {
    this.cache = d;
    await this.adapter.set(KEY, d);
  }

  /** 串行化所有变更：防止同一 tick 内并发 mutate 丢更新 */
  mutate(fn: (d: SaveData) => SaveData): Promise<SaveData> {
    const next = this.chain.then(async () => {
      const d = fn(await this.load());
      await this.save(d);
      return d;
    });
    this.chain = next.catch(() => undefined);
    return next;
  }
}

/** Keep v1 saves usable after removing the old bluebox catalog entry. */
function normalizeV1(raw: any): SaveData {
  const base = defaultSave();
  const known = new Set(LIGHTERS.map((item) => item.id));
  const sourceInventory = raw.inventory || {};
  const sourceLighters = Array.isArray(sourceInventory.lighters) ? sourceInventory.lighters : [];
  const normalized: any[] = [];
  const seen = new Set<string>();

  for (const state of sourceLighters) {
    if (!state || typeof state.specId !== 'string') continue;
    const id = state.specId === 'bluebox' ? 'lighter1' : state.specId;
    if (!known.has(id) || seen.has(id)) continue;
    seen.add(id);
    normalized.push(state.specId === 'bluebox'
      ? newLighter(lighterById(id))
      : { ...newLighter(lighterById(id)), ...state, specId: id });
  }

  let activeLighterId = sourceInventory.activeLighterId === 'bluebox'
    ? 'lighter1'
    : sourceInventory.activeLighterId;
  if (!known.has(activeLighterId)) activeLighterId = 'lighter1';
  if (!seen.has(activeLighterId)) normalized.push(newLighter(lighterById(activeLighterId)));

  const ashtray = Array.isArray(raw.ashtray) ? raw.ashtray.map((entry: any) => (
    entry && entry.lighterId === 'bluebox' ? { ...entry, lighterId: 'lighter1' } : entry
  )) : [];

  return {
    ...base,
    ...raw,
    version: 1,
    quota: { ...base.quota, ...(raw.quota || {}) },
    inventory: {
      ...base.inventory,
      ...sourceInventory,
      lighters: normalized,
      activeLighterId: activeLighterId,
    },
    ashtray: ashtray,
    settings: { ...base.settings, ...(raw.settings || {}) },
  };
}
