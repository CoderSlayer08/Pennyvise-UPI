import type {
  AiBudgetAdvice,
  BudgetCycle,
  HomeData,
  InsightsPeriod,
  InsightsReport,
  MerchantCategory,
  Pocket,
  ReportHistoryItem,
  ReportPreview,
  SessionStatus,
  Transaction,
  UserProfile,
} from '../types/pennyvise';
import { hashPaymentPinOnClient } from '../utils/pinHash';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string
  ) {
    super(message);
  }
}

export interface NetworkConnectionLike {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
}

export interface NetworkHealthResult {
  ok: boolean;
  slow: boolean;
  latencyMs: number;
  reason?: string;
}

async function request<T>(
  url: string,
  options?: RequestInit & { timeoutMs?: number }
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 10000;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      signal: options?.signal ?? controller.signal,
      headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        'Request timed out in slow network. Please go to a better network area and try again.',
        0,
        'NETWORK_TIMEOUT'
      );
    }
    throw new ApiError(
      'Unable to reach server. Please check your internet connection or move to a better network area.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    window.clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.code);
  }
  return data as T;
}

export async function checkNetworkQuality(timeoutMs = 3500): Promise<NetworkHealthResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      slow: true,
      latencyMs: 0,
      reason: "Can't scan QR. Please go to a better network area.",
    };
  }

  const navWithConn = navigator as Navigator & { connection?: NetworkConnectionLike };
  const conn = navWithConn.connection;
  if (
    conn &&
    (conn.effectiveType === 'slow-2g' ||
      conn.effectiveType === '2g' ||
      (typeof conn.rtt === 'number' && conn.rtt > 1800) ||
      (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 0.25))
  ) {
    return {
      ok: false,
      slow: true,
      latencyMs: conn.rtt ?? timeoutMs,
      reason: "Can't scan QR. Please go to a better network area.",
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();

  try {
    const res = await fetch(`/api/health?t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - start);
    if (!res.ok || latencyMs > 2500) {
      return {
        ok: false,
        slow: true,
        latencyMs,
        reason: "Can't scan QR. Please go to a better network area.",
      };
    }
    return { ok: true, slow: false, latencyMs };
  } catch {
    return {
      ok: false,
      slow: true,
      latencyMs: timeoutMs,
      reason: "Can't scan QR. Please go to a better network area.",
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export function formatInrFromPaise(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const absRupees = Math.round(Math.abs(paise) / 100);
  return `${sign}₹${absRupees.toLocaleString('en-IN')}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const api = {
  getAuthStatus(): Promise<SessionStatus> {
    return request<SessionStatus>('/api/auth/status');
  },

  logout(): Promise<SessionStatus> {
    return request<SessionStatus>('/api/auth/logout', { method: 'POST' });
  },

  async login(input: { userId?: string; identifier?: string; paymentPin?: string }): Promise<{
    authenticated: boolean;
    user: UserProfile;
  }> {
    const paymentPinHash = input.paymentPin
      ? await hashPaymentPinOnClient(input.paymentPin)
      : undefined;
    return request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        userId: input.userId,
        identifier: input.identifier,
        paymentPinHash,
      }),
    });
  },

  async registerAccount(input: {
    fullName: string;
    phoneNumber: string;
    email: string;
    upiHandle?: string;
    defaultCycle?: BudgetCycle;
    paymentPin?: string;
  }): Promise<{
    authenticated: boolean;
    user: UserProfile;
  }> {
    const paymentPinHash = input.paymentPin
      ? await hashPaymentPinOnClient(input.paymentPin)
      : undefined;
    return request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName: input.fullName,
        phoneNumber: input.phoneNumber,
        email: input.email,
        upiHandle: input.upiHandle,
        defaultCycle: input.defaultCycle,
        paymentPinHash,
      }),
    });
  },

  getHome(): Promise<HomeData> {
    return request<HomeData>('/api/home');
  },

  getPockets(): Promise<{ pockets: Pocket[]; combinedPocketBalance: number; totalAllocatedLimit: number }> {
    return request('/api/pockets');
  },

  createPocket(input: {
    name: string;
    icon: string;
    color: string;
    cycleType: BudgetCycle;
    budgetLimitRupees: number;
  }): Promise<{ pocket: Pocket }> {
    return request('/api/pockets', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updatePocket(
    pocketId: string,
    patch: Partial<{
      name: string;
      icon: string;
      color: string;
      cycleType: BudgetCycle;
      budgetLimitRupees: number;
    }>
  ): Promise<{ pocket: Pocket }> {
    return request(`/api/pockets/${encodeURIComponent(pocketId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  getPocketDetail(pocketId: string): Promise<{ pocket: Pocket; transactions: Transaction[] }> {
    return request(`/api/pockets/${encodeURIComponent(pocketId)}`);
  },

  logExternalExpense(
    pocketId: string,
    input: {
      recipientName: string;
      amountRupees: number;
      merchantCategory: MerchantCategory;
      note?: string;
    }
  ): Promise<{ transaction: Transaction; pocket: Pocket }> {
    return request(`/api/pockets/${encodeURIComponent(pocketId)}/external-transactions`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async executePayment(input: {
    pocketId: string;
    amountRupees: number;
    recipientName: string;
    recipientUpi: string;
    merchantCategory: MerchantCategory;
    paymentPin: string;
    idempotencyKey: string;
    note?: string;
  }): Promise<{
    transaction: Transaction;
    pocket: Pocket;
    deduplicated: boolean;
    overBudgetWarning: boolean;
    executionDisclaimer: string;
  }> {
    const paymentPinHash = await hashPaymentPinOnClient(input.paymentPin);
    return request('/api/payments', {
      method: 'POST',
      body: JSON.stringify({
        pocketId: input.pocketId,
        amountRupees: input.amountRupees,
        recipientName: input.recipientName,
        recipientUpi: input.recipientUpi,
        merchantCategory: input.merchantCategory,
        paymentPinHash,
        idempotencyKey: input.idempotencyKey,
        note: input.note,
      }),
    });
  },

  deletePocket(pocketId: string): Promise<{ deleted: boolean; pocketId: string }> {
    return request(`/api/pockets/${encodeURIComponent(pocketId)}`, {
      method: 'DELETE',
    });
  },

  async setOrChangePaymentPin(input: {
    currentPin?: string;
    newPin: string;
  }): Promise<{ user: UserProfile }> {
    const currentPinHash = input.currentPin
      ? await hashPaymentPinOnClient(input.currentPin)
      : undefined;
    const newPinHash = await hashPaymentPinOnClient(input.newPin);
    return request('/api/profile/payment-pin', {
      method: 'POST',
      body: JSON.stringify({ currentPinHash, newPinHash }),
    });
  },

  getInsights(period: InsightsPeriod): Promise<{ insights: InsightsReport }> {
    return request(`/api/insights?period=${encodeURIComponent(period)}`);
  },

  getAiBudgetAdvice(period: InsightsPeriod, refresh = false): Promise<{ advice: AiBudgetAdvice }> {
    return request(
      `/api/insights/ai?period=${encodeURIComponent(period)}${refresh ? '&refresh=true' : ''}`,
      { timeoutMs: 14000 }
    );
  },

  updateProfile(
    patch: Partial<{
      fullName: string;
      phoneNumber: string;
      email: string;
      upiHandle: string;
      defaultCycle: BudgetCycle;
      budgetAlertsEnabled: boolean;
      emailReportsEnabled: boolean;
    }>
  ): Promise<{ user: UserProfile }> {
    return request('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },

  getReportPreview(type: 'monthly' | 'quarterly'): Promise<{
    preview: ReportPreview;
    history: ReportHistoryItem[];
  }> {
    return request(`/api/reports/preview?type=${encodeURIComponent(type)}`);
  },

  sendOrSaveReport(type: 'monthly' | 'quarterly'): Promise<{
    report: ReportPreview & { id: string; sentAt: string | null; createdAt: string };
  }> {
    return request('/api/reports/send', {
      method: 'POST',
      body: JSON.stringify({ type }),
    });
  },
};
