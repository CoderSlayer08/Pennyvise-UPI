import { useEffect, useState, type FormEvent } from 'react';
import { ModalDialog } from './ModalDialog';
import type { MerchantCategory } from '../types/pennyvise';

interface AddExpenseSheetProps {
  open: boolean;
  onClose: () => void;
  pocketName: string;
  onSubmit: (input: {
    recipientName: string;
    amountRupees: number;
    merchantCategory: MerchantCategory;
    note?: string;
  }) => Promise<void>;
}

export function AddExpenseSheet({ open, onClose, pocketName, onSubmit }: AddExpenseSheetProps) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<MerchantCategory>('other');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setAmount('');
    setCategory('other');
    setNote('');
    setError(null);
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!title.trim()) {
      setError('Enter what you spent on.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter an amount greater than ₹0.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        recipientName: title.trim(),
        amountRupees: numericAmount,
        merchantCategory: category,
        note: note.trim() || 'Added manually',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log expense');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="add-expense-title"
      title="Add Off-App Expense"
      subtitle={`Update ${pocketName} for cash or outside-app payments`}
      variant="sheet"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-dark-on-surface">What did you spend on?</span>
          <input
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Street fruit juice (cash)"
            className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
          />
        </label>

        <div className="grid grid-cols-2 gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">Amount (₹)</span>
            <input
              type="number"
              min="1"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="80"
              className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-headline text-title-md text-dark-on-surface tabular-nums focus:border-dark-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">Spend type</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MerchantCategory)}
              className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
            >
              <option value="food">Food & Dining</option>
              <option value="online_shopping">Online Shopping</option>
              <option value="bills">Bills & Utilities</option>
              <option value="rent">Rent & Housing</option>
              <option value="travel">Travel & Transit</option>
              <option value="other">Other Cash/Off-App</option>
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-dark-on-surface">Note (optional)</span>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Cash payment outside app"
            className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
          />
        </label>

        {error && (
          <p className="text-label-md text-dark-error bg-dark-error-container/40 px-gutter-md py-gutter-sm rounded-sm">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg hover:bg-dark-primary-container disabled:opacity-50 transition-colors"
        >
          {submitting ? 'Logging…' : 'Log Expense'}
        </button>
      </form>
    </ModalDialog>
  );
}
