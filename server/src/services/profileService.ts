import type { DatabaseSync } from 'node:sqlite';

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
  updatedAt: string;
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
      updatedAt: row.updated_at,
    };
  }
}
