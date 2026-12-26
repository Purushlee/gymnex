import React, { useCallback, useEffect, useState } from 'react';
import { Ruler, Upload } from 'lucide-react';
import { api, ApiError, resolveMediaUrl } from '../../services/api';
import { ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatDate } from '../../utils/format';

interface MeasurementRow {
  id: number;
  recorded_date: string;
  weight_kg?: number | null;
  waist_cm?: number | null;
  chest_cm?: number | null;
  hips_cm?: number | null;
  arms_cm?: number | null;
  notes?: string | null;
  photo_url?: string | null;
}

export const MemberMeasurements: React.FC = () => {
  const [rows, setRows] = useState<MeasurementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({
    weight_kg: '',
    waist_cm: '',
    chest_cm: '',
    hips_cm: '',
    arms_cm: '',
    notes: '',
    photo_url: '',
    photo_consent: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<MeasurementRow[]>('/member/measurements');
      setRows(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load measurements');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handlePhotoUpload = async (file: File) => {
    setError(null);
    try {
      const res = await api.upload('profiles', file);
      setForm((prev) => ({ ...prev, photo_url: res.url, photo_consent: true }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Photo upload failed');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await api.post('/member/measurements', {
        weight_kg: form.weight_kg ? Number(form.weight_kg) : null,
        waist_cm: form.waist_cm ? Number(form.waist_cm) : null,
        chest_cm: form.chest_cm ? Number(form.chest_cm) : null,
        hips_cm: form.hips_cm ? Number(form.hips_cm) : null,
        arms_cm: form.arms_cm ? Number(form.arms_cm) : null,
        notes: form.notes || null,
        photo_url: form.photo_url || null,
        photo_consent: form.photo_consent,
      });
      setForm({
        weight_kg: '',
        waist_cm: '',
        chest_cm: '',
        hips_cm: '',
        arms_cm: '',
        notes: '',
        photo_url: '',
        photo_consent: false,
      });
      setMsg('Measurement logged!');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save measurement');
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Ruler className="h-6 w-6 text-emerald-600" />
          Body Measurements & Transformation
        </h1>
        <p className="text-sm text-slate-500">Track weight, waist, chest, hips, and optional consent-based progress photos.</p>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="gnx-card p-5 space-y-4">
        <h2 className="text-base font-bold text-[#111827]">Log New Measurement</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <input type="number" step="0.1" placeholder="Weight (kg)" value={form.weight_kg} onChange={(e) => setForm({ ...form, weight_kg: e.target.value })} className="gnx-input" />
          <input type="number" step="0.1" placeholder="Waist (cm)" value={form.waist_cm} onChange={(e) => setForm({ ...form, waist_cm: e.target.value })} className="gnx-input" />
          <input type="number" step="0.1" placeholder="Chest (cm)" value={form.chest_cm} onChange={(e) => setForm({ ...form, chest_cm: e.target.value })} className="gnx-input" />
          <input type="number" step="0.1" placeholder="Hips (cm)" value={form.hips_cm} onChange={(e) => setForm({ ...form, hips_cm: e.target.value })} className="gnx-input" />
          <input type="number" step="0.1" placeholder="Arms (cm)" value={form.arms_cm} onChange={(e) => setForm({ ...form, arms_cm: e.target.value })} className="gnx-input col-span-2 sm:col-span-1" />
        </div>
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          <input
            placeholder="Progress note..."
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className="flex-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Upload className="h-4 w-4" />
            {form.photo_url ? 'Photo Attached' : 'Progress Photo'}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handlePhotoUpload(e.target.files[0])} />
          </label>
          <button type="submit" className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-600">
            Save Entry
          </button>
        </div>
        {form.photo_url && (
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={form.photo_consent} onChange={(e) => setForm({ ...form, photo_consent: e.target.checked })} />
            I consent to saving this progress photo for my trainer and personal tracking.
          </label>
        )}
      </form>

      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold text-emerald-700">{formatDate(r.recorded_date)}</p>
              <p className="text-sm font-bold text-slate-900">
                Weight: {r.weight_kg ? `${r.weight_kg} kg` : '—'} · Waist: {r.waist_cm ? `${r.waist_cm} cm` : '—'} · Chest: {r.chest_cm ? `${r.chest_cm} cm` : '—'} · Hips: {r.hips_cm ? `${r.hips_cm} cm` : '—'}
              </p>
              {r.notes && <p className="text-xs text-slate-600">{r.notes}</p>}
            </div>
            {r.photo_url && (
              <img src={resolveMediaUrl(r.photo_url) || ''} alt="Progress" className="h-16 w-16 rounded-xl object-cover border border-slate-200" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
