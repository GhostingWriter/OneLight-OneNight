// 电子烟灰缸：每根烟的墓志铭
import { ensureSettled } from '../../src/game/context';
import { cigById, lighterById, SCENES } from '../../src/domain/catalog';
import { AshEntry } from '../../src/domain/persist';

Page({
  data: { entries: [] as Array<AshEntry & { cigName: string; lighterName: string; sceneName: string; when: string; duration: string }> },

  async onShow() {
    const d = await ensureSettled();
    this.setData({
      entries: [...d.ashtray].reverse().map((e) => ({
        ...e,
        cigName: cigById(e.cigId).name,
        lighterName: lighterById(e.lighterId).name,
        sceneName: (SCENES.find((s) => s.id === e.sceneId) || { name: '—' }).name,
        when: `${e.day} ${new Date(e.ts).toTimeString().slice(0, 5)}`,
        duration: e.seconds >= 60 ? `${Math.floor(e.seconds / 60)}分${e.seconds % 60}秒` : `${e.seconds}秒`,
      })),
    });
  },
});
