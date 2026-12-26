import React, { useCallback, useEffect, useState } from 'react';
import { CalendarOff, Plus, QrCode, Trash2, Users, XCircle } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { GymTimeSlotOccupancy } from '../../types';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState, ErrorBanner, LoadingState, PageHeader, SuccessBanner } from '../../components/UIStates';
import { formatDate, formatDateTime } from '../../utils/format';

interface OccupancyResp {
  date: string;
  is_holiday: boolean;
  holiday_reason?: string | null;
  total_current_occupancy: number;
  slots: GymTimeSlotOccupancy[];
  checkins: {
    id: number;
    member_name: string;
    member_code: string;
    slot_label: string;
    visit_type: string;
    checkin_method: string;
    checked_in_at: string;
    checked_out_at?: string | null;
  }[];
  bookings?: {
    id: number;
    slot_id: number;
    slot_label: string;
    start_time: string;
    end_time: string;
    member_id: number;
    member_code: string;
    member_name: string;
    booking_date: string;
    status: string;
  }[];
  week_schedule?: {
    date: string;
    day: string;
    bookings_count: number;
  }[];
}

interface CapacityCfg {
  default_slot_capacity: number;
  opening_time: string;
  closing_time: string;
  allow_unscheduled_visits: boolean;
  checkin_qr_code: string;
}

interface HolidayRow {
  id: number;
  holiday_date: string;
  reason: string;
}

interface TrainerOption {
  id: number;
  full_name: string;
  is_active: boolean;
}

export const OwnerSchedule: React.FC = () => {
  const { toast } = useToast();
  const [targetDate, setTargetDate] = useState(new Date().toISOString().slice(0, 10));
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily');
  const [occ, setOcc] = useState<OccupancyResp | null>(null);
  const [cfg, setCfg] = useState<CapacityCfg | null>(null);
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [trainers, setTrainers] = useState<TrainerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [cancelBookingId, setCancelBookingId] = useState<number | null>(null);

  const [newSlot, setNewSlot] = useState({
    label: '',
    start_time: '09:00',
    end_time: '10:00',
    max_capacity: 50,
    slot_type: 'general',
    trainer_id: '',
  });
  const [newHoliday, setNewHoliday] = useState({ holiday_date: '', reason: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [occData, cfgData, holData, trData] = await Promise.all([
        api.get<OccupancyResp>(`/owner/schedule/occupancy?target_date=${targetDate}`),
        api.get<CapacityCfg>('/owner/schedule/capacity'),
        api.get<HolidayRow[]>('/owner/schedule/holidays'),
        api.get<TrainerOption[]>('/owner/trainers'),
      ]);
      setOcc(occData);
      setCfg(cfgData);
      setHolidays(holData);
      setTrainers(trData.filter((t) => t.is_active));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load schedule');
    } finally {
      setLoading(false);
    }
  }, [targetDate]);

  useEffect(() => {
    load();
  }, [load]);

  const saveCfg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfg) return;
    setError(null);
    setSuccess(null);
    try {
      await api.put('/owner/schedule/capacity', cfg);
      setSuccess('Gym capacity & QR check-in settings updated.');
      toast('Capacity settings saved');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update settings');
    }
  };

  const createSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/owner/schedule/slots', {
        ...newSlot,
        trainer_id: newSlot.trainer_id ? Number(newSlot.trainer_id) : null,
      });
      setNewSlot({ label: '', start_time: '09:00', end_time: '10:00', max_capacity: 50, slot_type: 'general', trainer_id: '' });
      toast('Time slot created');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create slot');
    }
  };

  const addHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/owner/schedule/holidays', newHoliday);
      setNewHoliday({ holiday_date: '', reason: '' });
      toast('Holiday added');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add holiday');
    }
  };

  const deleteHoliday = async (id: number) => {
    await api.delete(`/owner/schedule/holidays/${id}`);
    toast('Holiday removed', 'info');
    await load();
  };

  const handleCancelBooking = async () => {
    if (!cancelBookingId) return;
    try {
      await api.patch(`/owner/schedule/bookings/${cancelBookingId}/cancel`);
      toast('Booking cancelled');
      setCancelBookingId(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to cancel booking');
    }
  };

  if (loading) return <LoadingState label="Loading smart slot schedule..." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Smart Slot Booking & Crowd Control"
        subtitle="Daily & weekly schedules, trainer session slots, booking validation, and live floor occupancy."
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-[10px] border border-[#E5EAF0] bg-white p-0.5 text-xs">
              {(['daily', 'weekly'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setViewMode(m)}
                  className={`rounded-[8px] px-3 py-1.5 font-semibold capitalize ${
                    viewMode === m ? 'bg-[#079B59] text-white' : 'text-[#6B7280]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="gnx-input w-auto text-xs py-2"
            />
          </div>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      <SuccessBanner message={success} onDismiss={() => setSuccess(null)} />

      {occ && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            title="Live Floor Occupancy"
            value={occ.total_current_occupancy}
            subtitle="Currently inside gym"
            icon={Users}
            accent="emerald"
          />
          <StatCard
            title="Reception QR Code"
            value={cfg?.checkin_qr_code || '—'}
            subtitle="Used for entrance check-in"
            icon={QrCode}
            accent="indigo"
          />
          <StatCard
            title="Active Time Slots"
            value={occ.slots.length}
            subtitle={occ.is_holiday ? `Holiday: ${occ.holiday_reason}` : `${occ.bookings?.length || 0} bookings on ${occ.date}`}
            icon={CalendarOff}
            accent={occ.is_holiday ? 'rose' : 'sky'}
          />
        </div>
      )}

      {viewMode === 'weekly' && occ?.week_schedule && (
        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-3">7-Day Weekly Booking Overview</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {occ.week_schedule.map((d) => (
              <button
                key={d.date}
                type="button"
                onClick={() => {
                  setTargetDate(d.date);
                  setViewMode('daily');
                }}
                className={`rounded-[14px] border p-3 text-left transition ${
                  d.date === targetDate
                    ? 'border-[#079B59] bg-[#E4F7EC]/50'
                    : 'border-[#E5EAF0] bg-[#F5F7FB]/50 hover:border-[#079B59]'
                }`}
              >
                <p className="text-xs font-bold text-[#063B2E]">{d.day}</p>
                <p className="text-[11px] text-[#6B7280]">{formatDate(d.date)}</p>
                <p className="mt-2 text-lg font-extrabold text-[#079B59]">{d.bookings_count}</p>
                <p className="text-[10px] text-[#6B7280]">Booked Seats</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {occ && (
        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-4">Time Slots & Availability ({occ.date})</h2>
          {occ.slots.length === 0 ? (
            <EmptyState title="No slots configured" />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {occ.slots.map((s) => (
                <div key={s.id} className="rounded-[14px] border border-[#E5EAF0] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#111827]">{s.label}</span>
                    <StatusBadge status={s.expected_crowd} />
                  </div>
                  <p className="text-xs text-[#6B7280] capitalize">
                    {s.start_time} – {s.end_time} · {s.slot_type.replace('_', ' ')}
                    {s.trainer_name ? ` · ${s.trainer_name}` : ''}
                  </p>
                  <div className="grid grid-cols-3 gap-2 rounded-[12px] bg-[#F5F7FB] p-2.5 text-center text-xs">
                    <div>
                      <p className="font-bold text-[#2563EB]">{s.bookings_count}/{s.max_capacity}</p>
                      <p className="text-[10px] text-[#6B7280]">Booked</p>
                    </div>
                    <div>
                      <p className="font-bold text-[#079B59]">{s.available_spots}</p>
                      <p className="text-[10px] text-[#6B7280]">Available</p>
                    </div>
                    <div>
                      <p className="font-bold text-[#111827]">{s.current_occupancy}</p>
                      <p className="text-[10px] text-[#6B7280]">In Gym</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Bookings & Check-in History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-3">Slot Bookings ({occ?.bookings?.length || 0})</h2>
          {!occ?.bookings || occ.bookings.length === 0 ? (
            <EmptyState title="No slot bookings on this date" />
          ) : (
            <div className="divide-y divide-[#E5EAF0]">
              {occ.bookings.map((b) => (
                <div key={b.id} className="flex items-center justify-between py-3 text-xs gap-2">
                  <div>
                    <p className="font-semibold text-[#111827]">
                      {b.member_name} <span className="font-mono text-[#6B7280]">({b.member_code})</span>
                    </p>
                    <p className="text-[#6B7280]">{b.slot_label}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={b.status} />
                    {b.status === 'booked' && (
                      <button
                        type="button"
                        onClick={() => setCancelBookingId(b.id)}
                        className="rounded-lg bg-[#FEE2E2] p-1.5 text-[#DC2626] hover:bg-[#FECACA]"
                        title="Cancel booking"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-3">Check-ins on {occ?.date}</h2>
          {!occ?.checkins || occ.checkins.length === 0 ? (
            <EmptyState title="No gym check-ins on this date" />
          ) : (
            <div className="divide-y divide-[#E5EAF0]">
              {occ.checkins.map((c) => (
                <div key={c.id} className="flex items-center justify-between py-3 text-xs gap-2">
                  <div>
                    <p className="font-semibold text-[#111827]">
                      {c.member_name} <span className="font-mono text-[#6B7280]">({c.member_code})</span>
                    </p>
                    <p className="text-[#6B7280]">
                      {c.slot_label} · In: {formatDateTime(c.checked_in_at)}
                    </p>
                  </div>
                  <StatusBadge status={c.checked_out_at ? 'completed' : 'checked_in'} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {cfg && (
          <form onSubmit={saveCfg} className="gnx-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[#111827]">Capacity & Business Hours</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#6B7280]">Opening Time</label>
                <input
                  value={cfg.opening_time}
                  onChange={(e) => setCfg({ ...cfg, opening_time: e.target.value })}
                  className="gnx-input mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#6B7280]">Closing Time</label>
                <input
                  value={cfg.closing_time}
                  onChange={(e) => setCfg({ ...cfg, closing_time: e.target.value })}
                  className="gnx-input mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#6B7280]">Max Gym Capacity</label>
                <input
                  type="number"
                  value={cfg.default_slot_capacity}
                  onChange={(e) => setCfg({ ...cfg, default_slot_capacity: Number(e.target.value) })}
                  className="gnx-input mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#6B7280]">Check-in QR Secret</label>
                <input
                  value={cfg.checkin_qr_code}
                  onChange={(e) => setCfg({ ...cfg, checkin_qr_code: e.target.value })}
                  className="gnx-input mt-1 font-mono"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-[#111827]">
              <input
                type="checkbox"
                checked={cfg.allow_unscheduled_visits}
                onChange={(e) => setCfg({ ...cfg, allow_unscheduled_visits: e.target.checked })}
                className="h-4 w-4 accent-[#079B59]"
              />
              Allow unscheduled walk-in visits without booking
            </label>
            <button type="submit" className="gnx-btn-primary px-4 py-2 text-xs">
              Save Capacity Settings
            </button>
          </form>
        )}

        <div className="space-y-6">
          <form onSubmit={createSlot} className="gnx-card p-5 space-y-3">
            <h2 className="text-base font-bold text-[#111827]">Add Time Slot</h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="Label (e.g., 09:00 AM Morning)"
                value={newSlot.label}
                onChange={(e) => setNewSlot({ ...newSlot, label: e.target.value })}
                className="gnx-input col-span-2"
              />
              <input
                required
                value={newSlot.start_time}
                onChange={(e) => setNewSlot({ ...newSlot, start_time: e.target.value })}
                className="gnx-input"
              />
              <input
                required
                value={newSlot.end_time}
                onChange={(e) => setNewSlot({ ...newSlot, end_time: e.target.value })}
                className="gnx-input"
              />
              <input
                type="number"
                min={1}
                value={newSlot.max_capacity}
                onChange={(e) => setNewSlot({ ...newSlot, max_capacity: Number(e.target.value) })}
                className="gnx-input"
              />
              <select
                value={newSlot.slot_type}
                onChange={(e) => setNewSlot({ ...newSlot, slot_type: e.target.value })}
                className="gnx-input"
              >
                <option value="general">General Floor</option>
                <option value="personal_training">Personal Training</option>
                <option value="group_class">Group Class</option>
              </select>
              <select
                value={newSlot.trainer_id}
                onChange={(e) => setNewSlot({ ...newSlot, trainer_id: e.target.value })}
                className="gnx-input col-span-2"
              >
                <option value="">No specific trainer (Open floor)</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>
                    Assign Trainer: {t.full_name}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="gnx-btn-primary px-4 py-2 text-xs">
              <Plus className="h-3.5 w-3.5" />
              Create Slot
            </button>
          </form>

          <form onSubmit={addHoliday} className="gnx-card p-5 space-y-3">
            <h2 className="text-base font-bold text-[#111827]">Gym Holidays</h2>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="date"
                required
                value={newHoliday.holiday_date}
                onChange={(e) => setNewHoliday({ ...newHoliday, holiday_date: e.target.value })}
                className="gnx-input sm:w-44"
              />
              <input
                required
                placeholder="Reason (e.g., Maintenance / Festival)"
                value={newHoliday.reason}
                onChange={(e) => setNewHoliday({ ...newHoliday, reason: e.target.value })}
                className="gnx-input flex-1"
              />
              <button type="submit" className="gnx-btn-secondary px-4 py-2 text-xs">
                Add
              </button>
            </div>
            {holidays.length > 0 && (
              <div className="divide-y divide-[#E5EAF0] pt-2">
                {holidays.map((h) => (
                  <div key={h.id} className="flex items-center justify-between py-2 text-xs">
                    <span>
                      <strong>{h.holiday_date}</strong> — {h.reason}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteHoliday(h.id)}
                      className="text-[#DC2626] hover:underline p-1"
                      aria-label={`Delete holiday ${h.reason}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(cancelBookingId)}
        onClose={() => setCancelBookingId(null)}
        onConfirm={handleCancelBooking}
        title="Cancel Member Slot Booking?"
        description="This frees up the seat immediately and marks the booking as cancelled."
        confirmLabel="Cancel Booking"
      />
    </div>
  );
};
