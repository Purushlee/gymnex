import React, { useCallback, useEffect, useState } from 'react';
import { CalendarCheck2, CalendarOff, ChevronLeft, ChevronRight, Coffee, Flame, Trophy } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { StatCard } from '../../components/StatCard';
import { ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';

interface AttendanceResp {
  year: number;
  month: number;
  today: string;
  stats: {
    current_streak: number;
    longest_streak: number;
    total_present: number;
    total_leave: number;
    total_rest_days: number;
    attendance_percentage: number;
  };
  days: {
    date: string;
    day: number;
    status:
      | 'present'
      | 'leave'
      | 'rest_day'
      | 'unscheduled'
      | 'pending_verification'
      | 'checked_in'
      | 'no_show'
      | 'unscheduled_visit';
    is_today: boolean;
    is_future: boolean;
  }[];
}

const DAY_CLASS: Record<string, string> = {
  present: 'bg-[#079B59] text-white font-bold',
  pending_verification: 'bg-[#F59E0B] text-[#111827] font-bold',
  checked_in: 'bg-[#0284C7] text-white font-bold',
  leave: 'bg-[#DC2626] text-white font-bold',
  no_show: 'bg-[#EF4444] text-white font-bold',
  rest_day: 'bg-[#0EA5E9] text-white font-bold',
  unscheduled_visit: 'bg-[#2563EB] text-white font-bold',
  unscheduled: 'bg-[#F5F7FB] text-[#6B7280] border border-[#E5EAF0]',
};

export const MemberAttendance: React.FC = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [data, setData] = useState<AttendanceResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<AttendanceResp>(`/member/attendance?year=${year}&month=${month}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load attendance');
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    load();
  }, [load]);

  const shiftMonth = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setYear(y);
    setMonth(m);
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const firstWeekday = new Date(data.year, data.month - 1, 1).getDay();
  const monthLabel = new Date(data.year, data.month - 1, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance & Streaks"
        subtitle="Present is marked automatically when your assigned workout is verified. Rest days preserve your streak."
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard title="Current Streak" value={`${data.stats.current_streak}d`} icon={Flame} accent="amber" />
        <StatCard title="Longest Streak" value={`${data.stats.longest_streak}d`} icon={Trophy} accent="indigo" />
        <StatCard title="Total Present" value={data.stats.total_present} icon={CalendarCheck2} accent="emerald" />
        <StatCard title="Total Leave" value={data.stats.total_leave} icon={CalendarOff} accent="rose" />
        <StatCard
          title="Rest Days"
          value={data.stats.total_rest_days}
          subtitle={`Rate: ${data.stats.attendance_percentage}%`}
          icon={Coffee}
          accent="sky"
        />
      </div>

      <div className="gnx-card p-4 sm:p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-[#111827]">{monthLabel}</h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="gnx-btn-secondary p-2"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="gnx-btn-secondary p-2"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center text-[11px] sm:text-xs font-bold text-[#6B7280] mb-2">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {Array.from({ length: firstWeekday }).map((_, idx) => (
            <div key={`empty-${idx}`} />
          ))}
          {data.days.map((d) => (
            <div
              key={d.date}
              title={`${d.date}: ${d.status.replace('_', ' ')}`}
              className={`h-10 sm:h-12 flex flex-col items-center justify-center rounded-[10px] sm:rounded-[12px] text-xs transition ${
                DAY_CLASS[d.status]
              } ${d.is_today ? 'ring-2 ring-[#063B2E] ring-offset-2' : ''}`}
            >
              <span>{d.day}</span>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-3 sm:gap-4 text-xs text-[#6B7280] border-t border-[#E5EAF0] pt-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#079B59]" /> Present (Verified)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#F59E0B]" /> Pending Verification
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#DC2626]" /> Leave
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#0EA5E9]" /> Rest Day
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[#F5F7FB] border border-[#E5EAF0]" /> Unscheduled
          </span>
        </div>
      </div>
    </div>
  );
};
