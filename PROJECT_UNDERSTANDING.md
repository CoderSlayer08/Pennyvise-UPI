# Project Understanding

> **Source of Truth**: Derived strictly from the user-provided product specification in the prompt. Note that `C:\Users\ashar\OneDrive\Desktop\UPI APP` contained no external `.md` file or image attachment at the time of inspection; the missing reference photo ("photo provided on the first page") and any unspecified technical choices are tracked in `OPEN_QUESTIONS.md`.

---

## 1. Problem Statement

Young adults and bachelors often struggle with a gap between **making everyday digital payments** (UPI/digital wallets) and **tracking budgets**:
- Traditional budgeting apps require manual, post-hoc entry, creating friction that causes users to abandon tracking.
- Standard UPI/payment apps show only a single pooled bank/wallet balance, making it easy to overspend in discretionary categories (food, going out, online shopping) and causing month-end financial stress.

**Core Solution**: A FamPay-inspired digital wallet and UPI-style payment application that embeds **pocket-based budgeting** directly into the payment workflow, helping young adults practice financial literacy, stay within weekly/monthly category limits, and understand their spending habits.

---

## 2. Product Differentiators

1. **Virtual Segregated Pockets (Zero-Friction Budgeting)**:
   - Money is **not physically moved** into separate accounts; it remains in the user's main wallet/account balance.
   - Pockets (e.g., *Rent, Bills, Food, Going Out*, plus user-created custom pockets) represent **budget limits** allocated for a **weekly or monthly** cycle.
   - Making a payment deducts from both the selected pocket's remaining allowance and the overall wallet balance.
2. **Pocket Selection Inside the Payment Flow**:
   - Before completing a payment, the user explicitly chooses which pocket/category they are spending from, seeing the **remaining balance of every pocket** right inside the payment interface.
3. **Outside-App Spend Logging**:
   - Users can open any individual pocket and log/update payments made outside the app (e.g., cash or another payment method) so pocket balances and insights remain accurate.
4. **Youth-Focused FamPay-Inspired UI**:
   - Engaging, creative, fun visual design tailored for young adults/bachelors, including customizable colors per pocket/wallet.
5. **Behavioral & "Vulnerable Time" Spending Insights + Automated Reports**:
   - Weekly, Monthly, and Quarterly (3-month) analytics showing top spending categories, time-of-day/pattern trends, and **vulnerable spending windows** (e.g., late-night or frequent online shopping spikes).
   - Automated **end-of-month** and **end-of-3-month (quarterly)** email digests with a simplified spending chart and actionable recommendations to reduce overspending or invest responsibly.

---

## 3. Target Users & Primary Use Cases

- **Target Users**: Young adults, college students, and bachelors learning financial literacy and managing weekly/monthly allowances or salaries.
- **Primary Use Cases**:
  1. Onboarding & setting up profile details (name, phone number, email).
  2. Configuring weekly or monthly budget limits across default and custom pockets (`Create Pocket`), with customizable pocket colors.
  3. Viewing the Home dashboard: scanning QR codes, checking combined balance (`Show Balance`), displaying personal QR (`Your QR`), and navigating via the 4 core icons.
  4. Paying via the Payment Interface: selecting a pocket (viewing remaining balances), entering amount/recipient, authorizing via device lock screen/password/PIN mechanism (sandboxed in non-PSP environments), and returning to Home.
  5. Logging external payments directly inside a specific pocket.
  6. Reviewing Weekly / Monthly / Quarterly (3-Month) spending insights, top categories, and vulnerable spending times.
  7. Receiving monthly and quarterly email reports with simplified charts and financial improvement suggestions.

---

## 4. Screen Architecture & User Flows

### Core Navigation Structure
On the **Home Page**, there are **four primary navigation/feature icons** plus core quick-action controls:
- **Home Quick Actions** (FamPay-inspired):
  - **Scan QR** (scanning option to initiate payment)
  - **Show Balance** button (reveals the combined sum of remaining money across all pockets / total balance)
  - **Your QR** button/card (displays the user's own QR code to receive funds)
- **Four Core Icons**:
  1. **Wallet** — Displays all segregated pockets (Food, Rent, Bills, Going Out, custom pockets), remaining vs. limit per cycle (weekly/monthly), customizable pocket colors, `Create Pocket` action, and drill-down into any pocket to view transactions or update/log payments made outside the app.
  2. **Payment Interface (Pay)** — Lists all pockets with their remaining weekly/monthly balance visible; user selects the spending pocket, enters recipient/QR/UPI details & amount, confirms using device lock/auth, sees confirmation, and returns to the Home Page.
  3. **Insights** — Interactive analytics over **Weekly**, **Monthly**, and **Quarterly (3-Month)** periods: most-spent categories, spending-over-time patterns, and vulnerable spending times (e.g., online shopping peak hours).
  4. **Profile** — Displays and manages user basic information (name, phone number, email, etc.) and report/budget preferences.

### End-to-End Data Flow
1. **Budget Setup**: User sets budget cycle (weekly/monthly) and limits per pocket -> Saved to `pockets` -> Combined sum updates `Show Balance`.
2. **In-App Payment**: User initiates Scan QR or opens Payment Interface -> Selects Pocket (remaining balances shown) -> Enters recipient & amount -> Device-lock / sandbox authorization -> Transaction recorded with `source = 'in_app'` -> Pocket `spent` incremented / remaining decremented -> Redirect to Home Page.
3. **External Payment Update**: User opens a specific Pocket in Wallet -> Clicks "Add/Update Outside Payment" -> Enters amount, note/merchant, timestamp -> Transaction recorded with `source = 'external'` -> Pocket remaining balance & Insights update.
4. **Insights & Email Reports**: Aggregator computes category totals, time-of-day distributions, and vulnerable-time flags from all `transactions` -> Rendered in Insights UI and compiled into simplified chart + recommendations for end-of-month & end-of-quarter emails.

---

## 5. Feature Dependencies

| Feature | Depends On |
| :--- | :--- |
| Show Balance (Home) | Active pockets and their remaining balances |
| Payment Interface (Pocket Picker) | Existing pockets, cycle configuration, remaining balance calculation |
| Outside-App Payment Entry | Wallet -> Pocket detail view & transaction ledger |
| Insights (Weekly / Monthly / Quarterly) | Transaction timestamps, categories/pockets, merchant/channel tags |
| Vulnerable Time Detection | Transaction timestamps (`created_at` / `spent_at`) & spending categories |
| Monthly / Quarterly Email Reports | User email (Profile), Insights aggregation, scheduled job / trigger + email delivery service |
