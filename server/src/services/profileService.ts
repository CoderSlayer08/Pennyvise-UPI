import crypto from 'node:crypto';
import type { AppStore, UserRow } from '../db/store.js';
import type { BudgetCycle } from '../domain/cycle.js';
import { hashClientPinDigest, verifyClientPinDigest } from '../domain/pin.js';

export interface UserProfileDto {
  id: string;
  fullName: string;
  phoneNumber: string;
  email: string;
  upiHandle: string;
  bankLabel: string;
  defaultCycle: BudgetCycle;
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

export class ProfileService {
  constructor(private readonly store: AppStore) {}

  async getActiveUser(): Promise<UserProfileDto> {
    const row = await this.store.getActiveUser();
    if (!row) {
      throw new Error('No user profile found in database');
    }
    return this.mapUser(row);
  }

  async getUserById(userId: string): Promise<UserProfileDto> {
    const row = await this.store.getUserById(userId);
    if (!row) {
      throw new Error('User not found');
    }
    return this.mapUser(row);
  }

  async updateProfile(
    userId: string,
    patch: Partial<{
      fullName: string;
      phoneNumber: string;
      email: string;
      upiHandle: string;
      defaultCycle: BudgetCycle;
      budgetAlertsEnabled: boolean;
      emailReportsEnabled: boolean;
    }>
  ): Promise<UserProfileDto> {
    const existing = await this.store.getUserById(userId);
    if (!existing) throw new Error('User not found');

    const updated = await this.store.updateUserProfile(userId, {
      full_name: patch.fullName?.trim() ?? existing.full_name,
      phone_number: patch.phoneNumber?.trim() ?? existing.phone_number,
      email: patch.email?.trim() ?? existing.email,
      upi_handle: patch.upiHandle?.trim() ?? existing.upi_handle,
      default_cycle: patch.defaultCycle ?? existing.default_cycle,
      budget_alerts_enabled:
        patch.budgetAlertsEnabled !== undefined
          ? patch.budgetAlertsEnabled
          : existing.budget_alerts_enabled,
      email_reports_enabled:
        patch.emailReportsEnabled !== undefined
          ? patch.emailReportsEnabled
          : existing.email_reports_enabled,
      updated_at: new Date().toISOString(),
    });

    if (!updated) throw new Error('User not found after update');
    return this.mapUser(updated);
  }

  async setOrChangePaymentPin(
    userId: string,
    input: { currentPinHash?: string; newPinHash: string }
  ): Promise<UserProfileDto> {
    const existing = await this.store.getUserById(userId);
    if (!existing) throw new Error('User not found');

    if (existing.payment_pin_hash && existing.payment_pin_salt) {
      if (
        !input.currentPinHash ||
        !verifyClientPinDigest(
          input.currentPinHash,
          existing.payment_pin_hash,
          existing.payment_pin_salt
        )
      ) {
        const err = new Error('Current payment PIN is incorrect');
        (err as Error & { statusCode?: number }).statusCode = 401;
        throw err;
      }
    }

    const { hash, salt } = hashClientPinDigest(input.newPinHash);
    const nowIso = new Date().toISOString();
    const updated = await this.store.updateUserPin(userId, hash, salt, nowIso);
    if (!updated) throw new Error('Failed to update PIN');
    return this.mapUser(updated);
  }

  async verifyUserPaymentPin(
    userId: string,
    clientPinHash: string
  ): Promise<{ hasPin: boolean; valid: boolean }> {
    const existing = await this.store.getUserById(userId);
    if (!existing || !existing.payment_pin_hash || !existing.payment_pin_salt) {
      return { hasPin: false, valid: false };
    }
    return {
      hasPin: true,
      valid: verifyClientPinDigest(
        clientPinHash,
        existing.payment_pin_hash,
        existing.payment_pin_salt
      ),
    };
  }

  async isSessionActive(): Promise<boolean> {
    return this.store.isSessionActive();
  }

  async getSessionStatus(): Promise<SessionStatusDto> {
    const rows = await this.store.listAllUsers();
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

  async logout(userId: string): Promise<SessionStatusDto> {
    await this.store.logoutSession(userId, new Date().toISOString());
    return this.getSessionStatus();
  }

  async login(input: {
    userId?: string;
    identifier?: string;
    paymentPinHash?: string;
  }): Promise<UserProfileDto> {
    let row: UserRow | null = null;

    if (input.userId?.trim()) {
      row = await this.store.getUserById(input.userId.trim());
    } else if (input.identifier?.trim()) {
      const normalized = input.identifier.trim().toLowerCase();
      const normalizedPhone = normalized.replace(/\s+/g, '');
      const allUsers = await this.store.listAllUsers();
      row =
        allUsers.find(
          (u) =>
            u.email.toLowerCase() === normalized ||
            u.upi_handle.toLowerCase() === normalized ||
            u.phone_number.toLowerCase().replace(/\s+/g, '') === normalizedPhone
        ) ?? null;
    } else {
      const allUsers = await this.store.listAllUsers();
      row = allUsers[0] ?? null;
    }

    if (!row) {
      const err = new Error('No Pennyvise UPI account matches those details.');
      (err as Error & { statusCode?: number }).statusCode = 401;
      throw err;
    }

    if (row.payment_pin_hash && row.payment_pin_salt) {
      if (
        !input.paymentPinHash ||
        !verifyClientPinDigest(
          input.paymentPinHash,
          row.payment_pin_hash,
          row.payment_pin_salt
        )
      ) {
        const err = new Error('Incorrect permanent payment PIN.');
        (err as Error & { statusCode?: number }).statusCode = 401;
        throw err;
      }
    }

    const loggedIn = await this.store.loginUser(row.id, new Date().toISOString());
    if (!loggedIn) throw new Error('Unable to restore user session');
    return this.mapUser(loggedIn);
  }

  async registerAccount(input: {
    fullName: string;
    phoneNumber: string;
    email: string;
    upiHandle?: string;
    defaultCycle?: BudgetCycle;
    paymentPinHash?: string;
  }): Promise<UserProfileDto> {
    const fullName = input.fullName.trim();
    const phoneNumber = input.phoneNumber.trim();
    const email = input.email.trim().toLowerCase();
    const defaultCycle = input.defaultCycle ?? 'monthly';

    const allUsers = await this.store.listAllUsers();
    const normalizedPhone = phoneNumber.toLowerCase().replace(/\s+/g, '');
    if (
      allUsers.some((u) => u.phone_number.toLowerCase().replace(/\s+/g, '') === normalizedPhone)
    ) {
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

    if (input.paymentPinHash) {
      const hashed = hashClientPinDigest(input.paymentPinHash);
      pinHash = hashed.hash;
      pinSalt = hashed.salt;
      pinUpdatedAt = nowIso;
    }

    const userId = `user-${crypto.randomUUID()}`;
    const created = await this.store.registerUserWithPockets({
      userId,
      fullName,
      phoneNumber,
      email,
      upiHandle,
      defaultCycle,
      pinHash,
      pinSalt,
      pinUpdatedAt,
      pocketFoodId: `pocket-${crypto.randomUUID()}`,
      pocketBillsId: `pocket-${crypto.randomUUID()}`,
      nowIso,
    });

    if (!created) throw new Error('Failed to create account');
    return this.mapUser(created);
  }

  private mapHint(row: UserRow): SessionAccountHint {
    return {
      id: row.id,
      fullName: row.full_name,
      upiHandle: row.upi_handle,
      phoneNumber: row.phone_number,
      email: row.email,
      hasPaymentPin: Boolean(row.payment_pin_hash && row.payment_pin_salt),
    };
  }

  private mapUser(row: UserRow): UserProfileDto {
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
