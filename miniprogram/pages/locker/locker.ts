import { ensureSettled, store } from '../../src/game/context';
import { DEV_UNLIMITED_SMOKING } from '../../src/game/ritualEconomy';
import { CIGARETTES, LIGHTERS, cigById, lighterById } from '../../src/domain/catalog';
import { buyCig, buyLighter, setActive, grantCig, grantLighter } from '../../src/domain/inventory';
import { refuel, replaceFlint, newLighter } from '../../src/domain/lighter';
import { posterForLighter } from '../../src/ui/lighterPresentation';
import { posterForCigarette } from '../../src/ui/cigarettePresentation';

const rarityLabel = (r: string) => r === 'epic' ? '史诗' : r === 'rare' ? '稀有' : '日常';

Page({
  data: {
    statusBarH: 20, tickets: 0, cigs: [] as any[], lighters: [] as any[],
    tab: 'cig' as 'cig' | 'ltr', focus: null as any, infoOpen: false,
    infoTitle: '', infoCopy: '', infoRows: [] as Array<{ label: string; value: string }>,
    tiltX: 0, tiltY: 0,
  },
  focusId: '',
  stageOrigin: null as { x: number; y: number } | null,

  /** Poster "把玩": drag tilts the cutout in perspective, release springs back.
   * Real 3D rotation needs the GLB, which only its package page can read on
   * real devices — the tilt keeps the cabinet interactive without that. */
  onStageTouchStart(e: any) {
    if (this.data.tab !== 'ltr') return;
    const t = e.touches && e.touches[0];
    if (t) this.stageOrigin = { x: t.clientX || t.x || 0, y: t.clientY || t.y || 0 };
  },
  onStageTouchMove(e: any) {
    const origin = this.stageOrigin;
    if (!origin) return;
    const t = e.touches && e.touches[0];
    if (!t) return;
    const dx = Math.max(-70, Math.min(70, (t.clientX || t.x || 0) - origin.x));
    const dy = Math.max(-70, Math.min(70, (t.clientY || t.y || 0) - origin.y));
    this.setData({ tiltY: Math.round(dx * 0.34), tiltX: Math.round(dy * -0.24) });
  },
  onStageTouchEnd() {
    this.stageOrigin = null;
    this.setData({ tiltX: 0, tiltY: 0 });
  },

  onLoad(query: any) {
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const tab = query && query.tab === 'ltr' ? 'ltr' : 'cig';
    this.setData({ statusBarH: win.statusBarHeight || 20, tab: tab });
  },
  async onShow() { await this.refresh(); },

  async refresh() {
    const d = await ensureSettled();
    const cigs = CIGARETTES.map((c) => {
      const count = c.ticketCost > 0 ? d.inventory.cigCounts[c.id] || 0 : -1;
      const selected = d.inventory.activeCigId === c.id;
      const owned = c.ticketCost === 0 || count > 0;
      const shortfall = Math.max(0, c.ticketCost - d.quota.tickets);
      const disabled = selected && owned ? true : (!owned && d.quota.tickets < c.ticketCost);
      let actionLabel = selected && owned ? '正在使用' : owned ? '选用这支' : '兑换 · ' + c.ticketCost + ' 烟票';
      if (!owned && shortfall > 0) actionLabel = '还差 ' + shortfall + ' 张烟票';
      return {
        ...c, kind: 'cig', poster: posterForCigarette(c.id), count: count, selected: selected, owned: owned,
        badge: rarityLabel(c.rarity), statusText: c.ticketCost === 0 ? '每日配额' : '库存 ' + count,
        actionLabel: actionLabel,
        actionDisabled: disabled,
      };
    });
    const lighters = LIGHTERS.map((l) => {
      const state = d.inventory.lighters.find((x) => x.specId === l.id);
      const owned = !!state;
      const selected = d.inventory.activeLighterId === l.id;
      const exhausted = state ? state.dead || state.oil <= 0 || state.flint <= 0 : false;
      let status = '未拥有 · ' + l.ticketCost + ' 烟票';
      if (state) status = l.kind === 'disposable' ? '剩 ' + Math.max(0, l.maxStrikes - state.strikes) + ' 次' : '油 ' + Math.round(state.oil) + '% · 石 ' + Math.round(state.flint) + '%';
      let label = owned ? (selected ? '正在使用' : '换上这只') : '兑换 · ' + l.ticketCost + ' 烟票';
      if (state && exhausted) label = l.kind === 'disposable' ? '再拿一个' : '加油并换石';
      const shortfall = Math.max(0, l.ticketCost - d.quota.tickets);
      if (!owned && shortfall > 0) label = '还差 ' + shortfall + ' 张烟票';
      return {
        ...l, kind: 'ltr', poster: posterForLighter(l.id), owned: owned, selected: selected, exhausted: exhausted,
        state: state || null, badge: l.kind === 'kerosene' ? '煤油防风' : '一次性', statusText: status,
        actionLabel: label,
        actionDisabled: owned && selected && !exhausted ? true : (!owned && d.quota.tickets < l.ticketCost),
      };
    });
    this.setData({ tickets: d.quota.tickets, cigs: cigs, lighters: lighters });
    const active = this.data.tab === 'cig' ? d.inventory.activeCigId : d.inventory.activeLighterId;
    this.applyFocus(this.focusId || active, cigs, lighters);
  },

  applyFocus(id: string, cigs?: any[], lighters?: any[]) {
    const list = this.data.tab === 'cig' ? (cigs || this.data.cigs) : (lighters || this.data.lighters);
    const item = list.find((x: any) => x.id === id) || list[0] || null;
    this.focusId = item ? item.id : '';
    this.setData({
      focus: item,
      infoOpen: false,
      infoTitle: item ? String(item.name || '') : '',
      infoCopy: item ? String(item.blurb || '') : '',
      infoRows: [],
    });
  },
  switchTab(e: any) {
    const tab = e.currentTarget.dataset.tab;
    if (tab !== 'cig' && tab !== 'ltr') return;
    this.focusId = '';
    this.setData({ tab: tab }, () => {
      const list = tab === 'cig' ? this.data.cigs : this.data.lighters;
      const selected = list.find((x: any) => x.selected) || list[0];
      this.applyFocus(selected ? selected.id : '');
    });
  },
  focusItem(e: any) { this.applyFocus(e.currentTarget.dataset.id); },
  showInfo() {
    const item = this.data.focus;
    if (!item) return;
    this.setData({
      infoOpen: true,
      infoRows: [
        { label: '类别', value: item.badge },
        { label: '状态', value: item.statusText },
        { label: '票价', value: item.ticketCost === 0 ? '无需烟票' : item.ticketCost + ' 烟票' },
        item.kind === 'cig' ? { label: '燃烧', value: item.burnMinutes + ' 分钟' } : { label: '防风', value: item.windImmune ? '可以' : '不可以' },
      ],
    });
  },
  closeInfo() { this.setData({ infoOpen: false }); },

  async primaryAction() {
    const item = this.data.focus;
    if (!item || item.actionDisabled) return;
    if (item.kind === 'cig') await this.chooseCig(item.id);
    else await this.chooseLighter(item.id);
    await this.refresh();
  },
  async chooseCig(id: string) {
    const d = await ensureSettled();
    const spec = cigById(id);
    if (spec.ticketCost === 0 || (d.inventory.cigCounts[id] || 0) > 0) {
      await store.mutate((x) => ({ ...x, inventory: { ...x.inventory, activeCigId: id } }));
    } else if (DEV_UNLIMITED_SMOKING) {
      await store.mutate((x) => ({ ...x, inventory: { ...grantCig(x.inventory, id), activeCigId: id } }));
    } else {
      const result = buyCig(d.inventory, id, d.quota.tickets);
      if (!result) { wx.showToast({ title: '烟票不够，忍几天', icon: 'none' }); return; }
      await store.mutate((x) => ({ ...x, inventory: { ...result.inventory, activeCigId: id }, quota: { ...x.quota, tickets: result.tickets } }));
    }
    this.focusId = id;
  },
  async chooseLighter(id: string) {
    const d = await ensureSettled();
    const spec = lighterById(id);
    const state = d.inventory.lighters.find((item) => item.specId === id);
    if (state && (state.dead || state.oil <= 0 || state.flint <= 0)) {
      if (spec.kind === 'disposable') {
        await store.mutate((x) => ({ ...x, inventory: { ...x.inventory, lighters: x.inventory.lighters.map((l) => l.specId === id ? newLighter(spec) : l) } }));
        wx.showToast({ title: '老板又递来一个', icon: 'none' });
      } else {
        await store.mutate((x) => ({ ...x, inventory: { ...x.inventory, lighters: x.inventory.lighters.map((l) => l.specId === id ? replaceFlint(refuel(l)) : l), activeLighterId: id } }));
        wx.showToast({ title: '油满石新', icon: 'none' });
      }
    } else if (state) {
      await store.mutate((x) => ({ ...x, inventory: setActive(x.inventory, id) }));
    } else if (DEV_UNLIMITED_SMOKING) {
      await store.mutate((x) => ({ ...x, inventory: grantLighter(x.inventory, id) }));
    } else {
      const result = buyLighter(d.inventory, id, d.quota.tickets);
      if (!result) { wx.showToast({ title: '烟票不够，忍几天', icon: 'none' }); return; }
      await store.mutate((x) => ({ ...x, inventory: result.inventory, quota: { ...x.quota, tickets: result.tickets } }));
    }
    this.focusId = id;
  },

  /** Automation-only selector: exercise a model package without depending on ticket balance. */
  async debugSelectLighter(id: string) {
    if (!LIGHTERS.some((item) => item.id === id)) throw new Error('unknown lighter: ' + id);
    await store.mutate((x) => ({ ...x, inventory: grantLighter(x.inventory, id) }));
    this.focusId = id;
    await this.refresh();
  },

  pickCig(e: any) { this.focusId = e.currentTarget.dataset.id; return this.chooseCig(this.focusId).then(() => this.refresh()); },
  pickLighter(e: any) { this.focusId = e.currentTarget.dataset.id; return this.chooseLighter(this.focusId).then(() => this.refresh()); },
  refuel(e: any) { this.focusId = e.currentTarget.dataset.id; return this.chooseLighter(this.focusId).then(() => this.refresh()); },
  newDisposable(e: any) { this.focusId = e.currentTarget.dataset.id; return this.chooseLighter(this.focusId).then(() => this.refresh()); },
});
