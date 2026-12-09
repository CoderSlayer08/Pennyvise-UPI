import { useEffect, useState, type FormEvent } from 'react';
import { ModalDialog } from './ModalDialog';
import { MaterialIcon } from './MaterialIcon';
import type { BudgetCycle, Pocket } from '../types/pocketpay';

export const POCKET_COLOR_PRESETS = [
  { label: 'Warm Gold', hex: '#F2CA50' },
  { label: 'Sandstone', hex: '#DAC58D' },
  { label: 'Sky Blue', hex: '#BFCDFF' },
  { label: 'Emerald', hex: '#2E8471' },
  { label: 'Coral', hex: '#FF8A65' },
  { label: 'Lavender', hex: '#CE93D8' },
  { label: 'Teal', hex: '#4DD0E1' },
  { label: 'Lime', hex: '#AED581' },
];

export const POCKET_ICON_PRESETS = [
  { id: 'restaurant', label: 'Food' },
  { id: 'home', label: 'Rent' },
  { id: 'celebration', label: 'Going Out' },
  { id: 'receipt_long', label: 'Bills' },
  { id: 'shopping_bag', label: 'Shopping' },
  { id: 'directions_bus', label: 'Travel' },
  { id: 'savings', label: 'Savings' },
  { id: 'school', label: 'Study' },
];

interface CreatePocketModalProps {
  open: boolean;
  onClose: () => void;
  editingPocket?: Pocket | null;
  defaultCycle?: BudgetCycle;
  onSubmit: (input: {
    name: string;
    icon: string;
    color: string;
    cycleType: BudgetCycle;
    budgetLimitRupees: number;
  }) => Promise<void>;
  onDelete?: () => Promise<void>;
}

export function CreatePocketModal({
  open,
  onClose,
  editingPocket,
  defaultCycle = 'monthly',
  onSubmit,
  onDelete,
}: CreatePocketModalProps) {
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('3000');
  const [cycleType, setCycleType] = useState<BudgetCycle>(defaultCycle);
  const [color, setColor] = useState('#F2CA50');
  const [icon, setIcon] = useState('receipt_long');
  const [submitting, setSubmitting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingPocket) {
      setName(editingPocket.name);
      setBudget(String(Math.round(editingPocket.budgetLimit / 100)));
      setCycleType(editingPocket.cycleType);
      setColor(editingPocket.color);
      setIcon(editingPocket.icon);
    } else {
      setName('');
      setBudget('3000');
      setCycleType(defaultCycle);
      setColor('#F2CA50');
      setIcon('receipt_long');
    }
    setConfirmingDelete(false);
    setDeleting(false);
    setError(null);
  }, [open, editingPocket, defaultCycle]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericBudget = Number(budget);
    if (!name.trim()) {
      setError('Enter a pocket name.');
      return;
    }
    if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
      setError('Enter a valid budget greater than ₹0.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        icon,
        color,
        cycleType,
        budgetLimitRupees: numericBudget,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save pocket');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="create-pocket-title"
      title={editingPocket ? `Edit ${editingPocket.name}` : 'Create Pocket'}
      subtitle="Virtual budget cap — funds stay in your main wallet"
      variant="sheet"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-dark-on-surface">Pocket name</span>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Bills, Groceries"
            className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
          />
        </label>

        <div className="grid grid-cols-2 gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">Budget cycle</span>
            <select
              value={cycleType}
              onChange={(e) => setCycleType(e.target.value as BudgetCycle)}
              className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
            >
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">
              {cycleType === 'weekly' ? 'Weekly' : 'Monthly'} limit (₹)
            </span>
            <input
              type="number"
              min="1"
              step="1"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="3000"
              className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-headline text-title-md text-dark-on-surface tabular-nums focus:border-dark-primary focus:outline-none"
            />
          </label>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-dark-on-surface">Pocket color</span>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            {POCKET_COLOR_PRESETS.map((swatch) => {
              const selected = color.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  title={swatch.label}
                  aria-label={`Select color ${swatch.label}`}
                  onClick={() => setColor(swatch.hex)}
                  style={{ backgroundColor: swatch.hex }}
                  className={`w-8 h-8 rounded-full transition-transform ${
                    selected
                      ? 'ring-2 ring-dark-on-surface ring-offset-2 ring-offset-dark-surface-container-lowest scale-110'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                />
              );
            })}
            <label
              className="inline-flex items-center gap-1 px-gutter-sm py-1 rounded-full bg-dark-surface-container-low border border-dark-outline-variant cursor-pointer font-label text-label-sm text-dark-on-surface-variant"
              title="Custom hex color"
            >
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
              />
              <span>Custom</span>
            </label>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-dark-on-surface">Icon</span>
          <div className="grid grid-cols-4 gap-gutter-sm">
            {POCKET_ICON_PRESETS.map((item) => {
              const active = icon === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIcon(item.id)}
                  className={`flex flex-col items-center gap-1 py-gutter-sm rounded-DEFAULT border text-label-sm transition-colors ${
                    active
                      ? 'bg-dark-secondary-container border-dark-primary text-dark-on-secondary-container'
                      : 'bg-dark-surface-container-low border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
                  }`}
                >
                  <MaterialIcon name={item.id} className="text-title-md" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p className="text-label-md text-dark-error bg-dark-error-container/40 px-gutter-md py-gutter-sm rounded-sm">
            {error}
          </p>
        )}

        {editingPocket && onDelete ? (
          <div className="flex flex-col gap-gutter-sm">
            <div className="grid grid-cols-2 gap-gutter-sm">
              <button
                type="submit"
                disabled={submitting || deleting}
                className="w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg hover:bg-dark-primary-container disabled:opacity-50 transition-colors"
              >
                {submitting ? 'Saving…' : 'Update Pocket'}
              </button>

              {!confirmingDelete ? (
                <button
                  type="button"
                  disabled={submitting || deleting}
                  onClick={() => setConfirmingDelete(true)}
                  className="w-full py-gutter-md rounded-full bg-dark-error-container/45 border border-dark-error/50 text-dark-error font-label text-label-lg hover:bg-dark-error-container/70 disabled:opacity-50 transition-colors"
                >
                  Delete Pocket
                </button>
              ) : (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    setError(null);
                    try {
                      await onDelete();
                      onClose();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Unable to delete pocket');
                      setDeleting(false);
                    }
                  }}
                  className="w-full py-gutter-md rounded-full bg-dark-error text-dark-on-error font-label text-label-lg hover:brightness-110 disabled:opacity-50 transition"
                >
                  {deleting ? 'Deleting…' : 'Confirm Delete'}
                </button>
              )}
            </div>
            {confirmingDelete && (
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmingDelete(false)}
                className="text-center font-label text-label-sm text-dark-on-surface-variant hover:text-dark-on-surface"
              >
                Cancel delete
              </button>
            )}
          </div>
        ) : (
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg hover:bg-dark-primary-container disabled:opacity-50 transition-colors"
          >
            {submitting ? 'Saving…' : 'Save Pocket'}
          </button>
        )}
      </form>
    </ModalDialog>
  );
}
