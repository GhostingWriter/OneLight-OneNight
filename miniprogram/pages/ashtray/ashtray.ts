import { ensureSettled } from '../../src/game/context';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';
import { AshEntry } from '../../src/domain/persist';
import { deriveHomeMode } from '../../src/ui/homeMode';
import { DEV_UNLIMITED_SMOKING } from '../../src/game/ritualEconomy';
import { modelBootstrapRoute } from '../../src/ui/lighterPresentation';

type ViewEntry = AshEntry & { cigName: string; lighterName: string; sceneName: string; when: string; time: string; duration: string; filterColor: string };

Page({
  data: { statusBarH: 20, entries: [] as ViewEntry[], recent: [] as ViewEntry[], groups: [] as any[], detail: null as ViewEntry | null, detailRows: [] as Array<{ label: string; value: string }>, actionLabel: '回到今晚', canStart: false, activeCigId: 'baiqiao', activeLighterId: 'lighter1' },

  async onShow() {
    const d = await ensureSettled();
    const win = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    const entries = [...d.ashtray].reverse().map((e) => {
      const cig = cigById(e.cigId);
      const date = new Date(e.ts);
      const time = date.toTimeString().slice(0, 5);
      return {
        ...e, cigName: cig.name, filterColor: cig.filterColor,
        lighterName: lighterById(e.lighterId).name,
        sceneName: (SCENES.find((s) => s.id === e.sceneId) || { name: '—' }).name,
        when: e.day + ' · ' + time, time: time,
        duration: e.seconds >= 60 ? Math.floor(e.seconds / 60) + '分' + e.seconds % 60 + '秒' : e.seconds + '秒',
      } as ViewEntry;
    });
    const grouped: any[] = [];
    entries.forEach((entry) => {
      let group = grouped[grouped.length - 1];
      if (!group || group.day !== entry.day) { group = { day: entry.day, items: [] }; grouped.push(group); }
      group.items.push(entry);
    });
    const home = deriveHomeMode(d, DEV_UNLIMITED_SMOKING);
    this.setData({
      statusBarH: win.statusBarHeight || 20, entries: entries, recent: entries.slice(0, 5), groups: grouped,
      actionLabel: home.canStart ? '开始今晚' : '回到今晚', canStart: home.canStart,
      activeCigId: d.inventory.activeCigId, activeLighterId: d.inventory.activeLighterId,
    });
  },
  openEntry(e: any) {
    const ts = Number(e.currentTarget.dataset.ts);
    const item = this.data.entries.find((entry: ViewEntry) => entry.ts === ts);
    if (item) this.setData({
      detail: item,
      detailRows: [
        { label: '取火', value: item.lighterName },
        { label: '场景', value: item.sceneName },
        { label: '口数', value: item.puffs + ' 口' },
        { label: '停留', value: item.duration },
      ],
    });
  },
  closeDetail() { this.setData({ detail: null, detailRows: [] }); },
  startOrHome() {
    if (this.data.canStart) return wx.navigateTo({ url: modelBootstrapRoute(this.data.activeLighterId, this.data.activeCigId) });
    const pages = getCurrentPages();
    if (pages.length > 1) wx.navigateBack(); else wx.reLaunch({ url: '/pages/index/index' });
  },
});
