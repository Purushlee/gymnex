import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Brain, CheckCircle2, Info, RefreshCw, Sparkles } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { AIFitnessPlanItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/UIStates';

export const MemberFitmindPlan: React.FC = () => {
  const [plans, setPlans] = useState<AIFitnessPlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [changeComment, setChangeComment] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<AIFitnessPlanItem[]>('/member/fitmind/plans');
      setPlans(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load FITMIND plans');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async () => {
    setError(null);
    setMessage(null);
    try {
      await api.post('/member/fitmind/generate');
      setMessage('New FITMIND AI plan generated and sent to your trainer for review.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not generate plan');
    }
  };

  const handleRespond = async (planId: number, accept: boolean) => {
    setError(null);
    setMessage(null);
    try {
      await api.post(`/member/fitmind/plans/${planId}/respond`, {
        accept,
        comments: changeComment || null,
      });
      setChangeComment('');
      setMessage(
        accept
          ? 'Plan accepted! Your FITMIND workout & diet blueprint is now Active.'
          : 'Change request sent back to your trainer.'
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update plan status');
    }
  };

  if (loading) return <LoadingState />;

  const latest = plans[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Brain className="h-6 w-6 text-indigo-600" />
            GYMNEX FITMIND AI Plan
          </h1>
          <p className="text-sm text-slate-500">
            Personalized workout split, Indian nutrition plan, daily routine & milestones (Trainer + Member approved).
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/member/onboarding"
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Update Assessment
          </Link>
          <button
            type="button"
            onClick={handleGenerate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Generate New Version
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      )}

      {!latest ? (
        <EmptyState
          title="No FITMIND AI plan generated yet"
          description="Complete your Fitness Onboarding assessment first so FITMIND can generate your workout and South Indian/Indian diet blueprint."
          action={
            <Link to="/member/onboarding" className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white">
              Start Onboarding Assessment
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          <div className="gnx-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-xl font-bold text-slate-900">{latest.title}</h2>
                  <StatusBadge status={latest.status} />
                </div>
                <p className="text-xs text-slate-500 mt-1">{latest.goal_summary}</p>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="font-bold text-slate-900">{latest.daily_calorie_target}</p>
                  <p className="text-[10px] text-slate-500">kcal</p>
                </div>
                <div className="rounded-xl bg-emerald-50 px-3 py-2">
                  <p className="font-bold text-emerald-700">{latest.protein_target_g}g</p>
                  <p className="text-[10px] text-emerald-700">Protein</p>
                </div>
                <div className="rounded-xl bg-amber-50 px-3 py-2">
                  <p className="font-bold text-amber-700">{latest.carbs_target_g}g</p>
                  <p className="text-[10px] text-amber-700">Carbs</p>
                </div>
                <div className="rounded-xl bg-indigo-50 px-3 py-2">
                  <p className="font-bold text-indigo-700">{latest.fats_target_g}g</p>
                  <p className="text-[10px] text-indigo-700">Fats</p>
                </div>
              </div>
            </div>

            {latest.ai_reasoning && (
              <div className="rounded-xl bg-indigo-50/70 p-3.5 text-xs text-indigo-950 flex gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                <span>{latest.ai_reasoning}</span>
              </div>
            )}

            {latest.trainer_notes && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
                <strong>Trainer Notes ({latest.trainer_name}):</strong> {latest.trainer_notes}
              </div>
            )}

            {latest.status === 'draft_trainer_review' && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
                Waiting for your Trainer to review and approve this FITMIND plan before activation.
              </div>
            )}

            {latest.status === 'pending_member_acceptance' && (
              <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-4 space-y-3">
                <p className="text-sm font-bold text-indigo-950">
                  Your trainer approved this plan! Review the details below and Accept to make it Active.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={changeComment}
                    onChange={(e) => setChangeComment(e.target.value)}
                    placeholder="Optional comment or change request..."
                    className="flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleRespond(latest.id, false)}
                    className="rounded-xl border border-indigo-300 bg-white px-4 py-2 text-xs font-bold text-indigo-700"
                  >
                    Request Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRespond(latest.id, true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Accept & Activate Plan
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="gnx-card p-5 space-y-3">
              <h3 className="text-base font-bold text-slate-900">Weekly Workout Split</h3>
              <div className="space-y-3">
                {latest.workout_split.map((d) => (
                  <div key={d.day} className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-slate-900">{d.day}</span>
                      <span className="text-xs font-semibold text-emerald-700">
                        {d.focus} {d.duration_minutes ? `· ${d.duration_minutes}m` : ''}
                      </span>
                    </div>
                    {d.exercises.length > 0 && (
                      <ul className="mt-2 space-y-1 text-xs text-slate-600">
                        {d.exercises.map((ex, i) => (
                          <li key={i}>
                            • <strong>{ex.name}</strong> — {ex.sets} × {ex.reps} (Rest {ex.rest})
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-6">
              <div className="gnx-card p-5 space-y-3">
                <h3 className="text-base font-bold text-slate-900">
                  Diet Plan ({latest.diet_plan.diet_preference} · {latest.diet_plan.budget} Budget)
                </h3>
                <div className="space-y-2.5 text-xs">
                  {latest.diet_plan.meals.map((m) => (
                    <div key={m.meal} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                      <p className="font-bold text-slate-900">{m.meal}</p>
                      <p className="text-slate-700 mt-0.5">{m.items}</p>
                      <p className="text-slate-500 mt-0.5 italic">Alt: {m.alternatives}</p>
                    </div>
                  ))}
                </div>
                <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[11px] text-amber-900">
                  <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>{latest.diet_plan.disclaimer}</span>
                </div>
              </div>

              <div className="gnx-card p-5 space-y-3">
                <h3 className="text-base font-bold text-slate-900">Daily Routine & Milestones</h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <span className="text-slate-500">Workout Time</span>
                    <p className="font-bold text-slate-900">{latest.daily_routine.preferred_workout_time}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <span className="text-slate-500">Target Sleep</span>
                    <p className="font-bold text-slate-900">{latest.daily_routine.target_sleep_hours} hrs</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <span className="text-slate-500">Hydration</span>
                    <p className="font-bold text-slate-900">{latest.daily_routine.hydration_liters} L / day</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <span className="text-slate-500">Daily Steps</span>
                    <p className="font-bold text-slate-900">{latest.daily_routine.daily_steps_target}</p>
                  </div>
                </div>
                <div className="space-y-1.5 pt-2 text-xs">
                  {latest.progress_milestones.map((ms) => (
                    <div key={ms.week} className="flex justify-between rounded-lg border border-slate-100 px-3 py-2">
                      <span className="font-bold text-indigo-700">Week {ms.week}: {ms.target_weight_kg} kg</span>
                      <span className="text-slate-600">{ms.focus}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
