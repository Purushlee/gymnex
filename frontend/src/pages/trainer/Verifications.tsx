import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, MessageSquareWarning } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { DailyWorkoutItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatDate, formatDateTime } from '../../utils/format';

export const TrainerVerifications: React.FC = () => {
  const [workouts, setWorkouts] = useState<DailyWorkoutItem[]>([]);
  const [filter, setFilter] = useState<'pending_verification' | 'all'>('pending_verification');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [actionsMap, setActionsMap] = useState<
    Record<number, Record<number, { action: 'confirm' | 'request_correction' | 'mark_incomplete'; comment: string }>>
  >({});
  const [feedbackMap, setFeedbackMap] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filter === 'pending_verification' ? '?status_filter=pending_verification' : '';
      const data = await api.get<DailyWorkoutItem[]>(`/trainer/verifications${qs}`);
      setWorkouts(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load verifications');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const setExerciseReview = (
    workoutId: number,
    exId: number,
    action: 'confirm' | 'request_correction' | 'mark_incomplete',
    comment?: string
  ) => {
    setActionsMap((prev) => ({
      ...prev,
      [workoutId]: {
        ...(prev[workoutId] || {}),
        [exId]: {
          action,
          comment: comment ?? prev[workoutId]?.[exId]?.comment ?? '',
        },
      },
    }));
  };

  const submitReview = async (w: DailyWorkoutItem, approveMission: boolean) => {
    setError(null);
    setSuccess(null);
    const exMap = actionsMap[w.id] || {};
    const exercises = w.exercises.map((ex) => ({
      workout_exercise_id: ex.id,
      action: exMap[ex.id]?.action || 'confirm',
      comment: exMap[ex.id]?.comment || null,
    }));

    try {
      const res = await api.post<{ message: string }>(`/trainer/verifications/${w.id}/review`, {
        approve_mission: approveMission,
        trainer_feedback: feedbackMap[w.id] || null,
        exercises,
      });
      setSuccess(res.message);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Workout Verification Queue</h1>
        <p className="text-sm text-slate-500">
          Review self-reported client completions exercise-by-exercise before confirming Present attendance & streaks.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilter('pending_verification')}
          className={`rounded-[10px] px-4 py-2 text-xs font-semibold transition ${
            filter === 'pending_verification' ? 'bg-[#079B59] text-white' : 'border border-[#E5EAF0] bg-white text-[#6B7280]'
          }`}
        >
          Pending Review
        </button>
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`rounded-[10px] px-4 py-2 text-xs font-semibold transition ${
            filter === 'all' ? 'bg-[#079B59] text-white' : 'border border-[#E5EAF0] bg-white text-[#6B7280]'
          }`}
        >
          All Reviewed & Pending
        </button>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {success}
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : workouts.length === 0 ? (
        <EmptyState
          title="No workouts awaiting verification"
          description="When members finish all sets and submit their workout mission, it appears here."
        />
      ) : (
        <div className="space-y-5">
          {workouts.map((w) => {
            const canReview = w.status === 'pending_verification' || w.status === 'correction_needed';
            return (
              <div key={w.id} className="gnx-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-lg font-bold text-slate-900">{w.title}</h2>
                      <StatusBadge status={w.status} />
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Member: <strong className="text-slate-800">{w.member_name}</strong> · Date:{' '}
                      {formatDate(w.workout_date)} · Self-reported:{' '}
                      {formatDateTime(w.self_reported_completed_at)}
                    </p>
                    {w.verification?.member_notes && (
                      <p className="mt-1.5 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-700 italic">
                        Member note: "{w.verification.member_notes}"
                      </p>
                    )}
                  </div>
                  <div className="text-xs font-bold text-emerald-700">
                    {w.completed_sets} / {w.total_sets} sets logged
                  </div>
                </div>

                <div className="space-y-2.5">
                  {w.exercises.map((ex) => {
                    const currentAction =
                      actionsMap[w.id]?.[ex.id]?.action ||
                      (ex.verification_action as 'confirm' | 'request_correction' | 'mark_incomplete' | undefined) ||
                      'confirm';
                    const currentComment =
                      actionsMap[w.id]?.[ex.id]?.comment ?? ex.verification_comment ?? '';

                    return (
                      <div key={ex.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {ex.name}{' '}
                              <span className="text-xs font-normal text-slate-500">
                                ({ex.target_sets} sets × {ex.target_reps} reps)
                              </span>
                            </p>
                          </div>
                          {canReview ? (
                            <div className="flex flex-wrap gap-1.5">
                              {[
                                { key: 'confirm', label: 'Confirm' },
                                { key: 'request_correction', label: 'Request Correction' },
                                { key: 'mark_incomplete', label: 'Mark Incomplete' },
                              ].map((btn) => (
                                <button
                                  key={btn.key}
                                  type="button"
                                  onClick={() =>
                                    setExerciseReview(
                                      w.id,
                                      ex.id,
                                      btn.key as 'confirm' | 'request_correction' | 'mark_incomplete'
                                    )
                                  }
                                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                    currentAction === btn.key
                                      ? btn.key === 'confirm'
                                        ? 'bg-emerald-600 text-white'
                                        : btn.key === 'request_correction'
                                        ? 'bg-orange-500 text-white'
                                        : 'bg-rose-600 text-white'
                                      : 'bg-white border border-slate-200 text-slate-700'
                                  }`}
                                >
                                  {btn.label}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <StatusBadge status={ex.verification_action || 'confirm'} />
                          )}
                        </div>
                        {canReview && (
                          <input
                            value={currentComment}
                            onChange={(e) => setExerciseReview(w.id, ex.id, currentAction, e.target.value)}
                            placeholder="Optional exercise feedback (e.g., check depth / tempo)..."
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {canReview && (
                  <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-slate-100">
                    <input
                      value={feedbackMap[w.id] ?? ''}
                      onChange={(e) => setFeedbackMap((prev) => ({ ...prev, [w.id]: e.target.value }))}
                      placeholder="Overall trainer feedback for member..."
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => submitReview(w, false)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-orange-50 px-4 py-2 text-xs font-bold text-orange-700 hover:bg-orange-100"
                    >
                      <MessageSquareWarning className="h-4 w-4" />
                      Request Correction
                    </button>
                    <button
                      type="button"
                      onClick={() => submitReview(w, true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve Mission
                    </button>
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
