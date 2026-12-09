import type { DatabaseSync } from 'node:sqlite';
import type { InsightsPeriod } from '../domain/cycle.js';
import { buildInsights, type InsightsReport, type TransactionRow } from '../domain/insights.js';
import { PocketService } from './pocketService.js';

export class InsightsService {
  constructor(
    private readonly db: DatabaseSync,
    private readonly pocketService: PocketService
  ) {}

  getInsights(userId: string, period: InsightsPeriod, now: Date = new Date()): InsightsReport {
    const pockets = this.pocketService.listPockets(userId, now);
    const tx = this.db
      .prepare(`
        SELECT t.*, p.name AS pocket_name, p.color AS pocket_color
        FROM transactions t
        JOIN pockets p ON p.id = t.pocket_id
        WHERE t.user_id = ? AND t.status = 'success' AND p.is_archived = 0
        ORDER BY t.spent_at DESC
      `)
      .all(userId) as unknown as TransactionRow[];

    return buildInsights(
      period,
      pockets.map((p) => ({
        id: p.id,
        name: p.name,
        icon: p.icon,
        color: p.color,
        cycleType: p.cycleType,
        budgetLimit: p.budgetLimit,
        spent: p.spent,
        remaining: p.remaining,
      })),
      tx,
      now
    );
  }
}
