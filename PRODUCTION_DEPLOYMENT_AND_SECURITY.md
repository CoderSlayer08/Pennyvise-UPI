# Pennyvise UPI — Detailed Tech Stack, Full-Scale Upgrade Roadmap & Production Security Guide

> **Scope & Honesty Note**: This document reflects the exact codebase implemented in this repository (`Pennyvise UPI`, Sandbox Mode) and explains what is required to evolve it from a local single-node sandbox wallet into a hardened, multi-tenant, public-scale production deployment.

---

## 1. Current Tech Stack (Verified Architecture)

### 1.1 Frontend (`client/`)

| Layer | Technology / Package | Purpose in Pennyvise UPI |
| :--- | :--- | :--- |
| **UI Framework** | React `^19.0.0`, React DOM `^19.0.0` | Component-based mobile-first SPA (`390px` shell, responsive desktop framing) |
| **Language** | TypeScript `^5.8.2` | End-to-end static type safety across screens, components, and API DTOs (`client/src/types/pennyvise.ts`) |
| **Bundler / Dev Server** | Vite `^6.2.0`, `@vitejs/plugin-react` `^4.3.4` | Fast HMR dev server on port `5173` (proxying `/api` to `http://localhost:4000`) and optimized production bundle (`client/dist`) |
| **Styling & Design System** | Tailwind CSS `^3.4.17`, PostCSS `^8.4.49`, Autoprefixer `^10.4.20` | Cobalt-indigo / periwinkle / deep-navy token theme (`client/tailwind.config.js`, `client/src/styles/tokens.css`), custom typography (`Red Hat Text`, `Radio Canada Big`, `Spline Sans Mono`), `Material Symbols Outlined` |
| **QR Code Scanning** | `jsqr` + Browser `BarcodeDetector` + `navigator.mediaDevices.getUserMedia` | Live camera QR scanning (`QrScannerModal.tsx`), torch/camera switch controls, plus static QR image upload decoding |
| **QR Code Generation** | `qrcode` `^1.5.4` | Generates scannable personal `upi://pay?...` SVG QR codes (`QRCodeSvg.tsx`, `QRModal.tsx`) |
| **Modals & Charts** | Native HTML `<dialog>` (`ModalDialog.tsx`) + Custom SVG | Accessible top-layer sheets/dialogs with light-dismiss fallback and zero external charting runtime overhead |

### 1.2 Backend (`server/`)

| Layer | Technology / Package | Purpose in Pennyvise UPI |
| :--- | :--- | :--- |
| **Runtime** | Node.js (built-in `node:sqlite`, `node:crypto`, `node:http`) | Zero-external-binary server execution with TypeScript (`^5.8.2`) and `tsx` (`^4.19.3`) |
| **Web Framework** | Express `^5.1.0`, `cors` `^2.8.5` | REST API under `/api/*` (`server/src/routes/api.ts`), JSON body parsing (`256kb` limit), static SPA serving from `client/dist` |
| **Input Validation** | `zod` `^3.24.2` | Strict schema validation for profile updates, PIN setup/change, pocket CRUD, payments, login, and account registration |
| **PIN Security** | `node:crypto` (`scryptSync`, `randomBytes`, `timingSafeEqual`) | Salted `scrypt` hashing (`server/src/domain/pin.ts`) for the Sandbox Payment PIN (16-byte random salt, zero plaintext storage) |
| **Insights & Domain Logic** | Pure TypeScript domain modules (`cycle.ts`, `insights.ts`, `reports.ts`, `pin.ts`) | Weekly/monthly cycle windows, category/pocket utilization, time-of-day & vulnerable spending window detection, SVG chart generation |
| **Email & Scheduling** | `nodemailer` `^6.10.0` + hourly scheduler (`server/src/index.ts`) | End-of-month and end-of-3-month HTML+SVG reports via SMTP when configured, or honest `local_preview` storage when omitted |

### 1.3 Database & Testing

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Database** | SQLite via `node:sqlite` (`DatabaseSync`) | WAL mode + `PRAGMA foreign_keys = ON`; tables: `users`, `pockets`, `transactions`, `email_reports` (`server/src/db/database.ts`) |
| **Integrity Controls** | Monetary integer minor units (paise) + SQL transactions + `idempotency_key` | Prevents floating-point rounding drift and duplicate payment deductions |
| **Automated Tests** | Node built-in test runner (`tsx --test tests/api.test.ts`) | 7 integration suites covering Home, Pockets (create/update/delete), External expenses, Permanent PIN & Idempotency, Insights, Reports, Logout, and Multi-Account Auth |

### 1.4 Current Topology vs. Target Production Topology

```mermaid
flowchart LR
  subgraph Current["Current Local / Sandbox Topology"]
    B1["React SPA (client/dist)"] -->|"REST JSON"| E1["Single Node/Express Process (:4000)"]
    E1 -->|"node:sqlite WAL"| S1["Local SQLite File (pennyvise.db)"]
    E1 -->|"In-process setInterval"| M1["Nodemailer / local_preview"]
  end

  subgraph Target["Full-Scale Public Deployment Topology"]
    B2["React PWA / CDN Edge (HTTPS)"] -->|"TLS 1.3"| WAF["WAF + Rate Limiter + Reverse Proxy"]
    WAF --> API["Stateless Node/Express API Cluster"]
    API -->|"Pooled TLS"| PG["Managed PostgreSQL (Primary + Replicas + PITR)"]
    API -->|"Sessions + Lockout + Cache"| RD["Managed Redis"]
    API -->|"Certified SDK / Signed Webhooks"| PSP["RBI/NPCI-Licensed PSP"]
    Q["Background Queue / Cron Worker"] -->|"SES / Resend"| MAIL["Transactional Email"]
    API --> Q
    Q --> PG
  end
```

---

## 2. Full-Scale Public Deployment: Required & Recommended Upgrades

### 2.1 Database & Persistence Upgrades
1. **Migrate from Local SQLite (`node:sqlite`) to Managed PostgreSQL**
   - *Why*: SQLite stores data in one local file (`data/pennyvise.db` by default in `server/src/config/env.ts`), cannot be shared across horizontally scaled API replicas, and lacks automated Point-in-Time Recovery (PITR).
   - *How*: Migrate tables (`users`, `pockets`, `transactions`, `email_reports`, plus new `sessions` and `audit_events` tables) to PostgreSQL using `BIGINT` for paise amounts, `TIMESTAMPTZ` for timezone-accurate cycle boundaries, and Row-Level Security (RLS) or strict `user_id` repository scoping.
2. **Database Connection Pooling & Read Replicas**
   - *How*: Put PgBouncer or built-in pool sizing (`pg` / Prisma / Drizzle) in front of PostgreSQL, and route heavy `InsightsService` analytics (`weekly`, `monthly`, `quarterly`) to a read replica as transaction volume grows.

### 2.2 Multi-Tenant Session & Identity Upgrades
1. **Per-Browser Stateful Cookie / Token Authentication**
   - *Why*: Currently `ProfileService` uses a single `session_active` column in SQLite, meaning one signed-in account is shared across anyone hitting the same server instance.
   - *How*: Replace global `session_active` with a `sessions` table (or Redis store) keyed by a 256-bit cryptographically random session ID stored in an `HttpOnly; Secure; SameSite=Lax` cookie (or short-lived JWT + rotating refresh token). Derive `req.auth.userId` exclusively from that verified session on every request.
2. **Real Identity Verification (OTP / WebAuthn Passkeys / OAuth)**
   - *How*: Add SMS/Email OTP verification (`POST /api/auth/otp/verify`) and WebAuthn/Passkey biometric login instead of trusting unverified phone/email strings during registration and login.

### 2.3 Real UPI / Payment Infrastructure Upgrades
1. **Certified PSP / Payment Aggregator Integration (Never Direct Bank PINs)**
   - *Why*: Current `POST /api/payments` runs in `PAYMENT_MODE=sandbox` for virtual budget deduction only. Processing real money requires RBI/NPCI compliance.
   - *How*: Integrate an RBI-authorized Payment Aggregator / PSP (e.g., Razorpay, Cashfree, Setu, Juspay) using official UPI Intent / Collect APIs.
   - *Ledger Reconciliation*: Create transactions in `'pending'` state before handing off to the PSP, verify cryptographic webhook signatures (`HMAC-SHA256`) asynchronously to transition `'pending' -> 'success' | 'failed'`, and reconcile discrepancies with periodic settlement checks.

### 2.4 Background Workers & Email Delivery Upgrades
1. **Dedicated Queue & Multi-User Report Worker**
   - *Why*: `startReportScheduler()` in `server/src/index.ts` runs inside the HTTP process via `setInterval`, only calls `profileService.getActiveUser()`, and would run redundantly across multiple server replicas.
   - *How*: Move scheduled monthly & 3-month report generation into a standalone worker (BullMQ + Redis, Cloud Tasks, or distributed-locked cron) that queries **all** users where `email_reports_enabled = 1` in batches, renders HTML/SVG charts, and queues emails reliably with retry backoff.
2. **Production Transactional Email Service**
   - *How*: Replace raw dev SMTP with AWS SES, Postmark, or Resend configured with SPF, DKIM, DMARC records, bounce/complaint webhooks, and a one-click unsubscribe header.

### 2.5 Infrastructure, Observability & Mobile Experience
1. **Edge CDN + HTTPS Load Balancing**: Serve `client/dist` from a global CDN (Cloudflare / CloudFront / Vercel) with immutable asset caching; run `server/dist` behind an HTTPS reverse proxy / load balancer with `/api/health` deep DB checks.
2. **Observability & Error Monitoring**: Replace `console.error` with structured JSON logging (`pino` + correlation request IDs), OpenTelemetry tracing, and Sentry alerts (with strict PII/PIN redaction).
3. **End-to-End Automated CI/CD**: Run `typecheck`, `build`, `server` integration tests, and **Playwright** browser tests (covering live camera fallback/upload QR, PIN setup, pocket update/delete, logout, and multi-account creation) in GitHub Actions on every PR.
4. **PWA / Mobile App Packaging**: Add a `manifest.webmanifest` + Service Worker for Android/iOS Home Screen installability, or wrap `client/dist` in Capacitor to support native `upi://pay` app-switching intent URLs on mobile devices.

---

## 3. Security Issues in Full-Scale Deployment & How to Resolve Them

| # | Vulnerability / Risk in Current Sandbox Design | Impact if Exposed Publicly | Concrete Resolution for Production |
| :--- | :--- | :--- | :--- |
| **1** | **Global `session_active` Flag (`ProfileService`)** | **Session Hijacking Across All Visitors**: Signing in on Device A logs Device B into Device A's wallet; logging out on one device kicks everyone out. | Issue per-client random session IDs stored in `HttpOnly; Secure; SameSite=Lax` cookies backed by Redis/PostgreSQL `sessions` (`session_id`, `user_id`, `expires_at`, `revoked_at`). Look up `req.auth.userId` exclusively from the cookie/token. |
| **2** | **Unauthenticated Account Enumeration (`GET /api/auth/status`)** | **PII Exposure & Unauthorized Access**: Currently `/api/auth/status` returns `accounts` containing every user's `fullName`, `upiHandle`, `phoneNumber`, `email`, and `hasPaymentPin`. Accounts without a PIN can be accessed using only an identifier. | Remove the public `accounts` list completely in production. `/api/auth/status` must return `{ authenticated: false }` unless the requester presents a valid session cookie. Require verified OTP/Password/WebAuthn for every login and make PIN/auth mandatory at signup. |
| **3** | **No Rate Limiting or Account Lockout on PIN & Auth Routes** | **Brute-Force PIN Cracking & Spam Registration**: 4-digit (`10,000`) and 6-digit (`1,000,000`) PINs on `/api/auth/login`, `/api/payments`, and `/api/profile/payment-pin` can be guessed via automated requests. | Add Redis-backed rate limiting (`express-rate-limit`) per IP and per `userId`/`identifier`. Track `failed_pin_attempts` + `locked_until` (e.g., lock for 15 minutes after 5 consecutive wrong PINs) and add CAPTCHA/OTP verification on `/api/auth/register`. |
| **4** | **Wildcard CORS (`app.use(cors())`) & Missing Security Headers / CSRF** | **Cross-Site Attacks**: Any origin can call the API; switching to cookie-based auth without CSRF defenses exposes `/api/payments` and `DELETE /api/pockets/:id` to Cross-Site Request Forgery. | Configure `cors({ origin: ALLOWED_ORIGINS, credentials: true })`. Add `helmet` with strict CSP (`script-src 'self'`, explicit font/camera rules), `HSTS`, `X-Frame-Options: DENY`, and anti-CSRF verification (`SameSite=Lax` + double-submit CSRF token or `Origin`/`Referer` enforcement). |
| **5** | **Collecting Real Bank UPI PINs (Regulatory / NPCI Compliance Risk)** | **Severe Financial Liability & Regulatory Breach**: Collecting or transmitting real bank/NPCI UPI PINs through app inputs or custom backends violates NPCI and PCI/RBI guidelines. | Never collect real bank UPI PINs. Treat any in-app PIN strictly as an **App Lock / Budget Confirmation PIN** (or prefer WebAuthn/biometrics) and delegate actual UPI PIN entry exclusively to NPCI-certified PSP/bank SDK sheets. |
| **6** | **Plain HTTP Usage & Camera API Restrictions** | **Broken QR Scanner & Credential Interception**: Browsers block `navigator.mediaDevices.getUserMedia` on non-`localhost` HTTP origins, and unencrypted HTTP leaks session tokens, PII, and PINs. | Enforce HTTPS (TLS 1.2/1.3) everywhere with automatic HTTP->HTTPS redirect, HSTS preload, and explicit `Permissions-Policy: camera=(self)`. |
| **7** | **HTML / Email Template Injection & QR Payload Spoofing** | **XSS in Email Clients & Payment Manipulation**: `buildReportEmailHtml()` interpolates `user.fullName` and pocket names into HTML strings; malicious QR codes can spoof `pn` (merchant name) or inject high `am` (amount) values. | HTML-escape all user/merchant strings (`fullName`, `recipientName`, `pocket.name`, `note`) before inserting into `chartSvg` or `emailHtml` (and sanitize inside React). On QR scans, highlight the verified `pa` (UPI ID) and amount clearly, and reject `upi://` payloads missing a valid VPA or containing control characters. |
| **8** | **Cross-User Data Exposure (IDOR) & Missing Authorization Checks** | **Unauthorized Data Access/Mutation**: If any service queries a `pocketId` or `transactionId` without checking ownership (`WHERE id = ? AND user_id = ?`), an attacker could read or delete another user's pocket. | Enforce `user_id = req.auth.userId` inside every data-access method (already done in `PocketService` when `user.id` comes from session) AND enable PostgreSQL Row-Level Security (RLS) as defense-in-depth; add cross-user authorization tests in CI. |
| **9** | **In-Process Report Scheduler & Single-User Query** | **Missed/Duplicate Reports at Scale**: Current `startReportScheduler` only checks `getActiveUser()` and runs per server instance via `setInterval`. | Move to an external cron/queue worker with distributed locks, iterating over all users with `email_reports_enabled = 1`, keeping the `(user_id, report_type, period_start, period_end)` unique constraint to prevent duplicate sends. |
| **10** | **Error Leakage, Unencrypted Disk Backups & Supply-Chain Risks** | **Information Disclosure & Data Breach**: Stack traces or unredacted PII in server logs, unencrypted DB volumes, or vulnerable npm packages. | Enforce `NODE_ENV=production` sanitized error responses, manage secrets via Cloud Secret Manager (never commit `.env`), encrypt DB/backups at rest with KMS, scrub PINs/OTPs from logs, and automate `npm audit` + lockfile checks in CI. |

---

## 4. Pre-Launch Production Checklist

- [ ] Replace `session_active` global flag with per-browser `HttpOnly` signed session cookies / Redis session store.
- [ ] Remove public user listing from `GET /api/auth/status` and add OTP / Passkey authentication.
- [ ] Migrate SQLite (`data/pennyvise.db`) to managed PostgreSQL with TLS, automated backups, and connection pooling.
- [ ] Add `helmet`, strict `cors` allowlist, CSRF protection, and Redis-backed rate limiting + PIN lockout.
- [ ] HTML-escape all interpolated fields in `server/src/domain/reports.ts` (`buildReportEmailHtml`, `buildSimplifiedChartSvg`).
- [ ] Enforce HTTPS everywhere so `getUserMedia` camera QR scanning works reliably on mobile devices.
- [ ] Integrate an RBI/NPCI-certified PSP before removing `PAYMENT_MODE=sandbox` (never process real UPI PINs in custom APIs).
- [ ] Move `startReportScheduler` to an external multi-user worker backed by a transactional email provider (SES / Postmark / Resend).
- [ ] Run automated E2E browser tests (Playwright) alongside `npm run typecheck`, `npm run build`, and `npm test` in CI.
