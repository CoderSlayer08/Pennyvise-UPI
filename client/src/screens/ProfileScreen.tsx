import { useEffect, useState, type FormEvent } from 'react';
import { MaterialIcon } from '../components/MaterialIcon';
import { ModalDialog } from '../components/ModalDialog';
import { getInitials } from '../api/client';
import type { BudgetCycle, UserProfile } from '../types/pennyvise';

interface ProfileScreenProps {
  user: UserProfile;
  onUpdateProfile: (
    patch: Partial<{
      fullName: string;
      phoneNumber: string;
      email: string;
      upiHandle: string;
      defaultCycle: BudgetCycle;
      budgetAlertsEnabled: boolean;
      emailReportsEnabled: boolean;
    }>
  ) => Promise<void>;
  onSavePaymentPin: (input: { currentPin?: string; newPin: string }) => Promise<void>;
  onOpenInsightsReports: () => void;
  onLogout: () => Promise<void>;
}

export function ProfileScreen({
  user,
  onUpdateProfile,
  onSavePaymentPin,
  onOpenInsightsReports,
  onLogout,
}: ProfileScreenProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccess, setPinSuccess] = useState<string | null>(null);

  const [fullName, setFullName] = useState(user.fullName);
  const [phoneNumber, setPhoneNumber] = useState(user.phoneNumber);
  const [email, setEmail] = useState(user.email);
  const [upiHandle, setUpiHandle] = useState(user.upiHandle);
  const [defaultCycle, setDefaultCycle] = useState<BudgetCycle>(user.defaultCycle);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user.fullName);
    setPhoneNumber(user.phoneNumber);
    setEmail(user.email);
    setUpiHandle(user.upiHandle);
    setDefaultCycle(user.defaultCycle);
  }, [user]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phoneNumber.trim() || !email.includes('@')) {
      setError('Enter valid name, phone number, and email.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onUpdateProfile({
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        email: email.trim(),
        upiHandle: upiHandle.trim(),
        defaultCycle,
      });
      setEditOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {/* User Identity Card (Matches profile.html) */}
      <section className="rounded-lg bg-dark-surface-container-lowest p-gutter-xl border border-dark-outline-variant flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-lg min-w-0">
          <div className="w-14 h-14 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center font-headline text-headline-md shrink-0">
            <span>{getInitials(user.fullName)}</span>
          </div>
          <div className="flex flex-col gap-gutter-xs min-w-0">
            <h1 className="font-headline text-headline-md text-dark-on-surface truncate">
              {user.fullName}
            </h1>
            <p className="font-mono text-mono-md text-dark-on-surface-variant truncate">
              {user.upiHandle}
            </p>
            <p className="font-body text-label-md text-dark-primary tabular-nums">{user.phoneNumber}</p>
            <p className="font-body text-label-sm text-dark-on-surface-variant truncate">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setEditOpen(true)}
          aria-label="Edit profile information"
          className="p-gutter-sm rounded-full bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface hover:border-dark-primary transition-colors shrink-0"
        >
          <MaterialIcon name="edit" className="text-title-md" />
        </button>
      </section>

      {/* Linked Bank Account */}
      <section className="flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-title-md text-dark-on-surface">Bank account</h2>
        <ul className="w-full divide-y divide-dark-outline-variant rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant">
          <li className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <MaterialIcon name="account_balance" className="text-dark-primary text-headline-md" />
              <div className="flex flex-col">
                <span className="font-headline text-title-md text-dark-on-surface">{user.bankLabel}</span>
                <span className="font-body text-label-md text-dark-on-surface-variant">
                  Primary UPI Account (Sandbox)
                </span>
              </div>
            </div>
            <span className="px-gutter-sm py-gutter-xs rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-md">
              Active
            </span>
          </li>
        </ul>
      </section>

      {/* Security & Preferences */}
      <section className="flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-title-md text-dark-on-surface">Security &amp; Preferences</h2>
        <ul className="divide-y divide-dark-outline-variant rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant">
          <li>
            <button
              type="button"
              onClick={() => {
                setCurrentPin('');
                setNewPin('');
                setConfirmNewPin('');
                setPinError(null);
                setPinSuccess(null);
                setPinModalOpen(true);
              }}
              className="w-full px-gutter-lg py-gutter-md flex items-center justify-between text-left hover:bg-dark-surface-container-low"
            >
              <div>
                <span className="font-body text-body-md text-dark-on-surface block">
                  Permanent Payment PIN
                </span>
                <span className="font-label text-label-sm text-dark-on-surface-variant">
                  {user.hasPaymentPin
                    ? 'Active (4/6-digit hashed Sandbox PIN) — tap to change'
                    : 'Not set yet — tap to set your permanent PIN'}
                </span>
              </div>
              <MaterialIcon name="chevron_right" className="text-dark-on-surface-variant text-title-md" />
            </button>
          </li>

          <li className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
            <div>
              <span className="font-body text-body-md text-dark-on-surface block">
                Pocket Budget Alerts
              </span>
              <span className="font-label text-label-sm text-dark-on-surface-variant">
                Warn before spending past a pocket limit
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={user.budgetAlertsEnabled}
              aria-label="Toggle pocket budget alerts"
              onClick={() => onUpdateProfile({ budgetAlertsEnabled: !user.budgetAlertsEnabled })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                user.budgetAlertsEnabled ? 'bg-dark-primary' : 'bg-dark-surface-container-highest'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-dark-surface transition-transform ${
                  user.budgetAlertsEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </li>

          <li className="px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
            <div>
              <span className="font-body text-body-md text-dark-on-surface block">
                Monthly &amp; 3-Month Email Reports
              </span>
              <span className="font-label text-label-sm text-dark-on-surface-variant">
                Send charts &amp; tips to {user.email}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={user.emailReportsEnabled}
              aria-label="Toggle monthly and 3-month email reports"
              onClick={() => onUpdateProfile({ emailReportsEnabled: !user.emailReportsEnabled })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                user.emailReportsEnabled ? 'bg-dark-primary' : 'bg-dark-surface-container-highest'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-dark-surface transition-transform ${
                  user.emailReportsEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </li>

          <li>
            <button
              type="button"
              onClick={onOpenInsightsReports}
              className="w-full px-gutter-lg py-gutter-md flex items-center justify-between text-left hover:bg-dark-surface-container-low"
            >
              <span className="font-body text-body-md text-dark-primary">
                Preview Monthly / 3-Month Report
              </span>
              <MaterialIcon name="chevron_right" className="text-dark-primary text-title-md" />
            </button>
          </li>
        </ul>
      </section>

      {/* Account Session / Logout */}
      <section className="flex flex-col gap-gutter-sm">
        <button
          type="button"
          onClick={() => {
            setLogoutError(null);
            setLogoutConfirmOpen(true);
          }}
          className="w-full rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between text-left hover:border-dark-error/70 hover:bg-dark-error-container/20 transition-colors"
        >
          <div className="flex items-center gap-gutter-md">
            <MaterialIcon name="logout" className="text-dark-error text-title-md" />
            <div>
              <span className="font-headline text-title-md text-dark-error block">Log Out</span>
              <span className="font-label text-label-sm text-dark-on-surface-variant">
                Sign out of your Pennyvise UPI session
              </span>
            </div>
          </div>
          <MaterialIcon name="chevron_right" className="text-dark-on-surface-variant text-title-md" />
        </button>
      </section>

      {/* Edit Profile Modal */}
      <ModalDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        titleId="edit-profile-title"
        title="Edit Profile"
        subtitle="Update your basic contact details and budget cycle"
        variant="sheet"
      >
        <form onSubmit={handleSaveProfile} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">Full name</span>
            <input
              type="text"
              autoFocus
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">Phone number</span>
            <input
              type="tel"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">UPI Handle</span>
            <input
              type="text"
              value={upiHandle}
              onChange={(e) => setUpiHandle(e.target.value)}
              className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md text-dark-on-surface"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">Default budget cycle</span>
            <select
              value={defaultCycle}
              onChange={(e) => setDefaultCycle(e.target.value as BudgetCycle)}
              className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-body text-body-md text-dark-on-surface"
            >
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
          {error && <p className="text-label-md text-dark-error">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg"
          >
            {saving ? 'Saving…' : 'Save Profile'}
          </button>
        </form>
      </ModalDialog>

      {/* Permanent Payment PIN Modal */}
      <ModalDialog
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        titleId="permanent-pin-title"
        title={user.hasPaymentPin ? 'Change Permanent Payment PIN' : 'Set Permanent Payment PIN'}
        subtitle="Pennyvise UPI Sandbox App PIN (hashed in your browser before sending; never use your real bank UPI PIN)"
        variant="sheet"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (user.hasPaymentPin && !/^(\d{4}|\d{6})$/.test(currentPin)) {
              setPinError('Enter your current 4- or 6-digit PIN.');
              return;
            }
            if (!/^(\d{4}|\d{6})$/.test(newPin)) {
              setPinError('New PIN must be 4 or 6 digits.');
              return;
            }
            if (newPin !== confirmNewPin) {
              setPinError('New PIN and confirmation do not match.');
              return;
            }
            setPinSaving(true);
            setPinError(null);
            try {
              await onSavePaymentPin({
                currentPin: user.hasPaymentPin ? currentPin : undefined,
                newPin,
              });
              setPinSuccess('Permanent Sandbox Payment PIN saved.');
              setTimeout(() => setPinModalOpen(false), 700);
            } catch (err) {
              setPinError(err instanceof Error ? err.message : 'Unable to save PIN');
            } finally {
              setPinSaving(false);
            }
          }}
          className="flex flex-col gap-gutter-md"
        >
          {user.hasPaymentPin && (
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-dark-on-surface">Current Payment PIN</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
                className="w-full text-center tracking-[0.5em] rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-headline-md text-dark-on-surface"
              />
            </label>
          )}

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">New 4 or 6-digit PIN</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus={!user.hasPaymentPin}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••"
              className="w-full text-center tracking-[0.5em] rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-headline-md text-dark-on-surface"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-dark-on-surface">Confirm New PIN</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmNewPin}
              onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••"
              className="w-full text-center tracking-[0.5em] rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-headline-md text-dark-on-surface"
            />
          </label>

          {pinError && <p className="text-label-md text-dark-error">{pinError}</p>}
          {pinSuccess && <p className="text-label-md text-success">{pinSuccess}</p>}

          <button
            type="submit"
            disabled={pinSaving}
            className="w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg"
          >
            {pinSaving ? 'Saving…' : user.hasPaymentPin ? 'Update Permanent PIN' : 'Set Permanent PIN'}
          </button>
        </form>
      </ModalDialog>

      {/* Logout Confirmation Modal */}
      <ModalDialog
        open={logoutConfirmOpen}
        onClose={() => {
          if (!loggingOut) setLogoutConfirmOpen(false);
        }}
        titleId="logout-confirm-title"
        title="Log out of Pennyvise UPI?"
        subtitle="You will be signed out and returned to the sign-in screen."
        variant="center"
      >
        <div className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-md text-dark-on-surface-variant">
            Your virtual pockets, spending history, and permanent Sandbox PIN will stay saved for when you sign back in.
          </p>
          {logoutError && <p className="text-label-md text-dark-error">{logoutError}</p>}
          <div className="grid grid-cols-2 gap-gutter-sm">
            <button
              type="button"
              disabled={loggingOut}
              onClick={() => setLogoutConfirmOpen(false)}
              className="py-gutter-md rounded-full bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface font-label text-label-lg hover:bg-dark-surface-container"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={loggingOut}
              onClick={async () => {
                setLoggingOut(true);
                setLogoutError(null);
                try {
                  await onLogout();
                  setLogoutConfirmOpen(false);
                } catch (err) {
                  setLogoutError(err instanceof Error ? err.message : 'Unable to log out');
                } finally {
                  setLoggingOut(false);
                }
              }}
              className="py-gutter-md rounded-full bg-dark-error-container text-dark-on-error-container font-label text-label-lg hover:brightness-110 disabled:opacity-60"
            >
              {loggingOut ? 'Logging out…' : 'Log Out'}
            </button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
