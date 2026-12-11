import fs from 'node:fs';
import path from 'node:path';

export interface AppEnv {
  port: number;
  databasePath: string;
  paymentMode: 'sandbox';
  supabaseUrl: string;
  supabaseSecretKey: string;
  geminiApiKey: string;
  geminiModel: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  mailFrom: string;
  reportSchedulerEnabled: boolean;
}

function loadDotEnvIfPresent(): void {
  if (typeof process.loadEnvFile !== 'function') return;
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '..', '.env'),
  ];
  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      try {
        process.loadEnvFile(envPath);
      } catch {
        // Ignore malformed or unreadable .env files
      }
      break;
    }
  }
}

function resolveDefaultDatabasePath(): string {
  const dataDir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.resolve(process.cwd(), 'data');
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
  loadDotEnvIfPresent();
  return {
    port: Number(process.env.PORT ?? 4000),
    databasePath: process.env.DATABASE_PATH ?? resolveDefaultDatabasePath(),
    paymentMode: 'sandbox',
    supabaseUrl: (process.env.SUPABASE_URL ?? '').trim(),
    supabaseSecretKey: (process.env.SUPABASE_SECRET_KEY ?? '').trim(),
    geminiApiKey: (process.env.GEMINI_API_KEY ?? '').trim(),
    geminiModel: (process.env.GEMINI_MODEL ?? 'gemini-3.5-flash').trim() || 'gemini-3.5-flash',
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
