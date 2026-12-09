import { useState } from 'react';
import { ModalDialog } from './ModalDialog';
import { MaterialIcon } from './MaterialIcon';

interface DeviceLockAuthModalProps {
  open: boolean;
  onClose: () => void;
  recipientName: string;
  pocketName: string;
  amountRupees: number;
  onAuthorize: (authMethod: 'webauthn' | 'device_lock_demo') => Promise<void>;
}

export function DeviceLockAuthModal({
  open,
  onClose,
  recipientName,
  pocketName,
  amountRupees,
  onAuthorize,
}: DeviceLockAuthModalProps) {
  const [authorizing, setAuthorizing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supportsWebAuthn =
    typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined';

  const handleConfirm = async (method: 'webauthn' | 'device_lock_demo') => {
    setAuthorizing(true);
    setError(null);
    try {
      await onAuthorize(method);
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
      titleId="device-lock-title"
      title="Authorize Sandbox Payment"
      subtitle={`Paying ₹${amountRupees.toLocaleString('en-IN')} to ${recipientName} from ${pocketName}`}
      variant="sheet"
    >
      <div className="flex flex-col gap-gutter-md">
        <div className="rounded-md bg-dark-surface-container-low border border-dark-outline-variant p-gutter-md flex items-start gap-gutter-sm">
          <MaterialIcon name="shield" className="text-title-md text-dark-primary shrink-0 mt-0.5" />
          <div className="text-body-md text-dark-on-surface-variant">
            <strong className="font-label text-label-md text-dark-primary block">
              Device Lock Simulation (Sandbox Only)
            </strong>
            PocketPay never collects or stores your real UPI PIN or OS password. Confirming records a virtual pocket deduction only — no real money is moved.
          </div>
        </div>

        {error && (
          <p className="text-label-md text-dark-error bg-dark-error-container/40 px-gutter-md py-gutter-sm rounded-sm">
            {error}
          </p>
        )}

        <button
          type="button"
          autoFocus
          disabled={authorizing}
          onClick={() => handleConfirm(supportsWebAuthn ? 'webauthn' : 'device_lock_demo')}
          className="w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg flex items-center justify-center gap-gutter-sm hover:bg-dark-primary-container disabled:opacity-50 transition-colors"
        >
          <MaterialIcon name="fingerprint" className="text-title-md" />
          <span>
            {authorizing ? 'Authorizing…' : 'Unlock & Confirm (Sandbox)'}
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
      </div>
    </ModalDialog>
  );
}
