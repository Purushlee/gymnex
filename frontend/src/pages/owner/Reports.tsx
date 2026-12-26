import React, { useCallback, useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, ApiError } from '../../services/api';
import { GymTimeSlotOccupancy } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { formatCurrency, formatDate } from '../../utils/format';

interface ReportData {
  payment_summary: {
    total_approved_revenue: number;
    pending_verification_amount: number;
    approved_count: number;
    pending_count: number;
    rejected_count: number;
  };
  expiring_or_expired_subscriptions: {
    member_code: string;
    member_name: string;
    plan_name: string;
    end_date: string;
    status: string;
  }[];
  trainer_client_counts: {
    trainer_code: string;
    trainer_name: string;
    specialization?: string;
    active_clients: number;
    assigned_workouts?: number;
    completed_workouts?: number;
  }[];
  attendance_trends?: {
    date: string;
    present: number;
    leave: number;
    rest_day: number;
  }[];
  slot_utilization?: GymTimeSlotOccupancy[];
}

export const OwnerReports: React.FC = () => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await api.get<ReportData>(`/owner/reports${qs}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingState label="Generating analytics & reports..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Revenue analytics, attendance trends, trainer performance, slot utilization, and membership expiry."
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="gnx-input w-auto text-xs py-2"
              aria-label="Filter from date"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="gnx-input w-auto text-xs py-2"
              aria-label="Filter to date"
            />
            <button
              type="button"
              onClick={() => api.downloadCsv('/owner/reports?export=payments_csv', 'gymnex-payments-report.csv')}
              className="gnx-btn-primary px-4 py-2 text-xs"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
            <button type="button" onClick={() => window.print()} className="gnx-btn-secondary px-4 py-2 text-xs">
              <Printer className="h-4 w-4" />
              Print / PDF
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="gnx-card p-5">
          <p className="text-xs font-semibold uppercase text-[#6B7280]">Approved Revenue</p>
          <p className="mt-2 text-2xl font-bold text-[#079B59]">
            {formatCurrency(data.payment_summary.total_approved_revenue)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">{data.payment_summary.approved_count} transactions</p>
        </div>
        <div className="gnx-card p-5">
          <p className="text-xs font-semibold uppercase text-[#6B7280]">Pending Verification</p>
          <p className="mt-2 text-2xl font-bold text-[#F59E0B]">
            {formatCurrency(data.payment_summary.pending_verification_amount)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">{data.payment_summary.pending_count} awaiting review</p>
        </div>
        <div className="gnx-card p-5">
          <p className="text-xs font-semibold uppercase text-[#6B7280]">Rejected Payments</p>
          <p className="mt-2 text-2xl font-bold text-[#DC2626]">{data.payment_summary.rejected_count}</p>
        </div>
        <div className="gnx-card p-5">
          <p className="text-xs font-semibold uppercase text-[#6B7280]">Expiring / Expired</p>
          <p className="mt-2 text-2xl font-bold text-[#111827]">
            {data.expiring_or_expired_subscriptions.length}
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gnx-card p-5 min-w-0">
          <h2 className="text-base font-bold text-[#111827] mb-1">Attendance Trends (14 Days)</h2>
          <p className="text-xs text-[#6B7280] mb-4">Verified present vs leave counts</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.attendance_trends || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#6B7280' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6B7280' }} />
                <Tooltip />
                <Area type="monotone" dataKey="present" name="Present" stroke="#079B59" fill="#E4F7EC" />
                <Area type="monotone" dataKey="leave" name="Leave" stroke="#DC2626" fill="#FEE2E2" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="gnx-card p-5 min-w-0">
          <h2 className="text-base font-bold text-[#111827] mb-1">Slot Utilization Today</h2>
          <p className="text-xs text-[#6B7280] mb-4">Booked seats vs slot max capacity</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.slot_utilization || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF0" />
                <XAxis dataKey="start_time" tick={{ fontSize: 11, fill: '#6B7280' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6B7280' }} />
                <Tooltip />
                <Bar dataKey="bookings_count" name="Booked" fill="#079B59" radius={[6, 6, 0, 0]} />
                <Bar dataKey="max_capacity" name="Max Capacity" fill="#E5EAF0" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-3">Expiring & Expired Subscriptions (14 Days)</h2>
          {data.expiring_or_expired_subscriptions.length === 0 ? (
            <p className="text-sm text-[#6B7280]">No upcoming expiries.</p>
          ) : (
            <div className="divide-y divide-[#E5EAF0] text-sm">
              {data.expiring_or_expired_subscriptions.map((s, idx) => (
                <div key={idx} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-semibold text-[#111827]">{s.member_name}</p>
                    <p className="text-xs text-[#6B7280]">
                      {s.member_code} · {s.plan_name}
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={s.status} />
                    <p className="text-xs text-[#6B7280] mt-1">{formatDate(s.end_date)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-3">Trainer Performance & Client Load</h2>
          <div className="divide-y divide-[#E5EAF0] text-sm">
            {data.trainer_client_counts.map((t) => (
              <div key={t.trainer_code} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-semibold text-[#111827]">{t.trainer_name}</p>
                  <p className="text-xs text-[#6B7280]">
                    {t.trainer_code} · {t.specialization || 'General'}
                  </p>
                </div>
                <div className="text-right">
                  <span className="rounded-full bg-[#E4F7EC] px-3 py-1 text-xs font-bold text-[#063B2E]">
                    {t.active_clients} clients
                  </span>
                  {t.assigned_workouts !== undefined && (
                    <p className="text-[11px] text-[#6B7280] mt-1">
                      {t.completed_workouts}/{t.assigned_workouts} workouts done
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
