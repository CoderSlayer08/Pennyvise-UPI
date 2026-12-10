import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

export function createDatabase(databasePath: string): DatabaseSync {
  if (databasePath !== ':memory:') {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }
  const db = new DatabaseSync(databasePath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  runMigrations(db);
  seedIfEmpty(db);
  return db;
}

export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      phone_number TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      upi_handle TEXT NOT NULL UNIQUE,
      bank_label TEXT NOT NULL DEFAULT 'HDFC Bank •••• 4821',
      default_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (default_cycle IN ('weekly', 'monthly')),
      budget_alerts_enabled INTEGER NOT NULL DEFAULT 1,
      email_reports_enabled INTEGER NOT NULL DEFAULT 1,
      payment_pin_hash TEXT,
      payment_pin_salt TEXT,
      payment_pin_updated_at TEXT,
      session_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pockets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      cycle_type TEXT NOT NULL CHECK (cycle_type IN ('weekly', 'monthly')),
      budget_limit INTEGER NOT NULL CHECK (budget_limit >= 0),
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pockets_user_archived ON pockets(user_id, is_archived);

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      pocket_id TEXT NOT NULL REFERENCES pockets(id) ON DELETE RESTRICT,
      amount INTEGER NOT NULL CHECK (amount > 0),
      source TEXT NOT NULL CHECK (source IN ('in_app', 'external')),
      execution_mode TEXT NOT NULL CHECK (execution_mode IN ('sandbox', 'manual_log')),
      status TEXT NOT NULL CHECK (status IN ('pending', 'success', 'failed')),
      recipient_name TEXT NOT NULL,
      recipient_upi TEXT,
      merchant_category TEXT NOT NULL DEFAULT 'other',
      auth_method TEXT,
      idempotency_key TEXT UNIQUE,
      note TEXT,
      spent_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tx_user_spent_at ON transactions(user_id, spent_at);
    CREATE INDEX IF NOT EXISTS idx_tx_pocket_spent_at ON transactions(pocket_id, spent_at);

    CREATE TABLE IF NOT EXISTS email_reports (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      report_type TEXT NOT NULL CHECK (report_type IN ('monthly', 'quarterly')),
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      total_spent INTEGER NOT NULL,
      top_category TEXT,
      vulnerable_window TEXT,
      recommendations_json TEXT NOT NULL,
      chart_svg TEXT NOT NULL,
      delivery_status TEXT NOT NULL CHECK (delivery_status IN ('generated', 'sent', 'local_preview', 'failed')),
      delivery_note TEXT NOT NULL,
      sent_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_unique_period
      ON email_reports(user_id, report_type, period_start, period_end);
  `);

  // Safe additive migration for existing SQLite databases created prior to payment PIN support
  const userCols = db.prepare("PRAGMA table_info('users')").all() as Array<{ name: string }>;
  const existingNames = new Set(userCols.map((c) => c.name));
  if (!existingNames.has('payment_pin_hash')) {
    db.exec('ALTER TABLE users ADD COLUMN payment_pin_hash TEXT;');
  }
  if (!existingNames.has('payment_pin_salt')) {
    db.exec('ALTER TABLE users ADD COLUMN payment_pin_salt TEXT;');
  }
  if (!existingNames.has('payment_pin_updated_at')) {
    db.exec('ALTER TABLE users ADD COLUMN payment_pin_updated_at TEXT;');
  }
  if (!existingNames.has('session_active')) {
    db.exec('ALTER TABLE users ADD COLUMN session_active INTEGER NOT NULL DEFAULT 1;');
  }
}

function seedIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (row.count > 0) return;

  const now = new Date();
  const isoNow = now.toISOString();
  const userId = 'user-aarav-1';

  db.prepare(`
    INSERT INTO users (
      id, full_name, phone_number, email, upi_handle, bank_label,
      default_cycle, budget_alerts_enabled, email_reports_enabled, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    userId,
    'Aarav Sharma',
    '+91 98765 43210',
    'aarav.sharma@pennyvise.demo',
    'aarav.sharma@okpennyvise',
    'HDFC Bank •••• 4821',
    'monthly',
    1,
    1,
    isoNow,
    isoNow
  );

  const pockets = [
    { id: 'pocket-food', name: 'Food', icon: 'restaurant', color: '#F2CA50', cycle: 'monthly', limit: 400000 },
    { id: 'pocket-rent', name: 'Rent', icon: 'home', color: '#DAC58D', cycle: 'monthly', limit: 1200000 },
    { id: 'pocket-going-out', name: 'Going Out', icon: 'celebration', color: '#BFCDFF', cycle: 'monthly', limit: 250000 },
  ];

  const insertPocket = db.prepare(`
    INSERT INTO pockets (id, user_id, name, icon, color, cycle_type, budget_limit, is_archived, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);
  for (const p of pockets) {
    insertPocket.run(p.id, userId, p.name, p.icon, p.color, p.cycle, p.limit, isoNow, isoNow);
  }

  // Helper to produce timestamps within the current month at specific hours for realistic insights
  const atCurrentMonthDayHour = (daysBack: number, hour: number, minute: number): string => {
    const candidate = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - daysBack), hour, minute, 0, 0);
    return candidate.toISOString();
  };

  // Seed transactions totaling ₹1,550 in Food and ₹1,150 in Going Out (₹2,700 total)
  // matching the exact figures shown in Pennyvise UPI UI Reference screens.
  const txSeeds = [
    {
      id: crypto.randomUUID(),
      pocketId: 'pocket-food',
      amount: 10000, // ₹100
      source: 'in_app',
      mode: 'sandbox',
      recipient: 'Pooja Caters',
      upi: 'poojacaters@okaxis',
      category: 'food',
      authMethod: 'device_lock_demo',
      note: 'canteen 2',
      spentAt: atCurrentMonthDayHour(0, 13, 15),
    },
    {
      id: crypto.randomUUID(),
      pocketId: 'pocket-food',
      amount: 6000, // ₹60
      source: 'external',
      mode: 'manual_log',
      recipient: 'Cash Tea & Samosa',
      upi: null,
      category: 'food',
      authMethod: 'manual_external',
      note: 'Added manually',
      spentAt: atCurrentMonthDayHour(1, 17, 20),
    },
    {
      id: crypto.randomUUID(),
      pocketId: 'pocket-food',
      amount: 62000, // ₹620
      source: 'in_app',
      mode: 'sandbox',
      recipient: 'Fresh Mart Groceries',
      upi: 'freshmart@okicici',
      category: 'food',
      authMethod: 'device_lock_demo',
      note: 'Weekly groceries',
      spentAt: atCurrentMonthDayHour(2, 19, 10),
    },
    {
      id: crypto.randomUUID(),
      pocketId: 'pocket-food',
      amount: 77000, // ₹770 (Food total = ₹1,550 -> ₹2,450 left)
      source: 'in_app',
      mode: 'sandbox',
      recipient: 'Zomato Late Night',
      upi: 'zomato@okaxis',
      category: 'online_shopping',
      authMethod: 'device_lock_demo',
      note: 'Late night order',
      spentAt: atCurrentMonthDayHour(2, 23, 25),
    },
    {
      id: crypto.randomUUID(),
      pocketId: 'pocket-going-out',
      amount: 25000, // ₹250
      source: 'in_app',
      mode: 'sandbox',
      recipient: 'Metro Transit Card',
      upi: 'metro@okaxis',
      category: 'travel',
      authMethod: 'device_lock_demo',
      note: 'Metro recharge',
      spentAt: atCurrentMonthDayHour(1, 18, 40),
    },
    {
      id: crypto.randomUUID(),
      pocketId: 'pocket-going-out',
      amount: 90000, // ₹900 (Going Out total = ₹1,150 -> ₹1,350 left)
      source: 'in_app',
      mode: 'sandbox',
      recipient: 'UrbanKart Online',
      upi: 'urbankart@okhdfcbank',
      category: 'online_shopping',
      authMethod: 'device_lock_demo',
      note: 'Weekend online shopping',
      spentAt: atCurrentMonthDayHour(3, 22, 50),
    },
  ];

  const insertTx = db.prepare(`
    INSERT INTO transactions (
      id, user_id, pocket_id, amount, source, execution_mode, status,
      recipient_name, recipient_upi, merchant_category, auth_method,
      idempotency_key, note, spent_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'success', ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const tx of txSeeds) {
    insertTx.run(
      tx.id,
      userId,
      tx.pocketId,
      tx.amount,
      tx.source,
      tx.mode,
      tx.recipient,
      tx.upi,
      tx.category,
      tx.authMethod,
      `seed-${tx.id}`,
      tx.note,
      tx.spentAt,
      isoNow
    );
  }
}
