import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

let nextToastId = 1;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, variant: ToastVariant = 'success') => {
      const id = nextToastId++;
      setToasts((prev) => [...prev, { id, message, variant }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="no-print fixed bottom-20 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none lg:bottom-5">
        {toasts.map((t) => {
          const styles = {
            success: 'border-[#16A34A]/25 bg-white text-[#111827] shadow-lg',
            error: 'border-[#DC2626]/30 bg-white text-[#111827] shadow-lg',
            warning: 'border-[#F59E0B]/30 bg-white text-[#111827] shadow-lg',
            info: 'border-[#2563EB]/25 bg-white text-[#111827] shadow-lg',
          }[t.variant];

          const icon = {
            success: <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />,
            error: <AlertCircle className="h-4 w-4 text-[#DC2626] shrink-0" />,
            warning: <AlertCircle className="h-4 w-4 text-[#F59E0B] shrink-0" />,
            info: <Info className="h-4 w-4 text-[#2563EB] shrink-0" />,
          }[t.variant];

          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center justify-between gap-3 rounded-[14px] border px-4 py-3 text-sm font-medium ${styles}`}
            >
              <div className="flex items-center gap-2.5">
                {icon}
                <span>{t.message}</span>
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="rounded-lg p-1 text-[#6B7280] hover:bg-[#F5F7FB] hover:text-[#111827]"
                aria-label="Close notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
