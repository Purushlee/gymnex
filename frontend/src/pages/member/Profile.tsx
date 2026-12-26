import React, { useEffect, useState } from 'react';
import { Upload } from 'lucide-react';
import { api, ApiError, resolveMediaUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { ErrorBanner, LoadingState } from '../../components/UIStates';

interface ProfileData {
  id: number;
  member_code: string;
  full_name: string;
  email: string;
  phone?: string | null;
  fitness_goal?: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  profile_photo_url?: string | null;
  emergency_contact?: string | null;
}

export const MemberProfilePage: React.FC = () => {
  const { refreshSession } = useAuth();
  const [form, setForm] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<ProfileData>('/member/profile')
      .then(setForm)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load profile'))
      .finally(() => setLoading(false));
  }, []);

  const handlePhotoUpload = async (file: File) => {
    setError(null);
    try {
      const res = await api.upload('profiles', file);
      setForm((prev) => (prev ? { ...prev, profile_photo_url: res.url } : prev));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Photo upload failed');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await api.put<ProfileData>('/member/profile', {
        full_name: form.full_name,
        phone: form.phone,
        fitness_goal: form.fitness_goal,
        date_of_birth: form.date_of_birth || null,
        gender: form.gender,
        height_cm: form.height_cm ? Number(form.height_cm) : null,
        weight_kg: form.weight_kg ? Number(form.weight_kg) : null,
        profile_photo_url: form.profile_photo_url,
        emergency_contact: form.emergency_contact,
      });
      setForm(updated);
      await refreshSession();
      setSuccess('Profile updated successfully.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState />;
  if (!form) return <ErrorBanner message={error} />;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Profile</h1>
        <p className="text-sm text-slate-500">Member ID: {form.member_code} · {form.email}</p>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="gnx-card p-6 space-y-5">
        <div className="flex items-center gap-4">
          {form.profile_photo_url ? (
            <img
              src={resolveMediaUrl(form.profile_photo_url) || ''}
              alt={form.full_name}
              className="h-16 w-16 rounded-full object-cover border border-slate-200"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-xl font-bold text-emerald-700">
              {form.full_name.charAt(0).toUpperCase()}
            </div>
          )}
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Upload className="h-4 w-4" />
            Upload Profile Photo
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handlePhotoUpload(e.target.files[0])}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600">Full Name *</label>
            <input
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Phone</label>
            <input
              value={form.phone || ''}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Fitness Goal</label>
            <input
              value={form.fitness_goal || ''}
              onChange={(e) => setForm({ ...form, fitness_goal: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Gender</label>
            <select
              value={form.gender || ''}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select</option>
              <option>Male</option>
              <option>Female</option>
              <option>Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Date of Birth</label>
            <input
              type="date"
              value={form.date_of_birth || ''}
              onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Emergency Contact</label>
            <input
              value={form.emergency_contact || ''}
              onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Height (cm)</label>
            <input
              type="number"
              step="0.1"
              value={form.height_cm ?? ''}
              onChange={(e) =>
                setForm({ ...form, height_cm: e.target.value ? Number(e.target.value) : null })
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Weight (kg)</label>
            <input
              type="number"
              step="0.1"
              value={form.weight_kg ?? ''}
              onChange={(e) =>
                setForm({ ...form, weight_kg: e.target.value ? Number(e.target.value) : null })
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button type="submit" disabled={saving} className="gnx-btn-primary px-6 py-2.5 text-xs">
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
};
