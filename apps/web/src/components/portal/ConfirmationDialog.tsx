import { AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';

interface ConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  isLoading?: boolean;
}

export function ConfirmationDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  isLoading = false,
}: ConfirmationDialogProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          {variant === 'danger' && (
            <div className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
          )}
          <p className="text-sm leading-relaxed text-slate-600">{description}</p>
        </div>

        <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
          <SecondaryButton size="sm" onClick={onClose} disabled={isLoading}>
            {cancelLabel}
          </SecondaryButton>
          {variant === 'danger' ? (
            <button
              type="button"
              onClick={onConfirm}
              disabled={isLoading}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-rose-600 px-3.5 text-sm font-medium text-white shadow-subtle transition-colors hover:bg-rose-700 disabled:opacity-60"
            >
              {isLoading ? 'Processing...' : confirmLabel}
            </button>
          ) : (
            <PrimaryButton size="sm" onClick={onConfirm} isLoading={isLoading}>
              {confirmLabel}
            </PrimaryButton>
          )}
        </div>
      </div>
    </Modal>
  );
}
