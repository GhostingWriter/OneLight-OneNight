import { initialInventory, buyCig, consumeCig, buyLighter, setActive } from '../miniprogram/src/domain/inventory';

test('初始库存：默认打火机 + 白桥无限（配额款不进库存）', () => {
  const inv = initialInventory();
  expect(inv.lighters.map((l) => l.specId)).toEqual(['bluebox']);
  expect(inv.cigCounts['baiqiao']).toBeUndefined();
});

test('烟票买烟：扣票计数，抽special款消耗库存', () => {
  let inv = initialInventory();
  const r = buyCig(inv, 'yehang', 3)!;
  expect(r.tickets).toBe(0);
  expect(r.inventory.cigCounts['yehang']).toBe(1);
  expect(buyCig(r.inventory, 'yehang', 1)).toBeNull();          // 票不够
  const r2 = consumeCig(r.inventory, 'yehang')!;
  expect(r2.cigCounts['yehang']).toBe(0);
  expect(consumeCig(r2, 'yehang')).toBeNull();                   // 没货
});

test('烟票买煤油机并切换激活', () => {
  let inv = initialInventory();
  const r = buyLighter(inv, 'brass', 7)!;
  expect(r.tickets).toBe(0);
  const inv2 = setActive(r.inventory, 'brass');
  expect(inv2.activeLighterId).toBe('brass');
  expect(setActive(r.inventory, 'brass')).toEqual(r.inventory);  // 未拥有不可激活
});
