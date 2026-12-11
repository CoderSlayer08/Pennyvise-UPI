import { useEffect, useState, type FormEvent } from 'react';
import { ModalDialog } from './ModalDialog';
import { MaterialIcon } from './MaterialIcon';

interface DeviceLockAuthModalProps {
  open: boolean;
  onClose: () => void;
  recipientName: string;
  pocketName: string;
  amountRupees: number;
  hasPaymentPin: boolean;
  onSetupPin: (newPin: string) => Promise<void>;
  onAuthorize: (paymentPin: string) => Promise<void>;
}

export function DeviceLockAuthModal({
  open,
  onClose,
  recipientName,
  pocketName,
  amountRupees,
  hasPaymentPin,
  onSetupPin,
  onAuthorize,
}: DeviceLockAuthModalProps) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [authorizing, setAuthorizing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPin('');
    setConfirmPin('');
    setError(null);
  }, [open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = pin.trim();
    if (!/^(\d{4}|\d{6})$/.test(cleaned)) {
      setError('Enter a 4- or 6-digit Pennyvise UPI Sandbox PIN.');
      return;
    }

    setAuthorizing(true);
    setError(null);
    try {
      if (!hasPaymentPin) {
        if (cleaned !== confirmPin.trim()) {
          setError('PINs do not match.');
          setAuthorizing(false);
          return;
        }
        await onSetupPin(cleaned);
      }
      await onAuthorize(cleaned);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authorization failed');
    } finally {
      setAuthorizing(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="payment-pin-auth-title"
      title={hasPaymentPin ? 'Enter Payment PIN' : 'Set Permanent Payment PIN'}
      subtitle={`Paying ₹${amountRupees.toLocaleString('en-IN')} to ${recipientName} from ${pocketName}`}
      variant="sheet"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        <div className="rounded-md bg-dark-surface-container-low border border-dark-outline-variant p-gutter-md flex items-start gap-gutter-sm">
          <MaterialIcon name="lock" className="text-title-md text-dark-primary shrink-0 mt-0.5" />
          <div className="text-body-md text-dark-on-surface-variant">
            <strong className="font-label text-label-md text-dark-primary block">
              Pennyvise UPI Sandbox App PIN
            </strong>
            {hasPaymentPin
              ? 'Enter your permanent Sandbox App PIN (hashed on your device before sending; never your real bank UPI PIN).'
              : 'Create a permanent 4- or 6-digit Sandbox App PIN for Pennyvise UPI (hashed on your device; do not use your real bank UPI PIN).'}
          </div>
        </div>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-dark-on-surface">
            {hasPaymentPin ? '4 or 6-digit Payment PIN' : 'Create 4 or 6-digit Payment PIN'}
          </span>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••"
            className="w-full text-center tracking-[0.5em] rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-md font-mono text-headline-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
          />
        </label>

        {!hasPaymentPin && (
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">Confirm Payment PIN</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••"
              className="w-full text-center tracking-[0.5em] rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-md font-mono text-headline-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
            />
          </label>
        )}

        {error && (
          <p className="text-label-md text-dark-error bg-dark-error-container/40 px-gutter-md py-gutter-sm rounded-sm">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={authorizing}
          className="w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg flex items-center justify-center gap-gutter-sm hover:bg-dark-primary-container disabled:opacity-50 transition-colors"
        >
          <MaterialIcon name="verified_user" className="text-title-md" />
          <span>
            {authorizing
              ? 'Verifying…'
              : hasPaymentPin
              ? 'Confirm Payment'
              : 'Set Permanent PIN & Pay'}
          </span>
        </button>

        <button
          type="button"
          disabled={authorizing}
          onClick={onClose}
          className="w-full py-gutter-sm rounded-full border border-dark-outline-variant text-dark-on-surface-variant font-label text-label-md hover:bg-dark-surface-container"
        >
          Cancel
        </button>
      </form>
    </ModalDialog>
  );
}
