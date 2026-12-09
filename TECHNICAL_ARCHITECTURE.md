# Technical Architecture

> **Status**: Drafted per Phase 2 & Phase 4 guidelines. Because the specification does not mandate a specific language/framework, Section 1 documents the recommended simplest compatible stack (pending confirmation in `OPEN_QUESTIONS.md` OQ-002), while Sections 2–6 define the strict architectural boundaries required regardless of stack.

---

## 1. Confirmed Stack (Updated with UI Reference)

- **Frontend**: **React + TypeScript + Vite + Tailwind CSS** implementing the supplied `PocketPay — Complete Antigravity UI Reference` (dark charcoal `#151310` surfaces, warm gold `#F2CA50` / `#D4AF37` accents, `Red Hat Text` / `Radio Canada Big` / `Spline Sans Mono`, `Material Symbols Outlined`, mobile-first `390px` shell with responsive desktop layout).
  - *Note*: Flutter SDK is not installed in the workspace environment, and the supplied `PocketPay` UI Reference explicitly specifies rebuilding the six supplied HTML screens as reusable React components.
- **Backend API**: **Node.js + TypeScript REST API** (Express with strict Zod validation and clean separation of routes, domain services, and repositories).
- **Database**: **SQLite** (Node 24 built-in `node:sqlite` with parameterized queries and schema migrations) for zero-config local persistence.
- **Auth & Lock-Screen Simulation (Sandbox Mode)**: Device-level WebAuthn / Device-Lock Sandbox confirmation modal. Zero plaintext UPI PINs, OTPs, or OS passwords are ever collected or stored.
- **Email Scheduling & Delivery**: Monthly & Quarterly (3-month) report generator + simplified SVG chart + actionable tips + Nodemailer SMTP (with honest local preview/status tracking when SMTP env vars are not configured — never fakes delivery).

---

## 2. Layered Responsibility & Project Boundaries

```
+-------------------------------------------------------------+
|                         Frontend UI                         |
|  Design Tokens | Home | Wallet | Pay | Insights | Profile   |
+------------------------------+------------------------------+
                               | REST JSON (Typed API Client)
+------------------------------v------------------------------+
|                       API Controllers                       |
|  Input Validation | Auth/Session Guard | Idempotency Check  |
+------------------------------+------------------------------+
                               |
+------------------------------v------------------------------+
|                     Domain / Service Layer                  |
|  - PocketService (cycle windows, virtual limits, balances)  |
|  - PaymentService (atomic spend, sandbox lock-auth verify)  |
|  - InsightsService (weekly/monthly/3M + vulnerable times)   |
|  - ReportService (monthly/quarterly chart + tips + email)   |
+------------------------------+------------------------------+
                               |
+------------------------------v------------------------------+
|                    Data Access / Database                   |
|     Users | Pockets | Transactions | EmailReports           |
+-------------------------------------------------------------+
```

### Key Architectural Rules
1. **No Business Logic in UI Components**: Remaining pocket balances, cycle window start/end dates, combined wallet balance (`Show Balance`), vulnerable-time detection, and financial recommendations are computed in shared/backend domain services and verified on the server.
2. **Virtual Pocket Accounting**:
   - Pockets do not hold isolated bank balances; each pocket defines a `budget_limit` for a `cycle_type` (`weekly` or `monthly`) and a `color`.
   - For the current active cycle window, `pocket_spent = SUM(transactions.amount WHERE pocket_id = id AND timestamp IN current_cycle)`.
   - `pocket_remaining = pocket.budget_limit - pocket_spent` (can go negative with an explicit over-budget warning if allowed, or capped based on OQ-005).
   - `combined_balance` (`Show Balance`) = sum of remaining balances across active pockets (or `MAX(0, remaining)` per policy).
3. **Outside-App Spend Reconciliation**:
   - External transactions created inside Pocket Detail (`source = 'external'`) use the exact same `transactions` ledger so they immediately decrement the pocket's remaining budget and feed Insights and Email Reports.
4. **Payment Idempotency & Security**:
   - Every in-app payment submission generates a client `idempotency_key` to prevent duplicate deductions on double-tap or network retry.
   - Database updates execute inside an atomic transaction.
   - **Strict Security Rule**: Never prompt for, transmit, or store actual bank/UPI PINs or OS passwords in plaintext. Device lock confirmation uses WebAuthn / OS biometric prompt or a clearly labeled Sandbox/Demo authorization step.

---

## 3. Core API Contracts

| Endpoint | Method | Purpose | Traceability |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Health & DB readiness check | Phase 6 |
| `/api/profile` | `GET`, `PUT` | Fetch & update user profile (name, phone, email, UPI handle) | REQ-001, REQ-005 |
| `/api/home` | `GET` | Combined balance, pocket summaries, user QR payload, quick stats | REQ-002, REQ-003, REQ-005 |
| `/api/pockets` | `GET`, `POST` | List pockets with cycle spend/remaining; create new pocket | REQ-007, REQ-008, REQ-009, REQ-010 |
| `/api/pockets/:id` | `GET`, `PATCH`, `DELETE` | Pocket detail + its transactions; update limit/cycle/color | REQ-008, REQ-010, REQ-011 |
| `/api/pockets/:id/external-transactions` | `POST` | Log/update a payment made outside the app inside a pocket | REQ-011 |
| `/api/payments` | `POST` | Execute sandbox/demo payment from selected pocket with `idempotency_key` | REQ-012, REQ-013, REQ-018 |
| `/api/insights` | `GET` | `?period=weekly\|monthly\|quarterly` — category breakdown, time-of-day heatmap/buckets, vulnerable times | REQ-014, REQ-015, REQ-016 |
| `/api/reports/preview` | `GET` | Preview latest monthly or 3-month report (chart SVG + habit tips) | REQ-017 |
| `/api/reports/send` | `POST` | Trigger end-of-month or 3-month report email delivery & log result | REQ-017 |

---

## 4. Environment & Configuration

All secrets and environment-specific settings live in `.env` (with `.env.example` committed):
- `DATABASE_URL` — Database connection string
- `PORT` — Backend server port
- `APP_ENV` / `PAYMENT_MODE=sandbox` — Explicitly marks payment execution mode
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` — Email transport for monthly/quarterly reports (falls back to captured local preview/Ethereal if unset in dev)
- `REPORT_CRON_ENABLED` — Enables automatic month-end and quarter-end scheduler
