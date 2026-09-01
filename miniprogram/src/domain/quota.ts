// 每日配额：每天 1 根，凌晨 4:00 为分界；克制奖励：在场日未抽 +1 烟票
export interface QuotaState {
  currentDay: string;      // YYYY-MM-DD（吸烟日历日）
  dayUsed: boolean;        // 当日配额是否已用
  tickets: number;         // 烟票余额
  restraintStreak: number; // 连续克制天数
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const RESET_HOUR = 4;

const pad = (n: number) => (n < 10 ? '0' + n : '' + n);

export function smokingDay(ts: number): string {
  const d = new Date(ts - RESET_HOUR * HOUR);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayIndex(day: string): number {
  return Math.floor(new Date(day + 'T00:00:00Z').getTime() / DAY);
}

export function settle(prev: QuotaState, now: number): QuotaState {
  const today = smokingDay(now);
  const gap = dayIndex(today) - dayIndex(prev.currentDay);
  if (gap <= 0) return prev;
  if (gap === 1) {
    // 连续在场：昨日未抽 → +1 票且连忍 +1；已抽 → 连忍清零
    const earned = prev.dayUsed ? 0 : 1;
    return {
      currentDay: today, dayUsed: false,
      tickets: prev.tickets + earned,
      restraintStreak: prev.dayUsed ? 0 : prev.restraintStreak + 1,
    };
  }
  // 缺席多天：不计克制（防挂机薅票），连忍中断
  return { currentDay: today, dayUsed: false, tickets: prev.tickets, restraintStreak: 0 };
}

export function useQuota(prev: QuotaState, now: number): QuotaState | null {
  const s = settle(prev, now);
  if (s.dayUsed) return null;
  return { ...s, dayUsed: true };
}

export function freshQuota(now: number): QuotaState {
  return { currentDay: smokingDay(now), dayUsed: false, tickets: 0, restraintStreak: 0 };
}
