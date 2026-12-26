import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, BookmarkPlus, Plus, Trash2 } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { ExerciseItem } from '../../types';
import { ErrorBanner, LoadingState } from '../../components/UIStates';

interface ClientOption {
  member_id: number;
  member_code: string;
  full_name: string;
}

interface TemplateOption {
  id: number;
  title: string;
  target_muscle_group?: string;
  exercises: {
    exercise_id: number;
    exercise_name: string;
    sets: number;
    reps: number;
    rest_seconds: number;
    instructions?: string;
  }[];
}

interface DraftExercise {
  exercise_id: number;
  name: string;
  muscle_group: string;
  target_sets: number;
  target_reps: number;
  rest_seconds: number;
  notes: string;
}

export const TrainerWorkoutBuilder: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [clients, setClients] = useState<ClientOption[]>([]);
  const [exercises, setExercises] = useState<ExerciseItem[]>([]);
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [memberId, setMemberId] = useState<string>(searchParams.get('memberId') || '');
  const [workoutDate, setWorkoutDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [title, setTitle] = useState("Today's Strength Session");
  const [notes, setNotes] = useState('');
  const [isRestDay, setIsRestDay] = useState(false);
  const [draftExercises, setDraftExercises] = useState<DraftExercise[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get<ClientOption[]>('/trainer/clients'),
      api.get<ExerciseItem[]>('/trainer/exercises'),
      api.get<TemplateOption[]>('/trainer/templates'),
    ])
      .then(([c, ex, tpl]) => {
        setClients(c);
        setExercises(ex);
        setTemplates(tpl);
        if (!searchParams.get('memberId') && c.length > 0) {
          setMemberId(String(c[0].member_id));
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to initialize builder'))
      .finally(() => setLoading(false));
  }, [searchParams]);

  const addExercise = (ex: ExerciseItem) => {
    setDraftExercises((prev) => [
      ...prev,
      {
        exercise_id: ex.id,
        name: ex.name,
        muscle_group: ex.muscle_group,
        target_sets: ex.default_sets,
        target_reps: ex.default_reps,
        rest_seconds: ex.default_rest_seconds,
        notes: ex.instructions || '',
      },
    ]);
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= draftExercises.length) return;
    const copy = [...draftExercises];
    const [removed] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, removed);
    setDraftExercises(copy);
  };

  const applyTemplate = (tplId: string) => {
    const tpl = templates.find((t) => t.id === Number(tplId));
    if (!tpl) return;
    setTitle(tpl.title);
    setIsRestDay(false);
    setDraftExercises(
      tpl.exercises
        .filter((e) => e.exercise_id)
        .map((e) => ({
          exercise_id: e.exercise_id,
          name: e.exercise_name,
          muscle_group: tpl.target_muscle_group || 'Mixed',
          target_sets: e.sets,
          target_reps: e.reps,
          rest_seconds: e.rest_seconds,
          notes: e.instructions || '',
        }))
    );
  };

  const saveAsTemplate = async () => {
    if (draftExercises.length === 0) {
      setError('Add at least one exercise to save a template.');
      return;
    }
    setError(null);
    try {
      await api.post('/trainer/templates', {
        title: title || 'Custom Template',
        target_muscle_group: draftExercises[0]?.muscle_group,
        exercises: draftExercises.map((d, idx) => ({
          exercise_id: d.exercise_id,
          order_index: idx,
          sets: d.target_sets,
          reps: d.target_reps,
          rest_seconds: d.rest_seconds,
          instructions: d.notes || null,
        })),
      });
      const updated = await api.get<TemplateOption[]>('/trainer/templates');
      setTemplates(updated);
      setSuccess('Workout template saved for reuse.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save template');
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberId) {
      setError('Please select an accepted client.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await api.post('/trainer/workouts', {
        member_id: Number(memberId),
        workout_date: workoutDate,
        title: isRestDay ? 'Scheduled Rest Day' : title,
        notes: notes || null,
        is_rest_day: isRestDay,
        exercises: isRestDay
          ? []
          : draftExercises.map((d, idx) => ({
              exercise_id: d.exercise_id,
              order_index: idx,
              target_sets: d.target_sets,
              target_reps: d.target_reps,
              rest_seconds: d.rest_seconds,
              notes: d.notes || null,
            })),
      });
      navigate('/trainer/assigned-workouts');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to assign workout');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Workout Builder</h1>
          <p className="text-sm text-slate-500">
            Assigned workouts save immutable exercise snapshots so history stays intact.
          </p>
        </div>
        {!isRestDay && (
          <button
            type="button"
            onClick={saveAsTemplate}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <BookmarkPlus className="h-4 w-4" />
            Save as Template
          </button>
        )}
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleAssign} className="gnx-card lg:col-span-2 space-y-5 p-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Select Client *</label>
              <select
                required
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Choose client...</option>
                {clients.map((c) => (
                  <option key={c.member_id} value={c.member_id}>
                    {c.full_name} ({c.member_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Workout Date *</label>
              <input
                type="date"
                required
                value={workoutDate}
                onChange={(e) => setWorkoutDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Load Template</label>
              <select
                defaultValue=""
                onChange={(e) => applyTemplate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select template...</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.exercises.length})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Workout Title *</label>
              <input
                required
                disabled={isRestDay}
                value={isRestDay ? 'Scheduled Rest Day' : title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm font-semibold text-sky-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isRestDay}
                  onChange={(e) => setIsRestDay(e.target.checked)}
                />
                Schedule as Planned Rest Day (preserves streak)
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600">Session Notes</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Warm-up guidance or hydration reminder..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {!isRestDay && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">
                  Selected Exercises ({draftExercises.length})
                </h2>
              </div>
              {draftExercises.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  Pick exercises from the Exercise Picker on the right to build this workout.
                </div>
              ) : (
                <div className="space-y-3">
                  {draftExercises.map((item, idx) => (
                    <div key={`${item.exercise_id}-${idx}`} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-bold text-emerald-700 mr-2">#{idx + 1}</span>
                          <span className="font-bold text-slate-900">{item.name}</span>
                          <span className="ml-2 text-xs text-slate-500">({item.muscle_group})</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => moveItem(idx, -1)} aria-label="Move exercise up" className="rounded p-1 hover:bg-slate-200">
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => moveItem(idx, 1)} aria-label="Move exercise down" className="rounded p-1 hover:bg-slate-200">
                            <ArrowDown className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDraftExercises((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label={`Remove ${item.name}`}
                            className="rounded p-1 text-rose-600 hover:bg-rose-100"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[11px] font-semibold text-slate-500">Sets</label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={item.target_sets}
                            onChange={(e) =>
                              setDraftExercises((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, target_sets: Number(e.target.value) } : x))
                              )
                            }
                            className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-slate-500">Reps</label>
                          <input
                            type="number"
                            min={1}
                            max={200}
                            value={item.target_reps}
                            onChange={(e) =>
                              setDraftExercises((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, target_reps: Number(e.target.value) } : x))
                              )
                            }
                            className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-slate-500">Rest (sec)</label>
                          <input
                            type="number"
                            min={0}
                            max={600}
                            value={item.rest_seconds}
                            onChange={(e) =>
                              setDraftExercises((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, rest_seconds: Number(e.target.value) } : x))
                              )
                            }
                            className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <input
                        value={item.notes}
                        onChange={(e) =>
                          setDraftExercises((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, notes: e.target.value } : x))
                          )
                        }
                        placeholder="Exercise-specific cue..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || clients.length === 0}
            className="gnx-btn-primary w-full px-4 py-3 text-sm"
          >
            {submitting ? 'Assigning...' : isRestDay ? 'Assign Rest Day' : 'Assign Workout to Client'}
          </button>
        </form>

        <div className="gnx-card p-5 h-fit max-h-[75vh] flex flex-col">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Exercise Picker</h2>
          <div className="overflow-y-auto space-y-2 pr-1">
            {exercises.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => addExercise(ex)}
                className="w-full flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 text-left hover:border-emerald-400 hover:bg-emerald-50/40 transition"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900">{ex.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {ex.muscle_group} · {ex.default_sets}×{ex.default_reps}
                  </p>
                </div>
                <Plus className="h-4 w-4 text-emerald-600 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
