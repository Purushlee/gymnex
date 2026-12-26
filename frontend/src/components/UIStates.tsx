import React from 'react';
import { AlertCircle, CheckCircle2, Inbox } from 'lucide-react';

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading data...' }) => (
  <div className="space-y-4">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="gnx-card p-5 animate-pulse">
          <div className="h-3 w-24 rounded bg-[#E5EAF0]" />
          <div className="mt-3 h-7 w-20 rounded bg-[#E5EAF0]" />
          <div className="mt-2 h-3 w-32 rounded bg-[#F1F5F9]" />
        </div>
      ))}
    </div>
    <div className="gnx-card p-8 flex flex-col items-center justify-center text-[#6B7280]">
      <div className="h-8 w-8 rounded-full border-[3px] border-[#079B59] border-t-transparent animate-spin" />
      <p className="mt-3 text-sm font-medium">{label}</p>
    </div>
  </div>
);

export const SkeletonTable: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="gnx-card p-5 space-y-3 animate-pulse">
    <div className="h-4 w-48 rounded bg-[#E5EAF0]" />
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="h-10 w-full rounded-[10px] bg-[#F5F7FB]" />
    ))}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="gnx-card flex flex-col items-center justify-center border-dashed px-6 py-12 text-center">
    <div className="rounded-full bg-[#E4F7EC] p-3.5 text-[#079B59]">
      <Inbox className="h-6 w-6" />
    </div>
    <h3 className="mt-3 text-base font-semibold text-[#111827]">{title}</h3>
    {description && <p className="mt-1 max-w-md text-sm text-[#6B7280]">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorBanner: React.FC<{ message: string | null | undefined; onDismiss?: () => void }> = ({
  message,
  onDismiss,
}) => {
  if (!message) return null;
  return (
    <div className="flex items-start justify-between gap-3 rounded-[14px] border border-[#DC2626]/25 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="text-xs font-semibold text-[#DC2626] hover:underline">
          Dismiss
        </button>
      )}
    </div>
  );
};

export const SuccessBanner: React.FC<{ message: string | null | undefined; onDismiss?: () => void }> = ({
  message,
  onDismiss,
}) => {
  if (!message) return null;
  return (
    <div className="flex items-start justify-between gap-3 rounded-[14px] border border-[#16A34A]/25 bg-[#E4F7EC] px-4 py-3 text-sm font-medium text-[#063B2E]">
      <div className="flex items-start gap-2.5">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#079B59]" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="text-xs font-semibold text-[#079B59] hover:underline">
          Dismiss
        </button>
      )}
    </div>
  );
};

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-[#111827]">{title}</h1>
      {subtitle && <p className="mt-0.5 text-sm text-[#6B7280]">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);
