import { create } from 'zustand';

export type FeedbackVariant = 'success' | 'error' | 'warning' | 'info' | 'danger';

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  variant: Exclude<FeedbackVariant, 'danger'>;
  duration: number;
}

export interface DialogDetailRow {
  label: string;
  value: string;
}

export interface DialogRequest {
  id: string;
  kind: 'alert' | 'confirm' | 'prompt';
  title: string;
  message?: string;
  variant: FeedbackVariant;
  details?: DialogDetailRow[];
  confirmText?: string;
  cancelText?: string;
  defaultValue?: string;
  placeholder?: string;
  inputType?: 'text' | 'password';
  minLength?: number;
  resolve?: (result: any) => void;
}

export interface ToastOptions {
  title: string;
  message?: string;
  variant?: Exclude<FeedbackVariant, 'danger'>;
  duration?: number;
}

export interface AlertOptions {
  title: string;
  message?: string;
  variant?: FeedbackVariant;
  details?: DialogDetailRow[];
  confirmText?: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  variant?: FeedbackVariant;
  details?: DialogDetailRow[];
  confirmText?: string;
  cancelText?: string;
}

export interface PromptOptions {
  title: string;
  message?: string;
  variant?: FeedbackVariant;
  defaultValue?: string;
  placeholder?: string;
  inputType?: 'text' | 'password';
  minLength?: number;
  confirmText?: string;
  cancelText?: string;
}

interface FeedbackState {
  toasts: ToastItem[];
  activeDialog: DialogRequest | null;
  showToast: (options: ToastOptions | string) => string;
  dismissToast: (id: string) => void;
  showAlert: (options: AlertOptions) => Promise<void>;
  showConfirm: (options: ConfirmOptions) => Promise<boolean>;
  showPrompt: (options: PromptOptions) => Promise<string | null>;
  closeDialog: (result: any) => void;
}

export const useFeedbackStore = create<FeedbackState>((set, get) => ({
  toasts: [],
  activeDialog: null,

  showToast: (options) => {
    const normalized: ToastOptions =
      typeof options === 'string' ? { title: options, variant: 'info' } : options;
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const duration = normalized.duration ?? 3600;

    const item: ToastItem = {
      id,
      title: normalized.title,
      message: normalized.message,
      variant: normalized.variant ?? 'info',
      duration,
    };

    set((state) => ({
      toasts: [...state.toasts.slice(-3), item], // keep max 4 stacked centered toasts
    }));

    if (duration > 0) {
      setTimeout(() => {
        get().dismissToast(id);
      }, duration);
    }

    return id;
  },

  dismissToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },

  showAlert: (options) => {
    return new Promise<void>((resolve) => {
      const existing = get().activeDialog;
      if (existing?.resolve) {
        existing.resolve(existing.kind === 'confirm' ? false : null);
      }

      set({
        activeDialog: {
          id: `dlg-${Date.now()}`,
          kind: 'alert',
          title: options.title,
          message: options.message,
          variant: options.variant ?? 'info',
          details: options.details,
          confirmText: options.confirmText ?? 'OK',
          resolve: () => resolve(),
        },
      });
    });
  },

  showConfirm: (options) => {
    return new Promise<boolean>((resolve) => {
      const existing = get().activeDialog;
      if (existing?.resolve) {
        existing.resolve(existing.kind === 'confirm' ? false : null);
      }

      set({
        activeDialog: {
          id: `dlg-${Date.now()}`,
          kind: 'confirm',
          title: options.title,
          message: options.message,
          variant: options.variant ?? 'warning',
          details: options.details,
          confirmText: options.confirmText ?? 'Confirm',
          cancelText: options.cancelText ?? 'Cancel',
          resolve: (res: boolean) => resolve(Boolean(res)),
        },
      });
    });
  },

  showPrompt: (options) => {
    return new Promise<string | null>((resolve) => {
      const existing = get().activeDialog;
      if (existing?.resolve) {
        existing.resolve(existing.kind === 'confirm' ? false : null);
      }

      set({
        activeDialog: {
          id: `dlg-${Date.now()}`,
          kind: 'prompt',
          title: options.title,
          message: options.message,
          variant: options.variant ?? 'info',
          defaultValue: options.defaultValue ?? '',
          placeholder: options.placeholder ?? '',
          inputType: options.inputType ?? 'text',
          minLength: options.minLength,
          confirmText: options.confirmText ?? 'Save',
          cancelText: options.cancelText ?? 'Cancel',
          resolve: (res: string | null) => resolve(res),
        },
      });
    });
  },

  closeDialog: (result) => {
    const dlg = get().activeDialog;
    set({ activeDialog: null });
    if (dlg?.resolve) {
      dlg.resolve(result);
    }
  },
}));
