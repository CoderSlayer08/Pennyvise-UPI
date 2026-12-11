import type { BudgetCycle } from '../domain/cycle.js';
import type { TransactionRow } from '../domain/insights.js';

export interface UserRow {
  id: string;
  full_name: string;
  phone_number: string;
  email: string;
  upi_handle: string;
  bank_label: string;
  default_cycle: BudgetCycle;
  budget_alerts_enabled: boolean;
  email_reports_enabled: boolean;
  payment_pin_hash: string | null;
  payment_pin_salt: string | null;
  payment_pin_updated_at: string | null;
  session_active: boolean;
  updated_at: string;
}

export interface PocketRow {
  id: string;
  user_id: string;
  name: string;
  icon: string;
  color: string;
  cycle_type: BudgetCycle;
  budget_limit: number;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmailReportRow {
  id: string;
  report_type: 'monthly' | 'quarterly';
  period_start: string;
  period_end: string;
  total_spent: number;
  top_category: string | null;
  vulnerable_window: string | null;
  recommendations_json: string;
  delivery_status: string;
  delivery_note: string;
  sent_at: string | null;
  created_at: string;
}

export interface AppStore {
  readonly kind: 'sqlite' | 'supabase';
  listAllUsers(): Promise<UserRow[]>;
  getActiveUser(): Promise<UserRow | null>;
  getUserById(userId: string): Promise<UserRow | null>;
  isSessionActive(): Promise<boolean>;
  updateUserProfile(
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
  ): Promise<UserRow | null>;
  updateUserPin(
    userId: string,
    hash: string,
    salt: string,
    nowIso: string
  ): Promise<UserRow | null>;
  logoutSession(userId: string, nowIso: string): Promise<void>;
  loginUser(userId: string, nowIso: string): Promise<UserRow | null>;
  registerUserWithPockets(input: {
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
  }): Promise<UserRow | null>;

  listActivePockets(userId: string): Promise<PocketRow[]>;
  getActivePocket(userId: string, pocketId: string): Promise<PocketRow | null>;
  createPocket(input: {
    id: string;
    userId: string;
    name: string;
    icon: string;
    color: string;
    cycleType: BudgetCycle;
    budgetLimit: number;
    nowIso: string;
  }): Promise<void>;
  updatePocket(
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
  ): Promise<void>;
  archivePocket(userId: string, pocketId: string, updatedAt: string): Promise<boolean>;

  listPocketTransactions(userId: string, pocketId: string): Promise<TransactionRow[]>;
  listAllActiveTransactions(userId: string): Promise<TransactionRow[]>;
  listRecentTransactions(userId: string, limit: number): Promise<TransactionRow[]>;
  findTransactionByIdempotencyKey(
    userId: string,
    idempotencyKey: string
  ): Promise<TransactionRow | null>;
  executePaymentTransaction(input: {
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
  }): Promise<{ deduplicated: boolean; transaction: TransactionRow }>;
  insertExternalTransaction(input: {
    id: string;
    userId: string;
    pocketId: string;
    amount: number;
    recipientName: string;
    merchantCategory: string;
    note: string;
    spentAt: string;
    createdAt: string;
  }): Promise<TransactionRow>;

  upsertEmailReport(input: {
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
  }): Promise<void>;
  listEmailReports(userId: string): Promise<EmailReportRow[]>;

  close(): void;
}
