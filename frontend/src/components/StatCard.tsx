import React from 'react';
import { LucideIcon, TrendingDown, TrendingUp } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  accent?: 'emerald' | 'indigo' | 'amber' | 'rose' | 'sky';
  trend?: {
    value: string;
    positive?: boolean;
  };
}

const ACCENT_MAP = {
  emerald: 'bg-[#E4F7EC] text-[#079B59]',
  indigo: 'bg-[#EFF6FF] text-[#2563EB]',
  amber: 'bg-[#FEF3C7] text-[#D97706]',
  rose: 'bg-[#FEE2E2] text-[#DC2626]',
  sky: 'bg-[#E0F2FE] text-[#0284C7]',
};

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'emerald',
  trend,
}) => {
  return (
    <div className="gnx-card gnx-card-hover p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">{title}</p>
          <div className="mt-2 flex items-baseline gap-2.5 flex-wrap">
            <p className="text-2xl font-bold tracking-tight text-[#111827]">{value}</p>
            {trend && (
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  trend.positive !== false
                    ? 'bg-[#E4F7EC] text-[#079B59]'
                    : 'bg-[#FEE2E2] text-[#DC2626]'
                }`}
              >
                {trend.positive !== false ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {trend.value}
              </span>
            )}
          </div>
          {subtitle && <p className="mt-1.5 text-xs text-[#6B7280]">{subtitle}</p>}
        </div>
        <div className={`rounded-[14px] p-2.5 shrink-0 ${ACCENT_MAP[accent]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
};
