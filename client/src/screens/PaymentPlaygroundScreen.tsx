import { useEffect, useState } from 'react';
import { MaterialIcon } from '../components/MaterialIcon';
import { DeviceLockAuthModal } from '../components/DeviceLockAuthModal';
import { formatInrFromPaise, getInitials } from '../api/client';
import type { MerchantCategory, Pocket, ScannedPayeePreset } from '../types/pennyvise';

interface PaymentPlaygroundScreenProps {
  pockets: Pocket[];
  hasPaymentPin: boolean;
  initialPreset?: ScannedPayeePreset | null;
  onBackHome: () => void;
  onSetupPin: (newPin: string) => Promise<void>;
  onExecutePayment: (input: {
    pocketId: string;
    amountRupees: number;
    recipientName: string;
    recipientUpi: string;
    merchantCategory: MerchantCategory;
    paymentPin: string;
    idempotencyKey: string;
    note?: string;
  }) => Promise<{
    overBudgetWarning: boolean;
    executionDisclaimer: string;
    pocket: Pocket;
  }>;
}

export function PaymentPlaygroundScreen({
  pockets,
  hasPaymentPin,
  initialPreset,
  onBackHome,
  onSetupPin,
  onExecutePayment,
}: PaymentPlaygroundScreenProps) {
  const [recipientName, setRecipientName] = useState(initialPreset?.recipientName ?? '');
  const [recipientUpi, setRecipientUpi] = useState(initialPreset?.recipientUpi ?? '');
  const [amountInput, setAmountInput] = useState(initialPreset ? String(initialPreset.amountRupees) : '');
  const [note, setNote] = useState(initialPreset?.note ?? '');
  const [merchantCategory, setMerchantCategory] = useState<MerchantCategory>(
    initialPreset?.merchantCategory ?? 'other'
  );
  const [editingDetails, setEditingDetails] = useState(!initialPreset);

  const [selectedPocketId, setSelectedPocketId] = useState<string>(() => {
    const food = pockets.find((p) => p.name.toLowerCase() === 'food');
    return food?.id ?? pockets[0]?.id ?? '';
  });

  useEffect(() => {
    if (initialPreset) {
      setRecipientName(initialPreset.recipientName);
      setRecipientUpi(initialPreset.recipientUpi);
      setAmountInput(String(initialPreset.amountRupees));
      setNote(initialPreset.note);
      setMerchantCategory(initialPreset.merchantCategory);
      setEditingDetails(false);
    } else {
      setEditingDetails(true);
    }
  }, [initialPreset]);

  useEffect(() => {
    if (!pockets.some((p) => p.id === selectedPocketId) && pockets[0]) {
      setSelectedPocketId(pockets[0].id);
    }
  }, [pockets, selectedPocketId]);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successReceipt, setSuccessReceipt] = useState<{
    amountRupees: number;
    recipientName: string;
    note: string;
    pocketName: string;
    remainingAfterPaise: number;
    disclaimer: string;
  } | null>(null);

  const selectedPocket = pockets.find((p) => p.id === selectedPocketId) ?? pockets[0];
  const numericAmount = Number(amountInput);
  const validAmount = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : 0;
  const amountPaise = Math.round(validAmount * 100);
  const willExceedPocket = selectedPocket ? amountPaise > selectedPocket.remaining : false;

  const handleProceed = () => {
    if (!selectedPocket) {
      setValidationError('Create at least one pocket in Wallet first.');
      return;
    }
    if (!recipientName.trim() || !recipientUpi.includes('@')) {
      setValidationError('Enter a valid recipient name and UPI ID.');
      return;
    }
    if (validAmount <= 0) {
      setValidationError('Enter a payment amount greater than ₹0.');
      return;
    }
    setValidationError(null);
    setIdempotencyKey(crypto.randomUUID());
    setAuthModalOpen(true);
  };

  const handleAuthorize = async (paymentPin: string) => {
    if (!selectedPocket) return;
    const res = await onExecutePayment({
      pocketId: selectedPocket.id,
      amountRupees: validAmount,
      recipientName: recipientName.trim(),
      recipientUpi: recipientUpi.trim(),
      merchantCategory,
      paymentPin,
      idempotencyKey,
      note: note.trim() || undefined,
    });
    setAuthModalOpen(false);
    setSuccessReceipt({
      amountRupees: validAmount,
      recipientName: recipientName.trim(),
      note: note.trim(),
      pocketName: res.pocket.name,
      remainingAfterPaise: res.pocket.remaining,
      disclaimer: res.executionDisclaimer,
    });
  };

  return (
    <div className="min-h-screen bg-dark-background text-dark-on-surface flex justify-center relative">
      <div className="min-h-screen w-full max-w-[390px] bg-gradient-to-br from-dark-surface-container-lowest via-dark-surface to-dark-secondary-container/25 flex flex-col justify-between pb-gutter-xl sm:border-x sm:border-dark-outline-variant/60">
        {/* Contextual Header */}
        <header className="px-page-margin pt-gutter-lg pb-gutter-md flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            aria-label="Back to Home"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-dark-surface-container-lowest text-dark-on-surface border border-dark-outline-variant hover:bg-dark-surface-container"
          >
            <MaterialIcon name="arrow_back" className="text-title-md" />
          </button>

          <h1 className="font-headline text-title-md text-dark-on-surface">Payment Playground</h1>

          <span className="px-2 py-1 rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-[10px] uppercase tracking-wide">
            Sandbox
          </span>
        </header>

        {/* Main Content (Matches payment_playground.html) */}
        <main className="px-page-margin flex-1 flex flex-col gap-gutter-xl">
          {/* Merchant & Amount Summary Card */}
          <section className="rounded-xl bg-dark-surface-container-lowest p-gutter-xl border border-dark-outline-variant flex flex-col items-center text-center gap-gutter-sm shadow-sm relative">
            <button
              type="button"
              onClick={() => setEditingDetails((v) => !v)}
              className="absolute top-3 right-3 px-gutter-sm py-gutter-xs rounded-full bg-dark-surface-container-low border border-dark-outline-variant font-label text-label-sm text-dark-on-surface-variant hover:text-dark-primary"
            >
              {editingDetails ? 'Done' : 'Edit'}
            </button>

            <div className="w-12 h-12 rounded-full bg-dark-secondary-container text-dark-on-secondary-container flex items-center justify-center font-headline text-title-md">
              <span>{getInitials(recipientName || 'UPI Payee')}</span>
            </div>

            {editingDetails ? (
              <div className="w-full flex flex-col gap-gutter-sm text-left mt-gutter-xs">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-dark-on-surface-variant">Payee name</span>
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Merchant or payee name"
                    className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-xs font-body text-body-md text-dark-on-surface"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-dark-on-surface-variant">UPI ID</span>
                  <input
                    type="text"
                    value={recipientUpi}
                    onChange={(e) => setRecipientUpi(e.target.value)}
                    placeholder="merchant@okaxis"
                    className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-xs font-mono text-mono-md text-dark-on-surface"
                  />
                </label>
                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-on-surface-variant">Amount (₹)</span>
                    <input
                      type="number"
                      min="1"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-xs font-headline text-title-md text-dark-on-surface tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-dark-on-surface-variant">Category</span>
                    <select
                      value={merchantCategory}
                      onChange={(e) => setMerchantCategory(e.target.value as MerchantCategory)}
                      className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-sm py-gutter-xs font-body text-body-md text-dark-on-surface"
                    >
                      <option value="food">Food</option>
                      <option value="online_shopping">Online Shopping</option>
                      <option value="bills">Bills</option>
                      <option value="travel">Travel</option>
                      <option value="rent">Rent</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-dark-on-surface-variant">Note</span>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full rounded-DEFAULT bg-dark-surface-container-low border border-dark-outline-variant px-gutter-md py-gutter-xs font-body text-body-md text-dark-on-surface"
                  />
                </label>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-headline text-headline-md text-dark-on-surface">{recipientName}</h2>
                  <p className="font-mono text-mono-md text-dark-on-surface-variant">{recipientUpi}</p>
                </div>
                <div className="flex items-center justify-center gap-1 pt-gutter-xs">
                  <span className="font-headline text-display-lg-mobile text-dark-on-surface">₹</span>
                  <input
                    aria-label="Payment amount in rupees"
                    type="number"
                    min="1"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-28 bg-transparent text-center font-headline text-display-lg-mobile text-dark-on-surface tabular-nums border-b border-dark-outline-variant focus:border-dark-primary focus:outline-none"
                  />
                </div>
                <div className="px-gutter-md py-gutter-xs rounded-full bg-dark-surface-container-low border border-dark-outline-variant">
                  <span className="font-body text-body-md text-dark-on-surface-variant">
                    Note: {note || 'UPI Payment'}
                  </span>
                </div>
              </>
            )}
          </section>

          {/* Select Pocket Grid (remaining balance visible for each pocket) */}
          <section aria-label="Select budget pocket" className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-title-md text-dark-on-surface">Select pocket</h3>
              <span className="font-label text-label-md text-dark-on-surface-variant">Budget shown</span>
            </div>

            <div className="grid grid-cols-2 gap-gutter-md">
              {pockets.map((pocket) => {
                const isSelected = selectedPocket?.id === pocket.id;
                return (
                  <button
                    key={pocket.id}
                    type="button"
                    onClick={() => setSelectedPocketId(pocket.id)}
                    style={{
                      borderColor: isSelected ? pocket.color : undefined,
                    }}
                    className={`rounded-md p-gutter-lg text-left flex flex-col gap-gutter-xs transition-colors duration-state-change ease-state-change ${
                      isSelected
                        ? 'bg-dark-secondary-container border-2'
                        : 'bg-dark-surface-container-lowest border border-dark-outline-variant hover:bg-dark-surface-container-low'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-headline text-title-md truncate ${
                          isSelected ? 'text-dark-on-secondary-container' : 'text-dark-on-surface'
                        }`}
                      >
                        {pocket.name}
                      </span>
                      {isSelected ? (
                        <MaterialIcon name="check_circle" filled className="text-title-md text-dark-primary shrink-0" />
                      ) : (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: pocket.color }}
                        />
                      )}
                    </div>
                    <span
                      className={`font-body text-body-md tabular-nums ${
                        isSelected ? 'text-dark-on-secondary-container' : 'text-dark-on-surface-variant'
                      }`}
                    >
                      Bal: {formatInrFromPaise(pocket.remaining)}
                    </span>
                    <span className="font-label text-label-sm text-dark-on-surface-variant capitalize">
                      {pocket.cycleType} limit
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Selected Pocket Confirmation Box */}
          {selectedPocket && (
            <section className="rounded-lg bg-dark-surface-container-low p-gutter-lg border border-dark-outline-variant flex items-center justify-between">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-dark-on-surface-variant">
                  PAYING FROM POCKET
                </span>
                <span className="font-headline text-title-md text-dark-on-surface">
                  {selectedPocket.name}
                </span>
              </div>
              <div className="text-right flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-dark-on-surface-variant">Available</span>
                <span
                  className="font-headline text-title-md tabular-nums"
                  style={{ color: willExceedPocket ? '#FFB4AB' : '#F2CA50' }}
                >
                  {formatInrFromPaise(selectedPocket.remaining)}
                </span>
              </div>
            </section>
          )}

          {willExceedPocket && selectedPocket && (
            <div className="rounded-md bg-dark-error-container/35 border border-dark-error/50 px-gutter-md py-gutter-sm flex items-center gap-gutter-sm text-label-md text-dark-error">
              <MaterialIcon name="warning" className="text-title-md shrink-0" />
              <span>
                This ₹{validAmount.toLocaleString('en-IN')} spend exceeds your {selectedPocket.name} pocket remaining budget.
              </span>
            </div>
          )}

          {validationError && (
            <p className="text-label-md text-dark-error bg-dark-error-container/40 px-gutter-md py-gutter-sm rounded-sm">
              {validationError}
            </p>
          )}

          {/* Primary CTA: Proceed to Pay */}
          <div className="pt-gutter-sm">
            <button
              type="button"
              onClick={handleProceed}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-lg rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg shadow-sm hover:bg-dark-primary-container transition-colors"
            >
              <MaterialIcon name="lock" className="text-title-md" />
              <span>Proceed to Pay ₹{validAmount.toLocaleString('en-IN')}</span>
            </button>
          </div>
        </main>

        {/* Permanent Payment PIN Sandbox Authorization */}
        {selectedPocket && (
          <DeviceLockAuthModal
            open={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            recipientName={recipientName}
            pocketName={selectedPocket.name}
            amountRupees={validAmount}
            hasPaymentPin={hasPaymentPin}
            onSetupPin={onSetupPin}
            onAuthorize={handleAuthorize}
          />
        )}

        {/* Payment Success Overlay */}
        {successReceipt && (
          <div className="fixed inset-0 bg-dark-primary text-dark-on-primary z-50 flex flex-col items-center justify-center p-gutter-xl text-center gap-gutter-lg max-w-[390px] mx-auto">
            <MaterialIcon name="check_circle" filled className="text-[56px] text-dark-on-primary-container" />
            <div>
              <span className="px-gutter-md py-1 rounded-full bg-dark-on-primary/15 font-label text-label-sm uppercase tracking-wide">
                Sandbox Demo Receipt
              </span>
              <h2 className="font-headline text-headline-lg text-dark-on-primary mt-gutter-sm tabular-nums">
                ₹{successReceipt.amountRupees.toLocaleString('en-IN')} Paid
              </h2>
            </div>
            <p className="font-body text-body-lg text-dark-on-primary-container">
              Paid to {successReceipt.recipientName}
              {successReceipt.note ? ` (${successReceipt.note})` : ''} from {successReceipt.pocketName} pocket
            </p>
            <p className="font-label text-label-md text-dark-on-primary/80 tabular-nums">
              {successReceipt.pocketName} remaining: {formatInrFromPaise(successReceipt.remainingAfterPaise)}
            </p>
            <p className="font-body text-label-sm text-dark-on-primary/75 max-w-[300px]">
              {successReceipt.disclaimer}
            </p>
            <button
              type="button"
              onClick={onBackHome}
              className="mt-gutter-md px-gutter-xl py-gutter-md rounded-full bg-dark-surface-container-lowest text-dark-primary font-label text-label-lg hover:brightness-110 transition"
            >
              Back to Home
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
