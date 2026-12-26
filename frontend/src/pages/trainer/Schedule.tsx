import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { GymTimeSlotOccupancy } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';

interface TrainerScheduleResp {
  date: string;
  is_holiday: boolean;
  holiday_reason?: string | null;
  total_current_occupancy: number;
  slots: GymTimeSlotOccupancy[];
}

export const TrainerSchedule: React.FC = () => {
  const { toast } = useToast();
  const [targetDate, setTargetDate] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<TrainerScheduleResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [slotForm, setSlotForm] = useState({
    label: '',
    start_time: '16:00',
    end_time: '17:00',
    max_capacity: 4,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<TrainerScheduleResp>(`/trainer/schedule?target_date=${targetDate}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load schedule');
    } finally {
      setLoading(false);
    }
  }, [targetDate]);

  useEffect(() => {
    load();
  }, [load]);

  const addPersonalSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/trainer/schedule/slots', {
        ...slotForm,
        slot_type: 'personal_training',
      });
      setSlotForm({ label: '', start_time: '16:00', end_time: '17:00', max_capacity: 4 });
      toast('Personal training slot published');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add personal training slot');
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gym Schedule & Personal Slots"
        subtitle="Check peak gym crowd levels and publish personal training availability."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {data && (
              <span className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#E4F7EC] px-3 py-2 text-xs font-bold text-[#063B2E]">
                <Users className="h-4 w-4 text-[#079B59]" />
                In Gym Now: {data.total_current_occupancy}
              </span>
            )}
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

      {data && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.slots.map((s) => (
            <div key={s.id} className="gnx-card p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-[#111827]">{s.label}</h3>
                <StatusBadge status={s.expected_crowd} />
              </div>
              <p className="text-xs text-[#6B7280] capitalize">
                {s.slot_type.replace('_', ' ')} {s.trainer_name ? `· ${s.trainer_name}` : ''}
              </p>
              <p className="text-xs font-semibold text-[#111827]">
                Booked: {s.bookings_count}/{s.max_capacity} · Check-ins: {s.actual_checkins_count} · Live: {s.current_occupancy}
              </p>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={addPersonalSlot} className="gnx-card max-w-lg p-5 space-y-3">
        <h2 className="text-base font-bold text-[#111827]">Publish Personal Training Slot</h2>
        <input
          required
          placeholder="Label (e.g., 04:00 PM PT Batch)"
          value={slotForm.label}
          onChange={(e) => setSlotForm({ ...slotForm, label: e.target.value })}
          className="gnx-input"
        />
        <div className="grid grid-cols-3 gap-2">
          <input
            required
            value={slotForm.start_time}
            onChange={(e) => setSlotForm({ ...slotForm, start_time: e.target.value })}
            className="gnx-input"
          />
          <input
            required
            value={slotForm.end_time}
            onChange={(e) => setSlotForm({ ...slotForm, end_time: e.target.value })}
            className="gnx-input"
          />
          <input
            type="number"
            min={1}
            value={slotForm.max_capacity}
            onChange={(e) => setSlotForm({ ...slotForm, max_capacity: Number(e.target.value) })}
            className="gnx-input"
          />
        </div>
        <button type="submit" className="gnx-btn-primary px-4 py-2 text-xs">
          <Plus className="h-4 w-4" />
          Add PT Slot
        </button>
      </form>
    </div>
  );
};
