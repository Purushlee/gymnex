import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { DailyWorkoutItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { formatDate } from '../../utils/format';

export const TrainerAssignedWorkouts: React.FC = () => {
  const [workouts, setWorkouts] = useState<DailyWorkoutItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status_filter=${statusFilter}` : '';
      const data = await api.get<DailyWorkoutItem[]>(`/trainer/workouts${qs}`);
      setWorkouts(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load assigned workouts');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assigned Workouts"
        subtitle="Monitor upcoming, in-progress, and verified client workouts."
        actions={
          <Link to="/trainer/workout-builder" className="gnx-btn-primary px-4 py-2.5 text-xs">
            <Plus className="h-4 w-4" />
            New Workout
          </Link>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {[
          { label: 'All', value: '' },
          { label: 'Assigned', value: 'assigned' },
          { label: 'In Progress', value: 'in_progress' },
          { label: 'Pending Verification', value: 'pending_verification' },
          { label: 'Verified', value: 'verified' },
        ].map((tab) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => setStatusFilter(tab.value)}
            className={`rounded-[10px] px-3.5 py-2 text-xs font-semibold transition ${
              statusFilter === tab.value ? 'bg-[#079B59] text-white' : 'border border-[#E5EAF0] bg-white text-[#6B7280]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {loading ? (
        <LoadingState />
      ) : workouts.length === 0 ? (
        <EmptyState title="No workouts found" />
      ) : (
        <div className="space-y-4">
          {workouts.map((w) => (
            <div key={w.id} className="gnx-card p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="font-bold text-[#111827]">{w.title}</h3>
                    <StatusBadge status={w.is_rest_day ? 'rest_day' : w.status} />
                  </div>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Client: <span className="font-semibold text-[#111827]">{w.member_name}</span> · Date:{' '}
                    {formatDate(w.workout_date)}
                  </p>
                </div>
                {!w.is_rest_day && (
                  <div className="text-left sm:text-right">
                    <p className="text-xs font-bold text-[#079B59]">
                      {w.completed_sets} / {w.total_sets} sets ({w.completion_percentage}%)
                    </p>
                    <p className="text-[11px] text-[#6B7280]">
                      {w.completed_exercises} / {w.total_exercises} exercises done
                    </p>
                  </div>
                )}
              </div>

              {!w.is_rest_day && w.exercises.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {w.exercises.map((ex) => (
                    <span
                      key={ex.id}
                      className={`rounded-[10px] px-2.5 py-1 text-xs font-medium ${
                        ex.is_completed ? 'bg-[#E4F7EC] text-[#063B2E]' : 'bg-[#F5F7FB] text-[#4B5563]'
                      }`}
                    >
                      {ex.name} ({ex.target_sets}×{ex.target_reps})
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
