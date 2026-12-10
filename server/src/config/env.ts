import fs from 'node:fs';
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

function resolveDefaultDatabasePath(): string {
  const dataDir = path.resolve(process.cwd(), 'data');
  const targetDb = path.join(dataDir, 'pennyvise.db');
  const legacyDb = path.join(dataDir, 'pocketpay.db');
  if (!fs.existsSync(targetDb) && fs.existsSync(legacyDb)) {
    fs.mkdirSync(dataDir, { recursive: true });
    for (const suffix of ['', '-wal', '-shm']) {
      if (fs.existsSync(`${legacyDb}${suffix}`)) {
        fs.copyFileSync(`${legacyDb}${suffix}`, `${targetDb}${suffix}`);
      }
    }
  }
  return targetDb;
}

export function loadEnv(): AppEnv {
  return {
    port: Number(process.env.PORT ?? 4000),
    databasePath: process.env.DATABASE_PATH ?? resolveDefaultDatabasePath(),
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
