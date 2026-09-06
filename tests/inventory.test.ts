import { initialInventory, buyCig, consumeCig, buyLighter, setActive, grantLighter, grantCig } from '../miniprogram/src/domain/inventory';

test('初始库存：默认打火机 + 白桥无限（配额款不进库存）', () => {
  const inv = initialInventory();
  expect(inv.lighters.map((l) => l.specId)).toEqual(['lighter1']);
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

describe('加固', () => {
  test('未拥有打火机 setActive 返回原引用（同一对象，未变）', () => {
    const inv = initialInventory();
    expect(setActive(inv, 'brass')).toBe(inv);
  });

  test('consumeCig 白桥（配额款）返回原引用', () => {
    const inv = initialInventory();
    expect(consumeCig(inv, 'baiqiao')).toBe(inv);
  });

  test('buyCig 配额款不可购买（即使票充足）', () => {
    expect(buyCig(initialInventory(), 'baiqiao', 99)).toBeNull();
  });

  test('buyLighter 已拥有同款 → null', () => {
    const r = buyLighter(initialInventory(), 'brass', 7)!;
    expect(r.inventory.lighters.filter((l) => l.specId === 'brass')).toHaveLength(1);
    expect(buyLighter(r.inventory, 'brass', 7)).toBeNull();
  });

  test('grantLighter：0 票发放并激活，重复发放不产生重复个体', () => {
    const inv = initialInventory();   // 无票也能拿（放量语义，验票在调用方）
    const g = grantLighter(inv, 'brass');
    expect(g.activeLighterId).toBe('brass');
    expect(g.lighters.filter((l) => l.specId === 'brass')).toHaveLength(1);
    const g2 = grantLighter(g, 'brass');
    expect(g2.lighters.filter((l) => l.specId === 'brass')).toHaveLength(1);
    expect(g2.activeLighterId).toBe('brass');
  });

  test('grantCig：计数 +1，不触碰 activeCigId（选中语义归 UI 层）', () => {
    let inv = initialInventory();
    inv = grantCig(inv, 'yuanshan');
    inv = grantCig(inv, 'yuanshan');
    expect(inv.cigCounts['yuanshan']).toBe(2);
    expect(inv.activeCigId).toBe('baiqiao');
  });
});
