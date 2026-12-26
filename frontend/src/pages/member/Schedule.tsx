import React, { useCallback, useEffect, useState } from 'react';
import { CalendarCheck2, LogIn, LogOut, QrCode, Users } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { GymTimeSlotOccupancy } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatDate, formatDateTime } from '../../utils/format';

interface SlotsResp {
  date: string;
  is_holiday: boolean;
  holiday_reason?: string | null;
  total_current_occupancy: number;
  slots: GymTimeSlotOccupancy[];
}

interface CheckinStatusResp {
  is_checked_in: boolean;
  active_checkin?: {
    id: number;
    checked_in_at: string;
    visit_type: string;
    slot_label: string;
  } | null;
  gym_current_occupancy: number;
  allow_unscheduled_visits: boolean;
  demo_qr_code: string;
}

interface BookingRow {
  id: number;
  slot_label: string;
  booking_date: string;
  status: string;
}

export const MemberSchedule: React.FC = () => {
  const [targetDate, setTargetDate] = useState(new Date().toISOString().slice(0, 10));
  const [slotsData, setSlotsData] = useState<SlotsResp | null>(null);
  const [checkinStatus, setCheckinStatus] = useState<CheckinStatusResp | null>(null);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [qrInput, setQrInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, cRes, bRes] = await Promise.all([
        api.get<SlotsResp>(`/member/schedule/slots?target_date=${targetDate}`),
        api.get<CheckinStatusResp>('/member/checkin/status'),
        api.get<BookingRow[]>('/member/schedule/bookings'),
      ]);
      setSlotsData(sRes);
      setCheckinStatus(cRes);
      setBookings(bRes);
      setQrInput((prev) => prev || cRes.demo_qr_code || '');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load gym schedule');
    } finally {
      setLoading(false);
    }
  }, [targetDate]);

  useEffect(() => {
    load();
  }, [load]);

  const bookSlot = async (slotId: number) => {
    setError(null);
    setMsg(null);
    try {
      await api.post('/member/schedule/bookings', { slot_id: slotId, booking_date: targetDate });
      setMsg('Gym slot booked!');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Booking failed');
    }
  };

  const cancelBooking = async (bookingId: number) => {
    setError(null);
    try {
      await api.delete(`/member/schedule/bookings/${bookingId}`);
      setMsg('Booking cancelled.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Cancellation failed');
    }
  };

  const handleCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      const res = await api.post<{ message: string; visit_type: string }>('/member/checkin', {
        qr_code: qrInput,
        method: 'qr_scan',
      });
      setMsg(`${res.message} (${res.visit_type.replace('_', ' ')})`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Check-in failed');
    }
  };

  const handleCheckout = async () => {
    setError(null);
    setMsg(null);
    try {
      await api.post('/member/checkout');
      setMsg('Checked out! Live gym occupancy updated.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Check-out failed');
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Slot Booking & QR Check-In</h1>
          <p className="text-sm text-slate-500">
            Check expected crowd levels, reserve your workout slot, and scan reception QR upon arrival.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {checkinStatus && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
              <Users className="h-4 w-4" />
              Live Gym Occupancy: {checkinStatus.gym_current_occupancy}
            </span>
          )}
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {msg}
        </div>
      )}

      {checkinStatus && (
        <div className="gnx-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          {checkinStatus.is_checked_in && checkinStatus.active_checkin ? (
            <>
              <div>
                <div className="flex items-center gap-2">
                  <CalendarCheck2 className="h-5 w-5 text-emerald-600" />
                  <h2 className="text-base font-bold text-slate-900">Currently Checked In</h2>
                  <StatusBadge status={checkinStatus.active_checkin.visit_type} />
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Slot: {checkinStatus.active_checkin.slot_label} · Arrived:{' '}
                  {formatDateTime(checkinStatus.active_checkin.checked_in_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCheckout}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-700"
              >
                <LogOut className="h-4 w-4" />
                Check Out
              </button>
            </>
          ) : (
            <form onSubmit={handleCheckin} className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                  <QrCode className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Gym Entrance QR Check-In</h2>
                  <p className="text-xs text-slate-500">
                    Arrival check-in is tracked separately from verified workout completion.
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  required
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="Enter reception QR code"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600"
                >
                  <LogIn className="h-4 w-4" />
                  Check In
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {slotsData?.is_holiday ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-semibold text-rose-800">
          Gym is closed on {slotsData.date}: {slotsData.holiday_reason}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {slotsData?.slots.map((s) => (
            <div key={s.id} className="gnx-card gnx-card-hover p-5 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">{s.label}</h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      s.expected_crowd === 'High'
                        ? 'bg-rose-50 text-rose-700'
                        : s.expected_crowd === 'Moderate'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {s.expected_crowd} Crowd
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 capitalize">
                  {s.slot_type.replace('_', ' ')} {s.trainer_name ? `· ${s.trainer_name}` : ''}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
                  <div>
                    <p className="font-bold text-indigo-700">{s.bookings_count}/{s.max_capacity}</p>
                    <p className="text-[10px] text-slate-500">Booked</p>
                  </div>
                  <div>
                    <p className="font-bold text-emerald-700">{s.actual_checkins_count}</p>
                    <p className="text-[10px] text-slate-500">Arrived</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">{s.available_spots}</p>
                    <p className="text-[10px] text-slate-500">Spots Left</p>
                  </div>
                </div>
              </div>

              {s.my_booking_id ? (
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <StatusBadge status={s.my_booking_status} />
                  {s.my_booking_status === 'booked' && (
                    <button
                      type="button"
                      onClick={() => cancelBooking(s.my_booking_id!)}
                      className="text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Cancel Booking
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={s.available_spots === 0}
                  onClick={() => bookSlot(s.id)}
                  className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-400"
                >
                  {s.available_spots === 0 ? 'Slot Full' : 'Book This Slot'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {bookings.length > 0 && (
        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-slate-900 mb-3">My Slot Bookings</h2>
          <div className="divide-y divide-slate-100 text-sm">
            {bookings.map((b) => (
              <div key={b.id} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-semibold text-slate-900">{b.slot_label}</p>
                  <p className="text-xs text-slate-500">{formatDate(b.booking_date)}</p>
                </div>
                <StatusBadge status={b.status} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
