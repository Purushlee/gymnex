import React, { useCallback, useEffect, useState } from 'react';
import { Brain, CheckCircle2, Sparkles } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { AIFitnessPlanItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/UIStates';

export const TrainerFitmindReview: React.FC = () => {
  const [plans, setPlans] = useState<AIFitnessPlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editMacros, setEditMacros] = useState<
    Record<number, { calories: number; protein: number; carbs: number; fats: number; notes: string }>
  >({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<AIFitnessPlanItem[]>('/trainer/fitmind/plans');
      setPlans(data);
      const init: Record<number, { calories: number; protein: number; carbs: number; fats: number; notes: string }> = {};
      for (const p of data) {
        init[p.id] = {
          calories: p.daily_calorie_target,
          protein: p.protein_target_g,
          carbs: p.carbs_target_g,
          fats: p.fats_target_g,
          notes: p.trainer_notes || '',
        };
      }
      setEditMacros(init);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load FITMIND plans');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleReview = async (planId: number, approve: boolean) => {
    setError(null);
    setSuccess(null);
    const m = editMacros[planId];
    try {
      await api.post(`/trainer/fitmind/plans/${planId}/review`, {
        approve,
        daily_calorie_target: m?.calories,
        protein_target_g: m?.protein,
        carbs_target_g: m?.carbs,
        fats_target_g: m?.fats,
        trainer_notes: m?.notes || null,
      });
      setSuccess(
        approve
          ? 'Plan approved and sent to member for acceptance (Both-Approval workflow).'
          : 'Plan rejected.'
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Review failed');
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">FITMIND AI Plan Reviews</h1>
        <p className="text-sm text-slate-500">
          Both-Approval workflow: AI generates → Trainer reviews & calibrates → Member accepts → Active.
        </p>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

      {plans.length === 0 ? (
        <EmptyState
          title="No FITMIND AI plans yet"
          description="When your connected clients complete onboarding or request a FITMIND plan, they appear here for your review."
        />
      ) : (
        <div className="space-y-6">
          {plans.map((p) => {
            const m = editMacros[p.id];
            const editable = p.status === 'draft_trainer_review';
            return (
              <div key={p.id} className="gnx-card p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <Brain className="h-5 w-5 text-indigo-600" />
                      <h2 className="text-lg font-bold text-slate-900">{p.title}</h2>
                      <StatusBadge status={p.status} />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Client: <strong>{p.member_name}</strong> · {p.goal_summary}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500">v{p.version}</span>
                </div>

                {p.ai_reasoning && (
                  <div className="rounded-xl bg-indigo-50/60 border border-indigo-100 p-3.5 text-xs text-indigo-950 flex gap-2">
                    <Sparkles className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{p.ai_reasoning}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500">Daily Calories</label>
                    <input
                      type="number"
                      disabled={!editable}
                      value={m?.calories ?? p.daily_calorie_target}
                      onChange={(e) =>
                        setEditMacros((prev) => ({
                          ...prev,
                          [p.id]: { ...prev[p.id], calories: Number(e.target.value) },
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-bold disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500">Protein (g)</label>
                    <input
                      type="number"
                      disabled={!editable}
                      value={m?.protein ?? p.protein_target_g}
                      onChange={(e) =>
                        setEditMacros((prev) => ({
                          ...prev,
                          [p.id]: { ...prev[p.id], protein: Number(e.target.value) },
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-bold disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500">Carbs (g)</label>
                    <input
                      type="number"
                      disabled={!editable}
                      value={m?.carbs ?? p.carbs_target_g}
                      onChange={(e) =>
                        setEditMacros((prev) => ({
                          ...prev,
                          [p.id]: { ...prev[p.id], carbs: Number(e.target.value) },
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-bold disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-500">Fats (g)</label>
                    <input
                      type="number"
                      disabled={!editable}
                      value={m?.fats ?? p.fats_target_g}
                      onChange={(e) =>
                        setEditMacros((prev) => ({
                          ...prev,
                          [p.id]: { ...prev[p.id], fats: Number(e.target.value) },
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-bold disabled:bg-slate-50"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                    <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">Weekly Workout Split</h3>
                    <div className="space-y-1.5 text-xs">
                      {p.workout_split.map((d) => (
                        <div key={d.day} className="flex justify-between">
                          <span className="font-semibold text-slate-800">{d.day}</span>
                          <span className="text-slate-600">{d.focus}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                    <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">
                      Indian Diet Guidance ({p.diet_plan.diet_preference})
                    </h3>
                    <div className="space-y-1.5 text-xs">
                      {p.diet_plan.meals.map((meal) => (
                        <div key={meal.meal}>
                          <span className="font-semibold text-slate-800">{meal.meal}: </span>
                          <span className="text-slate-600">{meal.items}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {editable && (
                  <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-slate-100">
                    <input
                      value={m?.notes ?? ''}
                      onChange={(e) =>
                        setEditMacros((prev) => ({
                          ...prev,
                          [p.id]: { ...prev[p.id], notes: e.target.value },
                        }))
                      }
                      placeholder="Add trainer notes or adjustments before sending to member..."
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleReview(p.id, false)}
                      className="rounded-xl bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(p.id, true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve & Send to Member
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
