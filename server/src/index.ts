import { createApp } from './app.js';

const { app, env, store, reportService, profileService } = createApp();

/**
 * Checks once per hour whether today is the last day of the month (or quarter-end month: Mar/Jun/Sep/Dec)
 * and generates/sends the periodic report if emailReportsEnabled is true.
 * Deduplication is enforced by the unique (user_id, report_type, period_start, period_end) constraint.
 */
function startReportScheduler(): void {
  if (!env.reportSchedulerEnabled) return;

  const checkAndDispatch = async () => {
    try {
      const now = new Date();
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const isLastDayOfMonth = tomorrow.getDate() === 1;
      if (!isLastDayOfMonth) return;

      const user = await profileService.getActiveUser();
      if (!user.emailReportsEnabled) return;

      await reportService.sendOrSaveReport(user.id, 'monthly', now);
      const isQuarterEndMonth = (now.getMonth() + 1) % 3 === 0;
      if (isQuarterEndMonth) {
        await reportService.sendOrSaveReport(user.id, 'quarterly', now);
      }
    } catch (err) {
      console.error('Periodic report scheduler error:', err);
    }
  };

  setInterval(checkAndDispatch, 60 * 60 * 1000).unref();
}

app.listen(env.port, '0.0.0.0', () => {
  console.log(
    `Pennyvise UPI API listening on http://0.0.0.0:${env.port} (${env.paymentMode} mode, db: ${store.kind})`
  );
  startReportScheduler();
});
