import React, { useEffect, useState } from 'react';
import { Building2, Clock, CreditCard, KeyRound, Shield, Upload } from 'lucide-react';
import { api, ApiError, resolveMediaUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { GymSettings } from '../../types';
import { ErrorBanner, LoadingState, PageHeader, SuccessBanner } from '../../components/UIStates';
import { PasswordInput } from '../../components/PasswordInput';

interface CapacityCfg {
  default_slot_capacity: number;
  opening_time: string;
  closing_time: string;
  allow_unscheduled_visits: boolean;
  checkin_qr_code: string;
}

export const OwnerSettings: React.FC = () => {
  const { user, refreshSession } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState<'gym' | 'hours' | 'payments' | 'security'>('gym');
  const [form, setForm] = useState<GymSettings | null>(null);
  const [cap, setCap] = useState<CapacityCfg | null>(null);
  const [pwdForm, setPwdForm] = useState({ current_password: '', new_password: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      api.get<GymSettings>('/owner/settings'),
      api.get<CapacityCfg>('/owner/schedule/capacity'),
    ])
      .then(([g, c]) => {
        setForm(g);
        setCap(c);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load settings'))
      .finally(() => setLoading(false));
  }, []);

  const handleUpload = async (category: 'logos' | 'qr', file: File) => {
    setError(null);
    try {
      const res = await api.upload(category, file);
      setForm((prev) =>
        prev
          ? {
              ...prev,
              logo_url: category === 'logos' ? res.url : prev.logo_url,
              gpay_qr_url: category === 'qr' ? res.url : prev.gpay_qr_url,
            }
          : prev
      );
      toast(category === 'logos' ? 'Logo uploaded' : 'QR image uploaded');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'File upload failed');
    }
  };

  const handleSaveGym = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await api.put<GymSettings>('/owner/settings', {
        gym_name: form.gym_name,
        logo_url: form.logo_url,
        address: form.address,
        contact_number: form.contact_number,
        email: form.email || null,
        upi_id: form.upi_id,
        gpay_qr_url: form.gpay_qr_url,
        timezone: form.timezone,
        allow_trainer_contact_to_member: form.allow_trainer_contact_to_member,
        payment_instructions: form.payment_instructions,
      });
      setForm(updated);
      await refreshSession();
      setSuccess('Gym settings updated successfully.');
      toast('Settings saved');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCapacity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cap) return;
    setSaving(true);
    setError(null);
    try {
      await api.put('/owner/schedule/capacity', cap);
      setSuccess('Business hours and gym capacity updated.');
      toast('Business hours saved');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save capacity');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await api.post('/auth/change-password', pwdForm);
      setPwdForm({ current_password: '', new_password: '' });
      setSuccess('Password changed successfully.');
      toast('Password updated');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to change password');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState />;
  if (!form) return <ErrorBanner message={error} />;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="Settings Center"
        subtitle="Manage gym profile, business hours, capacity, GPay UPI setup, roles, and account security."
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      <SuccessBanner message={success} onDismiss={() => setSuccess(null)} />

      <div className="gnx-card p-2 flex flex-wrap gap-1.5">
        {[
          { key: 'gym', label: 'Gym Profile & Branding', icon: Building2 },
          { key: 'hours', label: 'Business Hours & Capacity', icon: Clock },
          { key: 'payments', label: 'Payments & Membership', icon: CreditCard },
          { key: 'security', label: 'Roles & Security', icon: Shield },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-semibold transition ${
                tab === t.key ? 'bg-[#079B59] text-white' : 'text-[#6B7280] hover:bg-[#F5F7FB] hover:text-[#111827]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'gym' && (
        <form onSubmit={handleSaveGym} className="gnx-card p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Gym Name *</label>
              <input
                required
                value={form.gym_name}
                onChange={(e) => setForm({ ...form, gym_name: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Contact Number</label>
              <input
                value={form.contact_number || ''}
                onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Gym Email</label>
              <input
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Timezone</label>
              <input
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Gym Address</label>
            <textarea
              rows={2}
              value={form.address || ''}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="gnx-input mt-1"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#6B7280] mb-2">Gym Logo</label>
            <div className="flex items-center gap-4">
              {form.logo_url && (
                <img
                  src={resolveMediaUrl(form.logo_url) || ''}
                  alt="Logo"
                  className="h-14 w-14 rounded-[12px] border border-[#E5EAF0] object-cover"
                />
              )}
              <label className="gnx-btn-secondary cursor-pointer px-3.5 py-2 text-xs">
                <Upload className="h-4 w-4" />
                Upload Logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleUpload('logos', e.target.files[0])}
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="gnx-btn-primary px-6 py-2.5 text-xs">
              {saving ? 'Saving...' : 'Save Gym Profile'}
            </button>
          </div>
        </form>
      )}

      {tab === 'hours' && cap && (
        <form onSubmit={handleSaveCapacity} className="gnx-card p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Opening Time</label>
              <input
                value={cap.opening_time}
                onChange={(e) => setCap({ ...cap, opening_time: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Closing Time</label>
              <input
                value={cap.closing_time}
                onChange={(e) => setCap({ ...cap, closing_time: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Maximum Gym Capacity</label>
              <input
                type="number"
                min={1}
                value={cap.default_slot_capacity}
                onChange={(e) => setCap({ ...cap, default_slot_capacity: Number(e.target.value) })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Check-in QR Secret</label>
              <input
                value={cap.checkin_qr_code}
                onChange={(e) => setCap({ ...cap, checkin_qr_code: e.target.value })}
                className="gnx-input mt-1 font-mono"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-[#111827]">
            <input
              type="checkbox"
              checked={cap.allow_unscheduled_visits}
              onChange={(e) => setCap({ ...cap, allow_unscheduled_visits: e.target.checked })}
              className="h-4 w-4 accent-[#079B59]"
            />
            Allow unscheduled walk-in visits without slot booking
          </label>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="gnx-btn-primary px-6 py-2.5 text-xs">
              {saving ? 'Saving...' : 'Save Hours & Capacity'}
            </button>
          </div>
        </form>
      )}

      {tab === 'payments' && (
        <form onSubmit={handleSaveGym} className="gnx-card p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Gym UPI ID</label>
              <input
                value={form.upi_id || ''}
                onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
                placeholder="gymnex@okicici"
                className="gnx-input mt-1 font-mono"
              />
              <label className="block text-xs font-semibold text-[#6B7280] mt-3">Payment Instructions</label>
              <textarea
                rows={3}
                value={form.payment_instructions || ''}
                onChange={(e) => setForm({ ...form, payment_instructions: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#6B7280] mb-2">GPay / UPI QR Image</label>
              <div className="flex items-center gap-4">
                {form.gpay_qr_url && (
                  <img
                    src={resolveMediaUrl(form.gpay_qr_url) || ''}
                    alt="GPay QR"
                    className="h-28 w-28 rounded-[14px] border border-[#E5EAF0] object-contain bg-white p-1"
                  />
                )}
                <label className="gnx-btn-secondary cursor-pointer px-3.5 py-2 text-xs">
                  <Upload className="h-4 w-4" />
                  Upload QR
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && handleUpload('qr', e.target.files[0])}
                  />
                </label>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-[#111827]">
            <input
              type="checkbox"
              checked={form.allow_trainer_contact_to_member}
              onChange={(e) => setForm({ ...form, allow_trainer_contact_to_member: e.target.checked })}
              className="h-4 w-4 accent-[#079B59]"
            />
            Allow connected members to view trainer phone and email
          </label>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="gnx-btn-primary px-6 py-2.5 text-xs">
              {saving ? 'Saving...' : 'Save Payment Config'}
            </button>
          </div>
        </form>
      )}

      {tab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleChangePassword} className="gnx-card p-6 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#079B59]" />
              <h2 className="text-base font-bold text-[#111827]">Account & Security</h2>
            </div>
            <p className="text-xs text-[#6B7280]">
              Signed in as <strong>{user?.email}</strong> ({user?.role})
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Current Password</label>
              <PasswordInput
                required
                value={pwdForm.current_password}
                onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">New Password</label>
              <PasswordInput
                required
                minLength={6}
                value={pwdForm.new_password}
                onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
                className="mt-1"
              />
            </div>
            <button type="submit" disabled={saving} className="gnx-btn-primary px-4 py-2 text-xs">
              Update Password
            </button>
          </form>

          <div className="gnx-card p-6 space-y-3">
            <h2 className="text-base font-bold text-[#111827]">User Roles & Permissions</h2>
            <p className="text-xs text-[#6B7280]">
              All permissions are enforced server-side via JWT role dependencies.
            </p>
            <div className="space-y-2.5 text-xs">
              <div className="rounded-[12px] bg-[#E4F7EC]/60 p-3">
                <p className="font-bold text-[#063B2E]">Owner</p>
                <p className="text-[#4B5563]">Full access to members, trainers, plans, UTR approvals, reports & settings.</p>
              </div>
              <div className="rounded-[12px] bg-[#F5F7FB] p-3">
                <p className="font-bold text-[#111827]">Trainer</p>
                <p className="text-[#4B5563]">Scoped to accepted clients, workouts, diet plans, verifications & PT slots.</p>
              </div>
              <div className="rounded-[12px] bg-[#F5F7FB] p-3">
                <p className="font-bold text-[#111827]">Member</p>
                <p className="text-[#4B5563]">Scoped to personal workouts, diet plan, attendance, slot booking & payments.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
