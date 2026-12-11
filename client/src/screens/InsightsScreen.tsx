import { useEffect, useState } from 'react';
import { MaterialIcon } from '../components/MaterialIcon';
import { ModalDialog } from '../components/ModalDialog';
import { api, formatInrFromPaise } from '../api/client';
import type {
  AiBudgetAdvice,
  InsightsPeriod,
  InsightsReport,
  ReportHistoryItem,
  ReportPreview,
} from '../types/pennyvise';

export function InsightsScreen() {
  const [period, setPeriod] = useState<InsightsPeriod>('monthly');
  const [insights, setInsights] = useState<InsightsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [aiAdvice, setAiAdvice] = useState<AiBudgetAdvice | null>(null);
  const [aiLoading, setAiLoading] = useState(true);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportType, setReportType] = useState<'monthly' | 'quarterly'>('monthly');
  const [preview, setPreview] = useState<ReportPreview | null>(null);
  const [history, setHistory] = useState<ReportHistoryItem[]>([]);
  const [sendingReport, setSendingReport] = useState(false);
  const [reportBanner, setReportBanner] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setAiLoading(true);
    setError(null);

    api
      .getInsights(period)
      .then((res) => {
        if (active) setInsights(res.insights);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load insights');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    api
      .getAiBudgetAdvice(period)
      .then((res) => {
        if (active) setAiAdvice(res.advice);
      })
      .catch(() => {
        if (active) setAiAdvice(null);
      })
      .finally(() => {
        if (active) setAiLoading(false);
      });

    return () => {
      active = false;
    };
  }, [period]);

  const handleRefreshAi = async () => {
    setAiLoading(true);
    try {
      const res = await api.getAiBudgetAdvice(period, true);
      setAiAdvice(res.advice);
    } catch {
      // Keep previous advice if refresh fails
    } finally {
      setAiLoading(false);
    }
  };

  const openReportPreview = async (type: 'monthly' | 'quarterly') => {
    setReportType(type);
    setReportModalOpen(true);
    setReportBanner(null);
    try {
      const res = await api.getReportPreview(type);
      setPreview(res.preview);
      setHistory(res.history);
    } catch (err) {
      setReportBanner(err instanceof Error ? err.message : 'Unable to generate preview');
    }
  };

  const handleDispatchReport = async () => {
    setSendingReport(true);
    setReportBanner(null);
    try {
      const res = await api.sendOrSaveReport(reportType);
      setPreview(res.report);
      setReportBanner(res.report.deliveryNote);
      const refreshed = await api.getReportPreview(reportType);
      setHistory(refreshed.history);
    } catch (err) {
      setReportBanner(err instanceof Error ? err.message : 'Report generation failed');
    } finally {
      setSendingReport(false);
    }
  };

  const periodOptions: Array<{ id: InsightsPeriod; label: string }> = [
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'quarterly', label: '3 Months' },
  ];

  return (
    <>
      <section className="flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between gap-gutter-sm">
          <h1 className="font-headline text-headline-lg text-dark-on-surface">Insights</h1>
          <div
            role="tablist"
            aria-label="Spending timeframe"
            className="inline-flex rounded-full bg-dark-surface-container-lowest border border-dark-outline-variant p-0.5"
          >
            {periodOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={period === opt.id}
                onClick={() => setPeriod(opt.id)}
                className={`px-gutter-md py-1 rounded-full font-label text-label-md transition-colors ${
                  period === opt.id
                    ? 'bg-dark-primary text-dark-on-primary'
                    : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <p className="font-body text-body-md text-dark-on-surface-variant">
          {insights ? `${insights.periodLabel} spending across your pockets` : 'Loading spending patterns…'}
        </p>
      </section>

      {error && (
        <div className="rounded-md bg-dark-error-container/35 border border-dark-error/50 p-gutter-md text-label-md text-dark-error">
          {error}
        </div>
      )}

      {loading && !insights ? (
        <div className="rounded-lg bg-dark-surface-container-lowest p-gutter-xl border border-dark-outline-variant text-center text-body-md text-dark-on-surface-variant">
          Analyzing transactions…
        </div>
      ) : (
        insights && (
          <>
            {/* Period Total Card (Matches insights.html) */}
            <section className="rounded-lg bg-dark-surface-container-lowest p-gutter-xl border border-dark-outline-variant flex flex-col gap-gutter-sm">
              <span className="font-label text-label-md text-dark-on-surface-variant uppercase">
                TOTAL SPENT ({period === 'quarterly' ? '3 MONTHS' : period.toUpperCase()})
              </span>
              <div className="flex items-baseline justify-between gap-gutter-sm">
                <p className="font-headline text-display-lg-mobile text-dark-on-surface tabular-nums">
                  {formatInrFromPaise(insights.totalSpent)}
                </p>
                <span className="px-gutter-sm py-gutter-xs rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-md tabular-nums">
                  {insights.utilizationPercent}% of {formatInrFromPaise(insights.totalBudgetLimit)}
                </span>
              </div>
              {insights.mostSpentPocket && (
                <p className="font-body text-body-md text-dark-on-surface-variant">
                  Most spent: <strong className="text-dark-primary">{insights.mostSpentPocket.name}</strong> (
                  {formatInrFromPaise(insights.mostSpentPocket.spent)})
                </p>
              )}
            </section>

            {/* Brief Gemini 3.5 Flash Budget Insights & Suggestions */}
            <section
              aria-label="AI budget insights"
              className="rounded-lg bg-gradient-to-br from-dark-surface-container-low to-dark-secondary-container/30 p-gutter-lg border border-dark-primary/40 flex flex-col gap-gutter-sm"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-xs">
                  <MaterialIcon name="auto_awesome" className="text-title-md text-dark-primary" />
                  <h2 className="font-headline text-title-md text-dark-on-surface">
                    AI Budget Brief
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-[10px] uppercase tracking-wide">
                    {aiAdvice?.source === 'gemini' ? aiAdvice.model : 'Offline tips'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleRefreshAi()}
                  aria-label="Refresh AI budgeting suggestions"
                  className="p-1.5 rounded-full text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-primary disabled:opacity-50"
                >
                  <MaterialIcon name="refresh" className={`text-title-md ${aiLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {aiLoading && !aiAdvice ? (
                <p className="font-body text-body-md text-dark-on-surface-variant">
                  Getting brief suggestions from Gemini 3.5 Flash…
                </p>
              ) : aiAdvice ? (
                <>
                  <p className="font-body text-body-md text-dark-on-surface text-pretty">
                    {aiAdvice.summary}
                  </p>
                  <ul className="list-disc pl-5 flex flex-col gap-1 font-body text-label-md text-dark-on-surface-variant">
                    {aiAdvice.suggestions.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                  {aiAdvice.notice && (
                    <p className="font-label text-[11px] text-dark-on-surface-variant/80">
                      {aiAdvice.notice}
                    </p>
                  )}
                </>
              ) : (
                <p className="font-body text-label-md text-dark-on-surface-variant">
                  AI suggestions unavailable in weak network. Tap refresh when back online.
                </p>
              )}
            </section>

            {/* Pocket Utilization Bars */}
            <section className="flex flex-col gap-gutter-md">
              <h2 className="font-headline text-title-md text-dark-on-surface">Pocket utilization</h2>

              <div className="rounded-md bg-dark-surface-container-lowest p-gutter-lg border border-dark-outline-variant flex flex-col gap-gutter-lg">
                {insights.pocketBreakdown.map((item) => (
                  <div key={item.pocketId} className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-headline text-title-md text-dark-on-surface">{item.name}</span>
                      <span className="font-body text-body-md text-dark-on-surface-variant tabular-nums">
                        {formatInrFromPaise(item.spent)} / {formatInrFromPaise(item.budgetLimit)}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-dark-surface-container-high overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-surface-enter"
                        style={{
                          width: `${Math.min(100, item.utilizationPercent)}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Spending Time & Vulnerable Times Card */}
            <section className="flex flex-col gap-gutter-md">
              <h2 className="font-headline text-title-md text-dark-on-surface">
                Spending patterns &amp; vulnerable times
              </h2>

              <div className="rounded-md bg-dark-surface-container-lowest p-gutter-lg border border-dark-outline-variant flex flex-col gap-gutter-md">
                <div className="rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant p-gutter-md flex items-start gap-gutter-sm">
                  <MaterialIcon
                    name={insights.vulnerableTime.detected ? 'schedule' : 'insights'}
                    className="text-title-md text-dark-primary shrink-0 mt-0.5"
                  />
                  <div>
                    <h3 className="font-headline text-title-md text-dark-on-surface">
                      {insights.vulnerableTime.headline}
                    </h3>
                    <p className="font-body text-body-md text-dark-on-surface-variant mt-1">
                      {insights.vulnerableTime.explanation}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  {insights.timeBuckets.map((bucket) => (
                    <div
                      key={bucket.id}
                      className="rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant p-gutter-md flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-label text-label-md text-dark-on-surface">{bucket.label}</span>
                        <span className="font-label text-label-sm text-dark-primary tabular-nums">
                          {bucket.sharePercent}%
                        </span>
                      </div>
                      <span className="font-headline text-title-md text-dark-on-surface tabular-nums">
                        {formatInrFromPaise(bucket.totalSpent)}
                      </span>
                      <span className="font-body text-label-sm text-dark-on-surface-variant">
                        {bucket.hoursLabel} · {bucket.txCount} tx
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Monthly & 3-Month Email Reports */}
            <section className="rounded-md bg-dark-surface-container-low p-gutter-lg border border-dark-outline-variant flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-title-md text-dark-on-surface">
                    Monthly &amp; 3-Month Email Reports
                  </h2>
                  <p className="font-body text-body-md text-dark-on-surface-variant mt-1">
                    Simplified chart, spending habits, and responsible saving/investment tips.
                  </p>
                </div>
                <MaterialIcon name="mail" className="text-headline-md text-dark-primary shrink-0" />
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => openReportPreview('monthly')}
                  className="py-gutter-sm px-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-md hover:bg-dark-primary-container transition-colors"
                >
                  Month-End Report
                </button>
                <button
                  type="button"
                  onClick={() => openReportPreview('quarterly')}
                  className="py-gutter-sm px-gutter-md rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-md hover:brightness-110 transition"
                >
                  3-Month Report
                </button>
              </div>
            </section>
          </>
        )
      )}

      {/* Email Report Preview Modal */}
      <ModalDialog
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        titleId="email-report-title"
        title={reportType === 'monthly' ? 'End-of-Month Email Report' : '3-Month Email Report'}
        subtitle={preview ? preview.periodLabel : 'Preparing simplified chart & tips…'}
        variant="sheet"
      >
        {preview && (
          <div className="flex flex-col gap-gutter-md max-h-[65vh] overflow-y-auto pr-1">
            <div
              className="rounded-DEFAULT overflow-hidden border border-dark-outline-variant"
              dangerouslySetInnerHTML={{ __html: preview.chartSvg }}
            />

            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-title-md text-dark-primary">
                Suggestions to improve &amp; invest
              </h2>
              <ul className="list-disc pl-5 flex flex-col gap-1 text-body-md text-dark-on-surface-variant">
                {preview.recommendations.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant p-gutter-md text-label-md text-dark-on-surface-variant">
              {reportBanner || preview.deliveryNote}
            </div>

            <button
              type="button"
              disabled={sendingReport}
              onClick={handleDispatchReport}
              className="w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg hover:bg-dark-primary-container disabled:opacity-50"
            >
              {sendingReport ? 'Processing…' : 'Generate & Send Report'}
            </button>

            {history.length > 0 && (
              <div className="text-label-sm text-dark-on-surface-variant">
                Saved snapshots: {history.length} (latest status: {history[0].deliveryStatus})
              </div>
            )}
          </div>
        )}
      </ModalDialog>
    </>
  );
}
