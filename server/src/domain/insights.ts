import { getInsightsWindow, type InsightsPeriod } from './cycle.js';

export interface PocketSummaryRow {
  id: string;
  name: string;
  icon: string;
  color: string;
  cycleType: 'weekly' | 'monthly';
  budgetLimit: number;
  spent: number;
  remaining: number;
}

export interface TransactionRow {
  id: string;
  pocket_id: string;
  pocket_name?: string;
  pocket_color?: string;
  amount: number;
  source: 'in_app' | 'external';
  execution_mode: 'sandbox' | 'manual_log';
  status: 'pending' | 'success' | 'failed';
  recipient_name: string;
  recipient_upi: string | null;
  merchant_category: string;
  auth_method: string | null;
  note: string | null;
  spent_at: string;
  created_at: string;
}

export interface TimeBucketStat {
  id: 'morning' | 'afternoon' | 'evening' | 'late_night';
  label: string;
  hoursLabel: string;
  totalSpent: number;
  txCount: number;
  sharePercent: number;
}

export interface VulnerableWindowInsight {
  detected: boolean;
  headline: string;
  explanation: string;
  peakWindowLabel: string | null;
  onlineShoppingSharePercent: number;
}

export interface InsightsReport {
  period: InsightsPeriod;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  totalSpent: number;
  totalBudgetLimit: number;
  utilizationPercent: number;
  transactionCount: number;
  manualExpenseTotal: number;
  inAppSandboxTotal: number;
  mostSpentPocket: { name: string; spent: number; color: string } | null;
  pocketBreakdown: Array<{
    pocketId: string;
    name: string;
    color: string;
    icon: string;
    spent: number;
    budgetLimit: number;
    utilizationPercent: number;
  }>;
  timeBuckets: TimeBucketStat[];
  vulnerableTime: VulnerableWindowInsight;
}

function classifyHour(date: Date): TimeBucketStat['id'] {
  const h = date.getHours();
  if (h >= 6 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 21) return 'evening';
  return 'late_night';
}

export function buildInsights(
  period: InsightsPeriod,
  pockets: PocketSummaryRow[],
  allSuccessTx: TransactionRow[],
  now: Date = new Date()
): InsightsReport {
  const window = getInsightsWindow(period, now);
  const startMs = window.start.getTime();
  const endMs = window.end.getTime();

  const periodTx = allSuccessTx.filter((tx) => {
    const t = new Date(tx.spent_at).getTime();
    return t >= startMs && t <= endMs;
  });

  const periodMultiplier = period === 'quarterly' ? 3 : 1;
  const totalBudgetLimit = pockets.reduce((acc, p) => {
    const normalized = p.cycleType === 'weekly' && period !== 'weekly' ? p.budgetLimit * 4 : p.budgetLimit;
    return acc + normalized * periodMultiplier;
  }, 0);

  let totalSpent = 0;
  let manualExpenseTotal = 0;
  let inAppSandboxTotal = 0;
  let onlineShoppingTotal = 0;

  const spentByPocket = new Map<string, number>();
  const bucketMap: Record<TimeBucketStat['id'], { total: number; count: number }> = {
    morning: { total: 0, count: 0 },
    afternoon: { total: 0, count: 0 },
    evening: { total: 0, count: 0 },
    late_night: { total: 0, count: 0 },
  };

  for (const tx of periodTx) {
    totalSpent += tx.amount;
    if (tx.source === 'external') manualExpenseTotal += tx.amount;
    else inAppSandboxTotal += tx.amount;
    if (tx.merchant_category === 'online_shopping') onlineShoppingTotal += tx.amount;

    spentByPocket.set(tx.pocket_id, (spentByPocket.get(tx.pocket_id) ?? 0) + tx.amount);

    const bucketId = classifyHour(new Date(tx.spent_at));
    bucketMap[bucketId].total += tx.amount;
    bucketMap[bucketId].count += 1;
  }

  const pocketBreakdown = pockets
    .map((p) => {
      const spent = spentByPocket.get(p.id) ?? 0;
      const scaledLimit =
        (p.cycleType === 'weekly' && period !== 'weekly' ? p.budgetLimit * 4 : p.budgetLimit) *
        periodMultiplier;
      const util = scaledLimit > 0 ? Math.min(100, Math.round((spent / scaledLimit) * 100)) : 0;
      return {
        pocketId: p.id,
        name: p.name,
        color: p.color,
        icon: p.icon,
        spent,
        budgetLimit: scaledLimit,
        utilizationPercent: util,
      };
    })
    .sort((a, b) => b.spent - a.spent);

  const top = pocketBreakdown.find((p) => p.spent > 0) ?? null;

  const bucketDefs: Array<{ id: TimeBucketStat['id']; label: string; hoursLabel: string }> = [
    { id: 'morning', label: 'Morning', hoursLabel: '6 AM – 12 PM' },
    { id: 'afternoon', label: 'Afternoon', hoursLabel: '12 PM – 5 PM' },
    { id: 'evening', label: 'Evening', hoursLabel: '5 PM – 9 PM' },
    { id: 'late_night', label: 'Late Night', hoursLabel: '9 PM – 6 AM' },
  ];

  const timeBuckets: TimeBucketStat[] = bucketDefs.map((def) => {
    const stat = bucketMap[def.id];
    return {
      id: def.id,
      label: def.label,
      hoursLabel: def.hoursLabel,
      totalSpent: stat.total,
      txCount: stat.count,
      sharePercent: totalSpent > 0 ? Math.round((stat.total / totalSpent) * 100) : 0,
    };
  });

  const sortedBuckets = [...timeBuckets].sort((a, b) => b.totalSpent - a.totalSpent);
  const peakBucket = sortedBuckets[0];
  const onlineShare = totalSpent > 0 ? Math.round((onlineShoppingTotal / totalSpent) * 100) : 0;

  let vulnerableTime: VulnerableWindowInsight;
  if (periodTx.length < 2 || totalSpent === 0) {
    vulnerableTime = {
      detected: false,
      headline: 'Not enough data yet',
      explanation:
        'Record at least 2 transactions in this period so Pennyvise UPI can identify peak or vulnerable spending windows.',
      peakWindowLabel: null,
      onlineShoppingSharePercent: onlineShare,
    };
  } else if (peakBucket.id === 'late_night' && peakBucket.sharePercent >= 35) {
    vulnerableTime = {
      detected: true,
      headline: `Vulnerable window: ${peakBucket.label} (${peakBucket.hoursLabel})`,
      explanation: `${peakBucket.sharePercent}% of your ${period} spending happened between ${peakBucket.hoursLabel}${
        onlineShare > 0 ? `, with ${onlineShare}% tagged as online shopping` : ''
      }. Pausing discretionary purchases late at night can protect your monthly pockets.`,
      peakWindowLabel: `${peakBucket.label} (${peakBucket.hoursLabel})`,
      onlineShoppingSharePercent: onlineShare,
    };
  } else {
    vulnerableTime = {
      detected: true,
      headline: `Peak spend window: ${peakBucket.label} (${peakBucket.hoursLabel})`,
      explanation: `${peakBucket.sharePercent}% of your spending (${peakBucket.txCount} transaction${
        peakBucket.txCount === 1 ? '' : 's'
      }) occurred during ${peakBucket.label}${
        onlineShare >= 25 ? `, with ${onlineShare}% in online shopping` : ''
      }.`,
      peakWindowLabel: `${peakBucket.label} (${peakBucket.hoursLabel})`,
      onlineShoppingSharePercent: onlineShare,
    };
  }

  return {
    period,
    periodLabel: window.label,
    periodStart: window.start.toISOString(),
    periodEnd: window.end.toISOString(),
    totalSpent,
    totalBudgetLimit,
    utilizationPercent: totalBudgetLimit > 0 ? Math.round((totalSpent / totalBudgetLimit) * 100) : 0,
    transactionCount: periodTx.length,
    manualExpenseTotal,
    inAppSandboxTotal,
    mostSpentPocket: top ? { name: top.name, spent: top.spent, color: top.color } : null,
    pocketBreakdown,
    timeBuckets,
    vulnerableTime,
  };
}
