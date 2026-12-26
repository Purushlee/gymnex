import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Brain, Pin, Plus, Sparkles } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { DailyWorkoutItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatDate, formatDateTime } from '../../utils/format';

interface MeasurementRow {
  id: number;
  recorded_date: string;
  weight_kg?: number | null;
  waist_cm?: number | null;
  chest_cm?: number | null;
  hips_cm?: number | null;
  arms_cm?: number | null;
  notes?: string | null;
}

interface SessionNoteRow {
  id: number;
  note: string;
  is_pinned: boolean;
  created_at: string;
}

interface ProgressReportRow {
  id: number;
  report_date: string;
  status_label: string;
  summary: string;
  recommended_changes: string;
}

interface ClientDetailData {
  profile: {
    id: number;
    member_code: string;
    full_name: string;
    email: string;
    phone?: string;
    fitness_goal?: string;
    height_cm?: number | null;
    weight_kg?: number | null;
    membership_status: string;
  };
  streaks: {
    current_streak: number;
    longest_streak: number;
    total_present: number;
    attendance_percentage: number;
  };
  assessment?: {
    is_completed: boolean;
    primary_goal: string;
    experience_level: string;
    diet_preference: string;
    allergies?: string;
    days_per_week: number;
    session_duration_minutes: number;
    injuries_or_limitations?: string;
    sleep_hours?: number | null;
    daily_activity_level?: string | null;
  } | null;
  workouts: DailyWorkoutItem[];
  attendance_history: { attendance_date: string; status: string }[];
}

export const TrainerClientDetails: React.FC = () => {
  const { id } = useParams();
  const [data, setData] = useState<ClientDetailData | null>(null);
  const [measurements, setMeasurements] = useState<MeasurementRow[]>([]);
  const [notesList, setNotesList] = useState<SessionNoteRow[]>([]);
  const [reports, setReports] = useState<ProgressReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [mForm, setMForm] = useState({ weight_kg: '', waist_cm: '', chest_cm: '', notes: '' });
  const [noteInput, setNoteInput] = useState('');
  const [notePinned, setNotePinned] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [detailRes, mRes, nRes, rRes] = await Promise.all([
        api.get<ClientDetailData>(`/trainer/clients/${id}`),
        api.get<MeasurementRow[]>(`/trainer/clients/${id}/measurements`),
        api.get<SessionNoteRow[]>(`/trainer/clients/${id}/notes`),
        api.get<ProgressReportRow[]>(`/trainer/fitmind/clients/${id}/reports`),
      ]);
      setData(detailRes);
      setMeasurements(mRes);
      setNotesList(nRes);
      setReports(rRes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load client');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const addMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post(`/trainer/clients/${id}/measurements`, {
        weight_kg: mForm.weight_kg ? Number(mForm.weight_kg) : null,
        waist_cm: mForm.waist_cm ? Number(mForm.waist_cm) : null,
        chest_cm: mForm.chest_cm ? Number(mForm.chest_cm) : null,
        notes: mForm.notes || null,
      });
      setMForm({ weight_kg: '', waist_cm: '', chest_cm: '', notes: '' });
      setStatusMsg('Body measurement logged.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to log measurement');
    }
  };

  const addSessionNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post(`/trainer/clients/${id}/notes`, {
        note: noteInput,
        is_pinned: notePinned,
      });
      setNoteInput('');
      setNotePinned(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add session note');
    }
  };

  const runProgressIntelligence = async () => {
    setError(null);
    setStatusMsg(null);
    try {
      await api.post(`/trainer/fitmind/clients/${id}/analyze-progress`);
      setStatusMsg('FITMIND progress intelligence report generated.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Analysis failed');
    }
  };

  const generateAiPlan = async () => {
    setError(null);
    setStatusMsg(null);
    try {
      await api.post(`/trainer/fitmind/clients/${id}/generate`);
      setStatusMsg('FITMIND AI plan generated! Review it in FITMIND Review.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to generate AI plan');
    }
  };

  if (loading) return <LoadingState />;
  if (error && !data) return <ErrorBanner message={error} />;
  if (!data) return null;

  const { profile, streaks, assessment, workouts, attendance_history } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/trainer/clients" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" />
          Back to My Clients
        </Link>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={runProgressIntelligence}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Sparkles className="h-4 w-4" />
            FITMIND Analyze Progress
          </button>
          <button
            type="button"
            onClick={generateAiPlan}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700"
          >
            <Brain className="h-4 w-4" />
            Generate FITMIND Plan
          </button>
          <Link
            to={`/trainer/workout-builder?memberId=${profile.id}`}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
          >
            Assign Workout
          </Link>
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {statusMsg}
        </div>
      )}

      <div className="gnx-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-bold text-[#111827]">{profile.full_name}</h1>
              <StatusBadge status={profile.membership_status} />
            </div>
            <p className="mt-1 text-sm text-[#6B7280]">
              {profile.member_code} · Goal: {profile.fitness_goal || 'General'} · {profile.height_cm || '—'} cm / {profile.weight_kg || '—'} kg
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
            <div className="rounded-[14px] bg-[#FEF3C7] px-2.5 sm:px-4 py-2">
              <p className="text-base sm:text-lg font-bold text-[#B45309]">{streaks.current_streak}d</p>
              <p className="text-[10px] sm:text-[11px] text-[#B45309]">Streak</p>
            </div>
            <div className="rounded-[14px] bg-[#E4F7EC] px-2.5 sm:px-4 py-2">
              <p className="text-base sm:text-lg font-bold text-[#079B59]">{streaks.total_present}</p>
              <p className="text-[10px] sm:text-[11px] text-[#063B2E]">Present</p>
            </div>
            <div className="rounded-[14px] bg-[#EFF6FF] px-2.5 sm:px-4 py-2">
              <p className="text-base sm:text-lg font-bold text-[#2563EB]">{streaks.attendance_percentage}%</p>
              <p className="text-[10px] sm:text-[11px] text-[#2563EB]">Rate</p>
            </div>
          </div>
        </div>

        {assessment && assessment.is_completed && (
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
            <div>
              <span className="text-slate-500">Experience</span>
              <p className="font-bold text-slate-900">{assessment.experience_level}</p>
            </div>
            <div>
              <span className="text-slate-500">Availability</span>
              <p className="font-bold text-slate-900">
                {assessment.days_per_week}d/wk · {assessment.session_duration_minutes}m
              </p>
            </div>
            <div>
              <span className="text-slate-500">Diet & Allergies</span>
              <p className="font-bold text-slate-900">
                {assessment.diet_preference} {assessment.allergies ? `(${assessment.allergies})` : ''}
              </p>
            </div>
            <div>
              <span className="text-slate-500">Limitations</span>
              <p className="font-bold text-rose-700">{assessment.injuries_or_limitations || 'None reported'}</p>
            </div>
          </div>
        )}
      </div>

      {reports.length > 0 && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Brain className="h-5 w-5 text-indigo-600" />
            FITMIND Progress Intelligence Reports
          </h2>
          {reports.slice(0, 3).map((r) => (
            <div key={r.id} className="rounded-xl bg-white p-3.5 border border-indigo-100 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="font-bold uppercase text-indigo-700">{r.status_label.replace(/_/g, ' ')}</span>
                <span className="text-slate-400">{formatDate(r.report_date)}</span>
              </div>
              <p className="text-slate-800">{r.summary}</p>
              <p className="font-semibold text-emerald-700">Recommendation: {r.recommended_changes}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gnx-card p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Body Measurements History</h2>
          <form onSubmit={addMeasurement} className="grid grid-cols-3 gap-2">
            <input
              type="number"
              step="0.1"
              placeholder="Weight (kg)"
              value={mForm.weight_kg}
              onChange={(e) => setMForm({ ...mForm, weight_kg: e.target.value })}
              className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              step="0.1"
              placeholder="Waist (cm)"
              value={mForm.waist_cm}
              onChange={(e) => setMForm({ ...mForm, waist_cm: e.target.value })}
              className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              step="0.1"
              placeholder="Chest (cm)"
              value={mForm.chest_cm}
              onChange={(e) => setMForm({ ...mForm, chest_cm: e.target.value })}
              className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              placeholder="Measurement notes..."
              value={mForm.notes}
              onChange={(e) => setMForm({ ...mForm, notes: e.target.value })}
              className="col-span-2 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <button type="submit" className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
              + Record
            </button>
          </form>

          <div className="divide-y divide-slate-100 text-xs">
            {measurements.map((m) => (
              <div key={m.id} className="py-2 flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900">
                    {m.weight_kg ? `${m.weight_kg} kg` : '—'} · Waist: {m.waist_cm || '—'} cm · Chest: {m.chest_cm || '—'} cm
                  </p>
                  {m.notes && <p className="text-slate-500">{m.notes}</p>}
                </div>
                <span className="text-slate-400">{formatDate(m.recorded_date)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="gnx-card p-5 space-y-4">
          <h2 className="text-base font-bold text-[#111827]">Private Trainer Session Notes</h2>
          <form onSubmit={addSessionNote} className="space-y-2">
            <textarea
              required
              rows={2}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="e.g., Bench press form needs improvement; keep weight steady next week..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={notePinned}
                  onChange={(e) => setNotePinned(e.target.checked)}
                />
                Pin reminder
              </label>
              <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white">
                <Plus className="h-3.5 w-3.5" />
                Save Note
              </button>
            </div>
          </form>
          <div className="divide-y divide-slate-100 text-xs">
            {notesList.map((n) => (
              <div key={n.id} className="py-2.5 flex items-start justify-between gap-2">
                <p className="text-slate-800">
                  {n.is_pinned && <Pin className="inline h-3 w-3 text-amber-500 mr-1" />}
                  {n.note}
                </p>
                <span className="text-slate-400 shrink-0">{formatDateTime(n.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="gnx-card p-5">
        <h2 className="text-base font-bold text-[#111827] mb-3">Recent Attendance & Workouts</h2>
        <div className="flex flex-wrap gap-2 mb-4">
          {attendance_history.slice(0, 14).map((a, idx) => (
            <div key={idx} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1 text-xs">
              <span>{formatDate(a.attendance_date)}</span>
              <StatusBadge status={a.status} />
            </div>
          ))}
        </div>
        <div className="divide-y divide-slate-100">
          {workouts.map((w) => (
            <div key={w.id} className="flex items-center justify-between py-2.5 text-sm">
              <div>
                <p className="font-semibold text-slate-900">{w.title}</p>
                <p className="text-xs text-slate-500">
                  {formatDate(w.workout_date)} · {w.completed_sets}/{w.total_sets} sets ({w.completion_percentage}%)
                </p>
              </div>
              <StatusBadge status={w.is_rest_day ? 'rest_day' : w.status} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
