import React, { useState, useEffect, useRef } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Info,
  X,
} from 'lucide-react';
import {
  useFeedbackStore,
  type DialogRequest,
  type FeedbackVariant,
} from '../../store/useFeedbackStore';

const VariantIcon: React.FC<{ variant: FeedbackVariant; className?: string }> = ({
  variant,
  className = 'w-5 h-5',
}) => {
  switch (variant) {
    case 'success':
      return <CheckCircle2 className={className} />;
    case 'error':
    case 'danger':
      return <AlertOctagon className={className} />;
    case 'warning':
      return <AlertTriangle className={className} />;
    default:
      return <Info className={className} />;
  }
};

function getToastStyles(variant: Exclude<FeedbackVariant, 'danger'>) {
  switch (variant) {
    case 'success':
      return {
        border: 'border-emerald-200/90 shadow-emerald-900/10',
        badge: 'bg-emerald-50 text-emerald-600 border-emerald-200/80',
        title: 'text-slate-900',
      };
    case 'error':
      return {
        border: 'border-rose-200/90 shadow-rose-900/10',
        badge: 'bg-rose-50 text-rose-600 border-rose-200/80',
        title: 'text-rose-950',
      };
    case 'warning':
      return {
        border: 'border-amber-200/90 shadow-amber-900/10',
        badge: 'bg-amber-50 text-amber-600 border-amber-200/80',
        title: 'text-slate-900',
      };
    default:
      return {
        border: 'border-teal-200/90 shadow-teal-900/10',
        badge: 'bg-teal-50 text-[#3FA9A8] border-teal-200/80',
        title: 'text-slate-900',
      };
  }
}

function getDialogStyles(variant: FeedbackVariant, kind: DialogRequest['kind']) {
  if (variant === 'danger' || variant === 'error') {
    return {
      iconBg: 'bg-rose-50 text-rose-600 border-rose-200',
      primaryBtn: 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white shadow-sm',
      headerTint: 'bg-gradient-to-b from-rose-50/70 to-white',
    };
  }
  if (variant === 'warning') {
    return {
      iconBg: 'bg-amber-50 text-amber-600 border-amber-200',
      primaryBtn: 'bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white shadow-sm',
      headerTint: 'bg-gradient-to-b from-amber-50/70 to-white',
    };
  }
  if (variant === 'success') {
    return {
      iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-200',
      primaryBtn: 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white shadow-sm',
      headerTint: 'bg-gradient-to-b from-emerald-50/60 to-white',
    };
  }
  return {
    iconBg: kind === 'confirm' ? 'bg-teal-50 text-[#3FA9A8] border-teal-200' : 'bg-teal-50 text-[#3FA9A8] border-teal-200',
    primaryBtn: 'bg-[#3FA9A8] hover:bg-[#349695] active:bg-[#2A7978] text-white shadow-sm',
    headerTint: 'bg-gradient-to-b from-teal-50/60 to-white',
  };
}

const DialogModalContent: React.FC<{
  dialog: DialogRequest;
  onClose: (result: unknown) => void;
}> = ({ dialog, onClose }) => {
  const [inputValue, setInputValue] = useState(dialog.defaultValue ?? '');
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  const styles = getDialogStyles(dialog.variant, dialog.kind);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (dialog.kind === 'prompt') {
        inputRef.current?.focus();
        inputRef.current?.select();
      } else {
        confirmBtnRef.current?.focus();
      }
    }, 25);
    return () => clearTimeout(timer);
  }, [dialog.kind]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose(dialog.kind === 'confirm' ? false : dialog.kind === 'prompt' ? null : undefined);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dialog.kind, onClose]);

  const handleConfirm = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (dialog.kind === 'prompt') {
      const trimmed = inputValue.trim();
      if (dialog.minLength && trimmed.length < dialog.minLength) {
        setValidationError(`Please enter at least ${dialog.minLength} characters.`);
        return;
      }
      onClose(inputValue);
      return;
    }
    if (dialog.kind === 'confirm') {
      onClose(true);
      return;
    }
    onClose(undefined);
  };

  const handleCancel = () => {
    onClose(dialog.kind === 'confirm' ? false : dialog.kind === 'prompt' ? null : undefined);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-dialog-title"
      className="fixed inset-0 z-[105] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150 font-sans select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
    >
      <form
        onSubmit={handleConfirm}
        className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200/90 overflow-hidden text-left animate-in zoom-in-95 duration-150"
      >
        {/* Top Header Section */}
        <div className={`px-6 pt-6 pb-4 ${styles.headerTint} relative`}>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Close dialog"
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 hover:bg-slate-100 p-1.5 rounded-full transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-3.5 pr-6">
            <div
              className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 shadow-2xs ${styles.iconBg}`}
            >
              {dialog.kind === 'confirm' && dialog.variant === 'info' ? (
                <HelpCircle className="w-5 h-5" />
              ) : (
                <VariantIcon variant={dialog.variant} className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0 pt-0.5">
              <h3 id="global-dialog-title" className="text-base font-bold text-slate-900 leading-snug">
                {dialog.title}
              </h3>
              {dialog.message && (
                <p className="text-xs text-slate-600 mt-1 leading-relaxed whitespace-pre-line">
                  {dialog.message}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Optional Structured Details Block */}
        {dialog.details && dialog.details.length > 0 && (
          <div className="px-6 pb-4">
            <div className="bg-slate-50/90 rounded-2xl border border-slate-200/80 divide-y divide-slate-200/60 px-4 py-1 text-xs">
              {dialog.details.map((row) => (
                <div key={row.label} className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-500 font-medium">{row.label}</span>
                  <span className="font-semibold text-slate-900 text-right">{row.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Prompt Input Field */}
        {dialog.kind === 'prompt' && (
          <div className="px-6 pb-4 space-y-1.5">
            <input
              ref={inputRef}
              type={dialog.inputType ?? 'text'}
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={dialog.placeholder}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3FA9A8]/30 focus:border-[#3FA9A8] focus:bg-white transition-all"
            />
            {validationError && (
              <p className="text-[11px] font-semibold text-rose-600 pl-1">{validationError}</p>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
          {dialog.kind !== 'alert' && (
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-semibold transition cursor-pointer"
            >
              {dialog.cancelText ?? 'Cancel'}
            </button>
          )}
          <button
            ref={confirmBtnRef}
            type="submit"
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer active:scale-[0.98] ${styles.primaryBtn}`}
          >
            {dialog.confirmText ?? 'OK'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const GlobalFeedbackHost: React.FC = () => {
  const { toasts, dismissToast, activeDialog, closeDialog } = useFeedbackStore();

  return (
    <>
      {/* Centered Floating Toast Container */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-5 left-1/2 -translate-x-1/2 z-[110] flex flex-col items-center gap-2.5 w-full max-w-md px-4 pointer-events-none font-sans select-none"
          data-purpose="centered-toast-container"
        >
          {toasts.map((toast) => {
            const styles = getToastStyles(toast.variant);
            return (
              <div
                key={toast.id}
                role="status"
                className={`pointer-events-auto w-full bg-white/95 backdrop-blur-md border ${styles.border} rounded-2xl px-4 py-3 shadow-xl flex items-center gap-3 animate-in fade-in slide-in-from-top-3 duration-200`}
              >
                <div
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${styles.badge}`}
                >
                  <VariantIcon variant={toast.variant} className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 text-left">
                  <p className={`text-xs font-bold leading-tight ${styles.title}`}>{toast.title}</p>
                  {toast.message && (
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{toast.message}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Global Alert / Confirm / Prompt Dialog Modal */}
      {activeDialog && (
        <DialogModalContent
          key={activeDialog.id}
          dialog={activeDialog}
          onClose={closeDialog}
        />
      )}
    </>
  );
};
