import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface QRCodeSvgProps {
  value: string;
  size?: number;
}

export function QRCodeSvg({ value, size = 176 }: QRCodeSvgProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toString(value, {
      type: 'svg',
      margin: 1,
      width: size,
      color: {
        dark: '#F2CA50',
        light: '#1D1B18',
      },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!svgMarkup) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex items-center justify-center text-label-md text-dark-on-surface-variant"
      >
        Generating QR…
      </div>
    );
  }

  return (
    <div
      className="rounded-lg overflow-hidden border border-dark-outline-variant p-gutter-sm bg-dark-surface-container-low"
      aria-label="Personal UPI QR Code"
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}
