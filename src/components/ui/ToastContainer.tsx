import React from 'react';
import { CheckCircle2, XCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const dismiss = useAppStore((s) => s.dismissToast);

  if (!toasts.length) return null;

  return (
    <div className="no-print fixed right-4 bottom-4 z-[60] flex w-full max-w-sm flex-col gap-2 pointer-events-none">
      {toasts.map((t) => {
        const Icon =
          t.variant === 'success'
            ? CheckCircle2
            : t.variant === 'error'
            ? XCircle
            : t.variant === 'warning'
            ? AlertTriangle
            : Info;
        const border =
          t.variant === 'success'
            ? 'border-lime-500/50'
            : t.variant === 'error'
            ? 'border-rose-500/50'
            : t.variant === 'warning'
            ? 'border-amber-500/50'
            : 'border-cobalt-500/50';
        const iconColor =
          t.variant === 'success'
            ? 'text-lime-600 dark:text-lime-400'
            : t.variant === 'error'
            ? 'text-rose-600 dark:text-rose-400'
            : t.variant === 'warning'
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-cobalt-600 dark:text-cobalt-400';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border ${border} bg-white px-3.5 py-3 shadow-lg dark:bg-graphite-800`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-graphite-900 dark:text-white">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {t.description}
                </p>
              )}
            </div>
            <button
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
