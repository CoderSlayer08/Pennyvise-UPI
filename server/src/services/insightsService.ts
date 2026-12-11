import type { AppStore } from '../db/store.js';
import type { InsightsPeriod } from '../domain/cycle.js';
import { buildInsights, type InsightsReport } from '../domain/insights.js';
import { PocketService } from './pocketService.js';

export class InsightsService {
  constructor(
    private readonly store: AppStore,
    private readonly pocketService: PocketService
  ) {}

  async getInsights(
    userId: string,
    period: InsightsPeriod,
    now: Date = new Date()
  ): Promise<InsightsReport> {
    const [pockets, tx] = await Promise.all([
      this.pocketService.listPockets(userId, now),
      this.store.listAllActiveTransactions(userId),
    ]);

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
