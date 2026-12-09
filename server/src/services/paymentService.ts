import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { TransactionRow } from '../domain/insights.js';
import { PocketService, type PocketDto } from './pocketService.js';
import type { ProfileService } from './profileService.js';

export interface ExecutePaymentInput {
  userId: string;
  pocketId: string;
  amount: number; // paise
  recipientName: string;
  recipientUpi: string;
  merchantCategory: string;
  paymentPin: string;
  idempotencyKey: string;
  note?: string;
}

export interface LogExternalExpenseInput {
  userId: string;
  pocketId: string;
  amount: number; // paise
  recipientName: string;
  merchantCategory: string;
  note?: string;
  spentAt?: string;
}

export class PaymentService {
  constructor(
    private readonly db: DatabaseSync,
    private readonly pocketService: PocketService,
    private readonly profileService: ProfileService
  ) {}

  executeSandboxPayment(input: ExecutePaymentInput): {
    transaction: TransactionRow;
    pocket: PocketDto;
    deduplicated: boolean;
    overBudgetWarning: boolean;
  } {
    // Idempotency check before PIN/ledger mutation
    const existing = this.db
      .prepare(`
        SELECT t.*, p.name AS pocket_name, p.color AS pocket_color
        FROM transactions t
        JOIN pockets p ON p.id = t.pocket_id
        WHERE t.idempotency_key = ? AND t.user_id = ?
      `)
      .get(input.idempotencyKey, input.userId) as unknown as TransactionRow | undefined;

    if (existing) {
      const pocket = this.pocketService
        .listPockets(input.userId)
        .find((p) => p.id === existing.pocket_id);
      if (!pocket) throw new Error('Pocket not found for existing transaction');
      return {
        transaction: existing,
        pocket,
        deduplicated: true,
        overBudgetWarning: pocket.isOverBudget,
      };
    }

    // Verify permanent Sandbox Payment PIN before touching balances
    const pinCheck = this.profileService.verifyUserPaymentPin(input.userId, input.paymentPin);
    if (!pinCheck.hasPin) {
      const err = new Error('Please set your permanent Pennyvise UPI payment PIN first.');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    if (!pinCheck.valid) {
      const err = new Error('Incorrect payment PIN. Please try again.');
      (err as Error & { statusCode?: number }).statusCode = 401;
      throw err;
    }

    const pocketsBefore = this.pocketService.listPockets(input.userId);
    const targetPocket = pocketsBefore.find((p) => p.id === input.pocketId);
    if (!targetPocket) {
      throw new Error('Selected pocket not found');
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();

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
          id,
          input.userId,
          input.pocketId,
          input.amount,
          input.recipientName.trim(),
          input.recipientUpi.trim(),
          input.merchantCategory,
          'sandbox_payment_pin',
          input.idempotencyKey,
          input.note?.trim() ?? null,
          nowIso,
          nowIso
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
      .get(id) as unknown as TransactionRow;

    const updatedPocket = this.pocketService
      .listPockets(input.userId)
      .find((p) => p.id === input.pocketId)!;

    return {
      transaction: created,
      pocket: updatedPocket,
      deduplicated: false,
      overBudgetWarning: updatedPocket.isOverBudget,
    };
  }

  logExternalExpense(input: LogExternalExpenseInput): {
    transaction: TransactionRow;
    pocket: PocketDto;
  } {
    const targetPocket = this.pocketService
      .listPockets(input.userId)
      .find((p) => p.id === input.pocketId);
    if (!targetPocket) {
      throw new Error('Pocket not found');
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const spentAt = input.spentAt ?? nowIso;

    this.db
      .prepare(`
        INSERT INTO transactions (
          id, user_id, pocket_id, amount, source, execution_mode, status,
          recipient_name, recipient_upi, merchant_category, auth_method,
          idempotency_key, note, spent_at, created_at
        ) VALUES (?, ?, ?, ?, 'external', 'manual_log', 'success', ?, NULL, ?, 'manual_external', NULL, ?, ?, ?)
      `)
      .run(
        id,
        input.userId,
        input.pocketId,
        input.amount,
        input.recipientName.trim(),
        input.merchantCategory,
        input.note?.trim() || 'Added manually',
        spentAt,
        nowIso
      );

    const created = this.db
      .prepare(`
        SELECT t.*, p.name AS pocket_name, p.color AS pocket_color
        FROM transactions t
        JOIN pockets p ON p.id = t.pocket_id
        WHERE t.id = ?
      `)
      .get(id) as unknown as TransactionRow;

    const updatedPocket = this.pocketService
      .listPockets(input.userId)
      .find((p) => p.id === input.pocketId)!;

    return { transaction: created, pocket: updatedPocket };
  }

  listRecentTransactions(userId: string, limit = 15): TransactionRow[] {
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
}
