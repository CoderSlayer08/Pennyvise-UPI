import { useState } from 'react';
import { MaterialIcon } from '../components/MaterialIcon';
import { ModalDialog } from '../components/ModalDialog';
import { QRModal } from '../components/QRModal';
import { formatInrFromPaise } from '../api/client';
import type { HomeData, ScannedPayeePreset } from '../types/pocketpay';

interface HomeScreenProps {
  data: HomeData;
  onStartQrPayment: (preset: ScannedPayeePreset) => void;
  onOpenPocket: (pocketId: string) => void;
}

const QR_PRESETS: ScannedPayeePreset[] = [
  {
    recipientName: 'Pooja Caters',
    recipientUpi: 'poojacaters@okaxis',
    amountRupees: 100,
    note: 'canteen 2',
    merchantCategory: 'food',
  },
  {
    recipientName: 'UrbanKart Online',
    recipientUpi: 'urbankart@okhdfcbank',
    amountRupees: 499,
    note: 'Online shopping order',
    merchantCategory: 'online_shopping',
  },
  {
    recipientName: 'Metro Transit',
    recipientUpi: 'metro@okaxis',
    amountRupees: 150,
    note: 'Card top-up',
    merchantCategory: 'travel',
  },
  {
    recipientName: 'Bescom Power',
    recipientUpi: 'bescom@okicici',
    amountRupees: 850,
    note: 'Monthly electricity bill',
    merchantCategory: 'bills',
  },
];

function parseUpiUri(raw: string): ScannedPayeePreset | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('upi://')) {
      const url = new URL(trimmed);
      const pa = url.searchParams.get('pa') || 'merchant@okaxis';
      const pn = url.searchParams.get('pn') || pa.split('@')[0];
      const am = Number(url.searchParams.get('am') || '100');
      const tn = url.searchParams.get('tn') || 'QR Payment';
      return {
        recipientName: pn,
        recipientUpi: pa,
        amountRupees: Number.isFinite(am) && am > 0 ? am : 100,
        note: tn,
        merchantCategory: 'other',
      };
    }
    if (trimmed.includes('@')) {
      return {
        recipientName: trimmed.split('@')[0],
        recipientUpi: trimmed,
        amountRupees: 100,
        note: 'QR Payment',
        merchantCategory: 'other',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function HomeScreen({ data, onStartQrPayment, onOpenPocket }: HomeScreenProps) {
  const [balanceVisible, setBalanceVisible] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [flashlightOn, setFlashlightOn] = useState(false);
  const [myQrOpen, setMyQrOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [qrError, setQrError] = useState<string | null>(null);

  const handleParseCustomQr = () => {
    const parsed = parseUpiUri(qrInput);
    if (!parsed) {
      setQrError('Enter a valid upi://pay?... link or UPI ID (e.g., shop@okaxis).');
      return;
    }
    setQrError(null);
    setScannerOpen(false);
    setQrInput('');
    onStartQrPayment(parsed);
  };

  return (
    <>
      {/* Hero Scan QR Viewfinder (Matches home_screen.html) */}
      <section
        aria-label="Scan and Pay QR"
        className={`rounded-xl bg-dark-surface-container-lowest text-dark-on-surface border p-gutter-xl flex flex-col items-center justify-center gap-gutter-lg relative overflow-hidden transition-colors ${
          flashlightOn ? 'border-dark-primary shadow-[0_0_24px_rgba(242,202,80,0.16)]' : 'border-dark-outline-variant'
        }`}
      >
        <div className="w-full flex items-center justify-between">
          <span className="font-label text-label-md text-dark-primary">UPI QR SCANNER</span>
          <button
            type="button"
            aria-label={flashlightOn ? 'Turn flashlight off' : 'Turn flashlight on'}
            aria-pressed={flashlightOn}
            onClick={() => setFlashlightOn((v) => !v)}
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
          onClick={() => setScannerOpen(true)}
          className="w-52 h-52 rounded-lg border-2 border-dark-primary bg-dark-surface-container-low flex flex-col items-center justify-center gap-gutter-sm transition-transform duration-state-change ease-state-change active:scale-95 hover:bg-dark-surface-container"
        >
          <MaterialIcon name="qr_code_scanner" className="text-display-lg-mobile text-dark-primary" />
          <span className="font-headline text-headline-md text-dark-on-surface">Scan</span>
          <span className="font-body text-label-md text-dark-on-surface-variant">
            Tap to simulate QR pay
          </span>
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
          className="col-span-5 rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant p-gutter-lg flex flex-col items-center justify-center gap-gutter-sm transition-colors duration-state-change ease-state-change hover:bg-dark-surface-container-low"
        >
          <div className="w-12 h-12 rounded-DEFAULT bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center">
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
            className="w-full flex items-center justify-between gap-gutter-sm px-gutter-lg py-gutter-md rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-lg transition-colors duration-state-change ease-state-change hover:brightness-110"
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
            className="w-full flex items-center justify-between px-gutter-lg py-gutter-md rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant text-dark-on-surface transition-colors duration-state-change ease-state-change hover:bg-dark-surface-container-low"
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
            <div className="rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant p-gutter-lg text-center text-body-md text-dark-on-surface-variant">
              No transactions yet. Tap Scan to try a sandbox pocket payment.
            </div>
          ) : (
            <ul className="w-full divide-y divide-dark-outline-variant rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant">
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

      {/* Simulated QR Scanner / Picker Modal */}
      <ModalDialog
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        titleId="qr-scanner-title"
        title="Scan UPI QR (Sandbox)"
        subtitle="Pick a sample merchant QR or paste a UPI link"
        variant="sheet"
      >
        <div className="flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md text-dark-on-surface-variant">
              SAMPLE BHARATQR / UPI CODES
            </span>
            {QR_PRESETS.map((preset) => (
              <button
                key={preset.recipientUpi}
                type="button"
                onClick={() => {
                  setScannerOpen(false);
                  onStartQrPayment(preset);
                }}
                className="w-full rounded-md bg-dark-surface-container-low border border-dark-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between text-left hover:border-dark-primary transition-colors"
              >
                <div className="flex flex-col">
                  <span className="font-headline text-title-md text-dark-on-surface">
                    {preset.recipientName}
                  </span>
                  <span className="font-mono text-mono-md text-dark-on-surface-variant">
                    {preset.recipientUpi}
                  </span>
                </div>
                <span className="font-headline text-title-md text-dark-primary tabular-nums">
                  ₹{preset.amountRupees}
                </span>
              </button>
            ))}
          </div>

          <div className="border-t border-dark-outline-variant pt-gutter-md flex flex-col gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-dark-on-surface">
                Or paste UPI URI / VPA
              </span>
              <input
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="upi://pay?pa=cafe@okaxis&pn=Cafe&am=120"
                className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
              />
            </label>
            {qrError && <p className="text-label-md text-dark-error">{qrError}</p>}
            <button
              type="button"
              onClick={handleParseCustomQr}
              className="w-full py-gutter-md rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg hover:bg-dark-primary-container"
            >
              Continue to Pocket Selection
            </button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
