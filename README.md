# Pennyvise UPI

**Pennyvise UPI** is a FamPay-inspired virtual-pocket UPI budgeting wallet built with React, TypeScript, Tailwind CSS, Node.js/Express, and SQLite (`node:sqlite`).

## Features

- **Virtual Segregated Pockets**: Split weekly or monthly budgets into categories (Food, Rent, Going Out, Bills, or custom pockets) with customizable pocket colors while keeping funds in one main wallet, plus update or delete pockets inside Pocket Detail.
- **Permanent Payment PIN (Sandbox)**: Set and verify a permanent 4- or 6-digit Sandbox App PIN (salted `scrypt` hash on the server; never stored in plaintext and distinct from any real bank UPI PIN).
- **Home Dashboard**: Live camera QR scanner (with QR image upload & manual UPI fallback), **Your QR** modal, **Show Balance** toggle for combined pocket balance, recent transactions drawer, and floating pill navigation (`Wallet`, `Insights`, `Profile`).
- **Multi-Account Sign-In & Logout**: Working **Log Out** on Profile, saved account switcher, sign-in to another account, and **Create New Account** flow.
- **Pocket-First Payment Flow**: View remaining balances per pocket before selecting which pocket to spend from, then authorize with your permanent Sandbox Payment PIN.
- **Off-App Expense Logging**: Open any pocket to manually record cash or outside-app payments.
- **Spending Insights & Reports**: Weekly, Monthly, and 3-Month analytics, most-spent pocket tracking, time-of-day & vulnerable spending window detection, and month-end / 3-month report previews with simplified SVG charts and tips.
- **Production Architecture & Security Guide**: See [PRODUCTION_DEPLOYMENT_AND_SECURITY.md](PRODUCTION_DEPLOYMENT_AND_SECURITY.md) for the full-scale deployment roadmap and security remediation checklist.

## Quick Start

```bash
npm --prefix server install
npm --prefix client install
npm run build
npm test
npm start
```

Open `http://localhost:4000` in your browser.
