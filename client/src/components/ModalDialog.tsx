import { useEffect, useRef, type ReactNode } from 'react';
import { MaterialIcon } from './MaterialIcon';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  title: string;
  subtitle?: string;
  variant?: 'center' | 'sheet';
  children: ReactNode;
}

export function ModalDialog({
  open,
  onClose,
  titleId,
  title,
  subtitle,
  variant = 'sheet',
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light-dismiss for browsers without native `closedby="any"`
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const positionClasses =
    variant === 'sheet'
      ? 'm-0 mt-auto mx-auto w-full max-w-[390px] rounded-t-xl rounded-b-none'
      : 'm-auto w-[calc(100%-32px)] max-w-[358px] rounded-xl';

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className={`${positionClasses} bg-dark-surface-container-lowest text-dark-on-surface border border-dark-outline-variant p-gutter-xl shadow-2xl`}
    >
      <div className="flex flex-col gap-gutter-lg">
        <div className="flex items-start justify-between gap-gutter-md">
          <div>
            <h1 id={titleId} className="font-headline text-headline-md text-dark-on-surface">
              {title}
            </h1>
            {subtitle && (
              <p className="font-body text-body-md text-dark-on-surface-variant mt-gutter-xs">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-gutter-xs rounded-full text-dark-on-surface-variant hover:bg-dark-surface-container hover:text-dark-on-surface transition-colors duration-state-change"
          >
            <MaterialIcon name="close" className="text-title-md" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
