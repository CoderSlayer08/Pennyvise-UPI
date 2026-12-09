# Database Schema

> Designed strictly from the entities required by the specification—no unnecessary tables or plaintext credential fields.

---

## 1. Entity Relationship Overview

```
users (1) ──────< (N) pockets (1) ──────< (N) transactions
  │                                               ▲
  └──────────────< (N) email_reports              │
  └───────────────────────────────────────────────┘
```

---

## 2. Tables & Fields

### `users`
Stores the user's basic profile information (REQ-001, REQ-005, REQ-017).
- `id` (TEXT / UUID, PK)
- `full_name` (TEXT, NOT NULL)
- `phone_number` (TEXT, UNIQUE, NOT NULL)
- `email` (TEXT, UNIQUE, NOT NULL)
- `upi_handle` (TEXT, UNIQUE, NOT NULL) — Used to generate `Your QR` payload (e.g., `aarav.sharma@okpennyvise`)
- `default_cycle` (TEXT, NOT NULL, DEFAULT `'monthly'`) — `'weekly' | 'monthly'`
- `payment_pin_hash` (TEXT, NULLABLE) — Salted `scrypt` hash (`crypto.scryptSync`) of the permanent 4- or 6-digit Pennyvise UPI Sandbox App PIN
- `payment_pin_salt` (TEXT, NULLABLE) — 16-byte random hex salt for `payment_pin_hash`
- `payment_pin_updated_at` (DATETIME, NULLABLE) — Timestamp of last PIN creation or rotation
- `created_at` (DATETIME, NOT NULL)
- `updated_at` (DATETIME, NOT NULL)

> **Security Note**: No plaintext `upi_pin`, `password`, or `otp` columns exist. Real bank/NPCI UPI PINs are never collected; `payment_pin_hash` + `payment_pin_salt` store only an `scrypt` digest of the local Pennyvise UPI Sandbox App PIN and are never returned in API responses (`hasPaymentPin` boolean is exposed instead).

### `pockets`
Stores user-defined budget segregations (REQ-007, REQ-008, REQ-009, REQ-010).
- `id` (TEXT / UUID, PK)
- `user_id` (TEXT, FK -> `users.id` ON DELETE CASCADE, NOT NULL)
- `name` (TEXT, NOT NULL) — e.g., `Rent`, `Bills`, `Food`, `Going Out`, or custom
- `icon` (TEXT, NOT NULL) — Icon identifier for visual category card
- `color` (TEXT, NOT NULL) — Customizable hex/token color (e.g., `#FF6B4A`, `#7C3AED`)
- `cycle_type` (TEXT, NOT NULL) — `'weekly' | 'monthly'`
- `budget_limit` (INTEGER, NOT NULL) — Stored in minor currency units (paise, e.g., `₹500.00 = 50000`) to avoid floating-point rounding errors
- `is_archived` (BOOLEAN, NOT NULL, DEFAULT `false`)
- `created_at` (DATETIME, NOT NULL)
- `updated_at` (DATETIME, NOT NULL)

**Constraints & Indexes**:
- `CHECK (budget_limit >= 0)`
- `CHECK (cycle_type IN ('weekly', 'monthly'))`
- Index on `(user_id, is_archived)`

### `transactions`
Unified ledger for both **in-app payments** and **outside-app (external) pocket updates** (REQ-011, REQ-012, REQ-013, REQ-014, REQ-015, REQ-016).
- `id` (TEXT / UUID, PK)
- `user_id` (TEXT, FK -> `users.id` ON DELETE CASCADE, NOT NULL)
- `pocket_id` (TEXT, FK -> `pockets.id` ON DELETE RESTRICT, NOT NULL)
- `amount` (INTEGER, NOT NULL) — Positive integer in minor units (paise)
- `source` (TEXT, NOT NULL) — `'in_app' | 'external'`
- `execution_mode` (TEXT, NOT NULL) — `'sandbox' | 'manual_log'` (never claims real NPCI settlement unless integrated with a real PSP)
- `status` (TEXT, NOT NULL) — `'pending' | 'success' | 'failed'`
- `recipient_name` (TEXT, NOT NULL) — Merchant/payee name or note for outside payments
- `recipient_upi` (TEXT, NULLABLE) — Scanned/entered VPA for in-app payments
- `merchant_category` (TEXT, NULLABLE) — e.g., `'online_shopping' | 'food' | 'rent' | 'bills' | 'travel' | 'other'` (used for Insights & vulnerable-time pattern detection)
- `auth_method` (TEXT, NULLABLE) — `'sandbox_payment_pin' | 'manual_external'` (legacy `'device_lock_demo'` rows may exist)
- `idempotency_key` (TEXT, UNIQUE, NULLABLE) — Prevents duplicate submissions on in-app payments
- `note` (TEXT, NULLABLE)
- `spent_at` (DATETIME, NOT NULL) — Actual timestamp of spend (critical for Weekly/Monthly/Quarterly and time-of-day vulnerable-time insights)
- `created_at` (DATETIME, NOT NULL)

**Constraints & Indexes**:
- `CHECK (amount > 0)`
- `CHECK (source IN ('in_app', 'external'))`
- `CHECK (status IN ('pending', 'success', 'failed'))`
- Index on `(user_id, spent_at)`
- Index on `(pocket_id, spent_at)`

### `email_reports`
Stores generated end-of-month and end-of-3-month spending reports and delivery status (REQ-017).
- `id` (TEXT / UUID, PK)
- `user_id` (TEXT, FK -> `users.id` ON DELETE CASCADE, NOT NULL)
- `report_type` (TEXT, NOT NULL) — `'monthly' | 'quarterly'`
- `period_start` (DATETIME, NOT NULL)
- `period_end` (DATETIME, NOT NULL)
- `total_spent` (INTEGER, NOT NULL)
- `top_category` (TEXT, NULLABLE)
- `vulnerable_window` (TEXT, NULLABLE)
- `recommendations_json` (TEXT, NOT NULL) — JSON array of reduction/investment suggestions
- `chart_svg` (TEXT, NOT NULL) — Simplified chart payload included in the email
- `delivery_status` (TEXT, NOT NULL) — `'generated' | 'sent' | 'failed'`
- `sent_at` (DATETIME, NULLABLE)
- `created_at` (DATETIME, NOT NULL)

**Constraints & Indexes**:
- `CHECK (report_type IN ('monthly', 'quarterly'))`
- Unique index on `(user_id, report_type, period_start, period_end)` to prevent duplicate automated emails for the same period.

---

## 3. Cycle Balance Calculation Rules

- **Weekly Cycle**: Current Monday 00:00 (user local timezone) through Sunday 23:59:59.
- **Monthly Cycle**: 1st of current month 00:00 through last day of month 23:59:59.
- **Pocket Remaining**: `pocket.budget_limit - SUM(transactions.amount WHERE pocket_id = pocket.id AND status = 'success' AND spent_at BETWEEN cycle_start AND cycle_end)`.
- **Combined Balance (`Show Balance`)**: Sum of remaining balances across all active pockets.
