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
    assert.match(data.qrPayload, /^upi:\/\/pay\?pa=aarav\.sharma%40okpocket/);
    assert.equal(data.pockets.length, 3);
  } finally {
    await srv.close();
  }
});

test('REQ-008/009/010: Create weekly/monthly pocket with custom color and update color', async () => {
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

test('REQ-012/013/018: Sandbox payment deducts pocket atomically, enforces idempotency, and stores no plaintext PINs', async () => {
  const srv = await startTestServer();
  try {
    const key = 'idem-test-payment-0001';
    const payload = {
      pocketId: 'pocket-going-out',
      amountRupees: 1500, // exceeds ₹1,350 remaining -> triggers overBudgetWarning
      recipientName: 'Cinema Hall',
      recipientUpi: 'cinema@okaxis',
      merchantCategory: 'other',
      authMethod: 'device_lock_demo',
      idempotencyKey: key,
      note: 'Movie tickets',
    };

    const first = await jsonReq<{
      deduplicated: boolean;
      overBudgetWarning: boolean;
      pocket: { remaining: number; isOverBudget: boolean };
      transaction: { execution_mode: string };
      executionDisclaimer: string;
    }>(`${srv.baseUrl}/payments`, {
      method: 'POST',
      body: JSON.stringify(payload),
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
      body: JSON.stringify(payload),
    });

    assert.equal(retry.status, 200);
    assert.equal(retry.data.deduplicated, true);
    assert.equal(retry.data.pocket.remaining, -15000);

    // Verify schema has no plaintext PIN/password columns
    const cols = srv.db.prepare("PRAGMA table_info('users')").all() as Array<{ name: string }>;
    const colNames = cols.map((c) => c.name);
    assert.equal(colNames.includes('upi_pin'), false);
    assert.equal(colNames.includes('password'), false);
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
