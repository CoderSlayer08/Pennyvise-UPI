import { useEffect, useState, type FormEvent } from 'react';
import { MaterialIcon } from '../components/MaterialIcon';
import { ModalDialog } from '../components/ModalDialog';
import { getInitials } from '../api/client';
import type { BudgetCycle, UserProfile } from '../types/pocketpay';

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
  onOpenInsightsReports: () => void;
}

export function ProfileScreen({
  user,
  onUpdateProfile,
  onOpenInsightsReports,
}: ProfileScreenProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);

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
              onClick={() => setSecurityModalOpen(true)}
              className="w-full px-gutter-lg py-gutter-md flex items-center justify-between text-left hover:bg-dark-surface-container-low"
            >
              <div>
                <span className="font-body text-body-md text-dark-on-surface block">
                  Device Lock Payment Auth
                </span>
                <span className="font-label text-label-sm text-dark-on-surface-variant">
                  Sandbox mode — zero plaintext UPI PINs stored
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

      {/* Security Info Modal */}
      <ModalDialog
        open={securityModalOpen}
        onClose={() => setSecurityModalOpen(false)}
        titleId="security-info-title"
        title="UPI & Device Security"
        variant="center"
      >
        <p className="font-body text-body-md text-dark-on-surface-variant">
          In accordance with NPCI and financial security standards, PocketPay never asks for, transmits, or stores your real UPI PIN, OTP, or banking password. Sandbox payments use device-lock / WebAuthn confirmation to track your virtual pocket budgets safely.
        </p>
      </ModalDialog>
    </>
  );
}
