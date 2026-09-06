import { defaultSave } from '../miniprogram/src/domain/persist';
import { deriveHomeMode } from '../miniprogram/src/ui/homeMode';
import { newLighter } from '../miniprogram/src/domain/lighter';
import { lighterById } from '../miniprogram/src/domain/catalog';

test('首页 ready 状态给出唯一开始动作', () => {
  const save = defaultSave();
  save.ageConfirmed = true;
  expect(deriveHomeMode(save)).toMatchObject({ mode: 'ready', action: 'start', canStart: true });
});

test('配额已用优先进入今晚烟蒂', () => {
  const save = defaultSave(); save.quota.dayUsed = true;
  expect(deriveHomeMode(save)).toMatchObject({ mode: 'quota-used', action: 'ashtray' });
});

test('特殊烟缺货与打火机耗尽都返回明确恢复动作', () => {
  const save = defaultSave(); save.inventory.activeCigId = 'yehang';
  expect(deriveHomeMode(save)).toMatchObject({ mode: 'cig-unavailable', action: 'cig-locker' });
  save.inventory.activeCigId = 'baiqiao';
  save.inventory.lighters = [{ ...newLighter(lighterById('lighter1')), oil: 0 }];
  expect(deriveHomeMode(save)).toMatchObject({ mode: 'lighter-unavailable', action: 'lighter-locker' });
});
