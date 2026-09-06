import { SaveData, GameStore, StorageAdapter } from '../miniprogram/src/domain/persist';

function memAdapter(): StorageAdapter & { map: Map<string, any> } {
  const map = new Map<string, any>();
  return { map, async get(k) { return map.get(k) ?? null; }, async set(k, v) { map.set(k, v); } };
}

test('空存档返回默认档（含年龄未确认）', async () => {
  const store = new GameStore(memAdapter());
  const d = await store.load();
  expect(d.version).toBe(1);
  expect(d.ageConfirmed).toBe(false);
  expect(d.quota.tickets).toBe(0);
  expect(d.ashtray).toEqual([]);
});

test('保存后可读回，烟灰缸追加条目', async () => {
  const ad = memAdapter();
  const store = new GameStore(ad);
  const d = await store.load();
  const entry = { day: '2026-09-01', ts: Date.now(), cigId: 'yehang', lighterId: 'brass',
                  puffs: 6, seconds: 320, sceneId: 'car-rainy-night' };
  d.ashtray.push(entry);
  await store.save(d);
  const d2 = await new GameStore(ad).load();
  expect(d2.ashtray).toHaveLength(1);
  expect(d2.ashtray[0].cigId).toBe('yehang');
  expect(d2.ashtray[0].endedEarly).toBeUndefined();
  expect(d2.version).toBe(1);
});

test('未来版本存档触发迁移钩子而非崩溃', async () => {
  const ad = memAdapter();
  await ad.set('jiegehuo_save', { version: 99, garbage: true });
  const store = new GameStore(ad);
  const d = await store.load();
  expect(d.version).toBe(1); // 回退默认档并待写回
});

test('并发 mutate 串行化，两个变更都生效', async () => {
  const store = new GameStore(memAdapter());
  const p1 = store.mutate((d) => ({ ...d, ageConfirmed: true }));
  const p2 = store.mutate((d) => ({ ...d, settings: { ...d.settings, soundOn: false } }));
  await Promise.all([p1, p2]);
  const d = await store.load();
  expect(d.ageConfirmed).toBe(true);
  expect(d.settings.soundOn).toBe(false);
});

test('旧蓝盒存档迁移到 lighter1，库存与历史记录不留悬空 ID', async () => {
  const ad = memAdapter();
  await ad.set('jiegehuo_save', {
    version: 1,
    ageConfirmed: true,
    inventory: {
      cigCounts: {}, activeCigId: 'baiqiao', activeLighterId: 'bluebox',
      lighters: [{ specId: 'bluebox', strikes: 53, oil: 0, flint: 0, dead: true }],
    },
    ashtray: [{ day: '2026-09-01', ts: 1, cigId: 'baiqiao', lighterId: 'bluebox', puffs: 1, seconds: 10, sceneId: 'car-rainy-night' }],
  });
  const d = await new GameStore(ad).load();
  expect(d.inventory.activeLighterId).toBe('lighter1');
  expect(d.inventory.lighters).toEqual([{ specId: 'lighter1', strikes: 0, oil: 100, flint: 100, dead: false }]);
  expect(d.ashtray[0].lighterId).toBe('lighter1');
});
