// 仓库（P0 简版）：烟票兑换 + 激活 + 打火机加油（P0 免费加油，P1 接经济）
import { ensureSettled, store } from '../../src/game/context';
import { DEV_UNLIMITED_SMOKING } from '../../src/game/ritualEconomy';
import { CIGARETTES, LIGHTERS, cigById, lighterById } from '../../src/domain/catalog';
import { buyCig, buyLighter, setActive, grantCig, grantLighter } from '../../src/domain/inventory';
import { refuel, replaceFlint, newLighter } from '../../src/domain/lighter';

Page({
  data: {
    tickets: 0,
    cigs: [] as any[],
    lighters: [] as any[],
    // R2-C 纯 UI 状态：双 Tab + 详情弹层
    tab: 'cig' as 'cig' | 'ltr',
    detail: null as { kind: string; [k: string]: any } | null,
  },

  async onShow() { await this.refresh(); },

  async refresh() {
    const d = await ensureSettled();
    this.setData({
      tickets: d.quota.tickets,
      cigs: CIGARETTES.map((c) => ({
        ...c,
        count: c.ticketCost > 0 ? d.inventory.cigCounts[c.id] || 0 : '∞',
          selected: d.inventory.activeCigId === c.id,
          selectable: c.ticketCost === 0 || (d.inventory.cigCounts[c.id] || 0) > 0 || d.quota.tickets >= c.ticketCost || DEV_UNLIMITED_SMOKING,
      })),
      lighters: LIGHTERS.map((l) => {
        const owned = d.inventory.lighters.find((x) => x.specId === l.id);
        return {
          ...l,
          owned: !!owned,
          dead: owned ? owned.dead : false,
          actionText: d.inventory.activeLighterId === l.id ? '使用中' : owned ? '换上' : `${l.ticketCost} 票`,
          selected: d.inventory.activeLighterId === l.id,
          // 放量期未拥有也可直取（真机新档 0 票要能换装看新模型）
          selectable: !!owned || d.quota.tickets >= l.ticketCost || DEV_UNLIMITED_SMOKING,
          cost: l.ticketCost,
          statusText: owned
            ? l.kind === 'disposable'
              ? `剩 ${Math.max(0, l.maxStrikes - owned.strikes)} 次${owned.dead ? ' · 已报废' : ''}`
              : `油 ${Math.round(owned.oil)}% · 石 ${Math.round(owned.flint)}%`
            : `未拥有 · ${l.ticketCost} 烟票`,
        };
      }),
    });
  },

  async pickCig(e: any) {
    const id = e.currentTarget.dataset.id as string;
    const d = await ensureSettled();
    const spec = cigById(id);
    if (spec.ticketCost === 0 || (d.inventory.cigCounts[id] || 0) > 0) {
      await store.mutate((x) => ({ ...x, inventory: { ...x.inventory, activeCigId: id } }));
    } else if (DEV_UNLIMITED_SMOKING) {
      // 放量：测试期不扣票直接发放并选中（真机新档 0 票也能试全款）
      await store.mutate((x) => ({ ...x, inventory: { ...grantCig(x.inventory, id), activeCigId: id } }));
    } else {
      const r = buyCig(d.inventory, id, d.quota.tickets);
      if (!r) return wx.showToast({ title: '烟票不够，忍几天', icon: 'none' });
      await store.mutate((x) => ({ ...x, inventory: r.inventory, quota: { ...x.quota, tickets: r.tickets } }));
    }
    await this.refresh();
  },

  async pickLighter(e: any) {
    const id = e.currentTarget.dataset.id as string;
    const d = await ensureSettled();
    if (d.inventory.lighters.some((l) => l.specId === id)) {
      await store.mutate((x) => ({ ...x, inventory: setActive(x.inventory, id) }));
    } else if (DEV_UNLIMITED_SMOKING) {
      // 放量：测试期不扣票直接发放+激活（上线前随 DEV_UNLIMITED_SMOKING 一并回 false）
      await store.mutate((x) => ({ ...x, inventory: grantLighter(x.inventory, id) }));
    } else {
      const r = buyLighter(d.inventory, id, d.quota.tickets);
      if (!r) return wx.showToast({ title: '烟票不够，忍几天', icon: 'none' });
      await store.mutate((x) => ({ ...x, inventory: r.inventory, quota: { ...x.quota, tickets: r.tickets } }));
    }
    await this.refresh();
  },

  async refuel(e: any) {
    const id = e.currentTarget.dataset.id as string;
    await store.mutate((x) => ({
      ...x,
      inventory: {
        ...x.inventory,
        lighters: x.inventory.lighters.map((l) => (l.specId === id ? replaceFlint(refuel(l)) : l)),
      },
    }));
    wx.showToast({ title: '油满石新', icon: 'none' });
    await this.refresh();
  },

  // 一次性打火机报废后免费再拿一个（P0 防死锁；P1 接经济收紧）
  async newDisposable(e: any) {
    const id = e.currentTarget.dataset.id as string;
    await store.mutate((x) => ({
      ...x,
      inventory: { ...x.inventory, lighters: x.inventory.lighters.map((l) => (l.specId === id ? newLighter(lighterById(id)) : l)) },
    }));
    wx.showToast({ title: '老板又递来一个', icon: 'none' });
    await this.refresh();
  },

  // —— R2-C 纯 UI：Tab 切换 + 卡片详情弹层（不含任何业务逻辑） ——
  switchTab(e: any) {
    const t = e.currentTarget.dataset.tab as string;
    if (t === 'cig' || t === 'ltr') this.setData({ tab: t });
  },

  openDetail(e: any) {
    const kind = e.currentTarget.dataset.kind as string;
    const id = e.currentTarget.dataset.id as string;
    const list = kind === 'ltr' ? this.data.lighters : this.data.cigs;
    const item = list.find((x) => x.id === id);
    if (item) this.setData({ detail: { kind: kind, ...item } });
  },

  closeDetail() {
    this.setData({ detail: null });
  },
});
