export type BudgetCycle = 'weekly' | 'monthly';
export type InsightsPeriod = 'weekly' | 'monthly' | 'quarterly';

export interface DateWindow {
  start: Date;
  end: Date;
  label: string;
}

/**
 * Returns the start (Monday 00:00:00) and end (Sunday 23:59:59.999) of the current week,
 * or 1st to last day of the current month in local time.
 */
export function getActiveCycleWindow(cycleType: BudgetCycle, now: Date = new Date()): DateWindow {
  if (cycleType === 'weekly') {
    const day = now.getDay(); // 0 = Sun .. 6 = Sat
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday, 0, 0, 0, 0);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
    const label = `${start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
    return { start, end, label };
  }

  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  const label = start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  return { start, end, label };
}

/**
 * Returns the insights window for weekly, monthly, or quarterly (rolling 3-month / quarter).
 */
export function getInsightsWindow(period: InsightsPeriod, now: Date = new Date()): DateWindow {
  if (period === 'weekly') {
    return getActiveCycleWindow('weekly', now);
  }
  if (period === 'monthly') {
    return getActiveCycleWindow('monthly', now);
  }
  // 3-month rolling/calendar window covering the current month + prior 2 months
  const start = new Date(now.getFullYear(), now.getMonth() - 2, 1, 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  const startLabel = start.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  const endLabel = end.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  return { start, end, label: `${startLabel} – ${endLabel}` };
}
