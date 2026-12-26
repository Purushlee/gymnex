import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { DailyWorkoutItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatDate, formatDateTime } from '../../utils/format';

export const MemberWorkoutHistory: React.FC = () => {
  const [workouts, setWorkouts] = useState<DailyWorkoutItem[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<DailyWorkoutItem[]>('/member/workout-history')
      .then(setWorkouts)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load workout history'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Workout History</h1>
        <p className="text-sm text-slate-500">Review your past assigned sessions and completed sets</p>
      </div>

      {workouts.length === 0 ? (
        <EmptyState title="No workout history yet" />
      ) : (
        <div className="space-y-3">
          {workouts.map((w) => {
            const open = expandedId === w.id;
            return (
              <div key={w.id} className="gnx-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedId(open ? null : w.id)}
                  className="w-full p-5 flex items-center justify-between text-left hover:bg-slate-50/70 transition"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="font-bold text-slate-900">{w.title}</h3>
                      <StatusBadge status={w.is_rest_day ? 'rest_day' : w.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDate(w.workout_date)} · Trainer: {w.trainer_name || 'Coach'} · {w.completed_sets}/
                      {w.total_sets} sets
                      {w.completed_at ? ` · Finished ${formatDateTime(w.completed_at)}` : ''}
                    </p>
                  </div>
                  {open ? <ChevronUp className="h-5 w-5 text-slate-400" /> : <ChevronDown className="h-5 w-5 text-slate-400" />}
                </button>

                {open && (
                  <div className="border-t border-slate-100 bg-slate-50/60 p-5 space-y-2">
                    {w.exercises.length === 0 ? (
                      <p className="text-xs text-slate-500">Planned rest day — no exercises scheduled.</p>
                    ) : (
                      w.exercises.map((ex) => (
                        <div key={ex.id} className="flex items-center justify-between rounded-xl bg-white p-3 border border-slate-100 text-xs">
                          <div>
                            <p className="font-bold text-slate-900">{ex.name}</p>
                            <p className="text-slate-500">
                              {ex.muscle_group} · {ex.target_sets} sets × {ex.target_reps} reps
                            </p>
                          </div>
                          <StatusBadge status={ex.is_completed ? 'completed' : 'pending'} />
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
