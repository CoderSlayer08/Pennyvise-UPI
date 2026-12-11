import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { BudgetCycle } from '../domain/cycle.js';
import type { TransactionRow } from '../domain/insights.js';
import type { AppStore, EmailReportRow, PocketRow, UserRow } from './store.js';

function throwIfError(error: { message: string } | null, context: string): void {
  if (error) {
    throw new Error(`Supabase ${context} failed: ${error.message}`);
  }
}

function mapUser(r: Record<string, unknown>): UserRow {
  return {
    id: String(r.id),
    full_name: String(r.full_name),
    phone_number: String(r.phone_number),
    email: String(r.email),
    upi_handle: String(r.upi_handle),
    bank_label: String(r.bank_label),
    default_cycle: r.default_cycle as BudgetCycle,
    budget_alerts_enabled: Boolean(r.budget_alerts_enabled),
    email_reports_enabled: Boolean(r.email_reports_enabled),
    payment_pin_hash: (r.payment_pin_hash as string | null) ?? null,
    payment_pin_salt: (r.payment_pin_salt as string | null) ?? null,
    payment_pin_updated_at: (r.payment_pin_updated_at as string | null) ?? null,
    session_active: Boolean(r.session_active),
    updated_at: String(r.updated_at),
  };
}

function mapPocket(r: Record<string, unknown>): PocketRow {
  return {
    id: String(r.id),
    user_id: String(r.user_id),
    name: String(r.name),
    icon: String(r.icon),
    color: String(r.color),
    cycle_type: r.cycle_type as BudgetCycle,
    budget_limit: Number(r.budget_limit),
    is_archived: Boolean(r.is_archived),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  };
}

function mapTx(r: Record<string, unknown>, pocketMap?: Map<string, PocketRow>): TransactionRow {
  const pocket = pocketMap?.get(String(r.pocket_id));
  return {
    id: String(r.id),
    pocket_id: String(r.pocket_id),
    pocket_name: pocket?.name ?? (r.pocket_name as string | undefined),
    pocket_color: pocket?.color ?? (r.pocket_color as string | undefined),
    amount: Number(r.amount),
    source: r.source as TransactionRow['source'],
    execution_mode: r.execution_mode as TransactionRow['execution_mode'],
    status: r.status as TransactionRow['status'],
    recipient_name: String(r.recipient_name),
    recipient_upi: (r.recipient_upi as string | null) ?? null,
    merchant_category: String(r.merchant_category),
    auth_method: (r.auth_method as string | null) ?? null,
    note: (r.note as string | null) ?? null,
    spent_at: String(r.spent_at),
    created_at: String(r.created_at),
  };
}

export class SupabaseStore implements AppStore {
  readonly kind = 'supabase' as const;
  private readonly client: SupabaseClient;

  constructor(supabaseUrl: string, supabaseSecretKey: string) {
    this.client = createClient(supabaseUrl, supabaseSecretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  async listAllUsers(): Promise<UserRow[]> {
    const { data, error } = await this.client
      .from('users')
      .select('*')
      .order('session_active', { ascending: false })
      .order('updated_at', { ascending: false });
    throwIfError(error, 'listAllUsers');
    return (data ?? []).map(mapUser);
  }

  async getActiveUser(): Promise<UserRow | null> {
    const { data: activeRow, error } = await this.client
      .from('users')
      .select('*')
      .eq('session_active', true)
      .limit(1)
      .maybeSingle();
    throwIfError(error, 'getActiveUser');
    if (activeRow) return mapUser(activeRow);

    const { data: fallbackRow, error: fbErr } = await this.client
      .from('users')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    throwIfError(fbErr, 'getActiveUserFallback');
    return fallbackRow ? mapUser(fallbackRow) : null;
  }

  async getUserById(userId: string): Promise<UserRow | null> {
    const { data, error } = await this.client
      .from('users')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    throwIfError(error, 'getUserById');
    return data ? mapUser(data) : null;
  }

  async isSessionActive(): Promise<boolean> {
    const { data, error } = await this.client
      .from('users')
      .select('id')
      .eq('session_active', true)
      .limit(1)
      .maybeSingle();
    throwIfError(error, 'isSessionActive');
    return Boolean(data);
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
    const { data, error } = await this.client
      .from('users')
      .update(patch)
      .eq('id', userId)
      .select('*')
      .maybeSingle();
    throwIfError(error, 'updateUserProfile');
    return data ? mapUser(data) : null;
  }

  async updateUserPin(
    userId: string,
    hash: string,
    salt: string,
    nowIso: string
  ): Promise<UserRow | null> {
    const { data, error } = await this.client
      .from('users')
      .update({
        payment_pin_hash: hash,
        payment_pin_salt: salt,
        payment_pin_updated_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', userId)
      .select('*')
      .maybeSingle();
    throwIfError(error, 'updateUserPin');
    return data ? mapUser(data) : null;
  }

  async logoutSession(userId: string, nowIso: string): Promise<void> {
    const { error } = await this.client
      .from('users')
      .update({ session_active: false, updated_at: nowIso })
      .or(`id.eq.${userId},session_active.eq.true`);
    throwIfError(error, 'logoutSession');
  }

  async loginUser(userId: string, nowIso: string): Promise<UserRow | null> {
    const { error } = await this.client.rpc('login_pennyvise_user', {
      p_user_id: userId,
      p_now: nowIso,
    });
    throwIfError(error, 'loginUser');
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
    const { error } = await this.client.rpc('register_pennyvise_user', {
      p_user_id: input.userId,
      p_full_name: input.fullName,
      p_phone_number: input.phoneNumber,
      p_email: input.email,
      p_upi_handle: input.upiHandle,
      p_default_cycle: input.defaultCycle,
      p_pin_hash: input.pinHash,
      p_pin_salt: input.pinSalt,
      p_pin_updated_at: input.pinUpdatedAt,
      p_pocket_food_id: input.pocketFoodId,
      p_pocket_bills_id: input.pocketBillsId,
      p_now: input.nowIso,
    });
    throwIfError(error, 'registerUserWithPockets');
    return this.getUserById(input.userId);
  }

  async listActivePockets(userId: string): Promise<PocketRow[]> {
    const { data, error } = await this.client
      .from('pockets')
      .select('*')
      .eq('user_id', userId)
      .eq('is_archived', false)
      .order('created_at', { ascending: true });
    throwIfError(error, 'listActivePockets');
    return (data ?? []).map(mapPocket);
  }

  async getActivePocket(userId: string, pocketId: string): Promise<PocketRow | null> {
    const { data, error } = await this.client
      .from('pockets')
      .select('*')
      .eq('id', pocketId)
      .eq('user_id', userId)
      .eq('is_archived', false)
      .maybeSingle();
    throwIfError(error, 'getActivePocket');
    return data ? mapPocket(data) : null;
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
    const { error } = await this.client.from('pockets').insert({
      id: input.id,
      user_id: input.userId,
      name: input.name,
      icon: input.icon,
      color: input.color,
      cycle_type: input.cycleType,
      budget_limit: input.budgetLimit,
      is_archived: false,
      created_at: input.nowIso,
      updated_at: input.nowIso,
    });
    throwIfError(error, 'createPocket');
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
    const { error } = await this.client
      .from('pockets')
      .update(patch)
      .eq('id', pocketId)
      .eq('user_id', userId);
    throwIfError(error, 'updatePocket');
  }

  async archivePocket(userId: string, pocketId: string, updatedAt: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('pockets')
      .update({ is_archived: true, updated_at: updatedAt })
      .eq('id', pocketId)
      .eq('user_id', userId)
      .eq('is_archived', false)
      .select('id');
    throwIfError(error, 'archivePocket');
    return (data?.length ?? 0) > 0;
  }

  async listPocketTransactions(userId: string, pocketId: string): Promise<TransactionRow[]> {
    const [pocket, txRes] = await Promise.all([
      this.getActivePocket(userId, pocketId),
      this.client
        .from('transactions')
        .select('*')
        .eq('user_id', userId)
        .eq('pocket_id', pocketId)
        .order('spent_at', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);
    throwIfError(txRes.error, 'listPocketTransactions');
    const pocketMap = new Map<string, PocketRow>();
    if (pocket) pocketMap.set(pocket.id, pocket);
    return (txRes.data ?? []).map((r) => mapTx(r, pocketMap));
  }

  async listAllActiveTransactions(userId: string): Promise<TransactionRow[]> {
    const pockets = await this.listActivePockets(userId);
    if (pockets.length === 0) return [];
    const pocketMap = new Map(pockets.map((p) => [p.id, p]));
    const { data, error } = await this.client
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'success')
      .in(
        'pocket_id',
        pockets.map((p) => p.id)
      )
      .order('spent_at', { ascending: false })
      .order('created_at', { ascending: false });
    throwIfError(error, 'listAllActiveTransactions');
    return (data ?? []).map((r) => mapTx(r, pocketMap));
  }

  async listRecentTransactions(userId: string, limit: number): Promise<TransactionRow[]> {
    const pockets = await this.listActivePockets(userId);
    if (pockets.length === 0) return [];
    const pocketMap = new Map(pockets.map((p) => [p.id, p]));
    const { data, error } = await this.client
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'success')
      .in(
        'pocket_id',
        pockets.map((p) => p.id)
      )
      .order('spent_at', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit);
    throwIfError(error, 'listRecentTransactions');
    return (data ?? []).map((r) => mapTx(r, pocketMap));
  }

  async findTransactionByIdempotencyKey(
    userId: string,
    idempotencyKey: string
  ): Promise<TransactionRow | null> {
    const { data, error } = await this.client
      .from('transactions')
      .select('*')
      .eq('idempotency_key', idempotencyKey)
      .eq('user_id', userId)
      .maybeSingle();
    throwIfError(error, 'findTransactionByIdempotencyKey');
    if (!data) return null;
    const pocket = await this.getActivePocket(userId, String(data.pocket_id));
    const pocketMap = new Map<string, PocketRow>();
    if (pocket) pocketMap.set(pocket.id, pocket);
    return mapTx(data, pocketMap);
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
    const { data, error } = await this.client.rpc('execute_sandbox_payment', {
      p_tx_id: input.id,
      p_user_id: input.userId,
      p_pocket_id: input.pocketId,
      p_amount: input.amount,
      p_recipient_name: input.recipientName,
      p_recipient_upi: input.recipientUpi,
      p_merchant_category: input.merchantCategory,
      p_idempotency_key: input.idempotencyKey,
      p_note: input.note,
      p_now: input.nowIso,
    });
    throwIfError(error, 'executePaymentTransaction');
    const payload = data as { deduplicated: boolean; transaction: Record<string, unknown> };
    const pocket = await this.getActivePocket(input.userId, String(payload.transaction.pocket_id));
    const pocketMap = new Map<string, PocketRow>();
    if (pocket) pocketMap.set(pocket.id, pocket);
    return {
      deduplicated: Boolean(payload.deduplicated),
      transaction: mapTx(payload.transaction, pocketMap),
    };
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
    const { data, error } = await this.client
      .from('transactions')
      .insert({
        id: input.id,
        user_id: input.userId,
        pocket_id: input.pocketId,
        amount: input.amount,
        source: 'external',
        execution_mode: 'manual_log',
        status: 'success',
        recipient_name: input.recipientName,
        recipient_upi: null,
        merchant_category: input.merchantCategory,
        auth_method: 'manual_external',
        idempotency_key: null,
        note: input.note,
        spent_at: input.spentAt,
        created_at: input.createdAt,
      })
      .select('*')
      .single();
    throwIfError(error, 'insertExternalTransaction');
    const pocket = await this.getActivePocket(input.userId, input.pocketId);
    const pocketMap = new Map<string, PocketRow>();
    if (pocket) pocketMap.set(pocket.id, pocket);
    return mapTx(data, pocketMap);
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
    const { error } = await this.client.from('email_reports').upsert(
      {
        id: input.id,
        user_id: input.userId,
        report_type: input.reportType,
        period_start: input.periodStart,
        period_end: input.periodEnd,
        total_spent: input.totalSpent,
        top_category: input.topCategory,
        vulnerable_window: input.vulnerableWindow,
        recommendations_json: input.recommendationsJson,
        chart_svg: input.chartSvg,
        delivery_status: input.deliveryStatus,
        delivery_note: input.deliveryNote,
        sent_at: input.sentAt,
        created_at: input.createdAt,
      },
      { onConflict: 'user_id,report_type,period_start,period_end' }
    );
    throwIfError(error, 'upsertEmailReport');
  }

  async listEmailReports(userId: string): Promise<EmailReportRow[]> {
    const { data, error } = await this.client
      .from('email_reports')
      .select(
        'id, report_type, period_start, period_end, total_spent, top_category, vulnerable_window, recommendations_json, delivery_status, delivery_note, sent_at, created_at'
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(12);
    throwIfError(error, 'listEmailReports');
    return (data ?? []).map((r) => ({
      id: String(r.id),
      report_type: r.report_type as 'monthly' | 'quarterly',
      period_start: String(r.period_start),
      period_end: String(r.period_end),
      total_spent: Number(r.total_spent),
      top_category: (r.top_category as string | null) ?? null,
      vulnerable_window: (r.vulnerable_window as string | null) ?? null,
      recommendations_json: String(r.recommendations_json),
      delivery_status: String(r.delivery_status),
      delivery_note: String(r.delivery_note),
      sent_at: (r.sent_at as string | null) ?? null,
      created_at: String(r.created_at),
    }));
  }

  close(): void {
    // Stateless HTTPS client; no local handle to close
  }
}
