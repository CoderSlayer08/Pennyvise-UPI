import { GoogleGenAI } from '@google/genai';
import type { AppEnv } from '../config/env.js';
import type { InsightsReport } from '../domain/insights.js';
import { buildRecommendations } from '../domain/reports.js';

export interface AiBudgetAdviceDto {
  source: 'gemini' | 'fallback';
  model: string;
  summary: string;
  suggestions: string[];
  generatedAt: string;
  cached: boolean;
  notice?: string;
}

export type GeminiAdviceGenerator = (
  insights: InsightsReport,
  model: string
) => Promise<{ summary: string; suggestions: string[] }>;

interface CachedAdvice {
  fingerprint: string;
  expiresAtMs: number;
  advice: AiBudgetAdviceDto;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const GEMINI_TIMEOUT_MS = 10_000;

function formatRupees(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;
}

export class GeminiAdvisorService {
  private readonly cache = new Map<string, CachedAdvice>();
  private client: GoogleGenAI | null = null;

  constructor(
    private readonly env: AppEnv,
    private readonly customGenerator?: GeminiAdviceGenerator
  ) {}

  async getBudgetAdvice(
    userId: string,
    insights: InsightsReport,
    forceRefresh = false
  ): Promise<AiBudgetAdviceDto> {
    const cacheKey = `${userId}:${insights.period}`;
    const fingerprint = JSON.stringify({
      s: insights.totalSpent,
      b: insights.totalBudgetLimit,
      n: insights.transactionCount,
      p: insights.pocketBreakdown.map((x) => `${x.pocketId}:${x.spent}:${x.budgetLimit}`),
    });

    if (!forceRefresh) {
      const hit = this.cache.get(cacheKey);
      if (hit && hit.fingerprint === fingerprint && hit.expiresAtMs > Date.now()) {
        return { ...hit.advice, cached: true };
      }
    }

    if (!this.customGenerator && !this.env.geminiApiKey) {
      return this.buildFallbackAdvice(insights, 'GEMINI_API_KEY is not configured in .env.');
    }

    try {
      const generated = await this.withTimeout(
        this.customGenerator
          ? this.customGenerator(insights, this.env.geminiModel)
          : this.callGemini(insights, this.env.geminiModel),
        GEMINI_TIMEOUT_MS
      );

      const advice: AiBudgetAdviceDto = {
        source: 'gemini',
        model: this.env.geminiModel,
        summary: generated.summary.trim(),
        suggestions: generated.suggestions.map((s) => s.trim()).filter(Boolean).slice(0, 3),
        generatedAt: new Date().toISOString(),
        cached: false,
      };

      this.cache.set(cacheKey, {
        fingerprint,
        expiresAtMs: Date.now() + CACHE_TTL_MS,
        advice,
      });

      return advice;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini request failed';
      console.error('Gemini budgeting insights error:', message);
      return this.buildFallbackAdvice(
        insights,
        'Gemini service was temporarily unreachable; showing offline budget tips.'
      );
    }
  }

  private async callGemini(
    insights: InsightsReport,
    model: string
  ): Promise<{ summary: string; suggestions: string[] }> {
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey: this.env.geminiApiKey });
    }

    const pocketLines =
      insights.pocketBreakdown.length > 0
        ? insights.pocketBreakdown
            .map(
              (p) =>
                `- ${p.name}: ${formatRupees(p.spent)} spent / ${formatRupees(p.budgetLimit)} limit (${p.utilizationPercent}%)`
            )
            .join('\n')
        : '- No active pockets yet';

    const timeLines = insights.timeBuckets
      .map((t) => `- ${t.label} (${t.hoursLabel}): ${formatRupees(t.totalSpent)} (${t.sharePercent}%, ${t.txCount} tx)`)
      .join('\n');

    const prompt = [
      `Period: ${insights.period} (${insights.periodLabel})`,
      `Total spent: ${formatRupees(insights.totalSpent)} of ${formatRupees(insights.totalBudgetLimit)} (${insights.utilizationPercent}% used, ${insights.transactionCount} transactions)`,
      `Most spent pocket: ${insights.mostSpentPocket ? `${insights.mostSpentPocket.name} (${formatRupees(insights.mostSpentPocket.spent)})` : 'None'}`,
      `Vulnerable window: ${insights.vulnerableTime.detected ? insights.vulnerableTime.headline : 'None detected yet'}`,
      'Pockets:',
      pocketLines,
      'Time of day:',
      timeLines,
    ].join('\n');

    const interaction = await this.client.interactions.create({
      model,
      input: prompt,
      system_instruction:
        'You are Pennyvise UPI budget coach. Give ultra-brief, practical Indian Rupee (₹) budgeting insights grounded strictly in the numbers provided. Return valid JSON matching the schema: "summary" in 1 concise sentence (max 25 words), and "suggestions" as 2 or 3 brief actionable tips (max 18 words each). Never invent transactions or guarantee investment returns.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            suggestions: {
              type: 'array',
              items: { type: 'string' },
              minItems: 2,
              maxItems: 3,
            },
          },
          required: ['summary', 'suggestions'],
        },
      },
      store: false,
    });

    const rawText = (interaction.output_text ?? '').trim();
    if (!rawText) {
      throw new Error('Empty response from Gemini');
    }

    const parsed = JSON.parse(rawText) as { summary?: unknown; suggestions?: unknown };
    if (typeof parsed.summary !== 'string' || !Array.isArray(parsed.suggestions)) {
      throw new Error('Malformed JSON from Gemini');
    }

    const cleanSuggestions = parsed.suggestions.filter((s): s is string => typeof s === 'string');
    if (cleanSuggestions.length === 0) {
      throw new Error('No suggestions returned by Gemini');
    }

    return {
      summary: parsed.summary,
      suggestions: cleanSuggestions,
    };
  }

  private buildFallbackAdvice(insights: InsightsReport, notice: string): AiBudgetAdviceDto {
    const topName = insights.mostSpentPocket?.name ?? 'your pockets';
    const summary =
      insights.transactionCount === 0
        ? `No spending recorded for ${insights.periodLabel} yet across ${formatRupees(insights.totalBudgetLimit)} budgeted.`
        : `You spent ${formatRupees(insights.totalSpent)} (${insights.utilizationPercent}%) in ${insights.periodLabel}, led by ${topName}.`;

    return {
      source: 'fallback',
      model: this.env.geminiModel,
      summary,
      suggestions: buildRecommendations(insights).slice(0, 3),
      generatedAt: new Date().toISOString(),
      cached: false,
      notice,
    };
  }

  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<T>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('Gemini request timed out')), timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
