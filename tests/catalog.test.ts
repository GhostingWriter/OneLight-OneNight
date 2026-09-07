import { LIGHTERS } from '../miniprogram/src/domain/catalog';
import { modelBootstrapRoute, posterForLighter } from '../miniprogram/src/ui/lighterPresentation';
import { posterForCigarette } from '../miniprogram/src/ui/cigarettePresentation';

test('打火机目录使用优化后的六款模型', () => {
  const ids = LIGHTERS.map((item) => item.id);
  expect(ids).toEqual(['lighter1', 'lighter2', 'lighter3', 'lighter4', 'brass', 'engraved']);
  expect(ids).not.toContain('bluebox');
  expect(LIGHTERS.map((item) => item.name)).not.toEqual(expect.arrayContaining(['银鳞', '黑曜守夜']));
  for (const id of ids) {
    expect(posterForLighter(id)).toMatch(/\/assets\/ui\/.*\.png$/);
    expect(modelBootstrapRoute(id, 'baiqiao')).toBe(`/pkg-model-${id}/asset/asset?cigId=baiqiao`);
  }
  expect(['baiqiao', 'yehang', 'yuanshan'].map(posterForCigarette)).toEqual([
    '/assets/ui/pack-baiqiao.png', '/assets/ui/pack-yehang.png', '/assets/ui/pack-yuanshan.png',
  ]);
});
