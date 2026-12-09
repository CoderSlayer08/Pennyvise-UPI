import { useState, type ReactNode } from 'react';
import { MaterialIcon } from './MaterialIcon';
import { ModalDialog } from './ModalDialog';
import { formatInrFromPaise, getInitials } from '../api/client';

export type ActiveRoute = 'home' | 'wallet' | 'pocket-detail' | 'pay' | 'insights' | 'profile';

interface AppShellProps {
  route: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
  userName: string;
  combinedPocketBalance?: number;
  variant?: 'default' | 'wallet';
  onOpenPocketInfo?: () => void;
  onOpenScanner?: () => void;
  children: ReactNode;
}

export function AppShell({
  route,
  onNavigate,
  userName,
  combinedPocketBalance = 0,
  variant = 'default',
  onOpenPocketInfo,
  onOpenScanner,
  children,
}: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const initials = getInitials(userName);

  return (
    <div className="min-h-screen bg-dark-background text-dark-on-surface flex justify-center">
      <div className="min-h-screen w-full max-w-[390px] bg-dark-surface flex flex-col justify-between pb-24 sm:border-x sm:border-dark-outline-variant/60 relative">
        {/* Top App Ribbon */}
        <header className="px-page-margin pt-gutter-lg pb-gutter-md flex items-center justify-between">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-dark-surface-container-lowest text-dark-on-surface border border-dark-outline-variant transition-colors duration-state-change ease-state-change hover:bg-dark-surface-container"
          >
            <MaterialIcon name="menu" className="text-title-md" />
          </button>

          {variant === 'wallet' ? (
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-gutter-md py-gutter-xs rounded-full bg-dark-surface-container-low border border-dark-outline-variant hover:bg-dark-surface-container transition-colors"
              title="Back to Home"
            >
              <span className="font-label text-label-md text-dark-on-surface-variant tabular-nums">
                Wallet: {formatInrFromPaise(combinedPocketBalance)}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="flex items-center gap-gutter-xs rounded-full px-gutter-sm py-gutter-xs hover:bg-dark-surface-container-low transition-colors"
            >
              <span className="font-headline text-title-md text-dark-primary">Pennyvise UPI</span>
              <span className="px-1.5 py-0.5 rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-[10px] uppercase tracking-wide">
                Sandbox
              </span>
            </button>
          )}

          {variant === 'wallet' && onOpenPocketInfo ? (
            <button
              type="button"
              aria-label="Virtual pocket info"
              onClick={onOpenPocketInfo}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-lg hover:brightness-110 transition"
            >
              <MaterialIcon name="info" className="text-title-md" />
            </button>
          ) : (
            <button
              type="button"
              aria-label="Open Profile"
              onClick={() => onNavigate('profile')}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-lg hover:brightness-110 transition"
            >
              <span>{initials}</span>
            </button>
          )}
        </header>

        {/* Main Screen Content */}
        <main className="px-page-margin flex-1 flex flex-col gap-gutter-xl">{children}</main>

        {/* Bottom Navigation Bar (Matches supplied reference shell) */}
        <nav
          aria-label="Primary navigation"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] bg-dark-surface-container-lowest border-t border-dark-outline-variant px-gutter-lg py-gutter-sm flex items-center justify-between z-30"
        >
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            aria-current={route === 'wallet' || route === 'pocket-detail' ? 'page' : undefined}
            className={`flex flex-col items-center gap-gutter-xs px-gutter-sm py-gutter-xs transition-colors duration-state-change ${
              route === 'wallet' || route === 'pocket-detail'
                ? 'text-dark-primary'
                : 'text-dark-on-surface-variant hover:text-dark-primary'
            }`}
          >
            <MaterialIcon
              name="account_balance_wallet"
              filled={route === 'wallet' || route === 'pocket-detail'}
              className="text-headline-md"
            />
            <span className="font-label text-label-md">Wallet</span>
          </button>

          <button
            type="button"
            onClick={() => (onOpenScanner ? onOpenScanner() : onNavigate('pay'))}
            aria-label="Scan and Pay"
            className="-mt-8 w-14 h-14 rounded-full bg-dark-primary text-dark-on-primary flex items-center justify-center shadow-lg border-4 border-dark-surface transition-transform duration-state-change ease-state-change active:scale-95 hover:bg-dark-primary-container"
          >
            <MaterialIcon name="qr_code_scanner" className="text-headline-lg" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('insights')}
            aria-current={route === 'insights' ? 'page' : undefined}
            className={`flex flex-col items-center gap-gutter-xs px-gutter-sm py-gutter-xs transition-colors duration-state-change ${
              route === 'insights'
                ? 'text-dark-primary'
                : 'text-dark-on-surface-variant hover:text-dark-primary'
            }`}
          >
            <MaterialIcon
              name="bar_chart"
              filled={route === 'insights'}
              className="text-headline-md"
            />
            <span className="font-label text-label-md">Insights</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            aria-current={route === 'profile' ? 'page' : undefined}
            className={`flex flex-col items-center gap-gutter-xs px-gutter-sm py-gutter-xs transition-colors duration-state-change ${
              route === 'profile'
                ? 'text-dark-primary'
                : 'text-dark-on-surface-variant hover:text-dark-primary'
            }`}
          >
            <MaterialIcon
              name="person"
              filled={route === 'profile'}
              className="text-headline-md"
            />
            <span className="font-label text-label-md">Profile</span>
          </button>
        </nav>

        {/* Navigation Menu Dialog */}
        <ModalDialog
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          titleId="nav-menu-title"
          title="Pennyvise UPI Menu"
          subtitle="Virtual pocket UPI budgeting (Sandbox)"
          variant="center"
        >
          <div className="flex flex-col gap-gutter-sm">
            {[
              { id: 'home' as ActiveRoute, label: 'Home & Scanner', icon: 'home' },
              { id: 'wallet' as ActiveRoute, label: 'Wallet & Pockets', icon: 'account_balance_wallet' },
              { id: 'pay' as ActiveRoute, label: 'Payment Playground', icon: 'qr_code_scanner' },
              { id: 'insights' as ActiveRoute, label: 'Spending Insights', icon: 'bar_chart' },
              { id: 'profile' as ActiveRoute, label: 'Profile & Reports', icon: 'person' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-gutter-lg py-gutter-md rounded-md border transition-colors ${
                  route === item.id
                    ? 'bg-dark-secondary-container border-dark-primary text-dark-on-secondary-container'
                    : 'bg-dark-surface-container-low border-dark-outline-variant text-dark-on-surface hover:bg-dark-surface-container'
                }`}
              >
                <span className="flex items-center gap-gutter-md font-label text-label-lg">
                  <MaterialIcon name={item.icon} className="text-title-md text-dark-primary" />
                  {item.label}
                </span>
                <MaterialIcon name="chevron_right" className="text-title-md text-dark-on-surface-variant" />
              </button>
            ))}
          </div>

          <div className="rounded-md bg-dark-surface-container-low border border-dark-outline-variant p-gutter-md text-body-md text-dark-on-surface-variant">
            <strong className="text-dark-primary font-label text-label-md block mb-1">
              How Pockets Work
            </strong>
            Pockets are virtual spending limits — your money stays in one main wallet, and every payment deducts from the pocket you choose.
          </div>
        </ModalDialog>
      </div>
    </div>
  );
}
