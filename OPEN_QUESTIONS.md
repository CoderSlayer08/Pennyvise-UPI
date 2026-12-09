# Open Questions & Ambiguities

Per Phase 2 & Phase 3 rules, ambiguities or missing details from the specification are documented here rather than silently invented. Items marked **BLOCKING** materially affect architecture or implementation and require user confirmation before writing application code.

---

## Blocking Questions (Affect Architecture & Core Implementation)

### OQ-001 [RESOLVED]: UI Reference & Specification Received
- **Resolution**: User supplied `PocketPay — Complete Antigravity UI Reference` containing all 6 HTML screen designs (`Home screen`, `Wallet`, `Pocket detail`, `Payment playground`, `Insights`, `Profile`), design tokens, core product rules, and full specification docs.

### OQ-002 [RESOLVED]: Target Platform & Technology Stack
- **Resolution**: User originally indicated Flutter + Node.js/TypeScript, then supplied the `PocketPay` HTML/Tailwind React UI Reference directing *"Rebuild the UI in the existing React project as responsive, reusable components."* Because Flutter SDK is not installed on this machine and Node.js v24 is available, the implementation uses **React + TypeScript + Vite + Tailwind CSS** (faithful to the 6 reference screens) paired with a **Node.js + TypeScript + Express + SQLite REST API**.

### OQ-003 [RESOLVED]: Payment Execution & "Lock Screen / Device Password" Behavior
- **User Decision**: **Clearly labeled Sandbox/Demo UPI mode** using device-lock / biometric simulation (never collects or stores plaintext UPI PINs or OS passwords, and never claims real-money transfer).

---

## Non-Blocking Clarifications (Conservative Defaults Prepared)

### OQ-004: "Home Page" vs. "Wallet" as First of Four Icons
- **Context**: The spec says: *"After this, users go to the home page. On the home page there are four icons. The first is the wallet... Then there is the payment interface... Besides this there will also be an option to see your... insights. The profile will just show..."*
- **Conservative Interpretation**: A persistent 4-tab bottom navigation (`Wallet/Home`, `Pay`, `Insights`, `Profile`) OR a Home Dashboard containing the FamPay-style hero (`Show Balance`, `Scan QR`, `Your QR`) + quick access / bottom bar to the 4 icons (`Wallet`, `Pay`, `Insights`, `Profile`). Having **Home** include the top FamPay-style actions (`Show Balance`, `Scan QR`, `Your QR`) alongside the 4 icons (`Wallet`, `Pay`, `Insights`, `Profile`) satisfies both descriptions cleanly without extra clutter.

### OQ-005: Overspending / Going Over Pocket Limit
- **Context**: Pockets track weekly/monthly limits, while *"the money isn't actually going into the pocket... the money will be cut from your wallet."*
- **Conservative Interpretation**: If a payment exceeds a pocket's remaining budget, show a clear **over-budget warning** (e.g., "This exceeds your Food pocket limit by ₹X") and allow the user to either switch pockets or proceed if overall wallet balance permits (marking the pocket as over-budget in red to reinforce financial literacy), unless you want hard-blocking per pocket.

### OQ-006: Initial Wallet Balance / Adding Funds
- **Context**: Total balance is described as *"the money you have combined from all the pockets (the total amount of money you have after combining the sum of all the money in the pocket)."*
- **Conservative Interpretation**: Total balance equals the sum of remaining balances across all active pockets, and setting/increasing pocket limits sets the budgeted pool (plus an optional "Reset / Top-up Cycle" action at the start of a week or month).

### OQ-007: Automated Email Delivery in Local Development
- **Context**: *"At the end of the month and at the end of every 3 months, an email will be sent to the user with a very simplified chart and a report..."*
- **Conservative Interpretation**: Implement the scheduled job logic (monthly & quarterly cron/scheduler), HTML email template with an embedded/generated simplified SVG/PNG spending chart and improvement/investment suggestions, SMTP/Resend transport via `.env`, **plus** an in-app **Report Preview / Send Test Email Now** trigger so you can inspect and verify the exact monthly/3-month email reports immediately without waiting 30 or 90 days.
