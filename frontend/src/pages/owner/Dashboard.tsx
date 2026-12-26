import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  Clock,
  Dumbbell,
  IndianRupee,
  UserCheck,
  Users,
} from 'lucide-react';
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
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/format';

interface DashboardData {
  metrics: {
    total_members: number;
    active_members: number;
    expired_memberships: number;
    total_trainers: number;
    total_trainers_all?: number;
    pending_payments: number;
    monthly_revenue: number;
    previous_month_revenue?: number;
    revenue_growth_pct?: number;
    member_growth_pct?: number;
    today_checkins?: number;
    yesterday_checkins?: number;
  };
  live_occupancy?: {
    current_inside: number;
    max_capacity: number;
    occupancy_pct: number;
    available_capacity: number;
    crowd_status: string;
  };
  today_schedule?: GymTimeSlotOccupancy[];
  charts: {
    monthly_revenue: { month: string; revenue: number }[];
    registrations: { month: string; registrations: number }[];
    membership_status: { name: string; value: number }[];
    payment_status: { name: string; value: number }[];
    attendance_trend?: { label: string; present: number; leave: number; checkins: number }[];
  };
  recent_registrations: {
    id: number;
    member_code: string;
    full_name: string;
    phone?: string;
    fitness_goal?: string;
    created_at: string;
  }[];
  upcoming_expiries: {
    subscription_id: number;
    member_id: number;
    member_code: string;
    member_name: string;
    plan_name: string;
    end_date: string;
    days_remaining: number;
  }[];
  recent_activity?: {
    type: string;
    title: string;
    subtitle: string;
    timestamp: string;
    link: string;
  }[];
}

const RANGE_OPTIONS = [
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: '90d', label: '90D' },
  { key: '1y', label: '1Y' },
] as const;

export const OwnerDashboard: React.FC = () => {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | '1y'>('30d');
  const [attMode, setAttMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (selectedRange: string) => {
    setError(null);
    try {
      const res = await api.get<DashboardData>(`/owner/dashboard?range=${selectedRange}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(range);
  }, [range, loadDashboard]);

  const chartAttendance = useMemo(() => {
    const raw = data?.charts.attendance_trend || [];
    if (attMode === 'daily' || raw.length <= 7) return raw;
    if (attMode === 'weekly') {
      const grouped: { label: string; present: number; leave: number; checkins: number }[] = [];
      for (let i = 0; i < raw.length; i += 7) {
        const slice = raw.slice(i, i + 7);
        grouped.push({
          label: `${slice[0].label}`,
          present: slice.reduce((acc, x) => acc + x.present, 0),
          leave: slice.reduce((acc, x) => acc + x.leave, 0),
          checkins: slice.reduce((acc, x) => acc + x.checkins, 0),
        });
      }
      return grouped;
    }
    return raw;
  }, [data, attMode]);

  if (loading) return <LoadingState label="Loading gym overview..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const { metrics, live_occupancy, today_schedule = [], charts, upcoming_expiries, recent_activity = [] } = data;
  const occ = live_occupancy || {
    current_inside: 0,
    max_capacity: 50,
    occupancy_pct: 0,
    available_capacity: 50,
    crowd_status: 'Low',
  };
  const checkinDelta = (metrics.today_checkins ?? 0) - (metrics.yesterday_checkins ?? 0);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="gnx-card p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-r from-[#063B2E] via-[#063B2E] to-[#079B59] text-white border-0">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#E4F7EC]">
            <Activity className="h-3.5 w-3.5 text-[#16B86A]" />
            Live Gym Operations
          </span>
          <h1 className="mt-2.5 text-2xl sm:text-3xl font-extrabold tracking-tight">
            Welcome back, Gym Owner!
          </h1>
          <p className="mt-1 text-sm text-[#E4F7EC]/85">
            Here&apos;s what&apos;s happening at your gym today.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {metrics.pending_payments > 0 && (
            <Link
              to="/owner/payments"
              className="inline-flex items-center gap-2 rounded-[12px] bg-[#F59E0B] px-4 py-2.5 text-xs font-bold text-[#111827] hover:bg-[#D97706] hover:text-white transition"
            >
              <Clock className="h-4 w-4" />
              Verify Pending Payments ({metrics.pending_payments})
            </Link>
          )}
          <Link
            to="/owner/members"
            className="inline-flex items-center gap-2 rounded-[12px] bg-white px-4 py-2.5 text-xs font-bold text-[#063B2E] hover:bg-[#E4F7EC] transition"
          >
            <Users className="h-4 w-4" />
            Manage Members
          </Link>
        </div>
      </div>

      {/* 4 Core Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Active Members"
          value={metrics.active_members}
          subtitle={`${metrics.total_members} total registered · ${metrics.expired_memberships} inactive`}
          icon={Users}
          accent="emerald"
          trend={
            metrics.member_growth_pct !== undefined
              ? {
                  value: `${metrics.member_growth_pct >= 0 ? '+' : ''}${metrics.member_growth_pct}%`,
                  positive: metrics.member_growth_pct >= 0,
                }
              : undefined
          }
        />

        <StatCard
          title="Trainers"
          value={`${metrics.total_trainers} / ${metrics.total_trainers_all ?? metrics.total_trainers}`}
          subtitle={`${metrics.total_trainers} active coaches available`}
          icon={UserCheck}
          accent="sky"
        />

        <StatCard
          title="Today's Check-ins"
          value={metrics.today_checkins ?? 0}
          subtitle={`Yesterday: ${metrics.yesterday_checkins ?? 0} (${checkinDelta >= 0 ? '+' : ''}${checkinDelta} vs yesterday)`}
          icon={CalendarCheck2}
          accent="indigo"
          trend={{
            value: `${checkinDelta >= 0 ? '+' : ''}${checkinDelta}`,
            positive: checkinDelta >= 0,
          }}
        />

        <StatCard
          title="Monthly Revenue"
          value={formatCurrency(metrics.monthly_revenue)}
          subtitle={`Prev month: ${formatCurrency(metrics.previous_month_revenue ?? 0)}`}
          icon={IndianRupee}
          accent="emerald"
          trend={
            metrics.revenue_growth_pct !== undefined
              ? {
                  value: `${metrics.revenue_growth_pct >= 0 ? '+' : ''}${metrics.revenue_growth_pct}%`,
                  positive: metrics.revenue_growth_pct >= 0,
                }
              : undefined
          }
        />
      </div>

      {/* Attendance Analytics + Live Gym Occupancy */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="gnx-card p-5 xl:col-span-2 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#111827]">Attendance Analytics</h2>
              <p className="text-xs text-[#6B7280]">Check-ins, verified workouts, and leave trends</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-[10px] border border-[#E5EAF0] bg-[#F5F7FB] p-0.5 text-xs">
                {(['daily', 'weekly', 'monthly'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAttMode(m)}
                    className={`rounded-[8px] px-2.5 py-1 font-semibold capitalize transition ${
                      attMode === m ? 'bg-white text-[#111827] shadow-xs' : 'text-[#6B7280]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded-[10px] border border-[#E5EAF0] bg-[#F5F7FB] p-0.5 text-xs">
                {RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setRange(opt.key)}
                    className={`rounded-[8px] px-2.5 py-1 font-semibold transition ${
                      range === opt.key ? 'bg-[#079B59] text-white' : 'text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartAttendance}>
                <defs>
                  <linearGradient id="gnxPresentGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#079B59" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#079B59" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6B7280' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6B7280' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: '#E5EAF0',
                    boxShadow: '0 8px 24px rgba(6,59,46,0.08)',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="present"
                  name="Verified Present"
                  stroke="#079B59"
                  strokeWidth={2.2}
                  fill="url(#gnxPresentGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="checkins"
                  name="QR Check-ins"
                  stroke="#2563EB"
                  strokeWidth={2}
                  fillOpacity={0}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live Gym Occupancy */}
        <div className="gnx-card p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111827]">Live Gym Occupancy</h2>
              <StatusBadge status={occ.crowd_status} />
            </div>
            <p className="mt-1 text-xs text-[#6B7280]">Real-time floor count from QR check-ins</p>

            <div className="mt-5 flex items-end justify-between">
              <div>
                <p className="text-4xl font-extrabold text-[#063B2E]">{occ.current_inside}</p>
                <p className="text-xs text-[#6B7280]">Members currently inside</p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-[#079B59]">{occ.occupancy_pct}%</p>
                <p className="text-xs text-[#6B7280]">of {occ.max_capacity} max capacity</p>
              </div>
            </div>

            <div className="mt-4 h-3 w-full rounded-full bg-[#F5F7FB] overflow-hidden border border-[#E5EAF0]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#079B59] to-[#16B86A] transition-all duration-300"
                style={{ width: `${occ.occupancy_pct}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-[14px] bg-[#F5F7FB] p-3.5 text-xs">
              <div>
                <span className="text-[#6B7280]">Available Capacity</span>
                <p className="mt-0.5 text-base font-bold text-[#111827]">{occ.available_capacity} spots</p>
              </div>
              <div>
                <span className="text-[#6B7280]">Crowd Level</span>
                <p className="mt-0.5 text-base font-bold text-[#079B59]">{occ.crowd_status}</p>
              </div>
            </div>
          </div>

          <Link
            to="/owner/schedule"
            className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-[12px] border border-[#E5EAF0] px-4 py-2.5 text-xs font-semibold text-[#111827] hover:bg-[#F5F7FB] transition"
          >
            Open Slot & Crowd Manager
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Membership Renewals + Today's Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gnx-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="rounded-[10px] bg-[#FEF3C7] p-2 text-[#D97706]">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#111827]">Membership Renewals</h2>
                <p className="text-xs text-[#6B7280]">
                  {upcoming_expiries.length} expiring in 7 days · {metrics.expired_memberships} expired
                </p>
              </div>
            </div>
            <Link to="/owner/subscriptions" className="text-xs font-semibold text-[#079B59] hover:underline">
              View All
            </Link>
          </div>

          {upcoming_expiries.length === 0 ? (
            <EmptyState
              title="All active renewals healthy"
              description="No member subscriptions are expiring within the next 7 days."
            />
          ) : (
            <div className="divide-y divide-[#E5EAF0]">
              {upcoming_expiries.map((item) => (
                <div key={item.subscription_id} className="flex items-center justify-between py-3 gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#111827]">{item.member_name}</p>
                    <p className="text-xs text-[#6B7280]">
                      {item.member_code} · {item.plan_name} · Ends {formatDate(item.end_date)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-bold text-[#B45309]">
                      {item.days_remaining}d left
                    </span>
                    <Link
                      to={`/owner/members/${item.member_id}`}
                      className="gnx-btn-secondary px-2.5 py-1 text-xs"
                    >
                      View Details
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="gnx-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="rounded-[10px] bg-[#E4F7EC] p-2 text-[#079B59]">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#111827]">Today&apos;s Schedule</h2>
                <p className="text-xs text-[#6B7280]">Session timings, trainers & available slots</p>
              </div>
            </div>
            <Link to="/owner/schedule" className="text-xs font-semibold text-[#079B59] hover:underline">
              Manage Slots
            </Link>
          </div>

          {today_schedule.length === 0 ? (
            <EmptyState title="No active time slots" description="Configure gym time slots in Slot Booking." />
          ) : (
            <div className="space-y-2.5">
              {today_schedule.slice(0, 5).map((slot) => (
                <div
                  key={slot.id}
                  className="flex items-center justify-between rounded-[12px] border border-[#E5EAF0] bg-[#F5F7FB]/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#111827] truncate">{slot.label}</p>
                    <p className="text-[#6B7280]">
                      {slot.start_time} – {slot.end_time} · {slot.trainer_name || 'Open Gym Floor'}
                    </p>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <span className="font-bold text-[#079B59]">
                      {slot.available_spots} / {slot.max_capacity} free
                    </span>
                    <div className="mt-0.5">
                      <StatusBadge status={slot.expected_crowd} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Revenue Chart + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gnx-card p-5 min-w-0">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#111827]">Monthly Revenue (INR)</h2>
              <p className="text-xs text-[#6B7280]">Approved collections over the last 6 months</p>
            </div>
            <Link to="/owner/reports" className="text-xs font-semibold text-[#079B59] hover:underline">
              Full Reports
            </Link>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthly_revenue}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#6B7280' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                <Tooltip formatter={(val: number) => formatCurrency(val)} />
                <Bar dataKey="revenue" fill="#079B59" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="gnx-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#111827]">Recent Activity</h2>
              <p className="text-xs text-[#6B7280]">New members, payments, workouts & check-ins</p>
            </div>
            <Link to="/notifications" className="text-xs font-semibold text-[#079B59] hover:underline">
              Notifications
            </Link>
          </div>

          {recent_activity.length === 0 ? (
            <p className="text-sm text-[#6B7280] py-4">No recent activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#E5EAF0]">
              {recent_activity.slice(0, 6).map((act, idx) => (
                <Link
                  key={`${act.type}-${idx}`}
                  to={act.link}
                  className="flex items-center justify-between gap-3 py-2.5 hover:bg-[#F5F7FB] rounded-[10px] px-2 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="rounded-[10px] bg-[#E4F7EC] p-2 text-[#079B59] shrink-0">
                      <Dumbbell className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#111827]">{act.title}</p>
                      <p className="truncate text-[11px] text-[#6B7280]">{act.subtitle}</p>
                    </div>
                  </div>
                  <span className="text-[11px] text-[#6B7280] shrink-0">
                    {formatDateTime(act.timestamp)}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
