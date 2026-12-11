import crypto from 'node:crypto';
import type { AppStore } from '../db/store.js';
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
  paymentPinHash: string;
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
    private readonly store: AppStore,
    private readonly pocketService: PocketService,
    private readonly profileService: ProfileService
  ) {}

  async executeSandboxPayment(input: ExecutePaymentInput): Promise<{
    transaction: TransactionRow;
    pocket: PocketDto;
    deduplicated: boolean;
    overBudgetWarning: boolean;
  }> {
    const existing = await this.store.findTransactionByIdempotencyKey(
      input.userId,
      input.idempotencyKey
    );
    if (existing) {
      const pockets = await this.pocketService.listPockets(input.userId);
      const pocket = pockets.find((p) => p.id === existing.pocket_id);
      if (!pocket) throw new Error('Pocket not found for existing transaction');
      return {
        transaction: existing,
        pocket,
        deduplicated: true,
        overBudgetWarning: pocket.isOverBudget,
      };
    }

    const pinCheck = await this.profileService.verifyUserPaymentPin(
      input.userId,
      input.paymentPinHash
    );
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

    const pocketsBefore = await this.pocketService.listPockets(input.userId);
    const targetPocket = pocketsBefore.find((p) => p.id === input.pocketId);
    if (!targetPocket) {
      throw new Error('Selected pocket not found');
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    const result = await this.store.executePaymentTransaction({
      id,
      userId: input.userId,
      pocketId: input.pocketId,
      amount: input.amount,
      recipientName: input.recipientName.trim(),
      recipientUpi: input.recipientUpi.trim(),
      merchantCategory: input.merchantCategory,
      idempotencyKey: input.idempotencyKey,
      note: input.note?.trim() ?? null,
      nowIso,
    });

    const updatedPockets = await this.pocketService.listPockets(input.userId);
    const updatedPocket = updatedPockets.find((p) => p.id === result.transaction.pocket_id);
    if (!updatedPocket) throw new Error('Pocket not found after payment');

    return {
      transaction: result.transaction,
      pocket: updatedPocket,
      deduplicated: result.deduplicated,
      overBudgetWarning: updatedPocket.isOverBudget,
    };
  }

  async logExternalExpense(input: LogExternalExpenseInput): Promise<{
    transaction: TransactionRow;
    pocket: PocketDto;
  }> {
    const pocketsBefore = await this.pocketService.listPockets(input.userId);
    const targetPocket = pocketsBefore.find((p) => p.id === input.pocketId);
    if (!targetPocket) {
      throw new Error('Pocket not found');
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const spentAt = input.spentAt ?? nowIso;

    const created = await this.store.insertExternalTransaction({
      id,
      userId: input.userId,
      pocketId: input.pocketId,
      amount: input.amount,
      recipientName: input.recipientName.trim(),
      merchantCategory: input.merchantCategory,
      note: input.note?.trim() || 'Added manually',
      spentAt,
      createdAt: nowIso,
    });

    const updatedPockets = await this.pocketService.listPockets(input.userId);
    const updatedPocket = updatedPockets.find((p) => p.id === input.pocketId)!;

    return { transaction: created, pocket: updatedPocket };
  }

  async listRecentTransactions(userId: string, limit = 15): Promise<TransactionRow[]> {
    return this.store.listRecentTransactions(userId, limit);
  }
}
