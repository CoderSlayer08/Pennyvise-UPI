# Pennyvise-UPI

A FamPay-inspired virtual-pocket UPI budgeting wallet (**PocketPay**) built with React, TypeScript, Tailwind CSS, Node.js/Express, and SQLite (`node:sqlite`).

## Features

- **Virtual Segregated Pockets**: Split weekly or monthly budgets into categories (Food, Rent, Going Out, Bills, or custom pockets) with customizable pocket colors while keeping funds in one main wallet.
- **Home Dashboard**: UPI QR scanner simulator, **Your QR** modal, **Show Balance** toggle for combined pocket balance, recent transactions drawer, and 4-icon navigation (`Wallet`, `Scan & Pay`, `Insights`, `Profile`).
- **Pocket-First Payment Flow**: View remaining balances per pocket before selecting which pocket to spend from, followed by clearly labeled **Sandbox Mode** device-lock confirmation.
- **Off-App Expense Logging**: Open any pocket to manually record cash or outside-app payments.
- **Spending Insights & Reports**: Weekly, Monthly, and 3-Month analytics, most-spent pocket tracking, time-of-day & vulnerable spending window detection, and month-end / 3-month report previews with simplified SVG charts and tips.

## Quick Start

```bash
npm --prefix server install
npm --prefix client install
npm run build
npm test
npm start
```

Open `http://localhost:4000` in your browser.
