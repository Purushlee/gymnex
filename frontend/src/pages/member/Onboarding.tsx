import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Brain, CheckCircle2, Sparkles } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { ErrorBanner, LoadingState } from '../../components/UIStates';

interface AssessmentPayload {
  age: number;
  gender: string;
  height_cm: number;
  weight_kg: number;
  waist_cm: string;
  chest_cm: string;
  hips_cm: string;
  primary_goal: string;
  experience_level: string;
  sleep_hours: number;
  daily_activity_level: string;
  work_routine: string;
  diet_preference: string;
  allergies: string;
  food_preferences: string;
  food_budget: string;
  preferred_workout_time: string;
  days_per_week: number;
  session_duration_minutes: number;
  injuries_or_limitations: string;
  medical_notes: string;
  progress_photo_consent: boolean;
  auto_generate_plan: boolean;
}

export const MemberOnboarding: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<AssessmentPayload>({
    age: 25,
    gender: 'Male',
    height_cm: 172,
    weight_kg: 72,
    waist_cm: '',
    chest_cm: '',
    hips_cm: '',
    primary_goal: 'Muscle Gain',
    experience_level: 'Beginner',
    sleep_hours: 7,
    daily_activity_level: 'Moderate',
    work_routine: 'Desk / Office',
    diet_preference: 'Vegetarian',
    allergies: '',
    food_preferences: 'South Indian home food',
    food_budget: 'Moderate',
    preferred_workout_time: 'Morning',
    days_per_week: 5,
    session_duration_minutes: 60,
    injuries_or_limitations: '',
    medical_notes: '',
    progress_photo_consent: false,
    auto_generate_plan: true,
  });

  useEffect(() => {
    api
      .get<{ is_completed: boolean; assessment: Record<string, unknown> | null }>('/member/onboarding')
      .then((res) => {
        setIsCompleted(res.is_completed);
        if (res.assessment) {
          const a = res.assessment;
          setForm((prev) => ({
            ...prev,
            age: Number(a.age ?? prev.age),
            gender: String(a.gender ?? prev.gender),
            height_cm: Number(a.height_cm ?? prev.height_cm),
            weight_kg: Number(a.weight_kg ?? prev.weight_kg),
            waist_cm: a.waist_cm ? String(a.waist_cm) : '',
            chest_cm: a.chest_cm ? String(a.chest_cm) : '',
            hips_cm: a.hips_cm ? String(a.hips_cm) : '',
            primary_goal: String(a.primary_goal ?? prev.primary_goal),
            experience_level: String(a.experience_level ?? prev.experience_level),
            sleep_hours: Number(a.sleep_hours ?? prev.sleep_hours),
            daily_activity_level: String(a.daily_activity_level ?? prev.daily_activity_level),
            work_routine: String(a.work_routine ?? prev.work_routine),
            diet_preference: String(a.diet_preference ?? prev.diet_preference),
            allergies: String(a.allergies ?? ''),
            food_preferences: String(a.food_preferences ?? ''),
            food_budget: String(a.food_budget ?? prev.food_budget),
            preferred_workout_time: String(a.preferred_workout_time ?? prev.preferred_workout_time),
            days_per_week: Number(a.days_per_week ?? prev.days_per_week),
            session_duration_minutes: Number(a.session_duration_minutes ?? prev.session_duration_minutes),
            injuries_or_limitations: String(a.injuries_or_limitations ?? ''),
            medical_notes: String(a.medical_notes ?? ''),
            progress_photo_consent: Boolean(a.progress_photo_consent),
          }));
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load onboarding'))
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post('/member/onboarding', {
        ...form,
        waist_cm: form.waist_cm ? Number(form.waist_cm) : null,
        chest_cm: form.chest_cm ? Number(form.chest_cm) : null,
        hips_cm: form.hips_cm ? Number(form.hips_cm) : null,
      });
      navigate('/member/fitmind');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save assessment');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="gnx-card bg-gradient-to-r from-[#063B2E] to-[#079B59] p-6 text-white border-0">
        <div className="flex items-center gap-3">
          <Brain className="h-7 w-7 text-emerald-400" />
          <div>
            <h1 className="text-2xl font-extrabold">Fitness Onboarding & AI Assessment</h1>
            <p className="text-xs text-slate-300 mt-0.5">
              Share your body stats, lifestyle, food preferences, and injuries so your trainer and FITMIND can tailor your plan.
            </p>
          </div>
        </div>
        {isCompleted && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Onboarding Completed (you can update anytime)
          </div>
        )}
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <form onSubmit={handleSubmit} className="gnx-card space-y-6 p-6">
        <div className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">1. Personal & Body Measurements</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-600">Age *</label>
              <input type="number" required value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Gender *</label>
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Height (cm) *</label>
              <input type="number" step="0.1" required value={form.height_cm} onChange={(e) => setForm({ ...form, height_cm: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Weight (kg) *</label>
              <input type="number" step="0.1" required value={form.weight_kg} onChange={(e) => setForm({ ...form, weight_kg: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Waist (cm)</label>
              <input type="number" step="0.1" value={form.waist_cm} onChange={(e) => setForm({ ...form, waist_cm: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Chest (cm)</label>
              <input type="number" step="0.1" value={form.chest_cm} onChange={(e) => setForm({ ...form, chest_cm: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Hips (cm)</label>
              <input type="number" step="0.1" value={form.hips_cm} onChange={(e) => setForm({ ...form, hips_cm: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">2. Goal, Experience & Availability</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-600">Primary Goal *</label>
              <select value={form.primary_goal} onChange={(e) => setForm({ ...form, primary_goal: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option>Muscle Gain</option>
                <option>Fat Loss</option>
                <option>Strength</option>
                <option>General Fitness</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Experience Level *</label>
              <select value={form.experience_level} onChange={(e) => setForm({ ...form, experience_level: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Preferred Time</label>
              <select value={form.preferred_workout_time} onChange={(e) => setForm({ ...form, preferred_workout_time: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option>Morning</option>
                <option>Evening</option>
                <option>Flexible</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Days / Week</label>
              <input type="number" min={2} max={7} value={form.days_per_week} onChange={(e) => setForm({ ...form, days_per_week: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Session Duration (min)</label>
              <input type="number" min={20} max={150} value={form.session_duration_minutes} onChange={(e) => setForm({ ...form, session_duration_minutes: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Sleep (hours)</label>
              <input type="number" step="0.5" min={3} max={14} value={form.sleep_hours} onChange={(e) => setForm({ ...form, sleep_hours: Number(e.target.value) })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-100 pt-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">3. Lifestyle, Diet & Limitations</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-600">Daily Activity</label>
              <select value={form.daily_activity_level} onChange={(e) => setForm({ ...form, daily_activity_level: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option>Sedentary</option>
                <option>Light</option>
                <option>Moderate</option>
                <option>Active</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Diet Preference</label>
              <select value={form.diet_preference} onChange={(e) => setForm({ ...form, diet_preference: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option>Vegetarian</option>
                <option>Non-Vegetarian</option>
                <option>Eggetarian</option>
                <option>Vegan</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Food Budget</label>
              <select value={form.food_budget} onChange={(e) => setForm({ ...form, food_budget: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <option>Budget</option>
                <option>Moderate</option>
                <option>Flexible</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-600">Allergies / Intolerances</label>
              <input value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder="e.g., Lactose, Peanuts, None" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Food Preferences</label>
              <input value={form.food_preferences} onChange={(e) => setForm({ ...form, food_preferences: e.target.value })} placeholder="e.g., South Indian, Idli/Dosa/Rice" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Injuries or Exercise Limitations</label>
            <textarea rows={2} value={form.injuries_or_limitations} onChange={(e) => setForm({ ...form, injuries_or_limitations: e.target.value })} placeholder="e.g., Knee pain on deep squats, lower back stiffness..." className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={form.progress_photo_consent} onChange={(e) => setForm({ ...form, progress_photo_consent: e.target.checked })} />
              I consent to optionally storing progress photos for trainer review.
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-indigo-700">
              <input type="checkbox" checked={form.auto_generate_plan} onChange={(e) => setForm({ ...form, auto_generate_plan: e.target.checked })} />
              Generate a FITMIND AI Fitness & Diet Plan automatically for Trainer review
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="gnx-btn-primary w-full px-5 py-3 text-sm"
        >
          <Sparkles className="h-4 w-4" />
          {saving ? 'Saving & Generating Plan...' : 'Complete Assessment & Generate FITMIND Plan'}
        </button>
      </form>
    </div>
  );
};
