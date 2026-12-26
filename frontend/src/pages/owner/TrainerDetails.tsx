import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarClock, CheckCircle2, Dumbbell, Users } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { DailyWorkoutItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { ProfileAvatar } from '../../components/ProfileCard';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatDate } from '../../utils/format';

interface TrainerDetailResp {
  trainer: {
    id: number;
    trainer_code: string;
    full_name: string;
    email: string;
    phone?: string | null;
    specialization?: string | null;
    experience_years: number;
    description?: string | null;
    profile_photo_url?: string | null;
    is_active: boolean;
    created_at?: string;
  };
  clients: {
    member_id: number;
    member_code: string;
    full_name: string;
    fitness_goal?: string | null;
    connected_at: string;
  }[];
  workouts?: DailyWorkoutItem[];
  slots?: {
    id: number;
    label: string;
    start_time: string;
    end_time: string;
    max_capacity: number;
    slot_type: string;
  }[];
  performance?: {
    active_clients: number;
    total_workouts: number;
    completed_workouts: number;
    completion_rate: number;
  };
}

export const OwnerTrainerDetails: React.FC = () => {
  const { id } = useParams();
  const [data, setData] = useState<TrainerDetailResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await api.get<TrainerDetailResp>(`/owner/trainers/${id}`);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load trainer profile');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const { trainer, clients, workouts = [], slots = [], performance } = data;

  return (
    <div className="space-y-6">
      <Link to="/owner/trainers" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6B7280] hover:text-[#111827]">
        <ArrowLeft className="h-4 w-4" />
        Back to Trainers
      </Link>

      <div className="gnx-card p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <ProfileAvatar name={trainer.full_name} photoUrl={trainer.profile_photo_url} size="lg" />
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-bold text-[#111827]">{trainer.full_name}</h1>
                <StatusBadge status={trainer.is_active ? 'active' : 'inactive'} />
              </div>
              <p className="mt-1 text-sm text-[#6B7280]">
                <span className="font-mono font-semibold text-[#063B2E]">{trainer.trainer_code}</span> ·{' '}
                {trainer.specialization || 'General Training'} · {trainer.experience_years} yrs experience
              </p>
              <p className="text-xs text-[#6B7280] mt-0.5">
                {trainer.email} · {trainer.phone || 'No phone'}
              </p>
            </div>
          </div>

          {performance && (
            <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
              <div className="rounded-[14px] bg-[#E4F7EC] px-2.5 sm:px-4 py-2.5">
                <p className="text-base sm:text-lg font-bold text-[#079B59]">{performance.active_clients}</p>
                <p className="text-[10px] sm:text-[11px] font-medium text-[#063B2E]">Active Clients</p>
              </div>
              <div className="rounded-[14px] bg-[#F5F7FB] px-2.5 sm:px-4 py-2.5">
                <p className="text-base sm:text-lg font-bold text-[#111827]">{performance.total_workouts}</p>
                <p className="text-[10px] sm:text-[11px] text-[#6B7280]">Assigned</p>
              </div>
              <div className="rounded-[14px] bg-[#EFF6FF] px-2.5 sm:px-4 py-2.5">
                <p className="text-base sm:text-lg font-bold text-[#2563EB]">{performance.completion_rate}%</p>
                <p className="text-[10px] sm:text-[11px] text-[#2563EB]">Completion</p>
              </div>
            </div>
          )}
        </div>
        {trainer.description && (
          <p className="mt-4 border-t border-[#E5EAF0] pt-4 text-sm text-[#4B5563]">{trainer.description}</p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gnx-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#079B59]" />
            <h2 className="text-base font-bold text-[#111827]">Assigned Members ({clients.length})</h2>
          </div>
          {clients.length === 0 ? (
            <EmptyState title="No connected members yet" />
          ) : (
            <div className="divide-y divide-[#E5EAF0]">
              {clients.map((c) => (
                <Link
                  key={c.member_id}
                  to={`/owner/members/${c.member_id}`}
                  className="flex items-center justify-between py-3 hover:bg-[#F5F7FB] rounded-[10px] px-2 transition"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">{c.full_name}</p>
                    <p className="text-xs text-[#6B7280]">
                      {c.member_code} · {c.fitness_goal || 'General Fitness'}
                    </p>
                  </div>
                  <span className="text-xs text-[#6B7280]">Since {formatDate(c.connected_at)}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="gnx-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[#079B59]" />
            <h2 className="text-base font-bold text-[#111827]">Assigned Schedule Slots ({slots.length})</h2>
          </div>
          {slots.length === 0 ? (
            <EmptyState title="No dedicated time slots" description="Assign slots to this trainer in Slot Booking." />
          ) : (
            <div className="space-y-2.5">
              {slots.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-[12px] border border-[#E5EAF0] px-3.5 py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-[#111827]">{s.label}</p>
                    <p className="text-[#6B7280] capitalize">
                      {s.start_time} – {s.end_time} · {s.slot_type.replace('_', ' ')}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#E4F7EC] px-2.5 py-0.5 font-semibold text-[#063B2E]">
                    Cap {s.max_capacity}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="gnx-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Dumbbell className="h-4 w-4 text-[#079B59]" />
          <h2 className="text-base font-bold text-[#111827]">Recent Session & Workout History</h2>
        </div>
        {workouts.length === 0 ? (
          <EmptyState title="No workout assignments yet" />
        ) : (
          <div className="divide-y divide-[#E5EAF0]">
            {workouts.map((w) => (
              <div key={w.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-semibold text-[#111827]">
                    {w.title} — <span className="text-[#079B59]">{w.member_name}</span>
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    {formatDate(w.workout_date)} · {w.completed_sets}/{w.total_sets} sets completed
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {w.status === 'verified' && <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />}
                  <StatusBadge status={w.is_rest_day ? 'rest_day' : w.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
