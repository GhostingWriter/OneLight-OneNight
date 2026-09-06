import { LIGHTERS } from '../miniprogram/src/domain/catalog';
import { posterForLighter } from '../miniprogram/src/ui/lighterPresentation';

test('打火机目录移除蓝盒并映射 4 个新源模型', () => {
  const ids = LIGHTERS.map((item) => item.id);
  expect(ids).toEqual(['lighter1', 'lighter2', 'lighter3', 'lighter4', 'brass']);
  expect(ids).not.toContain('bluebox');
  for (const id of ids) expect(posterForLighter(id)).toMatch(/\/assets\/ui\/.*\.webp$/);
});
