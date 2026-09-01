import { smokingDay, settle, useQuota, QuotaState } from '../miniprogram/src/domain/quota';

const D = (s: string) => new Date(s).getTime();

describe('smokingDay（凌晨4点为一天的分界）', () => {
  test('03:59 属于前一天', () => {
    expect(smokingDay(D('2026-09-01T03:59:00'))).toBe('2026-08-31');
  });
  test('04:00 属于当天', () => {
    expect(smokingDay(D('2026-09-01T04:00:00'))).toBe('2026-09-01');
  });
});

const base: QuotaState = { currentDay: '2026-09-01', dayUsed: false, tickets: 0, restraintStreak: 0 };

describe('settle（跨天结算）', () => {
  test('同一天不结算', () => {
    expect(settle(base, D('2026-09-01T12:00:00'))).toEqual(base);
  });
  test('连续日未抽：+1 烟票，连忍+1', () => {
    const r = settle(base, D('2026-09-02T04:00:00'));
    expect(r).toEqual({ currentDay: '2026-09-02', dayUsed: false, tickets: 1, restraintStreak: 1 });
  });
  test('连续日已抽：无票，连忍清零', () => {
    const r = settle({ ...base, dayUsed: true }, D('2026-09-02T04:00:00'));
    expect(r).toEqual({ currentDay: '2026-09-02', dayUsed: false, tickets: 0, restraintStreak: 0 });
  });
  test('缺席多天：不发烟票（防挂机薅），连忍清零', () => {
    const r = settle(base, D('2026-09-05T10:00:00'));
    expect(r).toEqual({ currentDay: '2026-09-05', dayUsed: false, tickets: 0, restraintStreak: 0 });
  });
});

describe('useQuota', () => {
  test('当日首次领取成功并标记', () => {
    const r = useQuota(base, D('2026-09-01T21:00:00'))!;
    expect(r.dayUsed).toBe(true);
  });
  test('当日第二次返回 null', () => {
    expect(useQuota({ ...base, dayUsed: true }, D('2026-09-01T22:00:00'))).toBeNull();
  });
});
