export type BudgetCycle = 'weekly' | 'monthly';
export type InsightsPeriod = 'weekly' | 'monthly' | 'quarterly';
export type MerchantCategory = 'food' | 'rent' | 'bills' | 'online_shopping' | 'travel' | 'other';

export interface UserProfile {
  id: string;
  fullName: string;
  phoneNumber: string;
  email: string;
  upiHandle: string;
  bankLabel: string;
  defaultCycle: BudgetCycle;
  budgetAlertsEnabled: boolean;
  emailReportsEnabled: boolean;
  hasPaymentPin: boolean;
  paymentPinUpdatedAt: string | null;
  updatedAt: string;
}

export interface Pocket {
  id: string;
  userId: string;
  name: string;
  icon: string;
  color: string;
  cycleType: BudgetCycle;
  cycleLabel: string;
  budgetLimit: number; // paise
  spent: number; // paise
  remaining: number; // paise
  percentLeft: number;
  isOverBudget: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Transaction {
  id: string;
  pocket_id: string;
  pocket_name?: string;
  pocket_color?: string;
  amount: number; // paise
  source: 'in_app' | 'external';
  execution_mode: 'sandbox' | 'manual_log';
  status: 'pending' | 'success' | 'failed';
  recipient_name: string;
  recipient_upi: string | null;
  merchant_category: MerchantCategory;
  auth_method: string | null;
  note: string | null;
  spent_at: string;
  created_at: string;
}

export interface HomeData {
  paymentMode: 'sandbox';
  user: UserProfile;
  pockets: Pocket[];
  combinedPocketBalance: number;
  totalAllocatedLimit: number;
  totalSpent: number;
  recentTransactions: Transaction[];
  qrPayload: string;
}

export interface InsightsReport {
  period: InsightsPeriod;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  totalSpent: number;
  totalBudgetLimit: number;
  utilizationPercent: number;
  transactionCount: number;
  manualExpenseTotal: number;
  inAppSandboxTotal: number;
  mostSpentPocket: { name: string; spent: number; color: string } | null;
  pocketBreakdown: Array<{
    pocketId: string;
    name: string;
    color: string;
    icon: string;
    spent: number;
    budgetLimit: number;
    utilizationPercent: number;
  }>;
  timeBuckets: Array<{
    id: 'morning' | 'afternoon' | 'evening' | 'late_night';
    label: string;
    hoursLabel: string;
    totalSpent: number;
    txCount: number;
    sharePercent: number;
  }>;
  vulnerableTime: {
    detected: boolean;
    headline: string;
    explanation: string;
    peakWindowLabel: string | null;
    onlineShoppingSharePercent: number;
  };
}

export interface AiBudgetAdvice {
  source: 'gemini' | 'fallback';
  model: string;
  summary: string;
  suggestions: string[];
  generatedAt: string;
  cached: boolean;
  notice?: string;
}

export interface ReportPreview {
  reportType: 'monthly' | 'quarterly';
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  totalSpent: number;
  totalBudgetLimit: number;
  utilizationPercent: number;
  topCategory: string | null;
  vulnerableWindow: string | null;
  recommendations: string[];
  chartSvg: string;
  emailHtml: string;
  deliveryStatus: 'generated' | 'sent' | 'local_preview' | 'failed';
  deliveryNote: string;
}

export interface ReportHistoryItem {
  id: string;
  reportType: 'monthly' | 'quarterly';
  periodStart: string;
  periodEnd: string;
  totalSpent: number;
  topCategory: string | null;
  vulnerableWindow: string | null;
  recommendations: string[];
  deliveryStatus: string;
  deliveryNote: string;
  sentAt: string | null;
  createdAt: string;
}

export interface ScannedPayeePreset {
  recipientName: string;
  recipientUpi: string;
  amountRupees: number;
  note: string;
  merchantCategory: MerchantCategory;
}

export interface SessionAccountHint {
  id: string;
  fullName: string;
  upiHandle: string;
  phoneNumber: string;
  email: string;
  hasPaymentPin: boolean;
}

export interface SessionStatus {
  authenticated: boolean;
  accountHint: SessionAccountHint;
  accounts: SessionAccountHint[];
}
