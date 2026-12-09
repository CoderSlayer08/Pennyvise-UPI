import path from 'node:path';

export interface AppEnv {
  port: number;
  databasePath: string;
  paymentMode: 'sandbox';
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  mailFrom: string;
  reportSchedulerEnabled: boolean;
}

export function loadEnv(): AppEnv {
  return {
    port: Number(process.env.PORT ?? 4000),
    databasePath: process.env.DATABASE_PATH ?? path.resolve(process.cwd(), 'data', 'pocketpay.db'),
    paymentMode: 'sandbox',
    smtpHost: process.env.SMTP_HOST ?? '',
    smtpPort: Number(process.env.SMTP_PORT ?? 587),
    smtpUser: process.env.SMTP_USER ?? '',
    smtpPass: process.env.SMTP_PASS ?? '',
    mailFrom: process.env.MAIL_FROM ?? 'Pennyvise UPI <reports@pennyvise.local>',
    reportSchedulerEnabled: (process.env.REPORT_SCHEDULER_ENABLED ?? 'true') !== 'false',
  };
}

export function isSmtpConfigured(env: AppEnv): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
}
