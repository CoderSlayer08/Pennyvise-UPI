import { useState, type FormEvent } from 'react';
import { MaterialIcon } from '../components/MaterialIcon';
import { getInitials } from '../api/client';
import type { SessionAccountHint } from '../types/pocketpay';

interface LoginScreenProps {
  accountHint: SessionAccountHint | null;
  onLogin: (input: { identifier?: string; paymentPin?: string }) => Promise<void>;
}

export function LoginScreen({ accountHint, onLogin }: LoginScreenProps) {
  const [identifier, setIdentifier] = useState(accountHint?.upiHandle ?? '');
  const [paymentPin, setPaymentPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requiresPin = Boolean(accountHint?.hasPaymentPin);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (requiresPin && !/^(\d{4}|\d{6})$/.test(paymentPin)) {
      setError('Enter your 4 or 6 digit permanent payment PIN to sign in.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onLogin({
        identifier: identifier.trim() || undefined,
        paymentPin: requiresPin ? paymentPin : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-background text-dark-on-surface flex justify-center">
      <div className="min-h-screen w-full max-w-[390px] bg-gradient-to-br from-dark-surface-container-lowest via-dark-surface to-dark-secondary-container/25 px-page-margin py-gutter-xl flex flex-col justify-between sm:border-x sm:border-dark-outline-variant/60">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-gutter-xs">
            <span className="font-headline text-title-md text-dark-primary">Pennyvise UPI</span>
            <span className="px-1.5 py-0.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-[10px] uppercase tracking-wide">
              Sandbox
            </span>
          </div>
          <span className="px-gutter-sm py-gutter-xs rounded-full bg-dark-surface-container-low border border-dark-outline-variant font-label text-label-sm text-dark-on-surface-variant">
            Signed out
          </span>
        </header>

        <main className="flex flex-col gap-gutter-xl my-auto py-gutter-xl">
          <section className="rounded-xl bg-dark-surface-container-low/80 border border-dark-outline-variant/60 p-gutter-xl flex flex-col items-center text-center gap-gutter-md shadow-lg">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-dark-primary to-dark-secondary text-dark-on-primary flex items-center justify-center font-headline text-headline-md">
              <span>{getInitials(accountHint?.fullName ?? 'Pennyvise User')}</span>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-lg text-dark-on-surface">
                Sign in to Pennyvise UPI
              </h1>
              <p className="font-body text-body-md text-dark-on-surface-variant text-pretty">
                You signed out safely. Your virtual pockets, transaction history, and PIN remain saved.
              </p>
            </div>

            {accountHint && (
              <div className="w-full rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-sm text-left flex items-center justify-between gap-gutter-sm">
                <div className="min-w-0">
                  <span className="font-headline text-title-md text-dark-on-surface block truncate">
                    {accountHint.fullName}
                  </span>
                  <span className="font-mono text-mono-md text-dark-on-surface-variant block truncate">
                    {accountHint.upiHandle}
                  </span>
                </div>
                <MaterialIcon name="verified_user" className="text-dark-primary text-headline-md shrink-0" />
              </div>
            )}

            <form onSubmit={handleSubmit} className="w-full flex flex-col gap-gutter-md text-left pt-gutter-xs">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-dark-on-surface">
                  Phone, Email, or UPI ID
                </span>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={accountHint?.upiHandle ?? 'aarav.sharma@okpennyvise'}
                  className="w-full rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
                />
              </label>

              {requiresPin ? (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-dark-on-surface">
                    Permanent Sandbox Payment PIN (4 or 6 digits)
                  </span>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    value={paymentPin}
                    onChange={(e) => setPaymentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••"
                    className="w-full text-center tracking-[0.5em] rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-md font-mono text-headline-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
                  />
                </label>
              ) : (
                <p className="rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-label-md text-dark-on-surface-variant">
                  No permanent Sandbox PIN set yet — tap Sign In to continue. You can configure a PIN in Profile.
                </p>
              )}

              {error && <p className="font-label text-label-md text-dark-error text-center">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg hover:bg-dark-primary-container transition-colors disabled:opacity-60 flex items-center justify-center gap-gutter-sm"
              >
                <MaterialIcon name="login" className="text-title-md" />
                <span>{submitting ? 'Signing in…' : 'Sign In to Pennyvise UPI'}</span>
              </button>
            </form>
          </section>
        </main>

        <footer className="text-center font-body text-label-sm text-dark-on-surface-variant">
          Sandbox Mode · Never enter a real bank or NPCI UPI PIN
        </footer>
      </div>
    </div>
  );
}
