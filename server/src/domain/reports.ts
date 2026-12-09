import type { InsightsReport } from './insights.js';

export function formatInr(paise: number): string {
  const rupees = Math.round(paise / 100);
  return '₹' + rupees.toLocaleString('en-IN');
}

export function buildSimplifiedChartSvg(report: InsightsReport): string {
  const bars = report.pocketBreakdown.slice(0, 5);
  const width = 460;
  const rowHeight = 36;
  const height = Math.max(80, bars.length * rowHeight + 28);
  const maxVal = Math.max(1, ...bars.map((b) => Math.max(b.spent, b.budgetLimit)));

  const rows = bars
    .map((bar, index) => {
      const y = 16 + index * rowHeight;
      const barWidth = Math.max(4, Math.round((bar.spent / maxVal) * 240));
      const safeName = bar.name.replace(/[<>&"]/g, '');
      const color = /^#[0-9A-Fa-f]{6}$/.test(bar.color) ? bar.color : '#F2CA50';
      return `
        <text x="12" y="${y + 15}" fill="#E8E1DC" font-family="Arial, sans-serif" font-size="12" font-weight="600">${safeName}</text>
        <rect x="120" y="${y + 3}" width="240" height="14" rx="7" fill="#2C2A26" />
        <rect x="120" y="${y + 3}" width="${barWidth}" height="14" rx="7" fill="${color}" />
        <text x="372" y="${y + 15}" fill="#D0C5AF" font-family="Arial, sans-serif" font-size="11">${formatInr(bar.spent)}</text>
      `;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="background:#151310;border-radius:12px;">${rows}</svg>`;
}

export function buildRecommendations(report: InsightsReport): string[] {
  const tips: string[] = [];

  if (report.mostSpentPocket) {
    tips.push(
      `Your highest spend category was ${report.mostSpentPocket.name} (${formatInr(
        report.mostSpentPocket.spent
      )}). Review recurring discretionary items in this pocket before the next cycle.`
    );
  }

  if (report.vulnerableTime.detected && report.vulnerableTime.peakWindowLabel) {
    tips.push(
      `Watch your ${report.vulnerableTime.peakWindowLabel} window: consider a 12-hour cooling-off rule on non-essential orders during peak impulse hours.`
    );
  }

  const remaining = Math.max(0, report.totalBudgetLimit - report.totalSpent);
  if (remaining > 0) {
    const suggestedInvest = Math.round(remaining * 0.25);
    tips.push(
      `You kept ${formatInr(remaining)} unspent against your pocket limits. Moving ~${formatInr(
        suggestedInvest
      )} (25% of surplus) into a recurring deposit or index/emergency fund builds a steady safety buffer.`
    );
  } else if (report.totalBudgetLimit > 0) {
    tips.push(
      'Your total spending reached or exceeded your combined pocket limits. Re-balance pocket limits for essentials first at the start of the new cycle.'
    );
  }

  if (tips.length === 0) {
    tips.push('Start logging both UPI and cash expenses inside pockets to unlock personalized savings guidance.');
  }

  return tips;
}

export function buildReportEmailHtml(
  userName: string,
  reportType: 'monthly' | 'quarterly',
  report: InsightsReport,
  chartSvg: string,
  recommendations: string[]
): string {
  const title = reportType === 'monthly' ? 'End-of-Month Spending Report' : 'Quarterly (3-Month) Spending Report';
  const recItems = recommendations
    .map((tip) => `<li style="margin-bottom:8px;color:#E8E1DC;">${tip}</li>`)
    .join('');

  return `
  <div style="background:#151310;color:#E8E1DC;font-family:Arial,sans-serif;padding:24px;max-width:560px;margin:0 auto;border-radius:16px;">
    <h1 style="color:#F2CA50;margin:0 0 6px;font-size:20px;">Pennyvise UPI — ${title}</h1>
    <p style="color:#D0C5AF;margin:0 0 18px;font-size:13px;">Hi ${userName}, here is your ${report.periodLabel} summary.</p>
    <div style="background:#100E0B;border:1px solid #4D4635;border-radius:12px;padding:16px;margin-bottom:16px;">
      <div style="font-size:12px;color:#D0C5AF;">TOTAL SPENT</div>
      <div style="font-size:28px;font-weight:700;color:#F2CA50;">${formatInr(report.totalSpent)}</div>
      <div style="font-size:12px;color:#D0C5AF;margin-top:4px;">${report.utilizationPercent}% of ${formatInr(report.totalBudgetLimit)} budgeted · ${report.transactionCount} transactions</div>
    </div>
    <div style="margin-bottom:16px;">${chartSvg}</div>
    <div style="background:#1D1B18;border:1px solid #4D4635;border-radius:12px;padding:14px;margin-bottom:16px;">
      <strong style="color:#F2CA50;font-size:13px;">${report.vulnerableTime.headline}</strong>
      <p style="margin:6px 0 0;font-size:13px;color:#D0C5AF;">${report.vulnerableTime.explanation}</p>
    </div>
    <h2 style="font-size:15px;color:#F2CA50;margin:0 0 8px;">Suggestions for smarter spending & saving</h2>
    <ul style="padding-left:18px;margin:0;font-size:13px;">${recItems}</ul>
  </div>`;
}
