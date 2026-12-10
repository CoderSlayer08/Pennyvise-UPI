import { useState } from 'react';
import { MaterialIcon } from '../components/MaterialIcon';
import { AddExpenseSheet } from '../components/AddExpenseSheet';
import { CreatePocketModal } from '../components/CreatePocketModal';
import { formatInrFromPaise } from '../api/client';
import type { BudgetCycle, MerchantCategory, Pocket, Transaction } from '../types/pennyvise';

interface PocketDetailScreenProps {
  pocket: Pocket;
  transactions: Transaction[];
  onBack: () => void;
  onLogExternalExpense: (
    pocketId: string,
    input: {
      recipientName: string;
      amountRupees: number;
      merchantCategory: MerchantCategory;
      note?: string;
    }
  ) => Promise<void>;
  onUpdatePocket: (
    pocketId: string,
    patch: {
      name: string;
      icon: string;
      color: string;
      cycleType: BudgetCycle;
      budgetLimitRupees: number;
    }
  ) => Promise<void>;
  onDeletePocket: (pocketId: string) => Promise<void>;
}

function formatRelativeDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0 && d.getDate() === now.getDate()) {
    return `Today · ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
  }
  if (diffDays <= 1) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function PocketDetailScreen({
  pocket,
  transactions,
  onBack,
  onLogExternalExpense,
  onUpdatePocket,
  onDeletePocket,
}: PocketDetailScreenProps) {
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);

  return (
    <div className="min-h-screen bg-dark-background text-dark-on-surface flex justify-center">
      <div className="min-h-screen w-full max-w-[390px] bg-gradient-to-br from-dark-surface-container-lowest via-dark-surface to-dark-secondary-container/25 flex flex-col justify-between pb-gutter-xl sm:border-x sm:border-dark-outline-variant/60">
        {/* Contextual Header */}
        <header className="px-page-margin pt-gutter-lg pb-gutter-md flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Wallet"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-dark-surface-container-lowest text-dark-on-surface border border-dark-outline-variant hover:bg-dark-surface-container"
          >
            <MaterialIcon name="arrow_back" className="text-title-md" />
          </button>

          <h1 className="font-headline text-title-md text-dark-on-surface">{pocket.name} Pocket</h1>

          <button
            type="button"
            onClick={() => setEditModalOpen(true)}
            aria-label="Update or delete pocket"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-dark-surface-container-lowest text-dark-on-surface border border-dark-outline-variant hover:bg-dark-surface-container"
          >
            <MaterialIcon name="edit" className="text-title-md" />
          </button>
        </header>

        {/* Main Content (Matches pocket_detail.html) */}
        <main className="px-page-margin flex-1 flex flex-col gap-gutter-xl">
          {/* Pocket Balance Card styled with customizable pocket color */}
          <section
            style={{ backgroundColor: pocket.color, color: '#1D1B18' }}
            className="rounded-lg p-gutter-xl flex flex-col gap-gutter-sm shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md uppercase tracking-wide opacity-80">
                REMAINING {pocket.cycleType.toUpperCase()} BUDGET
              </span>
              <MaterialIcon name={pocket.icon} className="text-headline-md opacity-85" />
            </div>
            <p className="font-headline text-display-lg-mobile tabular-nums">
              {formatInrFromPaise(pocket.remaining)}
            </p>
            <p className="font-body text-body-md tabular-nums opacity-85">
              {formatInrFromPaise(pocket.spent)} spent of {formatInrFromPaise(pocket.budgetLimit)}{' '}
              {pocket.cycleType} limit ({pocket.cycleLabel})
            </p>
            {pocket.isOverBudget && (
              <div className="mt-1 px-gutter-md py-gutter-xs rounded-full bg-dark-error-container text-dark-on-error-container font-label text-label-md inline-flex items-center gap-1 self-start">
                <MaterialIcon name="warning" className="text-label-lg" />
                <span>Over budget by {formatInrFromPaise(Math.abs(pocket.remaining))}</span>
              </div>
            )}
          </section>

          {/* Expense List inside Pocket */}
          <section className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-dark-on-surface">Pocket expenses</h2>
              <span className="font-label text-label-md text-dark-on-surface-variant">
                Includes off-app logs
              </span>
            </div>

            {transactions.length === 0 ? (
              <div className="rounded-md bg-dark-surface-container-low/80 border border-dark-outline-variant/60 p-gutter-lg text-center text-body-md text-dark-on-surface-variant">
                No expenses recorded in {pocket.name} for this period yet.
              </div>
            ) : (
              <ul className="w-full divide-y divide-dark-outline-variant/60 rounded-md bg-dark-surface-container-low/80 border border-dark-outline-variant/60">
                {transactions.map((tx) => (
                  <li
                    key={tx.id}
                    className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-headline text-title-md text-dark-on-surface truncate">
                        {tx.recipient_name}
                      </span>
                      <span className="font-body text-body-md text-dark-on-surface-variant truncate">
                        {tx.source === 'external'
                          ? `Added manually · ${formatRelativeDate(tx.spent_at)}`
                          : `UPI (Sandbox) · ${tx.note ? `${tx.note} · ` : ''}${formatRelativeDate(
                              tx.spent_at
                            )}`}
                      </span>
                    </div>
                    <span className="font-headline text-title-md text-dark-on-surface tabular-nums shrink-0">
                      -{formatInrFromPaise(tx.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* + Add Expense Button */}
          <section className="flex justify-end">
            <button
              type="button"
              onClick={() => setAddSheetOpen(true)}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg shadow-sm hover:bg-dark-primary-container transition-colors"
            >
              <MaterialIcon name="add" className="text-title-md" />
              <span>Add Off-App Expense</span>
            </button>
          </section>
        </main>

        <AddExpenseSheet
          open={addSheetOpen}
          onClose={() => setAddSheetOpen(false)}
          pocketName={pocket.name}
          onSubmit={(input) => onLogExternalExpense(pocket.id, input)}
        />

        <CreatePocketModal
          open={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          editingPocket={pocket}
          onSubmit={(input) => onUpdatePocket(pocket.id, input)}
          onDelete={() => onDeletePocket(pocket.id)}
        />
      </div>
    </div>
  );
}
