import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { isSmtpConfigured, type AppEnv } from '../config/env.js';
import type { AppStore } from '../db/store.js';
import {
  buildRecommendations,
  buildReportEmailHtml,
  buildSimplifiedChartSvg,
} from '../domain/reports.js';
import { InsightsService } from './insightsService.js';
import { ProfileService } from './profileService.js';

export interface EmailReportRecord {
  id: string;
  reportType: 'monthly' | 'quarterly';
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  totalSpent: number;
  totalBudgetLimit: number;
  utilizationPercent: number;
  topCategory: string | null;
  vulnerableWindow: string | null;
  recommendations: string[];
  chartSvg: string;
  emailHtml: string;
  deliveryStatus: 'generated' | 'sent' | 'local_preview' | 'failed';
  deliveryNote: string;
  sentAt: string | null;
  createdAt: string;
}

export class ReportService {
  constructor(
    private readonly store: AppStore,
    private readonly env: AppEnv,
    private readonly insightsService: InsightsService,
    private readonly profileService: ProfileService
  ) {}

  async previewReport(
    userId: string,
    reportType: 'monthly' | 'quarterly',
    now: Date = new Date()
  ): Promise<Omit<EmailReportRecord, 'id' | 'sentAt' | 'createdAt'>> {
    const [user, insights] = await Promise.all([
      this.profileService.getUserById(userId),
      this.insightsService.getInsights(userId, reportType, now),
    ]);
    const chartSvg = buildSimplifiedChartSvg(insights);
    const recommendations = buildRecommendations(insights);
    const emailHtml = buildReportEmailHtml(user.fullName, reportType, insights, chartSvg, recommendations);
    const smtpReady = isSmtpConfigured(this.env);

    return {
      reportType,
      periodLabel: insights.periodLabel,
      periodStart: insights.periodStart,
      periodEnd: insights.periodEnd,
      totalSpent: insights.totalSpent,
      totalBudgetLimit: insights.totalBudgetLimit,
      utilizationPercent: insights.utilizationPercent,
      topCategory: insights.mostSpentPocket?.name ?? null,
      vulnerableWindow: insights.vulnerableTime.peakWindowLabel,
      recommendations,
      chartSvg,
      emailHtml,
      deliveryStatus: smtpReady ? 'generated' : 'local_preview',
      deliveryNote: smtpReady
        ? `Ready to send to ${user.email} via configured SMTP.`
        : `No SMTP server configured in .env. Preview generated locally without faking email delivery to ${user.email}.`,
    };
  }

  async sendOrSaveReport(
    userId: string,
    reportType: 'monthly' | 'quarterly',
    now: Date = new Date()
  ): Promise<EmailReportRecord> {
    const [user, preview] = await Promise.all([
      this.profileService.getUserById(userId),
      this.previewReport(userId, reportType, now),
    ]);
    const createdAt = new Date().toISOString();

    let deliveryStatus: EmailReportRecord['deliveryStatus'] = 'local_preview';
    let deliveryNote = preview.deliveryNote;
    let sentAt: string | null = null;

    if (isSmtpConfigured(this.env)) {
      try {
        const transporter = nodemailer.createTransport({
          host: this.env.smtpHost,
          port: this.env.smtpPort,
          secure: this.env.smtpPort === 465,
          auth: {
            user: this.env.smtpUser,
            pass: this.env.smtpPass,
          },
        });
        await transporter.sendMail({
          from: this.env.mailFrom,
          to: user.email,
          subject:
            reportType === 'monthly'
              ? `Pennyvise UPI End-of-Month Report (${preview.periodLabel})`
              : `Pennyvise UPI 3-Month Spending Report (${preview.periodLabel})`,
          html: preview.emailHtml,
        });
        deliveryStatus = 'sent';
        sentAt = new Date().toISOString();
        deliveryNote = `Sent to ${user.email} via SMTP.`;
      } catch (err) {
        deliveryStatus = 'failed';
        deliveryNote = `SMTP delivery failed: ${err instanceof Error ? err.message : 'Unknown error'}`;
      }
    }

    const id = crypto.randomUUID();
    await this.store.upsertEmailReport({
      id,
      userId,
      reportType,
      periodStart: preview.periodStart,
      periodEnd: preview.periodEnd,
      totalSpent: preview.totalSpent,
      topCategory: preview.topCategory,
      vulnerableWindow: preview.vulnerableWindow,
      recommendationsJson: JSON.stringify(preview.recommendations),
      chartSvg: preview.chartSvg,
      deliveryStatus,
      deliveryNote,
      sentAt,
      createdAt,
    });

    return {
      ...preview,
      id,
      deliveryStatus,
      deliveryNote,
      sentAt,
      createdAt,
    };
  }

  async listReportHistory(userId: string): Promise<Array<{
    id: string;
    reportType: 'monthly' | 'quarterly';
    periodStart: string;
    periodEnd: string;
    totalSpent: number;
    topCategory: string | null;
    vulnerableWindow: string | null;
    recommendations: string[];
    deliveryStatus: string;
    deliveryNote: string;
    sentAt: string | null;
    createdAt: string;
  }>> {
    const rows = await this.store.listEmailReports(userId);
    return rows.map((r) => ({
      id: r.id,
      reportType: r.report_type,
      periodStart: r.period_start,
      periodEnd: r.period_end,
      totalSpent: r.total_spent,
      topCategory: r.top_category,
      vulnerableWindow: r.vulnerable_window,
      recommendations: JSON.parse(r.recommendations_json) as string[],
      deliveryStatus: r.delivery_status,
      deliveryNote: r.delivery_note,
      sentAt: r.sent_at,
      createdAt: r.created_at,
    }));
  }
}
