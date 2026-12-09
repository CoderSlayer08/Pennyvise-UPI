import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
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

interface RawPocketRow {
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

export class PocketService {
  constructor(private readonly db: DatabaseSync) {}

  listPockets(userId: string, now: Date = new Date()): PocketDto[] {
    const rows = this.db
      .prepare('SELECT * FROM pockets WHERE user_id = ? AND is_archived = 0 ORDER BY created_at ASC')
      .all(userId) as unknown as RawPocketRow[];

    const sumStmt = this.db.prepare(`
      SELECT COALESCE(SUM(amount), 0) AS total
      FROM transactions
      WHERE pocket_id = ? AND status = 'success' AND spent_at >= ? AND spent_at <= ?
    `);

    return rows.map((row) => {
      const window = getActiveCycleWindow(row.cycle_type, now);
      const sumRow = sumStmt.get(
        row.id,
        window.start.toISOString(),
        window.end.toISOString()
      ) as { total: number };
      const spent = sumRow.total;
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

  getPocketDetail(
    userId: string,
    pocketId: string,
    now: Date = new Date()
  ): { pocket: PocketDto; transactions: TransactionRow[] } | null {
    const pockets = this.listPockets(userId, now);
    const pocket = pockets.find((p) => p.id === pocketId);
    if (!pocket) return null;

    const transactions = this.db
      .prepare(`
        SELECT t.*, p.name AS pocket_name, p.color AS pocket_color
        FROM transactions t
        JOIN pockets p ON p.id = t.pocket_id
        WHERE t.user_id = ? AND t.pocket_id = ?
        ORDER BY t.spent_at DESC, t.created_at DESC
      `)
      .all(userId, pocketId) as unknown as TransactionRow[];

    return { pocket, transactions };
  }

  createPocket(
    userId: string,
    input: {
      name: string;
      icon: string;
      color: string;
      cycleType: BudgetCycle;
      budgetLimit: number;
    }
  ): PocketDto {
    const id = `pocket-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();

    this.db
      .prepare(`
        INSERT INTO pockets (id, user_id, name, icon, color, cycle_type, budget_limit, is_archived, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `)
      .run(id, userId, input.name.trim(), input.icon, input.color, input.cycleType, input.budgetLimit, nowIso, nowIso);

    const created = this.listPockets(userId).find((p) => p.id === id);
    if (!created) throw new Error('Failed to load created pocket');
    return created;
  }

  updatePocket(
    userId: string,
    pocketId: string,
    patch: Partial<{
      name: string;
      icon: string;
      color: string;
      cycleType: BudgetCycle;
      budgetLimit: number;
    }>
  ): PocketDto | null {
    const existing = this.db
      .prepare('SELECT * FROM pockets WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(pocketId, userId) as unknown as RawPocketRow | undefined;
    if (!existing) return null;

    const updatedAt = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE pockets
        SET name = ?, icon = ?, color = ?, cycle_type = ?, budget_limit = ?, updated_at = ?
        WHERE id = ? AND user_id = ?
      `)
      .run(
        patch.name !== undefined ? patch.name.trim() : existing.name,
        patch.icon ?? existing.icon,
        patch.color ?? existing.color,
        patch.cycleType ?? existing.cycle_type,
        patch.budgetLimit ?? existing.budget_limit,
        updatedAt,
        pocketId,
        userId
      );

    return this.listPockets(userId).find((p) => p.id === pocketId) ?? null;
  }

  deletePocket(userId: string, pocketId: string): boolean {
    const updatedAt = new Date().toISOString();
    const res = this.db
      .prepare(`
        UPDATE pockets
        SET is_archived = 1, updated_at = ?
        WHERE id = ? AND user_id = ? AND is_archived = 0
      `)
      .run(updatedAt, pocketId, userId);
    return Number(res.changes) > 0;
  }
}
