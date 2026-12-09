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
  fullName: string;
  upiHandle: string;
  phoneNumber: string;
  hasPaymentPin: boolean;
}

export interface SessionStatusDto {
  authenticated: boolean;
  accountHint: SessionAccountHint;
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
    const row = this.db.prepare('SELECT * FROM users LIMIT 1').get() as unknown as RawUserRow | undefined;
    if (!row) {
      throw new Error('No user profile found in database');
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

    return this.getActiveUser();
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

    return this.getActiveUser();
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
    const row = this.db.prepare('SELECT session_active FROM users LIMIT 1').get() as
      | { session_active?: number }
      | undefined;
    return row ? Boolean(row.session_active) : false;
  }

  getSessionStatus(): SessionStatusDto {
    const row = this.db.prepare('SELECT * FROM users LIMIT 1').get() as unknown as RawUserRow | undefined;
    if (!row) {
      throw new Error('No user profile found in database');
    }
    return {
      authenticated: Boolean(row.session_active),
      accountHint: {
        fullName: row.full_name,
        upiHandle: row.upi_handle,
        phoneNumber: row.phone_number,
        hasPaymentPin: Boolean(row.payment_pin_hash && row.payment_pin_salt),
      },
    };
  }

  logout(userId: string): SessionStatusDto {
    const nowIso = new Date().toISOString();
    this.db
      .prepare('UPDATE users SET session_active = 0, updated_at = ? WHERE id = ?')
      .run(nowIso, userId);
    return this.getSessionStatus();
  }

  login(input: { identifier?: string; paymentPin?: string }): UserProfileDto {
    const row = this.db.prepare('SELECT * FROM users LIMIT 1').get() as unknown as RawUserRow | undefined;
    if (!row) {
      throw new Error('No user profile found in database');
    }

    const trimmedIdentifier = input.identifier?.trim().toLowerCase();
    if (trimmedIdentifier) {
      const normalizedPhone = row.phone_number.toLowerCase().replace(/\s+/g, '');
      const inputPhone = trimmedIdentifier.replace(/\s+/g, '');
      const matches =
        trimmedIdentifier === row.email.toLowerCase() ||
        trimmedIdentifier === row.upi_handle.toLowerCase() ||
        inputPhone === normalizedPhone;
      if (!matches) {
        const err = new Error('No Pennyvise UPI account matches that phone, email, or UPI ID.');
        (err as Error & { statusCode?: number }).statusCode = 401;
        throw err;
      }
    }

    if (row.payment_pin_hash && row.payment_pin_salt) {
      if (!input.paymentPin || !verifyPaymentPin(input.paymentPin, row.payment_pin_hash, row.payment_pin_salt)) {
        const err = new Error('Incorrect permanent payment PIN.');
        (err as Error & { statusCode?: number }).statusCode = 401;
        throw err;
      }
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare('UPDATE users SET session_active = 1, updated_at = ? WHERE id = ?')
      .run(nowIso, row.id);
    return this.getActiveUser();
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
