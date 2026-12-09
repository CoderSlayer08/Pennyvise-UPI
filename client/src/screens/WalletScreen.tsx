import { MaterialIcon } from '../components/MaterialIcon';
import { formatInrFromPaise } from '../api/client';
import type { Pocket } from '../types/pocketpay';

interface WalletScreenProps {
  pockets: Pocket[];
  combinedPocketBalance: number;
  totalAllocatedLimit: number;
  onOpenPocket: (pocketId: string) => void;
  onOpenCreatePocket: () => void;
}

export function WalletScreen({
  pockets,
  combinedPocketBalance,
  totalAllocatedLimit,
  onOpenPocket,
  onOpenCreatePocket,
}: WalletScreenProps) {
  return (
    <>
      {/* Wallet Title & Summary (Matches wallet.html) */}
      <section className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg text-dark-on-surface">Wallet</h1>
        <p className="font-body text-body-md text-dark-on-surface-variant text-pretty">
          Segregated pockets for dividing your weekly or monthly budget. Tap a pocket to log off-app cash expenses.
        </p>
      </section>

      {/* Segregated Pockets Grid */}
      <section aria-label="Budget pockets" className="grid grid-cols-2 gap-gutter-md items-stretch">
        {pockets.map((pocket) => (
          <button
            key={pocket.id}
            type="button"
            onClick={() => onOpenPocket(pocket.id)}
            style={{ borderTopColor: pocket.color, borderTopWidth: '3px' }}
            className="h-full rounded-md bg-dark-surface-container-lowest p-gutter-lg border border-dark-outline-variant flex flex-col justify-between gap-gutter-md text-left transition-colors duration-state-change ease-state-change hover:bg-dark-surface-container-low"
          >
            <div className="flex items-center justify-between gap-gutter-xs w-full">
              <span
                className="w-9 h-9 rounded-DEFAULT flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: `${pocket.color}24`,
                  color: pocket.color,
                }}
              >
                <MaterialIcon name={pocket.icon} className="text-title-md" />
              </span>
              <span
                className="font-label text-label-md tabular-nums"
                style={{ color: pocket.isOverBudget ? '#FFB4AB' : pocket.color }}
              >
                {pocket.isOverBudget ? 'Over limit' : `${pocket.percentLeft}% left`}
              </span>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-1">
                <h2 className="font-headline text-title-md text-dark-on-surface truncate">
                  {pocket.name}
                </h2>
                <span className="font-label text-[10px] uppercase text-dark-on-surface-variant">
                  {pocket.cycleType === 'weekly' ? 'Wk' : 'Mo'}
                </span>
              </div>
              <p
                className="font-headline text-headline-md tabular-nums"
                style={{ color: pocket.isOverBudget ? '#FFB4AB' : pocket.color }}
              >
                {formatInrFromPaise(pocket.remaining)}
              </p>
              <p className="font-body text-label-md text-dark-on-surface-variant tabular-nums">
                of {formatInrFromPaise(pocket.budgetLimit)}
              </p>
            </div>
          </button>
        ))}

        {/* Total Allocated Summary Card */}
        <div className="h-full rounded-md bg-dark-surface-container-low p-gutter-lg border border-dark-outline-variant flex flex-col justify-between gap-gutter-md">
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-DEFAULT bg-dark-surface-container-highest text-dark-on-surface flex items-center justify-center">
              <MaterialIcon name="savings" className="text-title-md" />
            </span>
            <span className="font-label text-label-md text-dark-on-surface-variant">
              {pockets.length} pocket{pockets.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-title-md text-dark-on-surface">Allocated</h2>
            <p className="font-headline text-headline-md text-dark-on-surface tabular-nums">
              {formatInrFromPaise(combinedPocketBalance)}
            </p>
            <p className="font-body text-label-md text-dark-on-surface-variant tabular-nums">
              of {formatInrFromPaise(totalAllocatedLimit)}
            </p>
          </div>
        </div>
      </section>

      {/* + Create Pocket Action Row */}
      <section className="flex justify-end pt-gutter-sm">
        <button
          type="button"
          onClick={onOpenCreatePocket}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg shadow-sm transition-colors duration-state-change ease-state-change hover:bg-dark-primary-container"
        >
          <MaterialIcon name="add" className="text-title-md" />
          <span>Create Pocket</span>
        </button>
      </section>
    </>
  );
}
