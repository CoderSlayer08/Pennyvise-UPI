# Implementation Plan

This plan follows Phase 7 step-by-step and begins coding only after the blocking items in `OPEN_QUESTIONS.md` (OQ-001, OQ-002, OQ-003) are confirmed.

---

## Step 1: Project Setup
- Initialize project structure based on confirmed stack (Frontend + Backend + Database + `.env.example`).
- Configure TypeScript / linting / test runner.
- Set up database migrations and seed initial default pockets (`Rent`, `Bills`, `Food`, `Going Out`) cleanly as starter templates for first-time setup (editable/deletable by user).

## Step 2: Design System (FamPay-Inspired, Youth-Focused)
- Implement centralized design tokens:
  - Vibrant dark/neon-accented or playful high-contrast palette suitable for young adults/bachelors (and customizable per-pocket color swatches).
  - Typography scale, spacing tokens, border radii, card shadows, and bottom navigation bar.
- Build reusable UI primitives: `Button`, `Card`, `Modal/Sheet`, `Input`, `ColorSwatchPicker`, `PocketCard`, `BalanceToggleCard`, `QRDisplay`, `EmptyState`, `StatusBadge` (including clear `Sandbox Mode` badge).

## Step 3: Backend & Database Layer
- Implement schema and migrations (`users`, `pockets`, `transactions`, `email_reports`).
- Implement `PocketService` (cycle boundary calculations, CRUD, customizable colors, remaining balance math).
- Implement `PaymentService` (idempotent atomic spend, Sandbox device-lock/WebAuthn verification, external payment logging).
- Implement `InsightsService`:
  - Timeframe queries: `weekly`, `monthly`, `quarterly` (3-month).
  - Top spending categories & trend series.
  - Time-of-day & day-of-week pattern analyzer + **Vulnerable Time** detector (e.g., late-night online shopping windows).
- Implement `ReportService` & scheduler:
  - Monthly & 3-month report aggregator.
  - Simplified SVG chart generator + personalized spend-reduction & responsible-investing suggestions.
  - Email sender + preview endpoint.

## Step 4: Frontend Screens & Flows
1. **Home Screen** (`REQ-002`, `REQ-003`, `REQ-004`, `REQ-005`, `REQ-006`):
   - `Show Balance` toggle showing combined sum of remaining pocket balances.
   - `Scan QR` action (camera scanner + sandbox test QR selector).
   - `Your QR` modal/screen.
   - Four core navigation icons: **Wallet**, **Payment Interface**, **Insights**, **Profile**.
2. **Wallet Screen & Pocket Detail** (`REQ-007`, `REQ-008`, `REQ-009`, `REQ-010`, `REQ-011`):
   - Segregated pocket cards with weekly/monthly cycle, limit, remaining amount, and custom color.
   - `Create Pocket` modal/screen with name, limit, cycle (`weekly`/`monthly`), icon, and customizable color picker.
   - Pocket Detail screen showing transaction history + **"Update / Log Outside Payment"** form.
3. **Payment Interface** (`REQ-012`, `REQ-013`, `REQ-018`):
   - Displays all pockets with visible remaining weekly/monthly balance.
   - Pocket selection -> recipient/amount entry -> device-lock/WebAuthn sandbox confirmation -> payment receipt -> automatic return to Home Page.
4. **Insights Screen** (`REQ-014`, `REQ-015`, `REQ-016`):
   - Period switcher: `Weekly`, `Monthly`, `Quarterly (3M)`.
   - Most-spent categories, spending timeline, and **Vulnerable Times** insight cards.
5. **Profile Screen** (`REQ-001`, `REQ-017`):
   - Displays & edits name, phone number, email, and UPI handle.
   - Report settings + preview/test-send for End-of-Month & End-of-3-Month email reports.

## Step 5: Integration & Quality Assurance (Phase 8)
- Connect all screens to live backend APIs and verify zero dead buttons or fake forms.
- Execute automated unit + integration tests + end-to-end verification across every `REQ-001`..`REQ-018`.
- Update `FEATURE_CHECKLIST.md` with verified `TESTED` statuses and produce the Phase 10 Final Deliverables & Specification Compliance Report.
