import { useState } from 'react';
import { MaterialIcon } from '../components/MaterialIcon';
import { QRModal } from '../components/QRModal';
import { formatInrFromPaise } from '../api/client';
import type { HomeData } from '../types/pocketpay';

interface HomeScreenProps {
  data: HomeData;
  flashlightOn: boolean;
  onToggleFlashlight: () => void;
  onOpenScanner: () => void;
  onOpenPocket: (pocketId: string) => void;
}

export function HomeScreen({
  data,
  flashlightOn,
  onToggleFlashlight,
  onOpenScanner,
  onOpenPocket,
}: HomeScreenProps) {
  const [balanceVisible, setBalanceVisible] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [myQrOpen, setMyQrOpen] = useState(false);

  return (
    <>
      {/* Hero Scan QR Viewfinder (Matches new Home UI) */}
      <section
        aria-label="Scan and Pay QR"
        className={`rounded-xl bg-dark-surface-container-low/80 text-dark-on-surface border p-gutter-xl flex flex-col items-center justify-center gap-gutter-lg relative overflow-hidden transition-colors ${
          flashlightOn
            ? 'border-dark-primary shadow-[0_0_24px_rgba(189,194,255,0.2)]'
            : 'border-dark-outline-variant/60'
        }`}
      >
        <div className="w-full flex items-center justify-between">
          <span className="font-label text-label-md text-dark-primary">UPI QR SCANNER</span>
          <button
            type="button"
            aria-label={flashlightOn ? 'Turn flashlight off' : 'Turn flashlight on'}
            aria-pressed={flashlightOn}
            onClick={onToggleFlashlight}
            className={`p-1.5 rounded-full transition-colors ${
              flashlightOn
                ? 'bg-dark-secondary-container text-dark-primary'
                : 'text-dark-on-surface-variant hover:bg-dark-surface-container'
            }`}
          >
            <MaterialIcon name={flashlightOn ? 'flashlight_off' : 'flashlight_on'} className="text-title-md" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenScanner}
          className="p-0.5 rounded-lg bg-gradient-to-br from-dark-primary to-dark-secondary transition-transform duration-state-change ease-state-change active:scale-95 hover:brightness-105"
        >
          <div className="w-52 h-52 rounded-lg bg-dark-surface-container-lowest flex flex-col items-center justify-center gap-gutter-sm">
            <MaterialIcon name="qr_code_scanner" className="text-display-lg-mobile text-dark-primary" />
            <span className="font-headline text-headline-md text-dark-on-surface">Scan</span>
            <span className="font-body text-label-md text-dark-on-surface-variant text-center px-2">
              Tap to open camera &amp; scan QR
            </span>
          </div>
        </button>

        <p className="font-body text-body-md text-dark-on-surface-variant text-center text-pretty">
          Point camera at any BharatQR or UPI code
        </p>
      </section>

      {/* Quick Actions Row: Your QR (Left) + Check Balance & History (Right) */}
      <section aria-label="Quick UPI actions" className="grid grid-cols-12 gap-gutter-md items-stretch">
        {/* Your QR */}
        <button
          type="button"
          onClick={() => setMyQrOpen(true)}
          className="col-span-5 rounded-md bg-dark-surface-container-low/80 border border-dark-outline-variant/60 p-gutter-lg flex flex-col items-center justify-center gap-gutter-sm transition-colors duration-state-change ease-state-change hover:bg-dark-surface-container"
        >
          <div className="w-12 h-12 rounded-DEFAULT bg-dark-secondary-container/70 text-dark-on-secondary-container flex items-center justify-center">
            <MaterialIcon name="qr_code_2" className="text-headline-md" />
          </div>
          <span className="font-label text-label-lg text-dark-on-surface">Your QR</span>
        </button>

        {/* Check Balance + History stacked on right */}
        <div className="col-span-7 flex flex-col gap-gutter-md justify-between">
          <button
            type="button"
            onClick={() => setBalanceVisible((v) => !v)}
            aria-expanded={balanceVisible}
            className="w-full flex items-center justify-between gap-gutter-sm px-gutter-lg py-gutter-md rounded-full bg-gradient-to-r from-dark-on-primary to-dark-secondary-container text-dark-on-secondary-container font-label text-label-lg border border-dark-outline-variant/50 transition-opacity duration-state-change ease-state-change hover:opacity-90"
          >
            <div className="flex items-center gap-gutter-sm min-w-0">
              <MaterialIcon name="account_balance" className="text-title-md shrink-0" />
              <span className={balanceVisible ? 'tabular-nums font-headline' : 'truncate'}>
                {balanceVisible ? formatInrFromPaise(data.combinedPocketBalance) : 'Show balance'}
              </span>
            </div>
            <MaterialIcon name={balanceVisible ? 'visibility_off' : 'visibility'} className="text-title-md shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            aria-expanded={historyOpen}
            className="w-full flex items-center justify-between px-gutter-lg py-gutter-md rounded-full bg-dark-surface-container-low/80 border border-dark-outline-variant/60 text-dark-on-surface transition-colors duration-state-change ease-state-change hover:bg-dark-surface-container"
          >
            <div className="flex items-center gap-gutter-sm">
              <MaterialIcon name="history" className="text-title-md text-dark-primary" />
              <span className="font-label text-label-lg text-dark-on-surface">History</span>
            </div>
            <span className="font-label text-label-md text-dark-on-surface-variant tabular-nums">
              {data.recentTransactions.length} recent
            </span>
          </button>
        </div>
      </section>

      {/* Recent Activity Preview (Expandable via History) */}
      {historyOpen && (
        <section className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-title-md text-dark-on-surface">Recent transactions</h2>
            <span className="font-label text-label-md text-dark-primary">{data.user.bankLabel}</span>
          </div>

          {data.recentTransactions.length === 0 ? (
            <div className="rounded-md bg-dark-surface-container-low/80 border border-dark-outline-variant/60 p-gutter-lg text-center text-body-md text-dark-on-surface-variant">
              No transactions yet. Tap Scan to try a sandbox pocket payment.
            </div>
          ) : (
            <ul className="w-full divide-y divide-dark-outline-variant/60 rounded-md bg-dark-surface-container-low/80 border border-dark-outline-variant/60">
              {data.recentTransactions.slice(0, 5).map((tx) => (
                <li key={tx.id}>
                  <button
                    type="button"
                    onClick={() => onOpenPocket(tx.pocket_id)}
                    className="w-full px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md text-left hover:bg-dark-surface-container-low transition-colors"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-headline text-title-md text-dark-on-surface truncate">
                        {tx.recipient_name}
                      </span>
                      <span className="font-body text-body-md text-dark-on-surface-variant truncate">
                        {tx.pocket_name ?? 'Pocket'} ·{' '}
                        {tx.source === 'external' ? 'Off-app log' : tx.note || 'Sandbox UPI'}
                      </span>
                    </div>
                    <span className="font-headline text-title-md text-dark-on-surface tabular-nums shrink-0">
                      -{formatInrFromPaise(tx.amount)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Your QR Modal */}
      <QRModal
        open={myQrOpen}
        onClose={() => setMyQrOpen(false)}
        fullName={data.user.fullName}
        upiHandle={data.user.upiHandle}
        qrPayload={data.qrPayload}
      />
    </>
  );
}
