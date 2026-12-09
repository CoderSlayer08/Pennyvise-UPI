import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';

async function startTestServer() {
  const ctx = createApp({ databasePath: ':memory:', reportSchedulerEnabled: false });
  const server = http.createServer(ctx.app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;
  return {
    baseUrl,
    db: ctx.db,
    close: async () => {
      await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
      ctx.db.close();
    },
  };
}

async function jsonReq<T>(url: string, init?: RequestInit): Promise<{ status: number; data: T }> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

test('REQ-002/003/005: Home returns seeded pockets, combined pocket balance, and UPI QR payload', async () => {
  const srv = await startTestServer();
  try {
    const { status, data } = await jsonReq<{
      paymentMode: string;
      combinedPocketBalance: number;
      totalAllocatedLimit: number;
      qrPayload: string;
      pockets: Array<{ name: string; remaining: number }>;
    }>(`${srv.baseUrl}/home`);

    assert.equal(status, 200);
    assert.equal(data.paymentMode, 'sandbox');
    assert.equal(data.totalAllocatedLimit, 1850000); // ₹18,500
    assert.equal(data.combinedPocketBalance, 1580000); // ₹15,800 remaining
    assert.match(data.qrPayload, /^upi:\/\/pay\?pa=aarav\.sharma%40okpennyvise/);
    assert.equal(data.pockets.length, 3);
  } finally {
    await srv.close();
  }
});

test('REQ-008/009/010: Create weekly/monthly pocket with custom color, update color, and delete pocket', async () => {
  const srv = await startTestServer();
  try {
    const createRes = await jsonReq<{
      pocket: { id: string; name: string; color: string; cycleType: string; budgetLimit: number; remaining: number };
    }>(`${srv.baseUrl}/pockets`, {
      method: 'POST',
      body: JSON.stringify({
        name: 'Bills',
        icon: 'receipt_long',
        color: '#2E8471',
        cycleType: 'weekly',
        budgetLimitRupees: 1500,
      }),
    });

    assert.equal(createRes.status, 201);
    assert.equal(createRes.data.pocket.name, 'Bills');
    assert.equal(createRes.data.pocket.color, '#2E8471');
    assert.equal(createRes.data.pocket.cycleType, 'weekly');
    assert.equal(createRes.data.pocket.budgetLimit, 150000);
    assert.equal(createRes.data.pocket.remaining, 150000);

    const patchRes = await jsonReq<{ pocket: { color: string } }>(
      `${srv.baseUrl}/pockets/${createRes.data.pocket.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ color: '#FF8A65' }),
      }
    );
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.pocket.color, '#FF8A65');

    const delRes = await jsonReq<{ deleted: boolean; pocketId: string }>(
      `${srv.baseUrl}/pockets/${createRes.data.pocket.id}`,
      { method: 'DELETE' }
    );
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.deleted, true);

    const listAfter = await jsonReq<{ pockets: Array<{ id: string }> }>(`${srv.baseUrl}/pockets`);
    assert.equal(listAfter.data.pockets.some((p) => p.id === createRes.data.pocket.id), false);
  } finally {
    await srv.close();
  }
});

test('REQ-011: Log outside-the-app manual expense inside pocket and verify balance reduction', async () => {
  const srv = await startTestServer();
  try {
    const res = await jsonReq<{
      transaction: { source: string; execution_mode: string; amount: number };
      pocket: { remaining: number; spent: number };
    }>(`${srv.baseUrl}/pockets/pocket-food/external-transactions`, {
      method: 'POST',
      body: JSON.stringify({
        recipientName: 'Street Fruit Juice',
        amountRupees: 50,
        merchantCategory: 'food',
        note: 'Paid by cash',
      }),
    });

    assert.equal(res.status, 201);
    assert.equal(res.data.transaction.source, 'external');
    assert.equal(res.data.transaction.execution_mode, 'manual_log');
    assert.equal(res.data.transaction.amount, 5000);
    assert.equal(res.data.pocket.remaining, 240000); // 2450 - 50 = ₹2,400
  } finally {
    await srv.close();
  }
});

test('REQ-012/013/018: Permanent payment PIN setup/verification, atomic sandbox payment, idempotency, and no plaintext PIN exposure', async () => {
  const srv = await startTestServer();
  try {
    const key = 'idem-test-payment-0001';
    const basePayload = {
      pocketId: 'pocket-going-out',
      amountRupees: 1500, // exceeds ₹1,350 remaining -> triggers overBudgetWarning
      recipientName: 'Cinema Hall',
      recipientUpi: 'cinema@okaxis',
      merchantCategory: 'other',
      idempotencyKey: key,
      note: 'Movie tickets',
    };

    // Paying before setting permanent PIN must fail cleanly
    const noPinRes = await jsonReq<{ error: string }>(`${srv.baseUrl}/payments`, {
      method: 'POST',
      body: JSON.stringify({ ...basePayload, paymentPin: '2580' }),
    });
    assert.equal(noPinRes.status, 400);

    // Set permanent Sandbox payment PIN
    const pinSetup = await jsonReq<{ user: { hasPaymentPin: boolean; payment_pin_hash?: string } }>(
      `${srv.baseUrl}/profile/payment-pin`,
      {
        method: 'POST',
        body: JSON.stringify({ newPin: '2580' }),
      }
    );
    assert.equal(pinSetup.status, 200);
    assert.equal(pinSetup.data.user.hasPaymentPin, true);
    assert.equal(pinSetup.data.user.payment_pin_hash, undefined);

    // Wrong PIN must return 401 and NOT deduct
    const wrongPin = await jsonReq<{ error: string }>(`${srv.baseUrl}/payments`, {
      method: 'POST',
      body: JSON.stringify({ ...basePayload, paymentPin: '0000' }),
    });
    assert.equal(wrongPin.status, 401);

    // Correct permanent PIN succeeds
    const first = await jsonReq<{
      deduplicated: boolean;
      overBudgetWarning: boolean;
      pocket: { remaining: number; isOverBudget: boolean };
      transaction: { execution_mode: string };
      executionDisclaimer: string;
    }>(`${srv.baseUrl}/payments`, {
      method: 'POST',
      body: JSON.stringify({ ...basePayload, paymentPin: '2580' }),
    });

    assert.equal(first.status, 201);
    assert.equal(first.data.deduplicated, false);
    assert.equal(first.data.overBudgetWarning, true);
    assert.equal(first.data.pocket.remaining, -15000); // -₹150
    assert.equal(first.data.transaction.execution_mode, 'sandbox');
    assert.match(first.data.executionDisclaimer, /Sandbox\/Demo/i);

    // Retry with same idempotencyKey must NOT deduct twice
    const retry = await jsonReq<{
      deduplicated: boolean;
      pocket: { remaining: number };
    }>(`${srv.baseUrl}/payments`, {
      method: 'POST',
      body: JSON.stringify({ ...basePayload, paymentPin: '2580' }),
    });

    assert.equal(retry.status, 200);
    assert.equal(retry.data.deduplicated, true);
    assert.equal(retry.data.pocket.remaining, -15000);

    // Change permanent PIN requires verifying current PIN first
    const badChange = await jsonReq<{ error: string }>(`${srv.baseUrl}/profile/payment-pin`, {
      method: 'POST',
      body: JSON.stringify({ currentPin: '9999', newPin: '1470' }),
    });
    assert.equal(badChange.status, 401);

    const goodChange = await jsonReq<{ user: { hasPaymentPin: boolean } }>(`${srv.baseUrl}/profile/payment-pin`, {
      method: 'POST',
      body: JSON.stringify({ currentPin: '2580', newPin: '1470' }),
    });
    assert.equal(goodChange.status, 200);
    assert.equal(goodChange.data.user.hasPaymentPin, true);

    // Verify schema has no plaintext PIN/password columns and raw PIN is never stored
    const cols = srv.db.prepare("PRAGMA table_info('users')").all() as Array<{ name: string }>;
    const colNames = cols.map((c) => c.name);
    assert.equal(colNames.includes('upi_pin'), false);
    assert.equal(colNames.includes('password'), false);
    const dbRow = srv.db.prepare('SELECT payment_pin_hash FROM users LIMIT 1').get() as { payment_pin_hash: string };
    assert.notEqual(dbRow.payment_pin_hash, '1470');
    assert.equal(dbRow.payment_pin_hash.length, 128);
  } finally {
    await srv.close();
  }
});

test('REQ-014/015/016: Insights cover weekly, monthly, and 3-month views with vulnerable time detection', async () => {
  const srv = await startTestServer();
  try {
    for (const period of ['weekly', 'monthly', 'quarterly'] as const) {
      const res = await jsonReq<{
        insights: {
          period: string;
          totalSpent: number;
          mostSpentPocket: { name: string } | null;
          timeBuckets: Array<{ id: string }>;
          vulnerableTime: { detected: boolean; headline: string };
        };
      }>(`${srv.baseUrl}/insights?period=${period}`);

      assert.equal(res.status, 200);
      assert.equal(res.data.insights.period, period);
      assert.ok(res.data.insights.totalSpent > 0);
      assert.ok(res.data.insights.mostSpentPocket);
      assert.equal(res.data.insights.timeBuckets.length, 4);
      assert.equal(res.data.insights.vulnerableTime.detected, true);
    }
  } finally {
    await srv.close();
  }
});

test('REQ-001 & REQ-017: Profile updates persist and monthly/3-month reports generate honestly without faking SMTP', async () => {
  const srv = await startTestServer();
  try {
    const prof = await jsonReq<{ user: { fullName: string; defaultCycle: string; budgetAlertsEnabled: boolean } }>(
      `${srv.baseUrl}/profile`,
      {
        method: 'PUT',
        body: JSON.stringify({
          fullName: 'Aarav K. Sharma',
          defaultCycle: 'weekly',
          budgetAlertsEnabled: false,
        }),
      }
    );
    assert.equal(prof.status, 200);
    assert.equal(prof.data.user.fullName, 'Aarav K. Sharma');
    assert.equal(prof.data.user.defaultCycle, 'weekly');
    assert.equal(prof.data.user.budgetAlertsEnabled, false);

    const monthlyReport = await jsonReq<{
      report: {
        reportType: string;
        deliveryStatus: string;
        chartSvg: string;
        recommendations: string[];
      };
    }>(`${srv.baseUrl}/reports/send`, {
      method: 'POST',
      body: JSON.stringify({ type: 'monthly' }),
    });

    assert.equal(monthlyReport.status, 201);
    assert.equal(monthlyReport.data.report.reportType, 'monthly');
    assert.equal(monthlyReport.data.report.deliveryStatus, 'local_preview');
    assert.match(monthlyReport.data.report.chartSvg, /^<svg /);
    assert.ok(monthlyReport.data.report.recommendations.length >= 1);

    const quarterlyReport = await jsonReq<{
      report: { reportType: string; deliveryStatus: string };
    }>(`${srv.baseUrl}/reports/send`, {
      method: 'POST',
      body: JSON.stringify({ type: 'quarterly' }),
    });
    assert.equal(quarterlyReport.status, 201);
    assert.equal(quarterlyReport.data.report.reportType, 'quarterly');
  } finally {
    await srv.close();
  }
});

test('Session logout blocks protected endpoints and login restores session with PIN verification', async () => {
  const srv = await startTestServer();
  try {
    // Configure a permanent payment PIN first
    const pinSetup = await jsonReq<{ user: { hasPaymentPin: boolean } }>(`${srv.baseUrl}/profile/payment-pin`, {
      method: 'POST',
      body: JSON.stringify({ newPin: '4321' }),
    });
    assert.equal(pinSetup.status, 200);
    assert.equal(pinSetup.data.user.hasPaymentPin, true);

    // Log out from active session
    const logoutRes = await jsonReq<{
      authenticated: boolean;
      accountHint: { upiHandle: string; hasPaymentPin: boolean };
    }>(`${srv.baseUrl}/auth/logout`, {
      method: 'POST',
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.data.authenticated, false);
    assert.equal(logoutRes.data.accountHint.hasPaymentPin, true);

    // Protected routes must reject while logged out
    const blockedHome = await jsonReq<{ code: string }>(`${srv.baseUrl}/home`);
    assert.equal(blockedHome.status, 401);
    assert.equal(blockedHome.data.code, 'LOGGED_OUT');

    const blockedPockets = await jsonReq<{ code: string }>(`${srv.baseUrl}/pockets`);
    assert.equal(blockedPockets.status, 401);

    // Wrong PIN or wrong identifier is rejected
    const badPinLogin = await jsonReq<{ error: string }>(`${srv.baseUrl}/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: 'aarav.sharma@okpennyvise', paymentPin: '9999' }),
    });
    assert.equal(badPinLogin.status, 401);

    const badIdLogin = await jsonReq<{ error: string }>(`${srv.baseUrl}/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ identifier: 'wrong@okpennyvise', paymentPin: '4321' }),
    });
    assert.equal(badIdLogin.status, 401);

    // Valid sign-in restores session
    const goodLogin = await jsonReq<{ authenticated: boolean; user: { upiHandle: string } }>(
      `${srv.baseUrl}/auth/login`,
      {
        method: 'POST',
        body: JSON.stringify({ identifier: 'aarav.sharma@okpennyvise', paymentPin: '4321' }),
      }
    );
    assert.equal(goodLogin.status, 200);
    assert.equal(goodLogin.data.authenticated, true);

    const restoredHome = await jsonReq<{ pockets: unknown[] }>(`${srv.baseUrl}/home`);
    assert.equal(restoredHome.status, 200);
    assert.ok(restoredHome.data.pockets.length >= 3);

    // Create a second account while signed out (or as a new user)
    await jsonReq(`${srv.baseUrl}/auth/logout`, { method: 'POST' });

    const created = await jsonReq<{
      authenticated: boolean;
      user: { id: string; fullName: string; upiHandle: string; hasPaymentPin: boolean };
    }>(`${srv.baseUrl}/auth/register`, {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Priya Patel',
        phoneNumber: '+91 98111 22334',
        email: 'priya@pennyvise.demo',
        defaultCycle: 'weekly',
        paymentPin: '7890',
      }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.authenticated, true);
    assert.equal(created.data.user.upiHandle, 'priya.patel@okpennyvise');
    assert.equal(created.data.user.hasPaymentPin, true);

    // Duplicate registration must return 409
    const duplicate = await jsonReq<{ error: string }>(`${srv.baseUrl}/auth/register`, {
      method: 'POST',
      body: JSON.stringify({
        fullName: 'Priya Duplicate',
        phoneNumber: '+91 98111 22334',
        email: 'other@pennyvise.demo',
      }),
    });
    assert.equal(duplicate.status, 409);

    // New user has isolated pockets and zero transactions
    const priyaHome = await jsonReq<{
      user: { fullName: string };
      pockets: unknown[];
      recentTransactions: unknown[];
    }>(`${srv.baseUrl}/home`);
    assert.equal(priyaHome.status, 200);
    assert.equal(priyaHome.data.user.fullName, 'Priya Patel');
    assert.equal(priyaHome.data.pockets.length, 2);
    assert.equal(priyaHome.data.recentTransactions.length, 0);

    // Log out and verify both accounts appear in auth status & switching back to Aarav works
    const statusAfterLogout = await jsonReq<{
      authenticated: boolean;
      accounts: Array<{ upiHandle: string }>;
    }>(`${srv.baseUrl}/auth/logout`, { method: 'POST' });
    assert.equal(statusAfterLogout.status, 200);
    assert.equal(statusAfterLogout.data.authenticated, false);
    assert.equal(statusAfterLogout.data.accounts.length, 2);

    const switchBack = await jsonReq<{ authenticated: boolean; user: { fullName: string } }>(
      `${srv.baseUrl}/auth/login`,
      {
        method: 'POST',
        body: JSON.stringify({ identifier: 'aarav.sharma@okpennyvise', paymentPin: '4321' }),
      }
    );
    assert.equal(switchBack.status, 200);
    assert.equal(switchBack.data.user.fullName, 'Aarav Sharma');
  } finally {
    await srv.close();
  }
});
