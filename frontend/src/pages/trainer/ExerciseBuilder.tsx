import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Upload } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { ExerciseItem } from '../../types';
import { ExerciseMediaPreview } from '../../components/ExerciseMediaPreview';
import { ErrorBanner, LoadingState } from '../../components/UIStates';

export const TrainerExerciseBuilder: React.FC = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    muscle_group: 'Triceps',
    equipment: '',
    difficulty: 'Beginner' as 'Beginner' | 'Intermediate' | 'Advanced',
    instructions: '',
    default_sets: 3,
    default_reps: 12,
    default_rest_seconds: 60,
    media_url: '',
  });

  useEffect(() => {
    if (!id) return;
    api
      .get<ExerciseItem[]>('/trainer/exercises')
      .then((list) => {
        const found = list.find((e) => e.id === Number(id));
        if (!found) {
          setError('Exercise not found');
        } else if (!found.can_edit) {
          setError('You can only edit your own custom exercises.');
        } else {
          setForm({
            name: found.name,
            muscle_group: found.muscle_group,
            equipment: found.equipment || '',
            difficulty: found.difficulty,
            instructions: found.instructions || '',
            default_sets: found.default_sets,
            default_reps: found.default_reps,
            default_rest_seconds: found.default_rest_seconds,
            media_url: found.media_url || '',
          });
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load exercise'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleUpload = async (file: File) => {
    setError(null);
    try {
      const res = await api.upload('exercises', file);
      setForm((prev) => ({ ...prev, media_url: res.url }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Media upload failed');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        media_url: form.media_url || null,
      };
      if (isEdit) {
        await api.put(`/trainer/exercises/${id}`, payload);
      } else {
        await api.post('/trainer/exercises', payload);
      }
      navigate('/trainer/exercises');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save exercise');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="max-w-3xl space-y-6">
      <Link to="/trainer/exercises" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" />
        Back to Exercise Library
      </Link>

      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {isEdit ? 'Edit Custom Exercise' : 'Custom Exercise Builder'}
        </h1>
        <p className="text-sm text-slate-500">Create reusable exercises with instructions and GIF/MP4 demo media.</p>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <form onSubmit={handleSubmit} className="gnx-card md:col-span-2 p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600">Exercise Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Cable Triceps Pushdown"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Muscle Group *</label>
              <select
                value={form.muscle_group}
                onChange={(e) => setForm({ ...form, muscle_group: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {['Chest', 'Back', 'Biceps', 'Triceps', 'Shoulders', 'Legs', 'Core'].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Difficulty</label>
              <select
                value={form.difficulty}
                onChange={(e) =>
                  setForm({ ...form, difficulty: e.target.value as 'Beginner' | 'Intermediate' | 'Advanced' })
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600">Equipment</label>
            <input
              value={form.equipment}
              onChange={(e) => setForm({ ...form, equipment: e.target.value })}
              placeholder="e.g., Cable Machine"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Sets Guidance</label>
              <input
                type="number"
                min={1}
                max={20}
                value={form.default_sets}
                onChange={(e) => setForm({ ...form, default_sets: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Reps Guidance</label>
              <input
                type="number"
                min={1}
                max={200}
                value={form.default_reps}
                onChange={(e) => setForm({ ...form, default_reps: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Rest (sec)</label>
              <input
                type="number"
                min={0}
                max={600}
                value={form.default_rest_seconds}
                onChange={(e) => setForm({ ...form, default_rest_seconds: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600">Instructions</label>
            <textarea
              rows={3}
              value={form.instructions}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              placeholder="Form cues and tempo instructions..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600">Demo Media URL or Upload (GIF/MP4/Image)</label>
            <div className="mt-1 flex gap-2">
              <input
                value={form.media_url}
                onChange={(e) => setForm({ ...form, media_url: e.target.value })}
                placeholder="https://... or upload file"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                <Upload className="h-4 w-4" />
                Upload
                <input
                  type="file"
                  accept="image/*,video/mp4,video/webm"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="gnx-btn-primary w-full px-4 py-2.5 text-sm"
          >
            {saving ? 'Saving...' : isEdit ? 'Update Exercise' : 'Save Custom Exercise'}
          </button>
        </form>

        <div className="gnx-card p-5 h-fit space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Live Preview</p>
          <ExerciseMediaPreview
            mediaUrl={form.media_url}
            name={form.name || 'New Exercise'}
            muscleGroup={form.muscle_group}
            className="h-44 w-full"
          />
          <div>
            <h3 className="font-bold text-slate-900">{form.name || 'Exercise Title'}</h3>
            <p className="text-xs text-slate-500">
              {form.muscle_group} · {form.equipment || 'Equipment'} · {form.difficulty}
            </p>
            <p className="mt-2 text-xs font-semibold text-emerald-700">
              {form.default_sets} sets × {form.default_reps} reps · {form.default_rest_seconds}s rest
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
