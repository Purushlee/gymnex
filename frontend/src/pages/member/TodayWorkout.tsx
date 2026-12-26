import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Circle, Clock, Flame, Hourglass, MessageSquareWarning, Trophy } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { DailyWorkoutItem, WorkoutSetItem } from '../../types';
import { ExerciseMediaPreview } from '../../components/ExerciseMediaPreview';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/UIStates';

interface TodayWorkoutResp {
  workout: DailyWorkoutItem | null;
  today: string;
}

interface FinishResp {
  message: string;
  attendance_status: string;
  streaks: {
    current_streak: number;
    longest_streak: number;
  };
  workout: DailyWorkoutItem;
}

export const MemberTodayWorkout: React.FC = () => {
  const [workout, setWorkout] = useState<DailyWorkoutItem | null>(null);
  const [today, setToday] = useState<string>('');
  const [memberNotes, setMemberNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busySetId, setBusySetId] = useState<number | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [finishBanner, setFinishBanner] = useState<FinishResp | null>(null);
  const [restSecondsLeft, setRestSecondsLeft] = useState<number>(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<TodayWorkoutResp>('/member/workouts/today');
      setWorkout(res.workout);
      setToday(res.today);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load today's workout");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (restSecondsLeft <= 0) return;
    const t = window.setTimeout(() => setRestSecondsLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [restSecondsLeft]);

  const toggleSet = async (workoutId: number, s: WorkoutSetItem, restSeconds: number) => {
    setBusySetId(s.id);
    setError(null);
    const nextDone = !s.is_completed;
    try {
      const updated = await api.post<DailyWorkoutItem>(
        `/member/workouts/${workoutId}/sets/${s.id}/complete`,
        {
          completed: nextDone,
          actual_reps: s.actual_reps ?? s.target_reps,
          weight_kg: s.weight_kg,
        }
      );
      setWorkout(updated);
      if (nextDone && restSeconds > 0) {
        setRestSecondsLeft(restSeconds);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update set');
    } finally {
      setBusySetId(null);
    }
  };

  const handleFinish = async () => {
    if (!workout) return;
    setFinishing(true);
    setError(null);
    try {
      const res = await api.post<FinishResp>(`/member/workouts/${workout.id}/finish`, {
        member_notes: memberNotes.trim() || null,
      });
      setWorkout(res.workout);
      setFinishBanner(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to submit workout');
    } finally {
      setFinishing(false);
    }
  };

  if (loading) return <LoadingState label="Loading today's workout..." />;

  if (!workout) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Today's Workout</h1>
          <p className="text-sm text-slate-500">{today}</p>
        </div>
        <EmptyState
          title="No workout assigned for today"
          description="Your trainer has not assigned a workout for today yet. Unscheduled days do not mark you Present automatically."
          action={
            <Link to="/member/my-trainer" className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white">
              View My Trainer
            </Link>
          }
        />
      </div>
    );
  }

  const allSetsDone = workout.total_sets > 0 && workout.completed_sets === workout.total_sets;
  const isVerified = workout.status === 'verified' || workout.status === 'completed';
  const isPendingVerification = workout.status === 'pending_verification';
  const isCorrectionNeeded = workout.status === 'correction_needed';

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="gnx-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{workout.title}</h1>
              <StatusBadge status={workout.is_rest_day ? 'rest_day' : workout.status} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Date: {workout.workout_date} · Trainer: {workout.trainer_name || 'Coach'}
            </p>
            {workout.notes && <p className="mt-2 text-sm text-slate-600">{workout.notes}</p>}
          </div>

          {!workout.is_rest_day && (
            <div className="text-left sm:text-right shrink-0">
              <p className="text-2xl font-extrabold text-emerald-600">{workout.completion_percentage}%</p>
              <p className="text-xs text-slate-500">
                {workout.completed_exercises} / {workout.total_exercises} exercises · {workout.completed_sets}/
                {workout.total_sets} sets
              </p>
            </div>
          )}
        </div>

        {!workout.is_rest_day && (
          <div className="mt-4 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${workout.completion_percentage}%` }}
            />
          </div>
        )}
      </div>

      {restSecondsLeft > 0 && (
        <div className="sticky top-[68px] z-10 flex items-center justify-between rounded-[14px] bg-[#063B2E] px-4 py-3 text-white shadow-lg">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Clock className="h-4 w-4 text-[#16B86A]" />
            Rest Timer: <span className="font-mono text-[#16B86A]">{restSecondsLeft}s</span>
          </div>
          <button
            type="button"
            onClick={() => setRestSecondsLeft(0)}
            className="text-xs font-semibold text-[#E4F7EC] hover:text-white"
          >
            Skip
          </button>
        </div>
      )}

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {isPendingVerification && !workout.is_rest_day && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 flex items-start gap-3">
          <Hourglass className="h-6 w-6 text-amber-600 shrink-0" />
          <div>
            <h2 className="text-base font-bold text-amber-950">Submitted for Trainer Verification</h2>
            <p className="text-xs text-amber-800 mt-0.5">
              Your self-reported completion has been sent to {workout.trainer_name || 'your trainer'}. Attendance & streak rewards update once verified!
            </p>
          </div>
        </div>
      )}

      {isCorrectionNeeded && !workout.is_rest_day && (
        <div className="rounded-2xl border border-orange-300 bg-orange-50 p-5 flex items-start gap-3">
          <MessageSquareWarning className="h-6 w-6 text-orange-600 shrink-0" />
          <div>
            <h2 className="text-base font-bold text-orange-950">Trainer Requested Correction</h2>
            <p className="text-xs text-orange-800 mt-0.5">
              {workout.verification?.trainer_feedback || 'Check the exercise feedback below, complete your corrections, and re-submit.'}
            </p>
          </div>
        </div>
      )}

      {(isVerified || (finishBanner && finishBanner.attendance_status === 'present')) && !workout.is_rest_day && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Trophy className="h-7 w-7 text-emerald-600 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-emerald-950">
                Workout Verified! Attendance Marked Present
              </h2>
              <p className="text-xs text-emerald-800 mt-0.5">
                {finishBanner
                  ? `Current streak is now ${finishBanner.streaks.current_streak} days!`
                  : 'Verified by your trainer. Great job staying consistent!'}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Link
              to="/member/attendance"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 border border-emerald-200"
            >
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              Attendance
            </Link>
            <Link
              to="/member/rewards"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white"
            >
              <Award className="h-3.5 w-3.5" />
              Check Rewards
            </Link>
          </div>
        </div>
      )}

      {workout.is_rest_day ? (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-8 text-center">
          <h2 className="text-lg font-bold text-sky-950">Today is a Planned Rest Day</h2>
          <p className="mt-2 text-sm text-sky-800">
            Your streak is safely preserved. Hydrate, stretch, and recover for your next session!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {workout.exercises.map((ex, idx) => (
            <div key={ex.id} className="gnx-card overflow-hidden">
              <div className="grid grid-cols-1 md:grid-cols-3">
                <div className="p-4 bg-slate-50/60">
                  <ExerciseMediaPreview
                    mediaUrl={ex.media_url}
                    thumbnailUrl={ex.thumbnail_url}
                    name={ex.name}
                    muscleGroup={ex.muscle_group}
                    className="h-44 w-full"
                  />
                </div>
                <div className="md:col-span-2 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                        Exercise #{idx + 1} · {ex.muscle_group}
                      </span>
                      <h3 className="text-lg font-bold text-slate-900">{ex.name}</h3>
                      <p className="text-xs text-slate-500">
                        {ex.target_sets} sets × {ex.target_reps} reps · Rest {ex.rest_seconds}s
                        {ex.equipment ? ` · ${ex.equipment}` : ''}
                      </p>
                    </div>
                    <StatusBadge status={ex.verification_action || (ex.is_completed ? 'completed' : 'pending')} />
                  </div>

                  {ex.verification_comment && (
                    <p className="rounded-xl bg-orange-50 border border-orange-200 p-2.5 text-xs text-orange-900">
                      <strong>Trainer comment:</strong> {ex.verification_comment}
                    </p>
                  )}

                  {ex.instructions && (
                    <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700 leading-relaxed">
                      {ex.instructions}
                    </p>
                  )}

                  <div className="space-y-2">
                    {ex.sets.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={isVerified || busySetId === s.id}
                        onClick={() => toggleSet(workout.id, s, ex.rest_seconds)}
                        className={`w-full flex items-center justify-between gap-2 rounded-[12px] border px-3.5 py-3 text-sm transition ${
                          s.is_completed
                            ? 'border-[#079B59]/40 bg-[#E4F7EC]/70 text-[#063B2E]'
                            : 'border-[#E5EAF0] bg-white text-[#111827] hover:border-[#079B59]'
                        } disabled:opacity-75`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {s.is_completed ? (
                            <CheckCircle2 className="h-5 w-5 text-[#079B59] shrink-0" />
                          ) : (
                            <Circle className="h-5 w-5 text-[#CBD5E1] shrink-0" />
                          )}
                          <span className="font-bold shrink-0">Set {s.set_number}</span>
                          <span className="text-xs text-[#6B7280] truncate">Target: {s.target_reps} reps</span>
                        </div>
                        <span className="text-xs font-semibold shrink-0">
                          {busySetId === s.id ? 'Saving...' : s.is_completed ? 'Done' : 'Complete'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}

          {!isVerified && !isPendingVerification && (
            <div className="gnx-card p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-slate-900">Submit Mission for Trainer Verification</p>
                  <p className="text-xs text-slate-500">
                    {allSetsDone
                      ? 'All sets completed! Add optional session notes and submit for trainer approval.'
                      : `Complete all ${workout.total_sets - workout.completed_sets} remaining set(s) to enable submission.`}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!allSetsDone || finishing}
                  onClick={handleFinish}
                  className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-700 transition disabled:bg-slate-200 disabled:text-slate-400 shrink-0"
                >
                  {finishing ? 'Submitting...' : 'Submit for Trainer Verification'}
                </button>
              </div>
              <input
                value={memberNotes}
                onChange={(e) => setMemberNotes(e.target.value)}
                placeholder="Optional note for trainer (e.g., felt strong on bench press, slight fatigue on last set)..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
