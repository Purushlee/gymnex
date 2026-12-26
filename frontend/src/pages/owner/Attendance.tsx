import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarCheck2, CalendarOff, Coffee, LogIn, LogOut, Users } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { SearchBar } from '../../components/SearchBar';
import { DataTable, ColumnDef } from '../../components/DataTable';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { formatDateTime } from '../../utils/format';

interface AttendanceRecord {
  member_id: number;
  member_code: string;
  member_name: string;
  phone?: string | null;
  date: string;
  status: string;
  notes?: string | null;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
  duration_minutes?: number | null;
  checkin_method?: string | null;
}

interface AttendanceOverview {
  date: string;
  summary: {
    present: number;
    leave: number;
    rest_day: number;
    unscheduled: number;
  };
  checkin_summary?: {
    total_checkins: number;
    checked_out: number;
    currently_inside: number;
  };
  records: AttendanceRecord[];
}

export const OwnerAttendance: React.FC = () => {
  const [targetDate, setTargetDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [data, setData] = useState<AttendanceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<AttendanceOverview>(`/owner/attendance?target_date=${targetDate}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load attendance');
    } finally {
      setLoading(false);
    }
  }, [targetDate]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.records || []).filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q) {
        return r.member_name.toLowerCase().includes(q) || r.member_code.toLowerCase().includes(q);
      }
      return true;
    });
  }, [data, search, statusFilter]);

  const columns: ColumnDef<AttendanceRecord>[] = [
    {
      key: 'member_code',
      header: 'Member ID',
      sortable: true,
      sortValue: (r) => r.member_code,
      render: (r) => <span className="font-mono text-xs font-bold text-[#063B2E]">{r.member_code}</span>,
    },
    {
      key: 'member_name',
      header: 'Member Name',
      sortable: true,
      sortValue: (r) => r.member_name.toLowerCase(),
      render: (r) => (
        <div>
          <p className="font-semibold text-[#111827]">{r.member_name}</p>
          <p className="text-[11px] text-[#6B7280]">{r.phone || '—'}</p>
        </div>
      ),
    },
    {
      key: 'checked_in_at',
      header: 'Check-in Time',
      render: (r) => (
        <span className="text-xs text-[#4B5563]">
          {r.checked_in_at ? formatDateTime(r.checked_in_at) : '—'}
        </span>
      ),
    },
    {
      key: 'checked_out_at',
      header: 'Check-out Time',
      render: (r) => (
        <span className="text-xs text-[#4B5563]">
          {r.checked_out_at ? formatDateTime(r.checked_out_at) : r.checked_in_at ? 'Inside Gym' : '—'}
        </span>
      ),
    },
    {
      key: 'duration_minutes',
      header: 'Duration',
      render: (r) => (
        <span className="text-xs font-medium text-[#111827]">
          {r.duration_minutes !== null && r.duration_minutes !== undefined ? `${r.duration_minutes} min` : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <StatusBadge status={r.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Management"
        subtitle="Real-time QR check-ins, check-outs, floor presence, and verified workout attendance."
        actions={
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="gnx-input w-auto text-xs py-2"
          />
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {loading ? (
        <LoadingState label="Loading attendance records..." />
      ) : data ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            <StatCard
              title="Today's Check-ins"
              value={data.checkin_summary?.total_checkins ?? 0}
              icon={LogIn}
              accent="indigo"
            />
            <StatCard
              title="Check-outs"
              value={data.checkin_summary?.checked_out ?? 0}
              icon={LogOut}
              accent="sky"
            />
            <StatCard
              title="Inside Gym Now"
              value={data.checkin_summary?.currently_inside ?? 0}
              icon={Users}
              accent="emerald"
            />
            <StatCard title="Verified Present" value={data.summary.present} icon={CalendarCheck2} accent="emerald" />
            <StatCard title="Leave" value={data.summary.leave} icon={CalendarOff} accent="rose" />
            <StatCard title="Rest Day" value={data.summary.rest_day} icon={Coffee} accent="sky" />
          </div>

          <div className="gnx-card p-4">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search member name or code..."
              rightSlot={
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="gnx-input w-auto text-xs py-2"
                >
                  <option value="all">All Statuses</option>
                  <option value="present">Present</option>
                  <option value="leave">Leave</option>
                  <option value="rest_day">Rest Day</option>
                  <option value="unscheduled">Unscheduled</option>
                </select>
              }
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState title="No attendance records match this filter" />
          ) : (
            <DataTable data={filtered} columns={columns} rowKey={(r) => r.member_id} pageSize={12} />
          )}
        </>
      ) : null}
    </div>
  );
};
