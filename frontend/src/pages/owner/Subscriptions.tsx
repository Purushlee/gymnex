import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Edit3 } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { DataTable, ColumnDef } from '../../components/DataTable';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { formatCurrency, formatDate } from '../../utils/format';

interface SubRow {
  id: number;
  member_id: number;
  member_code: string;
  member_name: string;
  plan_name: string;
  duration_days: number;
  amount: number | string;
  start_date?: string | null;
  end_date?: string | null;
  status: string;
  payment_id?: number | null;
  notes?: string | null;
}

export const OwnerSubscriptions: React.FC = () => {
  const { toast } = useToast();
  const [subs, setSubs] = useState<SubRow[]>([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<SubRow | null>(null);
  const [form, setForm] = useState({ status: 'active', start_date: '', end_date: '', notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filter ? `?status_filter=${filter}` : '';
      const data = await api.get<SubRow[]>(`/owner/subscriptions${qs}`);
      setSubs(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load subscriptions');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const openEdit = (s: SubRow) => {
    setEditing(s);
    setForm({
      status: s.status,
      start_date: s.start_date || '',
      end_date: s.end_date || '',
      notes: '',
    });
  };

  const handleCorrect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await api.patch(`/owner/subscriptions/${editing.id}/correct`, {
        status: form.status,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        notes: form.notes,
      });
      setEditing(null);
      toast('Subscription updated with audit entry');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update subscription');
    }
  };

  const columns: ColumnDef<SubRow>[] = [
    {
      key: 'member_name',
      header: 'Member',
      sortable: true,
      sortValue: (s) => s.member_name.toLowerCase(),
      render: (s) => (
        <div>
          <Link to={`/owner/members/${s.member_id}`} className="font-semibold text-[#111827] hover:text-[#079B59]">
            {s.member_name}
          </Link>
          <p className="text-xs font-mono text-[#6B7280]">{s.member_code}</p>
        </div>
      ),
    },
    {
      key: 'plan_name',
      header: 'Plan Snapshot',
      render: (s) => (
        <div>
          <p className="font-semibold text-[#111827]">{s.plan_name}</p>
          <p className="text-xs text-[#6B7280]">
            {formatCurrency(s.amount)} · {s.duration_days} days
          </p>
        </div>
      ),
    },
    {
      key: 'end_date',
      header: 'Validity Period',
      sortable: true,
      sortValue: (s) => s.end_date || '',
      render: (s) => (
        <span className="text-xs text-[#4B5563]">
          {formatDate(s.start_date)} → {formatDate(s.end_date)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (s) => s.status,
      render: (s) => <StatusBadge status={s.status} />,
    },
    {
      key: 'notes',
      header: 'Notes',
      render: (s) => <span className="text-xs text-[#6B7280] max-w-xs truncate block">{s.notes || '—'}</span>,
    },
    {
      key: 'adjust',
      header: 'Adjust',
      className: 'text-right',
      render: (s) => (
        <button type="button" onClick={() => openEdit(s)} className="gnx-btn-secondary px-2.5 py-1.5 text-xs">
          <Edit3 className="h-3.5 w-3.5" />
          Correct
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscriptions & Renewals"
        subtitle="Track active/expired memberships and perform audited manual adjustments."
        actions={
          <Link to="/owner/payments" className="gnx-btn-secondary px-3.5 py-2 text-xs">
            <ArrowLeft className="h-4 w-4" />
            Back to Payments
          </Link>
        }
      />

      <div className="flex flex-wrap gap-1.5">
        {[
          { label: 'All', value: '' },
          { label: 'Active', value: 'active' },
          { label: 'Expired', value: 'expired' },
          { label: 'Cancelled', value: 'cancelled' },
        ].map((tab) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => setFilter(tab.value)}
            className={`rounded-[10px] px-3.5 py-2 text-xs font-semibold transition ${
              filter === tab.value ? 'bg-[#079B59] text-white' : 'border border-[#E5EAF0] bg-white text-[#6B7280]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {loading ? (
        <LoadingState />
      ) : subs.length === 0 ? (
        <EmptyState title="No subscriptions found" />
      ) : (
        <DataTable data={subs} columns={columns} rowKey={(s) => s.id} pageSize={10} />
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Manual Subscription Correction"
        subtitle="All corrections are saved to the owner audit log."
      >
        <form onSubmit={handleCorrect} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="gnx-input mt-1"
            >
              <option value="active">Active</option>
              <option value="expired">Expired</option>
              <option value="pending">Pending</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Start Date</label>
              <input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">End Date</label>
              <input
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Audit Reason *</label>
            <textarea
              required
              minLength={3}
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Explain why this manual correction is being made"
              className="gnx-input mt-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="gnx-btn-secondary px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" className="gnx-btn-primary px-4 py-2 text-xs">
              Save Correction
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
