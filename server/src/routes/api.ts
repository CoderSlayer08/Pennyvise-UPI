import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { PocketService } from '../services/pocketService.js';
import type { PaymentService } from '../services/paymentService.js';
import type { ProfileService } from '../services/profileService.js';
import type { InsightsService } from '../services/insightsService.js';
import type { ReportService } from '../services/reportService.js';

export interface ApiServices {
  pocketService: PocketService;
  paymentService: PaymentService;
  profileService: ProfileService;
  insightsService: InsightsService;
  reportService: ReportService;
  paymentMode: 'sandbox';
}

const createPocketSchema = z.object({
  name: z.string().trim().min(1, 'Pocket name is required').max(40),
  icon: z.string().trim().min(1).max(40).default('account_balance_wallet'),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code'),
  cycleType: z.enum(['weekly', 'monthly']).default('monthly'),
  budgetLimitRupees: z.number().positive('Budget limit must be greater than 0').max(10000000),
});

const updatePocketSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  icon: z.string().trim().min(1).max(40).optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  cycleType: z.enum(['weekly', 'monthly']).optional(),
  budgetLimitRupees: z.number().positive().max(10000000).optional(),
});

const externalExpenseSchema = z.object({
  recipientName: z.string().trim().min(1, 'Description is required').max(80),
  amountRupees: z.number().positive('Amount must be greater than 0').max(10000000),
  merchantCategory: z
    .enum(['food', 'rent', 'bills', 'online_shopping', 'travel', 'other'])
    .default('other'),
  note: z.string().trim().max(120).optional(),
  spentAt: z.string().datetime().optional(),
});

const paymentSchema = z.object({
  pocketId: z.string().trim().min(1, 'Select a pocket'),
  amountRupees: z.number().positive('Amount must be greater than 0').max(1000000),
  recipientName: z.string().trim().min(1, 'Recipient name is required').max(80),
  recipientUpi: z.string().trim().min(3, 'UPI ID is required').max(80),
  merchantCategory: z
    .enum(['food', 'rent', 'bills', 'online_shopping', 'travel', 'other'])
    .default('other'),
  paymentPin: z.string().regex(/^(\d{4}|\d{6})$/, 'Enter your 4 or 6 digit payment PIN'),
  idempotencyKey: z.string().trim().min(8).max(128),
  note: z.string().trim().max(120).optional(),
});

const paymentPinSchema = z.object({
  currentPin: z.string().regex(/^(\d{4}|\d{6})$/, 'Current PIN must be 4 or 6 digits').optional(),
  newPin: z.string().regex(/^(\d{4}|\d{6})$/, 'New PIN must be 4 or 6 digits'),
});

const loginSchema = z.object({
  userId: z.string().trim().min(1).max(80).optional(),
  identifier: z.string().trim().max(120).optional(),
  paymentPin: z.string().regex(/^(\d{4}|\d{6})$/, 'PIN must be 4 or 6 digits').optional(),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(80),
  phoneNumber: z.string().trim().min(6, 'Enter a valid phone number').max(24),
  email: z.string().trim().email('Enter a valid email address'),
  upiHandle: z
    .string()
    .trim()
    .max(64)
    .refine((v) => v === '' || v.includes('@'), 'UPI ID must include @ (e.g., name@okpennyvise)')
    .optional(),
  defaultCycle: z.enum(['weekly', 'monthly']).default('monthly'),
  paymentPin: z
    .string()
    .regex(/^(\d{4}|\d{6})$/, 'Payment PIN must be 4 or 6 digits')
    .optional(),
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(1).max(80).optional(),
  phoneNumber: z.string().trim().min(6).max(24).optional(),
  email: z.string().trim().email().optional(),
  upiHandle: z.string().trim().min(3).max(64).optional(),
  defaultCycle: z.enum(['weekly', 'monthly']).optional(),
  budgetAlertsEnabled: z.boolean().optional(),
  emailReportsEnabled: z.boolean().optional(),
});

function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function createApiRouter(services: ApiServices): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', paymentMode: services.paymentMode });
  });

  router.get('/auth/status', (_req: Request, res: Response) => {
    res.json(services.profileService.getSessionStatus());
  });

  router.post('/auth/logout', (_req: Request, res: Response) => {
    const user = services.profileService.getActiveUser();
    const status = services.profileService.logout(user.id);
    res.json(status);
  });

  router.post('/auth/login', (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid sign-in details', details: parsed.error.flatten() });
      return;
    }
    try {
      const user = services.profileService.login(parsed.data);
      res.json({ authenticated: true, user });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode ?? 401;
      res.status(code).json({ error: err instanceof Error ? err.message : 'Unable to sign in' });
    }
  });

  router.post('/auth/register', (req: Request, res: Response) => {
    const parsed = registerSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid account registration details', details: parsed.error.flatten() });
      return;
    }
    try {
      const user = services.profileService.registerAccount(parsed.data);
      res.status(201).json({ authenticated: true, user });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode ?? 400;
      res.status(code).json({ error: err instanceof Error ? err.message : 'Unable to create account' });
    }
  });

  router.use((req: Request, res: Response, next) => {
    if (req.path === '/health' || req.path.startsWith('/auth/')) {
      next();
      return;
    }
    if (!services.profileService.isSessionActive()) {
      res.status(401).json({
        error: 'Session logged out. Please sign in to continue.',
        code: 'LOGGED_OUT',
      });
      return;
    }
    next();
  });

  router.get('/home', (_req: Request, res: Response) => {
    const user = services.profileService.getActiveUser();
    const pockets = services.pocketService.listPockets(user.id);
    const recentTransactions = services.paymentService.listRecentTransactions(user.id, 10);

    const combinedPocketBalance = pockets.reduce((sum, p) => sum + p.remaining, 0);
    const totalAllocatedLimit = pockets.reduce((sum, p) => sum + p.budgetLimit, 0);
    const totalSpent = pockets.reduce((sum, p) => sum + p.spent, 0);

    res.json({
      paymentMode: services.paymentMode,
      user,
      pockets,
      combinedPocketBalance,
      totalAllocatedLimit,
      totalSpent,
      recentTransactions,
      qrPayload: `upi://pay?pa=${encodeURIComponent(user.upiHandle)}&pn=${encodeURIComponent(user.fullName)}&cu=INR`,
    });
  });

  router.get('/profile', (_req: Request, res: Response) => {
    const user = services.profileService.getActiveUser();
    res.json({ user });
  });

  router.put('/profile', (req: Request, res: Response) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile fields', details: parsed.error.flatten() });
      return;
    }
    const active = services.profileService.getActiveUser();
    const updated = services.profileService.updateProfile(active.id, parsed.data);
    res.json({ user: updated });
  });

  router.post('/profile/payment-pin', (req: Request, res: Response) => {
    const parsed = paymentPinSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'PIN must be 4 or 6 digits', details: parsed.error.flatten() });
      return;
    }
    const active = services.profileService.getActiveUser();
    try {
      const updated = services.profileService.setOrChangePaymentPin(active.id, parsed.data);
      res.json({ user: updated });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode ?? 400;
      res.status(code).json({ error: err instanceof Error ? err.message : 'Unable to save payment PIN' });
    }
  });

  router.get('/pockets', (_req: Request, res: Response) => {
    const user = services.profileService.getActiveUser();
    const pockets = services.pocketService.listPockets(user.id);
    const combinedPocketBalance = pockets.reduce((sum, p) => sum + p.remaining, 0);
    const totalAllocatedLimit = pockets.reduce((sum, p) => sum + p.budgetLimit, 0);
    res.json({ pockets, combinedPocketBalance, totalAllocatedLimit });
  });

  router.post('/pockets', (req: Request, res: Response) => {
    const parsed = createPocketSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid pocket input', details: parsed.error.flatten() });
      return;
    }
    const user = services.profileService.getActiveUser();
    const pocket = services.pocketService.createPocket(user.id, {
      name: parsed.data.name,
      icon: parsed.data.icon,
      color: parsed.data.color,
      cycleType: parsed.data.cycleType,
      budgetLimit: toPaise(parsed.data.budgetLimitRupees),
    });
    res.status(201).json({ pocket });
  });

  router.get('/pockets/:id', (req: Request, res: Response) => {
    const user = services.profileService.getActiveUser();
    const detail = services.pocketService.getPocketDetail(user.id, String(req.params.id));
    if (!detail) {
      res.status(404).json({ error: 'Pocket not found' });
      return;
    }
    res.json(detail);
  });

  router.patch('/pockets/:id', (req: Request, res: Response) => {
    const parsed = updatePocketSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid pocket update', details: parsed.error.flatten() });
      return;
    }
    const user = services.profileService.getActiveUser();
    const updated = services.pocketService.updatePocket(user.id, String(req.params.id), {
      name: parsed.data.name,
      icon: parsed.data.icon,
      color: parsed.data.color,
      cycleType: parsed.data.cycleType,
      budgetLimit:
        parsed.data.budgetLimitRupees !== undefined
          ? toPaise(parsed.data.budgetLimitRupees)
          : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Pocket not found' });
      return;
    }
    res.json({ pocket: updated });
  });

  router.delete('/pockets/:id', (req: Request, res: Response) => {
    const user = services.profileService.getActiveUser();
    const deleted = services.pocketService.deletePocket(user.id, String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Pocket not found' });
      return;
    }
    res.json({ deleted: true, pocketId: String(req.params.id) });
  });

  router.post('/pockets/:id/external-transactions', (req: Request, res: Response) => {
    const parsed = externalExpenseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid expense entry', details: parsed.error.flatten() });
      return;
    }
    const user = services.profileService.getActiveUser();
    try {
      const result = services.paymentService.logExternalExpense({
        userId: user.id,
        pocketId: String(req.params.id),
        amount: toPaise(parsed.data.amountRupees),
        recipientName: parsed.data.recipientName,
        merchantCategory: parsed.data.merchantCategory,
        note: parsed.data.note,
        spentAt: parsed.data.spentAt,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Pocket not found' });
    }
  });

  router.post('/payments', (req: Request, res: Response) => {
    const parsed = paymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment request', details: parsed.error.flatten() });
      return;
    }
    const user = services.profileService.getActiveUser();
    try {
      const result = services.paymentService.executeSandboxPayment({
        userId: user.id,
        pocketId: parsed.data.pocketId,
        amount: toPaise(parsed.data.amountRupees),
        recipientName: parsed.data.recipientName,
        recipientUpi: parsed.data.recipientUpi,
        merchantCategory: parsed.data.merchantCategory,
        paymentPin: parsed.data.paymentPin,
        idempotencyKey: parsed.data.idempotencyKey,
        note: parsed.data.note,
      });
      res.status(result.deduplicated ? 200 : 201).json({
        ...result,
        executionDisclaimer:
          'Sandbox/Demo mode: virtual pocket tracking only. No real bank or NPCI money transfer occurred.',
      });
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode ?? 400;
      res.status(code).json({ error: err instanceof Error ? err.message : 'Payment failed' });
    }
  });

  router.get('/insights', (req: Request, res: Response) => {
    const rawPeriod = String(req.query.period ?? 'monthly');
    const period =
      rawPeriod === 'weekly' || rawPeriod === 'monthly' || rawPeriod === 'quarterly'
        ? rawPeriod
        : 'monthly';
    const user = services.profileService.getActiveUser();
    const report = services.insightsService.getInsights(user.id, period);
    res.json({ insights: report });
  });

  router.get('/reports/preview', (req: Request, res: Response) => {
    const rawType = String(req.query.type ?? 'monthly');
    const reportType = rawType === 'quarterly' ? 'quarterly' : 'monthly';
    const user = services.profileService.getActiveUser();
    const preview = services.reportService.previewReport(user.id, reportType);
    const history = services.reportService.listReportHistory(user.id);
    res.json({ preview, history });
  });

  router.post('/reports/send', async (req: Request, res: Response) => {
    const rawType = String(req.body?.type ?? 'monthly');
    const reportType = rawType === 'quarterly' ? 'quarterly' : 'monthly';
    const user = services.profileService.getActiveUser();
    const record = await services.reportService.sendOrSaveReport(user.id, reportType);
    res.status(201).json({ report: record });
  });

  return router;
}
