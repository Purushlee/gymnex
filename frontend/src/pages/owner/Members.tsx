import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Edit3, Plus, UserCheck, UserX } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DataTable, ColumnDef } from '../../components/DataTable';
import { SearchBar } from '../../components/SearchBar';
import { ProfileAvatar } from '../../components/ProfileCard';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { PasswordInput } from '../../components/PasswordInput';
import { formatDate } from '../../utils/format';

interface MemberRow {
  id: number;
  user_id: number;
  member_code: string;
  full_name: string;
  email: string;
  phone?: string | null;
  fitness_goal?: string | null;
  is_active: boolean;
  profile_photo_url?: string | null;
  subscription_status?: string | null;
  plan_name?: string | null;
  subscription_end_date?: string | null;
  trainer_name?: string | null;
  created_at: string;
}

export const OwnerMembers: React.FC = () => {
  const { toast } = useToast();
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [planFilter, setPlanFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<MemberRow | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<MemberRow | null>(null);

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    fitness_goal: 'Weight Loss',
    gender: 'Male',
    height_cm: '',
    weight_kg: '',
  });
  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    fitness_goal: '',
    is_active: true,
  });
  const [saving, setSaving] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<MemberRow[]>('/owner/members');
      setMembers(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load members');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const planOptions = useMemo(() => {
    const names = new Set<string>();
    members.forEach((m) => {
      if (m.plan_name) names.add(m.plan_name);
    });
    return Array.from(names);
  }, [members]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (q) {
        const hit =
          m.full_name.toLowerCase().includes(q) ||
          m.member_code.toLowerCase().includes(q) ||
          (m.phone || '').toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (statusFilter !== 'all') {
        if ((m.subscription_status || 'none') !== statusFilter) return false;
      }
      if (planFilter !== 'all') {
        if ((m.plan_name || 'none') !== planFilter) return false;
      }
      return true;
    });
  }, [members, search, statusFilter, planFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.post('/owner/members', {
        ...form,
        height_cm: form.height_cm ? Number(form.height_cm) : null,
        weight_kg: form.weight_kg ? Number(form.weight_kg) : null,
      });
      setModalOpen(false);
      setForm({
        full_name: '',
        email: '',
        phone: '',
        password: '',
        fitness_goal: 'Weight Loss',
        gender: 'Male',
        height_cm: '',
        weight_kg: '',
      });
      toast('Member account created successfully');
      await loadMembers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create member');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (m: MemberRow) => {
    setEditTarget(m);
    setEditForm({
      full_name: m.full_name,
      phone: m.phone || '',
      fitness_goal: m.fitness_goal || '',
      is_active: m.is_active,
    });
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    setError(null);
    try {
      await api.put(`/owner/members/${editTarget.id}`, editForm);
      setEditTarget(null);
      toast('Member updated');
      await loadMembers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update member');
    } finally {
      setSaving(false);
    }
  };

  const confirmToggleActive = async () => {
    if (!confirmToggle) return;
    try {
      await api.put(`/owner/members/${confirmToggle.id}`, { is_active: !confirmToggle.is_active });
      toast(confirmToggle.is_active ? 'Member deactivated' : 'Member activated');
      setConfirmToggle(null);
      await loadMembers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update member status');
    }
  };

  const exportCsv = () => {
    const headers = ['Member ID', 'Full Name', 'Email', 'Phone', 'Plan', 'Joining Date', 'Expiry Date', 'Status'];
    const lines = [
      headers.join(','),
      ...filtered.map((m) =>
        [
          m.member_code,
          `"${m.full_name.replace(/"/g, '""')}"`,
          m.email,
          m.phone || '',
          `"${(m.plan_name || 'None').replace(/"/g, '""')}"`,
          m.created_at.slice(0, 10),
          m.subscription_end_date || '',
          m.subscription_status || 'none',
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gymnex-members.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const columns: ColumnDef<MemberRow>[] = [
    {
      key: 'member_code',
      header: 'Member ID',
      sortable: true,
      sortValue: (m) => m.member_code,
      render: (m) => <span className="font-mono text-xs font-bold text-[#063B2E]">{m.member_code}</span>,
    },
    {
      key: 'profile',
      header: 'Profile',
      render: (m) => <ProfileAvatar name={m.full_name} photoUrl={m.profile_photo_url} size="sm" />,
    },
    {
      key: 'full_name',
      header: 'Full Name',
      sortable: true,
      sortValue: (m) => m.full_name.toLowerCase(),
      render: (m) => (
        <div>
          <Link to={`/owner/members/${m.id}`} className="font-semibold text-[#111827] hover:text-[#079B59]">
            {m.full_name}
          </Link>
          <p className="text-[11px] text-[#6B7280]">{m.email}</p>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Phone Number',
      render: (m) => <span className="text-xs text-[#4B5563]">{m.phone || '—'}</span>,
    },
    {
      key: 'plan_name',
      header: 'Membership Plan',
      sortable: true,
      sortValue: (m) => m.plan_name || '',
      render: (m) => (
        <span className="text-xs font-medium text-[#111827]">{m.plan_name || 'No Plan'}</span>
      ),
    },
    {
      key: 'created_at',
      header: 'Joining Date',
      sortable: true,
      sortValue: (m) => m.created_at,
      render: (m) => <span className="text-xs text-[#6B7280]">{formatDate(m.created_at)}</span>,
    },
    {
      key: 'subscription_end_date',
      header: 'Expiry Date',
      sortable: true,
      sortValue: (m) => m.subscription_end_date || '',
      render: (m) => (
        <span className="text-xs text-[#6B7280]">{formatDate(m.subscription_end_date)}</span>
      ),
    },
    {
      key: 'subscription_status',
      header: 'Status',
      sortable: true,
      sortValue: (m) => m.subscription_status || 'none',
      render: (m) => (
        <div className="flex flex-col gap-1 items-start">
          <StatusBadge status={m.subscription_status} />
          {!m.is_active && <StatusBadge status="inactive" />}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (m) => (
        <div className="inline-flex items-center gap-1.5">
          <Link
            to={`/owner/members/${m.id}`}
            className="gnx-btn-secondary px-2.5 py-1.5 text-xs"
          >
            Profile
          </Link>
          <button
            type="button"
            onClick={() => openEdit(m)}
            className="gnx-btn-secondary px-2 py-1.5 text-xs"
            title="Edit member"
            aria-label={`Edit ${m.full_name}`}
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmToggle(m)}
            className={`inline-flex items-center gap-1 rounded-[10px] px-2.5 py-1.5 text-xs font-semibold ${
              m.is_active
                ? 'bg-[#FEE2E2] text-[#DC2626] hover:bg-[#FECACA]'
                : 'bg-[#E4F7EC] text-[#079B59] hover:bg-[#D1FAE5]'
            }`}
            title={m.is_active ? 'Deactivate' : 'Activate'}
            aria-label={m.is_active ? `Deactivate ${m.full_name}` : `Activate ${m.full_name}`}
          >
            {m.is_active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Members Management"
        subtitle="Directory, membership status, sorting, CSV export, and member profile records."
        actions={
          <>
            <button type="button" onClick={exportCsv} className="gnx-btn-secondary px-3.5 py-2.5 text-xs">
              <Download className="h-4 w-4" />
              Export CSV
            </button>
            <button type="button" onClick={() => setModalOpen(true)} className="gnx-btn-primary px-4 py-2.5 text-xs">
              <Plus className="h-4 w-4" />
              Add Member
            </button>
          </>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="gnx-card p-4">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by name, phone, email, or GNX-M..."
          rightSlot={
            <>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="gnx-input w-auto text-xs py-2"
                aria-label="Filter by membership status"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="expired">Expired</option>
                <option value="pending">Pending</option>
                <option value="none">No Plan</option>
              </select>
              <select
                value={planFilter}
                onChange={(e) => setPlanFilter(e.target.value)}
                className="gnx-input w-auto text-xs py-2"
                aria-label="Filter by membership plan"
              >
                <option value="all">All Plans</option>
                {planOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </>
          }
        />
      </div>

      {loading ? (
        <LoadingState label="Loading members..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No members match your filters"
          description="Try clearing search filters or add a new gym member."
        />
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          rowKey={(m) => m.id}
          pageSize={10}
          initialSortKey="created_at"
          initialSortDir="desc"
        />
      )}

      {/* Add Member Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add New Member">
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
              <label className="block text-xs font-semibold text-[#6B7280]">Initial Password *</label>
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
              <label className="block text-xs font-semibold text-[#6B7280]">Fitness Goal</label>
              <input
                value={form.fitness_goal}
                onChange={(e) => setForm({ ...form, fitness_goal: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Gender</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="gnx-input mt-1"
              >
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Height (cm)</label>
              <input
                type="number"
                step="0.1"
                value={form.height_cm}
                onChange={(e) => setForm({ ...form, height_cm: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Weight (kg)</label>
              <input
                type="number"
                step="0.1"
                value={form.weight_kg}
                onChange={(e) => setForm({ ...form, weight_kg: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="gnx-btn-secondary px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="gnx-btn-primary px-4 py-2 text-xs">
              {saving ? 'Creating...' : 'Create Member'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Member Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={editTarget ? `Edit ${editTarget.full_name}` : 'Edit Member'}
      >
        <form onSubmit={handleEdit} className="space-y-4">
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
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Fitness Goal</label>
            <input
              value={editForm.fitness_goal}
              onChange={(e) => setEditForm({ ...editForm, fitness_goal: e.target.value })}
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
            Account Active
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditTarget(null)} className="gnx-btn-secondary px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="gnx-btn-primary px-4 py-2 text-xs">
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        onClose={() => setConfirmToggle(null)}
        onConfirm={confirmToggleActive}
        title={confirmToggle?.is_active ? 'Deactivate Member Account?' : 'Activate Member Account?'}
        description={
          confirmToggle?.is_active
            ? `${confirmToggle.full_name} will immediately lose login access.`
            : `${confirmToggle?.full_name} will regain login access.`
        }
        confirmLabel={confirmToggle?.is_active ? 'Deactivate' : 'Activate'}
        variant={confirmToggle?.is_active ? 'danger' : 'primary'}
      />
    </div>
  );
};
