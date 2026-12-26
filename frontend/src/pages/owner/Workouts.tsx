import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Clock, Dumbbell, Layers } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { DailyWorkoutItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { SearchBar } from '../../components/SearchBar';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { formatDate } from '../../utils/format';

interface ExerciseSummary {
  id: number;
  name: string;
  muscle_group: string;
  equipment?: string | null;
  difficulty: string;
  instructions?: string | null;
  default_sets: number;
  default_reps: number;
  default_rest_seconds: number;
  is_global: boolean;
}

interface WorkoutsResp {
  workouts: DailyWorkoutItem[];
  templates: {
    id: number;
    title: string;
    description?: string | null;
    target_muscle_group?: string | null;
    exercises_count: number;
  }[];
}

export const OwnerWorkouts: React.FC = () => {
  const [tab, setTab] = useState<'assignments' | 'exercises' | 'templates'>('assignments');
  const [data, setData] = useState<WorkoutsResp | null>(null);
  const [exercises, setExercises] = useState<ExerciseSummary[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedWorkout, setSelectedWorkout] = useState<DailyWorkoutItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, exRes] = await Promise.all([
        api.get<WorkoutsResp>('/owner/workouts'),
        api.get<ExerciseSummary[]>('/owner/exercises'),
      ]);
      setData(wRes);
      setExercises(exRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load workout data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(() => {
    return Array.from(new Set(exercises.map((e) => e.muscle_group))).sort();
  }, [exercises]);

  const filteredWorkouts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.workouts || []).filter((w) => {
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (q) {
        return (
          w.title.toLowerCase().includes(q) ||
          (w.member_name || '').toLowerCase().includes(q) ||
          (w.trainer_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, search, statusFilter]);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (category !== 'all' && ex.muscle_group !== category) return false;
      if (q) {
        return (
          ex.name.toLowerCase().includes(q) ||
          ex.muscle_group.toLowerCase().includes(q) ||
          (ex.equipment || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [exercises, category, search]);

  if (loading) return <LoadingState label="Loading workouts & exercise library..." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Workout Management"
        subtitle="Inspect gym-wide workout routines, assigned sessions, sets/reps, and the exercise library."
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="gnx-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'assignments', label: `Assigned Workouts (${data?.workouts.length || 0})`, icon: Dumbbell },
            { key: 'exercises', label: `Exercise Library (${exercises.length})`, icon: BookOpen },
            { key: 'templates', label: `Saved Templates (${data?.templates.length || 0})`, icon: Layers },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-semibold transition ${
                  active ? 'bg-[#079B59] text-white' : 'bg-[#F5F7FB] text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder={tab === 'exercises' ? 'Search exercises...' : 'Search workouts, member, or trainer...'}
          rightSlot={
            tab === 'assignments' ? (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="gnx-input w-auto text-xs py-2"
              >
                <option value="all">All Statuses</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="pending_verification">Pending Verification</option>
                <option value="verified">Verified</option>
              </select>
            ) : tab === 'exercises' ? (
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="gnx-input w-auto text-xs py-2"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            ) : undefined
          }
        />
      </div>

      {tab === 'assignments' && (
        filteredWorkouts.length === 0 ? (
          <EmptyState title="No workouts found" description="Trainer-assigned workouts will appear here." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredWorkouts.map((w) => (
              <div key={w.id} className="gnx-card gnx-card-hover p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-[#111827]">{w.title}</h3>
                      <p className="text-xs text-[#6B7280] mt-0.5">
                        {formatDate(w.workout_date)} · Member: <strong className="text-[#111827]">{w.member_name}</strong>
                      </p>
                      <p className="text-xs text-[#079B59] mt-0.5">Coach: {w.trainer_name || 'Trainer'}</p>
                    </div>
                    <StatusBadge status={w.is_rest_day ? 'rest_day' : w.status} />
                  </div>

                  {!w.is_rest_day && (
                    <div className="mt-4">
                      <div className="flex justify-between text-xs text-[#6B7280] mb-1">
                        <span>{w.total_exercises} exercises · {w.completed_sets}/{w.total_sets} sets</span>
                        <span className="font-bold text-[#079B59]">{w.completion_percentage}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#F5F7FB] overflow-hidden border border-[#E5EAF0]">
                        <div className="h-full bg-[#079B59]" style={{ width: `${w.completion_percentage}%` }} />
                      </div>
                    </div>
                  )}
                </div>

                {!w.is_rest_day && (
                  <button
                    type="button"
                    onClick={() => setSelectedWorkout(w)}
                    className="mt-4 gnx-btn-secondary w-full py-2 text-xs"
                  >
                    Inspect Exercises & Sets
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'exercises' && (
        filteredExercises.length === 0 ? (
          <EmptyState title="No exercises match your search" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredExercises.map((ex) => (
              <div key={ex.id} className="gnx-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#111827]">{ex.name}</h3>
                    <p className="text-xs font-semibold text-[#079B59]">{ex.muscle_group}</p>
                  </div>
                  <span className="rounded-full bg-[#F5F7FB] px-2.5 py-0.5 text-[11px] font-semibold text-[#6B7280]">
                    {ex.difficulty}
                  </span>
                </div>
                <p className="text-xs text-[#6B7280] line-clamp-2">{ex.instructions || 'No instructions added.'}</p>
                <div className="flex items-center justify-between border-t border-[#E5EAF0] pt-3 text-xs text-[#4B5563]">
                  <span>
                    {ex.default_sets} sets × {ex.default_reps} reps
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#079B59]" />
                    {ex.default_rest_seconds}s rest
                  </span>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'templates' && (
        (data?.templates.length || 0) === 0 ? (
          <EmptyState title="No workout templates saved yet" description="Trainers can save reusable routines from Workout Builder." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data?.templates.map((t) => (
              <div key={t.id} className="gnx-card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#111827]">{t.title}</h3>
                  <span className="rounded-full bg-[#E4F7EC] px-2.5 py-0.5 text-xs font-semibold text-[#063B2E]">
                    {t.exercises_count} exercises
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#079B59]">{t.target_muscle_group || 'Mixed Split'}</p>
                <p className="text-xs text-[#6B7280]">{t.description || 'Reusable routine template.'}</p>
              </div>
            ))}
          </div>
        )
      )}

      <Modal
        open={Boolean(selectedWorkout)}
        onClose={() => setSelectedWorkout(null)}
        title={selectedWorkout?.title || 'Workout Details'}
        subtitle={
          selectedWorkout
            ? `${selectedWorkout.member_name} · ${formatDate(selectedWorkout.workout_date)}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {selectedWorkout && (
          <div className="space-y-3">
            {selectedWorkout.exercises.map((ex) => (
              <div key={ex.id} className="rounded-[14px] border border-[#E5EAF0] p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-sm text-[#111827]">{ex.name}</p>
                    <p className="text-xs text-[#6B7280]">
                      {ex.muscle_group} · {ex.target_sets} sets × {ex.target_reps} reps · Rest {ex.rest_seconds}s
                    </p>
                  </div>
                  <StatusBadge status={ex.is_completed ? 'completed' : 'in_progress'} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
};
