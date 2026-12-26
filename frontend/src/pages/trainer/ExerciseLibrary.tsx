import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit3, Plus } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { ExerciseItem } from '../../types';
import { ExerciseMediaPreview } from '../../components/ExerciseMediaPreview';
import { SearchBar } from '../../components/SearchBar';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';

const MUSCLE_GROUPS = ['All', 'Chest', 'Back', 'Biceps', 'Triceps', 'Shoulders', 'Legs', 'Core'];

export const TrainerExerciseLibrary: React.FC = () => {
  const [exercises, setExercises] = useState<ExerciseItem[]>([]);
  const [muscle, setMuscle] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (muscle !== 'All') params.set('muscle_group', muscle);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await api.get<ExerciseItem[]>(`/trainer/exercises${qs}`);
      setExercises(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load exercises');
    } finally {
      setLoading(false);
    }
  }, [muscle, search]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exercise Library"
        subtitle="Global default exercises and your custom trainer exercises."
        actions={
          <Link to="/trainer/exercises/new" className="gnx-btn-primary px-4 py-2.5 text-xs">
            <Plus className="h-4 w-4" />
            Create Custom Exercise
          </Link>
        }
      />

      <div className="gnx-card p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {MUSCLE_GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setMuscle(g)}
              className={`rounded-[10px] px-3 py-1.5 text-xs font-semibold transition ${
                muscle === g ? 'bg-[#079B59] text-white' : 'bg-[#F5F7FB] text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
        <SearchBar value={search} onChange={setSearch} placeholder="Search exercise by name or equipment..." />
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {loading ? (
        <LoadingState />
      ) : exercises.length === 0 ? (
        <EmptyState title="No exercises matched" description="Try another filter or create a custom exercise." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {exercises.map((ex) => (
            <div key={ex.id} className="gnx-card gnx-card-hover p-4 flex flex-col justify-between">
              <div>
                <ExerciseMediaPreview
                  mediaUrl={ex.media_url}
                  thumbnailUrl={ex.thumbnail_url}
                  name={ex.name}
                  muscleGroup={ex.muscle_group}
                  className="h-36 w-full"
                />
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[#111827]">{ex.name}</h3>
                    <p className="text-xs text-[#6B7280]">
                      {ex.muscle_group} · {ex.equipment || 'Bodyweight'} · {ex.difficulty}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold shrink-0 ${
                      ex.is_global ? 'bg-[#F5F7FB] text-[#6B7280]' : 'bg-[#E4F7EC] text-[#079B59]'
                    }`}
                  >
                    {ex.is_global ? 'Global' : 'Custom'}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#4B5563] line-clamp-2">{ex.instructions || 'No instructions.'}</p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#E5EAF0] pt-3 text-xs">
                <span className="font-semibold text-[#111827]">
                  {ex.default_sets} sets × {ex.default_reps} reps · {ex.default_rest_seconds}s rest
                </span>
                {ex.can_edit && (
                  <Link
                    to={`/trainer/exercises/${ex.id}/edit`}
                    className="inline-flex items-center gap-1 font-semibold text-[#079B59] hover:underline"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
