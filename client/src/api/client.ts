import type {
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
} from '../types/pocketpay';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string
  ) {
    super(message);
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.code);
  }
  return data as T;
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

  login(input: { userId?: string; identifier?: string; paymentPin?: string }): Promise<{
    authenticated: boolean;
    user: UserProfile;
  }> {
    return request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  registerAccount(input: {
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
    return request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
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

  executePayment(input: {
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
    return request('/api/payments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  deletePocket(pocketId: string): Promise<{ deleted: boolean; pocketId: string }> {
    return request(`/api/pockets/${encodeURIComponent(pocketId)}`, {
      method: 'DELETE',
    });
  },

  setOrChangePaymentPin(input: { currentPin?: string; newPin: string }): Promise<{ user: UserProfile }> {
    return request('/api/profile/payment-pin', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  getInsights(period: InsightsPeriod): Promise<{ insights: InsightsReport }> {
    return request(`/api/insights?period=${encodeURIComponent(period)}`);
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
