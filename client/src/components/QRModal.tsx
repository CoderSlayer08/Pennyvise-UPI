import { useState } from 'react';
import { ModalDialog } from './ModalDialog';
import { QRCodeSvg } from './QRCodeSvg';
import { MaterialIcon } from './MaterialIcon';

interface QRModalProps {
  open: boolean;
  onClose: () => void;
  fullName: string;
  upiHandle: string;
  qrPayload: string;
}

export function QRModal({ open, onClose, fullName, upiHandle, qrPayload }: QRModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(upiHandle);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="my-qr-title"
      title="Your UPI QR"
      subtitle="Share this QR to receive sandbox payments"
      variant="center"
    >
      <div className="flex flex-col items-center gap-gutter-md">
        <QRCodeSvg value={qrPayload} size={184} />
        <div className="text-center">
          <p className="font-headline text-title-md text-dark-on-surface">{fullName}</p>
          <p className="font-mono text-mono-md text-dark-on-surface-variant mt-gutter-xs">{upiHandle}</p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-full bg-dark-secondary-container text-dark-on-secondary-container font-label text-label-lg hover:brightness-110 transition"
        >
          <MaterialIcon name={copied ? 'check' : 'content_copy'} className="text-title-md" />
          <span>{copied ? 'UPI ID Copied' : 'Copy UPI ID'}</span>
        </button>
      </div>
    </ModalDialog>
  );
}
