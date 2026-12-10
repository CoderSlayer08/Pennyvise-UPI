import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { checkNetworkQuality } from '../api/client';
import { MaterialIcon } from './MaterialIcon';
import { ModalDialog } from './ModalDialog';
import type { ScannedPayeePreset } from '../types/pennyvise';

interface QrScannerModalProps {
  open: boolean;
  initialFlashlightOn?: boolean;
  onFlashlightChange?: (next: boolean) => void;
  onClose: () => void;
  onScanned: (preset: ScannedPayeePreset) => void;
  onManualPay?: () => void;
}

type CameraStatus =
  | 'idle'
  | 'starting'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'network_error'
  | 'scan_timeout'
  | 'error';

const CAMERA_START_TIMEOUT_MS = 8000;
const SCAN_WATCHDOG_TIMEOUT_MS = 8000;

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<BarcodeDetectorResult[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

export function parseUpiQrPayload(raw: string): ScannedPayeePreset | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed) return null;

    if (/^upi:\/\//i.test(trimmed)) {
      const normalized = trimmed.replace(/^upi:\/\//i, 'https://upi.local/');
      const url = new URL(normalized);
      const pa = (url.searchParams.get('pa') ?? '').trim();
      if (!pa || !pa.includes('@')) return null;

      const pnRaw = (url.searchParams.get('pn') ?? '').trim();
      const pn = pnRaw || pa.split('@')[0];
      const amRaw = Number(url.searchParams.get('am') ?? '');
      const tn = (url.searchParams.get('tn') ?? '').trim() || 'QR Payment';
      const mc = (url.searchParams.get('mc') ?? '').toLowerCase();

      let merchantCategory: ScannedPayeePreset['merchantCategory'] = 'other';
      if (mc === '5812' || mc === '5814' || /food|cafe|canteen|restaur/i.test(pn + ' ' + tn)) {
        merchantCategory = 'food';
      } else if (/electric|power|bill|recharge|wifi|broadband/i.test(pn + ' ' + tn)) {
        merchantCategory = 'bills';
      } else if (/metro|rail|uber|ola|cab|travel|bus/i.test(pn + ' ' + tn)) {
        merchantCategory = 'travel';
      } else if (/rent|landlord/i.test(pn + ' ' + tn)) {
        merchantCategory = 'rent';
      } else if (/mart|kart|amazon|flipkart|shop|store/i.test(pn + ' ' + tn)) {
        merchantCategory = 'online_shopping';
      }

      return {
        recipientName: pn,
        recipientUpi: pa,
        amountRupees: Number.isFinite(amRaw) && amRaw > 0 ? amRaw : 100,
        note: tn,
        merchantCategory,
      };
    }

    // Handle plain VPA like shop@okaxis
    if (/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(trimmed)) {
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

export function QrScannerModal({
  open,
  initialFlashlightOn = false,
  onFlashlightChange,
  onClose,
  onScanned,
  onManualPay,
}: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchOn, setTorchOn] = useState(initialFlashlightOn);
  const [torchSupported, setTorchSupported] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  const [manualOpen, setManualOpen] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchSupported(false);
  }, []);

  const reportNetworkError = useCallback(
    (reason?: string) => {
      stopCamera();
      setCameraStatus('network_error');
      setCameraMessage(reason ?? "Can't scan QR. Please go to a better network area.");
    },
    [stopCamera]
  );

  useEffect(() => {
    setTorchOn(initialFlashlightOn);
  }, [initialFlashlightOn]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraStatus('idle');
      setCameraMessage(null);
      setScanFeedback(null);
      setManualError(null);
      return;
    }

    let cancelled = false;
    let startTimeoutId: number | undefined;

    const handleNetworkDegraded = async () => {
      if (cancelled) return;
      if (navigator.onLine === false) {
        reportNetworkError();
        return;
      }
      const net = await checkNetworkQuality(2500);
      if (!cancelled && (!net.ok || net.slow)) {
        reportNetworkError(net.reason);
      }
    };

    const navConn = (
      navigator as Navigator & {
        connection?: { addEventListener?: (t: string, fn: () => void) => void; removeEventListener?: (t: string, fn: () => void) => void };
      }
    ).connection;

    const onOffline = () => reportNetworkError();
    const onConnChange = () => void handleNetworkDegraded();

    window.addEventListener('offline', onOffline);
    navConn?.addEventListener?.('change', onConnChange);

    async function startCamera() {
      stopCamera();
      setCameraStatus('starting');
      setCameraMessage(null);
      setScanFeedback(null);

      // Verify network readiness before starting continuous scan
      const net = await checkNetworkQuality(3500);
      if (cancelled) return;
      if (!net.ok || net.slow) {
        reportNetworkError(net.reason);
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus('unavailable');
        setCameraMessage(
          'Live camera is unavailable in this browser or context. Open via localhost/HTTPS, or upload a QR image below.'
        );
        return;
      }

      startTimeoutId = window.setTimeout(() => {
        if (cancelled) return;
        cancelled = true;
        stopCamera();
        setCameraStatus('error');
        setCameraMessage('Camera took too long to start. Tap Retry Scan or upload a QR image below.');
      }, CAMERA_START_TIMEOUT_MS);

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          // Fallback for desktop webcams that reject facingMode/resolution constraints
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (startTimeoutId !== undefined) window.clearTimeout(startTimeoutId);

        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }

        const [videoTrack] = stream.getVideoTracks();
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const capabilities = videoTrack.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          const hasTorch = Boolean(capabilities.torch);
          setTorchSupported(hasTorch);
          if (hasTorch && torchOn) {
            await videoTrack
              .applyConstraints({ advanced: [{ torch: true } as MediaTrackConstraintSet] })
              .catch(() => undefined);
          }
        }

        if (!cancelled) {
          setCameraStatus('active');
        }
      } catch (err) {
        if (startTimeoutId !== undefined) window.clearTimeout(startTimeoutId);
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraStatus('denied');
          setCameraMessage(
            'Camera permission was denied. Allow camera access in your browser bar, then tap Retry Camera.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraStatus('unavailable');
          setCameraMessage('No camera device found. Upload a QR code image or enter a UPI ID manually below.');
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setCameraStatus('error');
          setCameraMessage('Camera is busy in another app or tab. Close it and tap Retry Camera.');
        } else {
          setCameraStatus('error');
          setCameraMessage(err instanceof Error ? err.message : 'Unable to start camera.');
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (startTimeoutId !== undefined) window.clearTimeout(startTimeoutId);
      window.removeEventListener('offline', onOffline);
      navConn?.removeEventListener?.('change', onConnChange);
      stopCamera();
    };
  }, [open, facingMode, retryToken, stopCamera, reportNetworkError]);

  const handleDecodedString = useCallback(
    async (rawValue: string): Promise<boolean> => {
      const parsed = parseUpiQrPayload(rawValue);
      if (!parsed) {
        setScanFeedback(`Scanned code ("${rawValue.slice(0, 48)}") is not a valid UPI QR or VPA.`);
        return false;
      }

      const net = await checkNetworkQuality(3500);
      if (!net.ok || net.slow) {
        reportNetworkError(net.reason);
        return true;
      }

      stopCamera();
      onClose();
      onScanned(parsed);
      return true;
    },
    [onClose, onScanned, stopCamera, reportNetworkError]
  );

  // Continuous live frame decoding + timeout watchdog while camera is active
  useEffect(() => {
    if (!open || cameraStatus !== 'active') return;

    let active = true;
    let scanning = false;
    const detector =
      typeof window !== 'undefined' && window.BarcodeDetector
        ? new window.BarcodeDetector({ formats: ['qr_code'] })
        : null;

    const watchdogTimer = window.setTimeout(async () => {
      if (!active) return;
      active = false;
      const net = await checkNetworkQuality(2500);
      if (!net.ok || net.slow) {
        reportNetworkError(net.reason);
      } else {
        stopCamera();
        setCameraStatus('scan_timeout');
        setCameraMessage(
          "Can't scan QR right now. Check lighting, hold the QR steady, or go to a better network area and tap Retry Scan."
        );
      }
    }, SCAN_WATCHDOG_TIMEOUT_MS);

    const scanFrame = async () => {
      if (!active || scanning) return;
      const video = videoRef.current;
      if (!video || video.readyState < HTMLMediaElement.HAVE_ENOUGH_DATA || video.videoWidth === 0) {
        return;
      }

      scanning = true;
      try {
        if (detector) {
          const codes = await detector.detect(video).catch(() => []);
          const matched = codes.find((c) => c.rawValue && c.rawValue.trim().length > 0);
          if (matched?.rawValue && active) {
            if (await handleDecodedString(matched.rawValue)) {
              active = false;
              return;
            }
          }
        }

        const canvas = canvasRef.current;
        if (canvas) {
          const maxDim = 640;
          const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
          const w = Math.max(1, Math.round(video.videoWidth * scale));
          const h = Math.max(1, Math.round(video.videoHeight * scale));
          if (canvas.width !== w) canvas.width = w;
          if (canvas.height !== h) canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const imageData = ctx.getImageData(0, 0, w, h);
            const result = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
            if (result?.data && active) {
              if (await handleDecodedString(result.data)) {
                active = false;
              }
            }
          }
        }
      } finally {
        scanning = false;
      }
    };

    const timer = window.setInterval(() => {
      void scanFrame();
    }, 180);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.clearTimeout(watchdogTimer);
    };
  }, [open, cameraStatus, handleDecodedString, stopCamera, reportNetworkError]);

  const handleToggleTorch = async () => {
    const next = !torchOn;
    setTorchOn(next);
    onFlashlightChange?.(next);

    const track = streamRef.current?.getVideoTracks()[0];
    if (track && torchSupported) {
      await track
        .applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
        .catch(() => undefined);
    }
  };

  const handleQrImageUpload = async (file: File | undefined) => {
    if (!file) return;
    setScanFeedback(null);
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = canvasRef.current ?? document.createElement('canvas');
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        setScanFeedback('Unable to process this image.');
        return;
      }
      ctx.drawImage(bitmap, 0, 0, w, h);

      if (typeof window !== 'undefined' && window.BarcodeDetector) {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const detected = await detector.detect(canvas).catch(() => []);
        const hit = detected.find((d) => d.rawValue);
        if (hit?.rawValue) {
          await handleDecodedString(hit.rawValue);
          return;
        }
      }

      const imgData = ctx.getImageData(0, 0, w, h);
      const result = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (result?.data) {
        await handleDecodedString(result.data);
        return;
      }

      setScanFeedback('No QR code detected in the selected image. Try a clearer photo.');
    } catch {
      setScanFeedback('Could not read the selected image file.');
    }
  };

  const handleManualSubmit = async () => {
    const parsed = parseUpiQrPayload(manualInput);
    if (!parsed) {
      setManualError('Enter a valid upi://pay?... link or UPI ID (e.g., shop@okaxis).');
      return;
    }
    const net = await checkNetworkQuality(3500);
    if (!net.ok || net.slow) {
      setManualError(net.reason ?? "Can't scan QR. Please go to a better network area.");
      return;
    }
    setManualError(null);
    setManualInput('');
    setManualOpen(false);
    stopCamera();
    onClose();
    onScanned(parsed);
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        stopCamera();
        onClose();
      }}
      titleId="qr-scanner-title"
      title="Scan UPI QR"
      subtitle="Point your camera at any BharatQR or UPI QR code"
      variant="sheet"
    >
      <div className="flex flex-col gap-gutter-md">
        {/* Live Camera Viewfinder */}
        <div
          className={`relative w-full aspect-square rounded-xl overflow-hidden bg-dark-surface-container-lowest border-2 transition-colors ${
            torchOn ? 'border-dark-primary shadow-[0_0_24px_rgba(189,194,255,0.22)]' : 'border-dark-outline-variant'
          }`}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'}`}
          />
          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

          {/* Corner Viewfinder Reticles */}
          {cameraStatus === 'active' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-10">
              <div className="relative w-full h-full">
                <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-dark-primary rounded-tl-md" />
                <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-dark-primary rounded-tr-md" />
                <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-dark-primary rounded-bl-md" />
                <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-dark-primary rounded-br-md" />
                <div className="absolute inset-x-3 top-1/2 h-0.5 bg-dark-primary/70 animate-pulse" />
              </div>
            </div>
          )}

          {/* Camera Status Overlays (Starting / Network Error / Timeout / Permission Denied / Error) */}
          {cameraStatus !== 'active' && (
            <div className="absolute inset-0 p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-md bg-dark-surface-container-low">
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center ${
                  cameraStatus === 'network_error' || cameraStatus === 'scan_timeout'
                    ? 'bg-dark-error-container text-dark-on-error-container'
                    : 'bg-dark-secondary-container text-dark-primary'
                }`}
              >
                <MaterialIcon
                  name={
                    cameraStatus === 'starting'
                      ? 'photo_camera'
                      : cameraStatus === 'network_error'
                        ? 'wifi_off'
                        : cameraStatus === 'scan_timeout'
                          ? 'qr_code_scanner'
                          : 'videocam_off'
                  }
                  className="text-headline-md"
                />
              </div>
              <div className="flex flex-col gap-1">
                <p className="font-headline text-title-md text-dark-on-surface">
                  {cameraStatus === 'starting'
                    ? 'Checking network & starting camera…'
                    : cameraStatus === 'network_error'
                      ? "Can't Scan QR"
                      : cameraStatus === 'scan_timeout'
                        ? 'Scan Timed Out'
                        : cameraStatus === 'denied'
                          ? 'Camera Access Blocked'
                          : 'Camera Unavailable'}
                </p>
                <p className="font-body text-body-md text-dark-on-surface-variant text-pretty">
                  {cameraMessage ?? 'Allow camera permission when prompted by your browser.'}
                </p>
              </div>
              {cameraStatus !== 'starting' && (
                <button
                  type="button"
                  onClick={() => setRetryToken((n) => n + 1)}
                  className="px-gutter-lg py-gutter-sm rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg hover:bg-dark-primary-container"
                >
                  {cameraStatus === 'network_error' || cameraStatus === 'scan_timeout'
                    ? 'Retry Scan'
                    : 'Retry Camera'}
                </button>
              )}
            </div>
          )}

          {/* Floating Viewfinder Controls */}
          {cameraStatus === 'active' && (
            <div className="absolute top-3 right-3 flex items-center gap-gutter-xs">
              <button
                type="button"
                aria-label={torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}
                aria-pressed={torchOn}
                onClick={() => void handleToggleTorch()}
                className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                  torchOn
                    ? 'bg-dark-primary text-dark-on-primary border-dark-primary'
                    : 'bg-dark-surface-container-lowest/80 text-dark-on-surface border-dark-outline-variant hover:bg-dark-surface-container'
                }`}
              >
                <MaterialIcon name={torchOn ? 'flashlight_off' : 'flashlight_on'} className="text-title-md" />
              </button>
              <button
                type="button"
                aria-label="Switch camera"
                onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                className="w-10 h-10 rounded-full bg-dark-surface-container-lowest/80 text-dark-on-surface border border-dark-outline-variant backdrop-blur-md flex items-center justify-center hover:bg-dark-surface-container"
              >
                <MaterialIcon name="cameraswitch" className="text-title-md" />
              </button>
            </div>
          )}
        </div>

        {scanFeedback && (
          <p className="font-body text-label-md text-dark-error text-center">{scanFeedback}</p>
        )}

        {/* Fallback Actions (Upload QR Photo or Type UPI ID — no preset contacts) */}
        <div className="grid grid-cols-2 gap-gutter-sm">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void handleQrImageUpload(file);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="py-gutter-sm px-gutter-md rounded-full bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface font-label text-label-md flex items-center justify-center gap-1.5 hover:border-dark-primary transition-colors"
          >
            <MaterialIcon name="image" className="text-title-md text-dark-primary" />
            <span>Upload QR</span>
          </button>

          <button
            type="button"
            onClick={() => setManualOpen((v) => !v)}
            className="py-gutter-sm px-gutter-md rounded-full bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface font-label text-label-md flex items-center justify-center gap-1.5 hover:border-dark-primary transition-colors"
          >
            <MaterialIcon name="keyboard" className="text-title-md text-dark-primary" />
            <span>{manualOpen ? 'Hide UPI input' : 'Enter UPI ID'}</span>
          </button>
        </div>

        {manualOpen && (
          <div className="rounded-md bg-dark-surface-container-low border border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-dark-on-surface">
                Enter UPI ID or upi://pay link
              </span>
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="merchant@okaxis or upi://pay?pa=..."
                className="w-full rounded-DEFAULT bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md text-dark-on-surface focus:border-dark-primary focus:outline-none"
              />
            </label>
            {manualError && <p className="text-label-md text-dark-error">{manualError}</p>}
            <button
              type="button"
              onClick={() => void handleManualSubmit()}
              className="w-full py-gutter-sm rounded-full bg-dark-primary text-dark-on-primary font-label text-label-lg hover:bg-dark-primary-container"
            >
              Continue to Pay
            </button>
          </div>
        )}

        {onManualPay && (
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
              onManualPay();
            }}
            className="text-center font-label text-label-md text-dark-on-surface-variant hover:text-dark-primary transition-colors"
          >
            Pay manually without scanning
          </button>
        )}
      </div>
    </ModalDialog>
  );
}
