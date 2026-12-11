import crypto from 'node:crypto';
import type { AppStore } from '../db/store.js';
import { getActiveCycleWindow, type BudgetCycle } from '../domain/cycle.js';
import type { TransactionRow } from '../domain/insights.js';

export interface PocketDto {
  id: string;
  userId: string;
  name: string;
  icon: string;
  color: string;
  cycleType: BudgetCycle;
  cycleLabel: string;
  budgetLimit: number;
  spent: number;
  remaining: number;
  percentLeft: number;
  isOverBudget: boolean;
  createdAt: string;
  updatedAt: string;
}

export class PocketService {
  constructor(private readonly store: AppStore) {}

  async listPockets(userId: string, now: Date = new Date()): Promise<PocketDto[]> {
    const [rows, allTx] = await Promise.all([
      this.store.listActivePockets(userId),
      this.store.listAllActiveTransactions(userId),
    ]);

    return rows.map((row) => {
      const window = getActiveCycleWindow(row.cycle_type, now);
      const startMs = window.start.getTime();
      const endMs = window.end.getTime();

      let spent = 0;
      for (const tx of allTx) {
        if (tx.pocket_id !== row.id) continue;
        const spentMs = new Date(tx.spent_at).getTime();
        if (spentMs >= startMs && spentMs <= endMs) {
          spent += tx.amount;
        }
      }

      const remaining = row.budget_limit - spent;
      const percentLeft =
        row.budget_limit > 0
          ? Math.max(0, Math.round((Math.max(0, remaining) / row.budget_limit) * 100))
          : 0;

      return {
        id: row.id,
        userId: row.user_id,
        name: row.name,
        icon: row.icon,
        color: row.color,
        cycleType: row.cycle_type,
        cycleLabel: window.label,
        budgetLimit: row.budget_limit,
        spent,
        remaining,
        percentLeft,
        isOverBudget: remaining < 0,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  }

  async getPocketDetail(
    userId: string,
    pocketId: string,
    now: Date = new Date()
  ): Promise<{ pocket: PocketDto; transactions: TransactionRow[] } | null> {
    const [pockets, transactions] = await Promise.all([
      this.listPockets(userId, now),
      this.store.listPocketTransactions(userId, pocketId),
    ]);
    const pocket = pockets.find((p) => p.id === pocketId);
    if (!pocket) return null;

    return { pocket, transactions };
  }

  async createPocket(
    userId: string,
    input: {
      name: string;
      icon: string;
      color: string;
      cycleType: BudgetCycle;
      budgetLimit: number;
    }
  ): Promise<PocketDto> {
    const id = `pocket-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();

    await this.store.createPocket({
      id,
      userId,
      name: input.name.trim(),
      icon: input.icon,
      color: input.color,
      cycleType: input.cycleType,
      budgetLimit: input.budgetLimit,
      nowIso,
    });

    const pockets = await this.listPockets(userId);
    const created = pockets.find((p) => p.id === id);
    if (!created) throw new Error('Failed to load created pocket');
    return created;
  }

  async updatePocket(
    userId: string,
    pocketId: string,
    patch: Partial<{
      name: string;
      icon: string;
      color: string;
      cycleType: BudgetCycle;
      budgetLimit: number;
    }>
  ): Promise<PocketDto | null> {
    const existing = await this.store.getActivePocket(userId, pocketId);
    if (!existing) return null;

    await this.store.updatePocket(userId, pocketId, {
      name: patch.name !== undefined ? patch.name.trim() : existing.name,
      icon: patch.icon ?? existing.icon,
      color: patch.color ?? existing.color,
      cycle_type: patch.cycleType ?? existing.cycle_type,
      budget_limit: patch.budgetLimit ?? existing.budget_limit,
      updated_at: new Date().toISOString(),
    });

    const pockets = await this.listPockets(userId);
    return pockets.find((p) => p.id === pocketId) ?? null;
  }

  async deletePocket(userId: string, pocketId: string): Promise<boolean> {
    return this.store.archivePocket(userId, pocketId, new Date().toISOString());
  }
}
