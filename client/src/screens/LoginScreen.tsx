import { useMemo, useState, type FormEvent } from 'react';
import { MaterialIcon } from '../components/MaterialIcon';
import { getInitials } from '../api/client';
import type { BudgetCycle, SessionAccountHint } from '../types/pocketpay';

interface LoginScreenProps {
  accountHint: SessionAccountHint | null;
  accounts: SessionAccountHint[];
  onLogin: (input: { userId?: string; identifier?: string; paymentPin?: string }) => Promise<void>;
  onRegister: (input: {
    fullName: string;
    phoneNumber: string;
    email: string;
    upiHandle?: string;
    defaultCycle?: BudgetCycle;
    paymentPin?: string;
  }) => Promise<void>;
}

type AuthMode = 'signin' | 'create';

export function LoginScreen({ accountHint, accounts, onLogin, onRegister }: LoginScreenProps) {
  const [mode, setMode] = useState<AuthMode>('signin');

  // Sign-in state
  const [selectedUserId, setSelectedUserId] = useState<string>(accountHint?.id ?? accounts[0]?.id ?? '');
  const [useAnotherAccount, setUseAnotherAccount] = useState(false);
  const [identifier, setIdentifier] = useState(accountHint?.upiHandle ?? accounts[0]?.upiHandle ?? '');
  const [paymentPin, setPaymentPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create-account state
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [upiHandle, setUpiHandle] = useState('');
  const [defaultCycle, setDefaultCycle] = useState<BudgetCycle>('monthly');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');

  const matchedAccount = useMemo(() => {
    if (!useAnotherAccount && selectedUserId) {
      return accounts.find((a) => a.id === selectedUserId) ?? accountHint;
    }
    const norm = identifier.trim().toLowerCase();
    if (!norm) return null;
    const normPhone = norm.replace(/\s+/g, '');
    return (
      accounts.find(
        (a) =>
          a.email.toLowerCase() === norm ||
          a.upiHandle.toLowerCase() === norm ||
          a.phoneNumber.toLowerCase().replace(/\s+/g, '') === normPhone
      ) ?? null
    );
  }, [accounts, accountHint, identifier, selectedUserId, useAnotherAccount]);

  const showPinInput = useAnotherAccount ? (matchedAccount ? matchedAccount.hasPaymentPin : true) : Boolean(matchedAccount?.hasPaymentPin);
  const pinRequired = Boolean(matchedAccount?.hasPaymentPin);

  const handleSelectSavedAccount = (acct: SessionAccountHint) => {
    setUseAnotherAccount(false);
    setSelectedUserId(acct.id);
    setIdentifier(acct.upiHandle);
    setPaymentPin('');
    setError(null);
  };

  const handleSignInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (useAnotherAccount && !identifier.trim()) {
      setError('Enter a phone number, email, or UPI ID.');
      return;
    }
    if (pinRequired && !/^(\d{4}|\d{6})$/.test(paymentPin)) {
      setError('Enter the 4 or 6 digit permanent payment PIN for this account.');
      return;
    }
    if (!pinRequired && paymentPin && !/^(\d{4}|\d{6})$/.test(paymentPin)) {
      setError('Payment PIN must be 4 or 6 digits.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onLogin({
        userId: !useAnotherAccount && selectedUserId ? selectedUserId : undefined,
        identifier: useAnotherAccount ? identifier.trim() : undefined,
        paymentPin: paymentPin ? paymentPin : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Enter your full name.');
      return;
    }
    if (phoneNumber.trim().length < 6) {
      setError('Enter a valid phone number.');
      return;
    }
    if (!email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (upiHandle.trim() && !upiHandle.includes('@')) {
      setError('UPI ID must contain @ (e.g., priya@okpennyvise), or leave blank to auto-create.');
      return;
    }
    if (newPin) {
      if (!/^(\d{4}|\d{6})$/.test(newPin)) {
        setError('Optional Sandbox PIN must be 4 or 6 digits.');
        return;
      }
      if (newPin !== confirmNewPin) {
        setError('PIN and confirmation do not match.');
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      await onRegister({
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        email: email.trim(),
        upiHandle: upiHandle.trim() || undefined,
        defaultCycle,
        paymentPin: newPin || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-background text-dark-on-surface flex justify-center">
      <div className="min-h-screen w-full max-w-[390px] bg-gradient-to-br from-dark-surface-container-lowest via-dark-surface to-dark-secondary-container/25 px-page-margin py-gutter-xl flex flex-col justify-between gap-gutter-lg sm:border-x sm:border-dark-outline-variant/60">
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

        <main className="flex flex-col gap-gutter-lg my-auto">
          {/* Mode Switcher: Sign In vs Create New Account */}
          <div
            role="tablist"
            aria-label="Account options"
            className="grid grid-cols-2 rounded-full bg-dark-surface-container-lowest border border-dark-outline-variant p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={`py-gutter-sm rounded-full font-label text-label-md transition-colors ${
                mode === 'signin'
                  ? 'bg-dark-primary text-dark-on-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'create'}
              onClick={() => {
                setMode('create');
                setError(null);
              }}
              className={`py-gutter-sm rounded-full font-label text-label-md transition-colors ${
                mode === 'create'
                  ? 'bg-dark-primary text-dark-on-primary'
                  : 'text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              Create Account
            </button>
          </div>

          {mode === 'signin' ? (
            <section className="rounded-xl bg-dark-surface-container-low/80 border border-dark-outline-variant/60 p-gutter-xl flex flex-col gap-gutter-md shadow-lg">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-headline-lg text-dark-on-surface">
                  Sign in to Pennyvise UPI
                </h1>
                <p className="font-body text-body-md text-dark-on-surface-variant text-pretty">
                  Choose a saved account, sign in with another account, or create a new one.
                </p>
              </div>

              {/* Saved Accounts Switcher */}
              {accounts.length > 0 && (
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-dark-on-surface-variant uppercase tracking-wide">
                    Saved accounts ({accounts.length})
                  </span>
                  <div className="flex flex-col gap-gutter-xs max-h-44 overflow-y-auto">
                    {accounts.map((acct) => {
                      const isSelected = !useAnotherAccount && selectedUserId === acct.id;
                      return (
                        <button
                          key={acct.id}
                          type="button"
                          onClick={() => handleSelectSavedAccount(acct)}
                          className={`w-full rounded-md px-gutter-md py-gutter-sm border text-left flex items-center justify-between gap-gutter-sm transition-colors ${
                            isSelected
                              ? 'bg-dark-secondary-container/70 border-dark-primary'
                              : 'bg-dark-surface-container-lowest border-dark-outline-variant hover:bg-dark-surface-container'
                          }`}
                        >
                          <div className="flex items-center gap-gutter-sm min-w-0">
                            <span className="w-9 h-9 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center font-headline text-label-lg shrink-0">
                              {getInitials(acct.fullName)}
                            </span>
                            <div className="min-w-0">
                              <span className="font-headline text-title-md text-dark-on-surface block truncate">
                                {acct.fullName}
                              </span>
                              <span className="font-mono text-label-sm text-dark-on-surface-variant block truncate">
                                {acct.upiHandle}
                              </span>
                            </div>
                          </div>
                          {acct.hasPaymentPin ? (
                            <MaterialIcon name="lock" className="text-dark-primary text-title-md shrink-0" />
                          ) : (
                            <MaterialIcon
                              name={isSelected ? 'check_circle' : 'chevron_right'}
                              filled={isSelected}
                              className="text-dark-primary text-title-md shrink-0"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Switch to manual identifier entry / add another existing account */}
              <div className="flex items-center justify-between gap-gutter-sm pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = !useAnotherAccount;
                    setUseAnotherAccount(next);
                    setError(null);
                    setPaymentPin('');
                    if (next) {
                      setIdentifier('');
                    } else if (matchedAccount) {
                      setIdentifier(matchedAccount.upiHandle);
                    }
                  }}
                  className="inline-flex items-center gap-1 font-label text-label-md text-dark-primary hover:underline"
                >
                  <MaterialIcon name="switch_account" className="text-title-md" />
                  <span>{useAnotherAccount ? 'Use saved account list' : 'Sign in to another account'}</span>
                </button>
              </div>

              <form onSubmit={handleSignInSubmit} className="flex flex-col gap-gutter-md">
                {useAnotherAccount && (
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-dark-on-surface">
                      Phone, Email, or UPI ID
                    </span>
                    <input
                      type="text"
                      autoFocus
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="name@okpennyvise or phone or email"
                      className="w-full rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
                    />
                  </label>
                )}

                {showPinInput ? (
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-dark-on-surface">
                      {pinRequired
                        ? `Permanent Sandbox PIN for ${matchedAccount?.fullName ?? 'account'}`
                        : 'Permanent Sandbox PIN (if set for this account)'}
                    </span>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={paymentPin}
                      onChange={(e) => setPaymentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••"
                      className="w-full text-center tracking-[0.5em] rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-md font-mono text-headline-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
                    />
                  </label>
                ) : (
                  <p className="rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-label-md text-dark-on-surface-variant">
                    No permanent PIN set for {matchedAccount?.fullName ?? 'this account'} — tap Sign In to continue.
                  </p>
                )}

                {error && <p className="font-label text-label-md text-dark-error text-center">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg hover:bg-dark-primary-container transition-colors disabled:opacity-60 flex items-center justify-center gap-gutter-sm"
                >
                  <MaterialIcon name="login" className="text-title-md" />
                  <span>{submitting ? 'Signing in…' : 'Sign In'}</span>
                </button>
              </form>

              <div className="border-t border-dark-outline-variant/60 pt-gutter-md flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-label-md text-dark-on-surface-variant">New to Pennyvise UPI?</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('create');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 font-label text-label-md text-dark-primary hover:underline"
                >
                  <MaterialIcon name="person_add" className="text-title-md" />
                  <span>Create New Account</span>
                </button>
              </div>
            </section>
          ) : (
            <section className="rounded-xl bg-dark-surface-container-low/80 border border-dark-outline-variant/60 p-gutter-xl flex flex-col gap-gutter-md shadow-lg">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-headline-lg text-dark-on-surface">
                  Create New Account
                </h1>
                <p className="font-body text-body-md text-dark-on-surface-variant text-pretty">
                  Add another Pennyvise UPI wallet profile with its own pockets, QR handle, and optional PIN.
                </p>
              </div>

              <form onSubmit={handleCreateSubmit} className="flex flex-col gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-dark-on-surface">Full name</span>
                  <input
                    type="text"
                    autoFocus
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Priya Patel"
                    className="w-full rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-dark-on-surface">Phone number</span>
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+91 98111 22334"
                    className="w-full rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface tabular-nums focus:border-dark-primary focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-dark-on-surface">Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="priya@pennyvise.demo"
                    className="w-full rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-dark-on-surface">UPI ID (optional)</span>
                    <input
                      type="text"
                      value={upiHandle}
                      onChange={(e) => setUpiHandle(e.target.value)}
                      placeholder="auto@okpennyvise"
                      className="w-full rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-label-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-dark-on-surface">Default cycle</span>
                    <select
                      value={defaultCycle}
                      onChange={(e) => setDefaultCycle(e.target.value as BudgetCycle)}
                      className="w-full rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-sm py-gutter-sm font-body text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
                    >
                      <option value="monthly">Monthly</option>
                      <option value="weekly">Weekly</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-on-surface">
                      Sandbox PIN (optional)
                    </span>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="4/6 digits"
                      className="w-full text-center tracking-widest rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-sm py-gutter-sm font-mono text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-on-surface">
                      Confirm PIN
                    </span>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={confirmNewPin}
                      onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••"
                      className="w-full text-center tracking-widest rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-sm py-gutter-sm font-mono text-body-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
                    />
                  </label>
                </div>

                {error && <p className="font-label text-label-md text-dark-error text-center">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-1 w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg hover:bg-dark-primary-container transition-colors disabled:opacity-60 flex items-center justify-center gap-gutter-sm"
                >
                  <MaterialIcon name="person_add" className="text-title-md" />
                  <span>{submitting ? 'Creating account…' : 'Create Account & Sign In'}</span>
                </button>
              </form>
            </section>
          )}
        </main>

        <footer className="text-center font-body text-label-sm text-dark-on-surface-variant">
          Sandbox Mode · Never enter a real bank or NPCI UPI PIN
        </footer>
      </div>
    </div>
  );
}
