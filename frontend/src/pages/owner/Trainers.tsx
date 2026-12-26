import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit3, Eye, Mail, Phone, Plus, Users } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { SearchBar } from '../../components/SearchBar';
import { ProfileAvatar } from '../../components/ProfileCard';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { PasswordInput } from '../../components/PasswordInput';

interface TrainerRow {
  id: number;
  trainer_code: string;
  full_name: string;
  email: string;
  phone?: string | null;
  specialization?: string | null;
  experience_years: number;
  description?: string | null;
  profile_photo_url?: string | null;
  is_active: boolean;
  assigned_clients_count: number;
}

export const OwnerTrainers: React.FC = () => {
  const { toast } = useToast();
  const [trainers, setTrainers] = useState<TrainerRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<TrainerRow | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<TrainerRow | null>(null);

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    specialization: 'Strength & Conditioning',
    experience_years: '3',
    description: '',
  });
  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    specialization: '',
    experience_years: '0',
    description: '',
    is_active: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<TrainerRow[]>('/owner/trainers');
      setTrainers(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load trainers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trainers.filter((t) => {
      if (statusFilter === 'active' && !t.is_active) return false;
      if (statusFilter === 'inactive' && t.is_active) return false;
      if (q) {
        return (
          t.full_name.toLowerCase().includes(q) ||
          t.trainer_code.toLowerCase().includes(q) ||
          (t.specialization || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [trainers, search, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/owner/trainers', {
        ...form,
        experience_years: Number(form.experience_years) || 0,
      });
      setCreateOpen(false);
      setForm({
        full_name: '',
        email: '',
        phone: '',
        password: '',
        specialization: 'Strength & Conditioning',
        experience_years: '3',
        description: '',
      });
      toast('Trainer added successfully');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add trainer');
    }
  };

  const openEdit = (t: TrainerRow) => {
    setEditTarget(t);
    setEditForm({
      full_name: t.full_name,
      phone: t.phone || '',
      specialization: t.specialization || '',
      experience_years: String(t.experience_years),
      description: t.description || '',
      is_active: t.is_active,
    });
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setError(null);
    try {
      await api.put(`/owner/trainers/${editTarget.id}`, {
        full_name: editForm.full_name,
        phone: editForm.phone,
        specialization: editForm.specialization,
        experience_years: Number(editForm.experience_years) || 0,
        description: editForm.description,
        is_active: editForm.is_active,
      });
      setEditTarget(null);
      toast('Trainer updated');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update trainer');
    }
  };

  const confirmStatusChange = async () => {
    if (!confirmToggle) return;
    try {
      await api.put(`/owner/trainers/${confirmToggle.id}`, { is_active: !confirmToggle.is_active });
      toast(confirmToggle.is_active ? 'Trainer deactivated' : 'Trainer activated');
      setConfirmToggle(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update trainer');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trainer Management"
        subtitle="Manage trainer directory, specializations, assigned members, and availability."
        actions={
          <button type="button" onClick={() => setCreateOpen(true)} className="gnx-btn-primary px-4 py-2.5 text-xs">
            <Plus className="h-4 w-4" />
            Add Trainer
          </button>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="gnx-card p-4">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search trainers by name, code, or specialization..."
          rightSlot={
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
              className="gnx-input w-auto text-xs py-2"
            >
              <option value="all">All Trainers</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive</option>
            </select>
          }
        />
      </div>

      {loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <EmptyState title="No trainers found" description="Add your first trainer or adjust your search filter." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((t) => (
            <div key={t.id} className="gnx-card gnx-card-hover p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProfileAvatar name={t.full_name} photoUrl={t.profile_photo_url} size="md" />
                    <div className="min-w-0">
                      <Link
                        to={`/owner/trainers/${t.id}`}
                        className="block truncate text-base font-bold text-[#111827] hover:text-[#079B59]"
                      >
                        {t.full_name}
                      </Link>
                      <p className="text-xs font-mono text-[#6B7280]">{t.trainer_code}</p>
                    </div>
                  </div>
                  <StatusBadge status={t.is_active ? 'active' : 'inactive'} />
                </div>

                <div className="mt-3 inline-flex items-center rounded-full bg-[#E4F7EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#063B2E]">
                  {t.specialization || 'General Training'} · {t.experience_years} yrs exp
                </div>

                <p className="mt-2.5 text-xs text-[#6B7280] line-clamp-2">
                  {t.description || 'Certified fitness coach available for personal and group sessions.'}
                </p>

                <div className="mt-3 space-y-1 text-xs text-[#4B5563]">
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-[#079B59]" />
                    {t.phone || '—'}
                  </p>
                  <p className="flex items-center gap-1.5 truncate">
                    <Mail className="h-3.5 w-3.5 text-[#079B59]" />
                    {t.email}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#E5EAF0] pt-3.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#063B2E]">
                  <Users className="h-3.5 w-3.5 text-[#079B59]" />
                  {t.assigned_clients_count} Members
                </span>
                <div className="flex items-center gap-1.5">
                  <Link
                    to={`/owner/trainers/${t.id}`}
                    className="gnx-btn-secondary px-2.5 py-1.5 text-xs"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Profile
                  </Link>
                  <button
                    type="button"
                    onClick={() => openEdit(t)}
                    className="gnx-btn-secondary px-2 py-1.5 text-xs"
                    title="Edit trainer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmToggle(t)}
                    className={`rounded-[10px] px-2.5 py-1.5 text-xs font-semibold ${
                      t.is_active ? 'bg-[#FEE2E2] text-[#DC2626]' : 'bg-[#E4F7EC] text-[#079B59]'
                    }`}
                  >
                    {t.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Trainer Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Trainer Account">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Full Name *</label>
              <input
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Phone *</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Login Password *</label>
              <PasswordInput
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Specialization</label>
              <input
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Experience (years)</label>
              <input
                type="number"
                min={0}
                value={form.experience_years}
                onChange={(e) => setForm({ ...form, experience_years: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Bio / Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="gnx-input mt-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="gnx-btn-secondary px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" className="gnx-btn-primary px-4 py-2 text-xs">
              Create Trainer
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Trainer Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={editTarget ? `Edit ${editTarget.full_name}` : 'Edit Trainer'}
      >
        <form onSubmit={handleEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Full Name *</label>
              <input
                required
                value={editForm.full_name}
                onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Phone</label>
              <input
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Specialization</label>
              <input
                value={editForm.specialization}
                onChange={(e) => setEditForm({ ...editForm, specialization: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Experience (years)</label>
              <input
                type="number"
                min={0}
                value={editForm.experience_years}
                onChange={(e) => setEditForm({ ...editForm, experience_years: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Bio / Description</label>
            <textarea
              rows={3}
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
              className="gnx-input mt-1"
            />
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-[#111827]">
            <input
              type="checkbox"
              checked={editForm.is_active}
              onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })}
              className="h-4 w-4 accent-[#079B59]"
            />
            Trainer Account Active
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditTarget(null)} className="gnx-btn-secondary px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" className="gnx-btn-primary px-4 py-2 text-xs">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        onClose={() => setConfirmToggle(null)}
        onConfirm={confirmStatusChange}
        title={confirmToggle?.is_active ? 'Deactivate Trainer?' : 'Activate Trainer?'}
        description={
          confirmToggle?.is_active
            ? `${confirmToggle.full_name} will no longer appear in Find Trainer or be able to sign in.`
            : `${confirmToggle?.full_name} will regain active status and coaching access.`
        }
        confirmLabel={confirmToggle?.is_active ? 'Deactivate' : 'Activate'}
        variant={confirmToggle?.is_active ? 'danger' : 'primary'}
      />
    </div>
  );
};
