import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { hashPaymentPin, verifyPaymentPin } from '../domain/pin.js';

export interface UserProfileDto {
  id: string;
  fullName: string;
  phoneNumber: string;
  email: string;
  upiHandle: string;
  bankLabel: string;
  defaultCycle: 'weekly' | 'monthly';
  budgetAlertsEnabled: boolean;
  emailReportsEnabled: boolean;
  hasPaymentPin: boolean;
  paymentPinUpdatedAt: string | null;
  updatedAt: string;
}

export interface SessionAccountHint {
  id: string;
  fullName: string;
  upiHandle: string;
  phoneNumber: string;
  email: string;
  hasPaymentPin: boolean;
}

export interface SessionStatusDto {
  authenticated: boolean;
  accountHint: SessionAccountHint;
  accounts: SessionAccountHint[];
}

interface RawUserRow {
  id: string;
  full_name: string;
  phone_number: string;
  email: string;
  upi_handle: string;
  bank_label: string;
  default_cycle: 'weekly' | 'monthly';
  budget_alerts_enabled: number;
  email_reports_enabled: number;
  payment_pin_hash: string | null;
  payment_pin_salt: string | null;
  payment_pin_updated_at: string | null;
  session_active: number;
  updated_at: string;
}

export class ProfileService {
  constructor(private readonly db: DatabaseSync) {}

  getActiveUser(): UserProfileDto {
    const row =
      (this.db
        .prepare('SELECT * FROM users WHERE session_active = 1 LIMIT 1')
        .get() as unknown as RawUserRow | undefined) ??
      (this.db
        .prepare('SELECT * FROM users ORDER BY updated_at DESC LIMIT 1')
        .get() as unknown as RawUserRow | undefined);
    if (!row) {
      throw new Error('No user profile found in database');
    }
    return this.mapUser(row);
  }

  getUserById(userId: string): UserProfileDto {
    const row = this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as unknown as RawUserRow | undefined;
    if (!row) {
      throw new Error('User not found');
    }
    return this.mapUser(row);
  }

  updateProfile(
    userId: string,
    patch: Partial<{
      fullName: string;
      phoneNumber: string;
      email: string;
      upiHandle: string;
      defaultCycle: 'weekly' | 'monthly';
      budgetAlertsEnabled: boolean;
      emailReportsEnabled: boolean;
    }>
  ): UserProfileDto {
    const existing = this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as unknown as RawUserRow | undefined;
    if (!existing) throw new Error('User not found');

    const updatedAt = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE users
        SET full_name = ?,
            phone_number = ?,
            email = ?,
            upi_handle = ?,
            default_cycle = ?,
            budget_alerts_enabled = ?,
            email_reports_enabled = ?,
            updated_at = ?
        WHERE id = ?
      `)
      .run(
        patch.fullName?.trim() ?? existing.full_name,
        patch.phoneNumber?.trim() ?? existing.phone_number,
        patch.email?.trim() ?? existing.email,
        patch.upiHandle?.trim() ?? existing.upi_handle,
        patch.defaultCycle ?? existing.default_cycle,
        patch.budgetAlertsEnabled !== undefined
          ? Number(patch.budgetAlertsEnabled)
          : existing.budget_alerts_enabled,
        patch.emailReportsEnabled !== undefined
          ? Number(patch.emailReportsEnabled)
          : existing.email_reports_enabled,
        updatedAt,
        userId
      );

    return this.getUserById(userId);
  }

  setOrChangePaymentPin(
    userId: string,
    input: { currentPin?: string; newPin: string }
  ): UserProfileDto {
    const existing = this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as unknown as RawUserRow | undefined;
    if (!existing) throw new Error('User not found');

    if (existing.payment_pin_hash && existing.payment_pin_salt) {
      if (!input.currentPin || !verifyPaymentPin(input.currentPin, existing.payment_pin_hash, existing.payment_pin_salt)) {
        const err = new Error('Current payment PIN is incorrect');
        (err as Error & { statusCode?: number }).statusCode = 401;
        throw err;
      }
    }

    const { hash, salt } = hashPaymentPin(input.newPin);
    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE users
        SET payment_pin_hash = ?,
            payment_pin_salt = ?,
            payment_pin_updated_at = ?,
            updated_at = ?
        WHERE id = ?
      `)
      .run(hash, salt, nowIso, nowIso, userId);

    return this.getUserById(userId);
  }

  verifyUserPaymentPin(userId: string, pin: string): { hasPin: boolean; valid: boolean } {
    const existing = this.db
      .prepare('SELECT payment_pin_hash, payment_pin_salt FROM users WHERE id = ?')
      .get(userId) as { payment_pin_hash: string | null; payment_pin_salt: string | null } | undefined;
    if (!existing || !existing.payment_pin_hash || !existing.payment_pin_salt) {
      return { hasPin: false, valid: false };
    }
    return {
      hasPin: true,
      valid: verifyPaymentPin(pin, existing.payment_pin_hash, existing.payment_pin_salt),
    };
  }

  isSessionActive(): boolean {
    const row = this.db
      .prepare('SELECT session_active FROM users WHERE session_active = 1 LIMIT 1')
      .get() as { session_active?: number } | undefined;
    return Boolean(row?.session_active);
  }

  getSessionStatus(): SessionStatusDto {
    const rows = this.db
      .prepare('SELECT * FROM users ORDER BY session_active DESC, updated_at DESC')
      .all() as unknown as RawUserRow[];
    if (rows.length === 0) {
      throw new Error('No user profile found in database');
    }
    const accounts = rows.map((row) => this.mapHint(row));
    const active = rows.find((r) => Boolean(r.session_active));
    return {
      authenticated: Boolean(active),
      accountHint: active ? this.mapHint(active) : accounts[0],
      accounts,
    };
  }

  logout(userId: string): SessionStatusDto {
    const nowIso = new Date().toISOString();
    this.db
      .prepare('UPDATE users SET session_active = 0, updated_at = ? WHERE id = ? OR session_active = 1')
      .run(nowIso, userId);
    return this.getSessionStatus();
  }

  login(input: { userId?: string; identifier?: string; paymentPin?: string }): UserProfileDto {
    let row: RawUserRow | undefined;

    if (input.userId?.trim()) {
      row = this.db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(input.userId.trim()) as unknown as RawUserRow | undefined;
    } else if (input.identifier?.trim()) {
      const normalized = input.identifier.trim().toLowerCase();
      const normalizedPhone = normalized.replace(/\s+/g, '');
      const allUsers = this.db.prepare('SELECT * FROM users').all() as unknown as RawUserRow[];
      row = allUsers.find(
        (u) =>
          u.email.toLowerCase() === normalized ||
          u.upi_handle.toLowerCase() === normalized ||
          u.phone_number.toLowerCase().replace(/\s+/g, '') === normalizedPhone
      );
    } else {
      row = this.db
        .prepare('SELECT * FROM users ORDER BY updated_at DESC LIMIT 1')
        .get() as unknown as RawUserRow | undefined;
    }

    if (!row) {
      const err = new Error('No Pennyvise UPI account matches those details.');
      (err as Error & { statusCode?: number }).statusCode = 401;
      throw err;
    }

    if (row.payment_pin_hash && row.payment_pin_salt) {
      if (!input.paymentPin || !verifyPaymentPin(input.paymentPin, row.payment_pin_hash, row.payment_pin_salt)) {
        const err = new Error('Incorrect permanent payment PIN.');
        (err as Error & { statusCode?: number }).statusCode = 401;
        throw err;
      }
    }

    const nowIso = new Date().toISOString();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('UPDATE users SET session_active = 0 WHERE session_active = 1').run();
      this.db
        .prepare('UPDATE users SET session_active = 1, updated_at = ? WHERE id = ?')
        .run(nowIso, row.id);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return this.getUserById(row.id);
  }

  registerAccount(input: {
    fullName: string;
    phoneNumber: string;
    email: string;
    upiHandle?: string;
    defaultCycle?: 'weekly' | 'monthly';
    paymentPin?: string;
  }): UserProfileDto {
    const fullName = input.fullName.trim();
    const phoneNumber = input.phoneNumber.trim();
    const email = input.email.trim().toLowerCase();
    const defaultCycle = input.defaultCycle ?? 'monthly';

    const allUsers = this.db.prepare('SELECT * FROM users').all() as unknown as RawUserRow[];
    const normalizedPhone = phoneNumber.toLowerCase().replace(/\s+/g, '');
    if (allUsers.some((u) => u.phone_number.toLowerCase().replace(/\s+/g, '') === normalizedPhone)) {
      const err = new Error('An account with this phone number already exists. Sign in instead.');
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }
    if (allUsers.some((u) => u.email.toLowerCase() === email)) {
      const err = new Error('An account with this email already exists. Sign in instead.');
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }

    let upiHandle = (input.upiHandle ?? '').trim().toLowerCase();
    if (!upiHandle) {
      const slug =
        fullName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '.')
          .replace(/^\.+|\.+$/g, '') || 'user';
      let candidate = `${slug}@okpennyvise`;
      let counter = 2;
      while (allUsers.some((u) => u.upi_handle.toLowerCase() === candidate)) {
        candidate = `${slug}${counter}@okpennyvise`;
        counter += 1;
      }
      upiHandle = candidate;
    } else if (allUsers.some((u) => u.upi_handle.toLowerCase() === upiHandle)) {
      const err = new Error('That UPI ID is already registered. Choose another or sign in.');
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }

    let pinHash: string | null = null;
    let pinSalt: string | null = null;
    let pinUpdatedAt: string | null = null;
    const nowIso = new Date().toISOString();

    if (input.paymentPin) {
      const hashed = hashPaymentPin(input.paymentPin);
      pinHash = hashed.hash;
      pinSalt = hashed.salt;
      pinUpdatedAt = nowIso;
    }

    const userId = `user-${crypto.randomUUID()}`;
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
          userId,
          fullName,
          phoneNumber,
          email,
          upiHandle,
          'UPI Sandbox Wallet',
          defaultCycle,
          1,
          1,
          pinHash,
          pinSalt,
          pinUpdatedAt,
          1,
          nowIso,
          nowIso
        );

      const insertPocket = this.db.prepare(`
        INSERT INTO pockets (
          id, user_id, name, icon, color, cycle_type, budget_limit, is_archived, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `);
      insertPocket.run(
        `pocket-${crypto.randomUUID()}`,
        userId,
        'Food',
        'restaurant',
        '#BDC2FF',
        defaultCycle,
        400000,
        nowIso,
        nowIso
      );
      insertPocket.run(
        `pocket-${crypto.randomUUID()}`,
        userId,
        'Bills',
        'receipt_long',
        '#7B88FF',
        defaultCycle,
        200000,
        nowIso,
        nowIso
      );

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return this.getUserById(userId);
  }

  private mapHint(row: RawUserRow): SessionAccountHint {
    return {
      id: row.id,
      fullName: row.full_name,
      upiHandle: row.upi_handle,
      phoneNumber: row.phone_number,
      email: row.email,
      hasPaymentPin: Boolean(row.payment_pin_hash && row.payment_pin_salt),
    };
  }

  private mapUser(row: RawUserRow): UserProfileDto {
    return {
      id: row.id,
      fullName: row.full_name,
      phoneNumber: row.phone_number,
      email: row.email,
      upiHandle: row.upi_handle,
      bankLabel: row.bank_label,
      defaultCycle: row.default_cycle,
      budgetAlertsEnabled: Boolean(row.budget_alerts_enabled),
      emailReportsEnabled: Boolean(row.email_reports_enabled),
      hasPaymentPin: Boolean(row.payment_pin_hash && row.payment_pin_salt),
      paymentPinUpdatedAt: row.payment_pin_updated_at,
      updatedAt: row.updated_at,
    };
  }
}
