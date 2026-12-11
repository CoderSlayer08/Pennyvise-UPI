import type { DatabaseSync } from 'node:sqlite';
import type { BudgetCycle } from '../domain/cycle.js';
import type { TransactionRow } from '../domain/insights.js';
import type { AppStore, EmailReportRow, PocketRow, UserRow } from './store.js';

interface SqliteRawUser {
  id: string;
  full_name: string;
  phone_number: string;
  email: string;
  upi_handle: string;
  bank_label: string;
  default_cycle: BudgetCycle;
  budget_alerts_enabled: number;
  email_reports_enabled: number;
  payment_pin_hash: string | null;
  payment_pin_salt: string | null;
  payment_pin_updated_at: string | null;
  session_active: number;
  updated_at: string;
}

interface SqliteRawPocket {
  id: string;
  user_id: string;
  name: string;
  icon: string;
  color: string;
  cycle_type: BudgetCycle;
  budget_limit: number;
  is_archived: number;
  created_at: string;
  updated_at: string;
}

function mapUser(r: SqliteRawUser): UserRow {
  return {
    ...r,
    budget_alerts_enabled: Boolean(r.budget_alerts_enabled),
    email_reports_enabled: Boolean(r.email_reports_enabled),
    session_active: Boolean(r.session_active),
  };
}

function mapPocket(r: SqliteRawPocket): PocketRow {
  return {
    ...r,
    budget_limit: Number(r.budget_limit),
    is_archived: Boolean(r.is_archived),
  };
}

export class SqliteStore implements AppStore {
  readonly kind = 'sqlite' as const;

  constructor(readonly db: DatabaseSync) {}

  async listAllUsers(): Promise<UserRow[]> {
    const rows = this.db
      .prepare('SELECT * FROM users ORDER BY session_active DESC, updated_at DESC')
      .all() as unknown as SqliteRawUser[];
    return rows.map(mapUser);
  }

  async getActiveUser(): Promise<UserRow | null> {
    const row =
      (this.db
        .prepare('SELECT * FROM users WHERE session_active = 1 LIMIT 1')
        .get() as unknown as SqliteRawUser | undefined) ??
      (this.db
        .prepare('SELECT * FROM users ORDER BY updated_at DESC LIMIT 1')
        .get() as unknown as SqliteRawUser | undefined);
    return row ? mapUser(row) : null;
  }

  async getUserById(userId: string): Promise<UserRow | null> {
    const row = this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as unknown as SqliteRawUser | undefined;
    return row ? mapUser(row) : null;
  }

  async isSessionActive(): Promise<boolean> {
    const row = this.db
      .prepare('SELECT session_active FROM users WHERE session_active = 1 LIMIT 1')
      .get() as { session_active?: number } | undefined;
    return Boolean(row?.session_active);
  }

  async updateUserProfile(
    userId: string,
    patch: {
      full_name: string;
      phone_number: string;
      email: string;
      upi_handle: string;
      default_cycle: BudgetCycle;
      budget_alerts_enabled: boolean;
      email_reports_enabled: boolean;
      updated_at: string;
    }
  ): Promise<UserRow | null> {
    this.db
      .prepare(`
        UPDATE users
        SET full_name = ?, phone_number = ?, email = ?, upi_handle = ?,
            default_cycle = ?, budget_alerts_enabled = ?, email_reports_enabled = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.full_name,
        patch.phone_number,
        patch.email,
        patch.upi_handle,
        patch.default_cycle,
        Number(patch.budget_alerts_enabled),
        Number(patch.email_reports_enabled),
        patch.updated_at,
        userId
      );
    return this.getUserById(userId);
  }

  async updateUserPin(
    userId: string,
    hash: string,
    salt: string,
    nowIso: string
  ): Promise<UserRow | null> {
    this.db
      .prepare(`
        UPDATE users
        SET payment_pin_hash = ?, payment_pin_salt = ?, payment_pin_updated_at = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(hash, salt, nowIso, nowIso, userId);
    return this.getUserById(userId);
  }

  async logoutSession(userId: string, nowIso: string): Promise<void> {
    this.db
      .prepare('UPDATE users SET session_active = 0, updated_at = ? WHERE id = ? OR session_active = 1')
      .run(nowIso, userId);
  }

  async loginUser(userId: string, nowIso: string): Promise<UserRow | null> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('UPDATE users SET session_active = 0 WHERE session_active = 1').run();
      this.db.prepare('UPDATE users SET session_active = 1, updated_at = ? WHERE id = ?').run(nowIso, userId);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return this.getUserById(userId);
  }

  async registerUserWithPockets(input: {
    userId: string;
    fullName: string;
    phoneNumber: string;
    email: string;
    upiHandle: string;
    defaultCycle: BudgetCycle;
    pinHash: string | null;
    pinSalt: string | null;
    pinUpdatedAt: string | null;
    pocketFoodId: string;
    pocketBillsId: string;
    nowIso: string;
  }): Promise<UserRow | null> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('UPDATE users SET session_active = 0 WHERE session_active = 1').run();
      this.db
        .prepare(`
          INSERT INTO users (
            id, full_name, phone_number, email, upi_handle, bank_label,
            default_cycle, budget_alerts_enabled, email_reports_enabled,
            payment_pin_hash, payment_pin_salt, payment_pin_updated_at,
            session_active, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          input.userId,
          input.fullName,
          input.phoneNumber,
          input.email,
          input.upiHandle,
          'UPI Sandbox Wallet',
          input.defaultCycle,
          1,
          1,
          input.pinHash,
          input.pinSalt,
          input.pinUpdatedAt,
          1,
          input.nowIso,
          input.nowIso
        );

      const insertPocket = this.db.prepare(`
        INSERT INTO pockets (
          id, user_id, name, icon, color, cycle_type, budget_limit, is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `);
      insertPocket.run(
        input.pocketFoodId,
        input.userId,
        'Food',
        'restaurant',
        '#BDC2FF',
        input.defaultCycle,
        400000,
        input.nowIso,
        input.nowIso
      );
      insertPocket.run(
        input.pocketBillsId,
        input.userId,
        'Bills',
        'receipt_long',
        '#7B88FF',
        input.defaultCycle,
        200000,
        input.nowIso,
        input.nowIso
      );
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return this.getUserById(input.userId);
  }

  async listActivePockets(userId: string): Promise<PocketRow[]> {
    const rows = this.db
      .prepare('SELECT * FROM pockets WHERE user_id = ? AND is_archived = 0 ORDER BY created_at ASC')
      .all(userId) as unknown as SqliteRawPocket[];
    return rows.map(mapPocket);
  }

  async getActivePocket(userId: string, pocketId: string): Promise<PocketRow | null> {
    const row = this.db
      .prepare('SELECT * FROM pockets WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(pocketId, userId) as unknown as SqliteRawPocket | undefined;
    return row ? mapPocket(row) : null;
  }

  async createPocket(input: {
    id: string;
    userId: string;
    name: string;
    icon: string;
    color: string;
    cycleType: BudgetCycle;
    budgetLimit: number;
    nowIso: string;
  }): Promise<void> {
    this.db
      .prepare(`
        INSERT INTO pockets (id, user_id, name, icon, color, cycle_type, budget_limit, is_archived, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `)
      .run(
        input.id,
        input.userId,
        input.name,
        input.icon,
        input.color,
        input.cycleType,
        input.budgetLimit,
        input.nowIso,
        input.nowIso
      );
  }

  async updatePocket(
    userId: string,
    pocketId: string,
    patch: {
      name: string;
      icon: string;
      color: string;
      cycle_type: BudgetCycle;
      budget_limit: number;
      updated_at: string;
    }
  ): Promise<void> {
    this.db
      .prepare(`
        UPDATE pockets
        SET name = ?, icon = ?, color = ?, cycle_type = ?, budget_limit = ?, updated_at = ?
        WHERE id = ? AND user_id = ?
      `)
      .run(
        patch.name,
        patch.icon,
        patch.color,
        patch.cycle_type,
        patch.budget_limit,
        patch.updated_at,
        pocketId,
        userId
      );
  }

  async archivePocket(userId: string, pocketId: string, updatedAt: string): Promise<boolean> {
    const res = this.db
      .prepare('UPDATE pockets SET is_archived = 1, updated_at = ? WHERE id = ? AND user_id = ? AND is_archived = 0')
      .run(updatedAt, pocketId, userId);
    return Number(res.changes) > 0;
  }

  async listPocketTransactions(userId: string, pocketId: string): Promise<TransactionRow[]> {
    return this.db
      .prepare(`
        SELECT t.*, p.name AS pocket_name, p.color AS pocket_color
        FROM transactions t
        JOIN pockets p ON p.id = t.pocket_id
        WHERE t.user_id = ? AND t.pocket_id = ?
        ORDER BY t.spent_at DESC, t.created_at DESC
      `)
      .all(userId, pocketId) as unknown as TransactionRow[];
  }

  async listAllActiveTransactions(userId: string): Promise<TransactionRow[]> {
    return this.db
      .prepare(`
        SELECT t.*, p.name AS pocket_name, p.color AS pocket_color
        FROM transactions t
        JOIN pockets p ON p.id = t.pocket_id
        WHERE t.user_id = ? AND t.status = 'success' AND p.is_archived = 0
        ORDER BY t.spent_at DESC, t.created_at DESC
      `)
      .all(userId) as unknown as TransactionRow[];
  }

  async listRecentTransactions(userId: string, limit: number): Promise<TransactionRow[]> {
    return this.db
      .prepare(`
        SELECT t.*, p.name AS pocket_name, p.color AS pocket_color
        FROM transactions t
        JOIN pockets p ON p.id = t.pocket_id
        WHERE t.user_id = ? AND t.status = 'success' AND p.is_archived = 0
        ORDER BY t.spent_at DESC, t.created_at DESC
        LIMIT ?
      `)
      .all(userId, limit) as unknown as TransactionRow[];
  }

  async findTransactionByIdempotencyKey(
    userId: string,
    idempotencyKey: string
  ): Promise<TransactionRow | null> {
    const row = this.db
      .prepare(`
        SELECT t.*, p.name AS pocket_name, p.color AS pocket_color
        FROM transactions t
        JOIN pockets p ON p.id = t.pocket_id
        WHERE t.idempotency_key = ? AND t.user_id = ?
      `)
      .get(idempotencyKey, userId) as unknown as TransactionRow | undefined;
    return row ?? null;
  }

  async executePaymentTransaction(input: {
    id: string;
    userId: string;
    pocketId: string;
    amount: number;
    recipientName: string;
    recipientUpi: string;
    merchantCategory: string;
    idempotencyKey: string;
    note: string | null;
    nowIso: string;
  }): Promise<{ deduplicated: boolean; transaction: TransactionRow }> {
    const existing = await this.findTransactionByIdempotencyKey(input.userId, input.idempotencyKey);
    if (existing) return { deduplicated: true, transaction: existing };

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(`
          INSERT INTO transactions (
            id, user_id, pocket_id, amount, source, execution_mode, status,
            recipient_name, recipient_upi, merchant_category, auth_method,
            idempotency_key, note, spent_at, created_at
          ) VALUES (?, ?, ?, ?, 'in_app', 'sandbox', 'success', ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          input.id,
          input.userId,
          input.pocketId,
          input.amount,
          input.recipientName,
          input.recipientUpi,
          input.merchantCategory,
          'sandbox_payment_pin',
          input.idempotencyKey,
          input.note,
          input.nowIso,
          input.nowIso
        );
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const created = this.db
      .prepare(`
        SELECT t.*, p.name AS pocket_name, p.color AS pocket_color
        FROM transactions t
        JOIN pockets p ON p.id = t.pocket_id
        WHERE t.id = ?
      `)
      .get(input.id) as unknown as TransactionRow;

    return { deduplicated: false, transaction: created };
  }

  async insertExternalTransaction(input: {
    id: string;
    userId: string;
    pocketId: string;
    amount: number;
    recipientName: string;
    merchantCategory: string;
    note: string;
    spentAt: string;
    createdAt: string;
  }): Promise<TransactionRow> {
    this.db
      .prepare(`
        INSERT INTO transactions (
          id, user_id, pocket_id, amount, source, execution_mode, status,
          recipient_name, recipient_upi, merchant_category, auth_method,
          idempotency_key, note, spent_at, created_at
        ) VALUES (?, ?, ?, ?, 'external', 'manual_log', 'success', ?, NULL, ?, 'manual_external', NULL, ?, ?, ?)
      `)
      .run(
        input.id,
        input.userId,
        input.pocketId,
        input.amount,
        input.recipientName,
        input.merchantCategory,
        input.note,
        input.spentAt,
        input.createdAt
      );

    return this.db
      .prepare(`
        SELECT t.*, p.name AS pocket_name, p.color AS pocket_color
        FROM transactions t
        JOIN pockets p ON p.id = t.pocket_id
        WHERE t.id = ?
      `)
      .get(input.id) as unknown as TransactionRow;
  }

  async upsertEmailReport(input: {
    id: string;
    userId: string;
    reportType: 'monthly' | 'quarterly';
    periodStart: string;
    periodEnd: string;
    totalSpent: number;
    topCategory: string | null;
    vulnerableWindow: string | null;
    recommendationsJson: string;
    chartSvg: string;
    deliveryStatus: string;
    deliveryNote: string;
    sentAt: string | null;
    createdAt: string;
  }): Promise<void> {
    this.db
      .prepare(`
        INSERT INTO email_reports (
          id, user_id, report_type, period_start, period_end, total_spent,
          top_category, vulnerable_window, recommendations_json, chart_svg,
          delivery_status, delivery_note, sent_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, report_type, period_start, period_end) DO UPDATE SET
          total_spent = excluded.total_spent,
          top_category = excluded.top_category,
          vulnerable_window = excluded.vulnerable_window,
          recommendations_json = excluded.recommendations_json,
          chart_svg = excluded.chart_svg,
          delivery_status = excluded.delivery_status,
          delivery_note = excluded.delivery_note,
          sent_at = excluded.sent_at
      `)
      .run(
        input.id,
        input.userId,
        input.reportType,
        input.periodStart,
        input.periodEnd,
        input.totalSpent,
        input.topCategory,
        input.vulnerableWindow,
        input.recommendationsJson,
        input.chartSvg,
        input.deliveryStatus,
        input.deliveryNote,
        input.sentAt,
        input.createdAt
      );
  }

  async listEmailReports(userId: string): Promise<EmailReportRow[]> {
    return this.db
      .prepare('SELECT * FROM email_reports WHERE user_id = ? ORDER BY created_at DESC LIMIT 12')
      .all(userId) as unknown as EmailReportRow[];
  }

  close(): void {
    this.db.close();
  }
}
