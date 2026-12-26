import React, { useCallback, useEffect, useState } from 'react';
import { Check, Edit3, Plus, Power, Users } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { MembershipPlan } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { formatCurrency, formatDate } from '../../utils/format';

interface SubscriberRow {
  subscription_id: number;
  member_id: number;
  member_code: string;
  member_name: string;
  start_date?: string | null;
  end_date?: string | null;
  status: string;
  amount: number;
}

export const OwnerMembershipPlans: React.FC = () => {
  const { toast } = useToast();
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MembershipPlan | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<MembershipPlan | null>(null);
  const [subscribersPlan, setSubscribersPlan] = useState<MembershipPlan | null>(null);
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [subsLoading, setSubsLoading] = useState(false);

  const [form, setForm] = useState({
    name: '',
    duration_days: '30',
    amount: '1000',
    description: '',
    benefits: '',
    is_active: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<MembershipPlan[]>('/owner/plans');
      setPlans(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load plans');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', duration_days: '30', amount: '1000', description: '', benefits: '', is_active: true });
    setModalOpen(true);
  };

  const applyPreset = (name: string, days: string, amount: string) => {
    setForm((prev) => ({ ...prev, name, duration_days: days, amount }));
  };

  const openEdit = (plan: MembershipPlan) => {
    setEditing(plan);
    setForm({
      name: plan.name,
      duration_days: String(plan.duration_days),
      amount: String(plan.amount),
      description: plan.description || '',
      benefits: plan.benefits || '',
      is_active: plan.is_active,
    });
    setModalOpen(true);
  };

  const openSubscribers = async (plan: MembershipPlan) => {
    setSubscribersPlan(plan);
    setSubsLoading(true);
    try {
      const rows = await api.get<SubscriberRow[]>(`/owner/plans/${plan.id}/subscribers`);
      setSubscribers(rows);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load subscribers');
    } finally {
      setSubsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload = {
      name: form.name,
      duration_days: Number(form.duration_days),
      amount: Number(form.amount),
      description: form.description,
      benefits: form.benefits,
      is_active: form.is_active,
    };
    try {
      if (editing) {
        await api.put(`/owner/plans/${editing.id}`, payload);
        toast('Membership plan updated');
      } else {
        await api.post('/owner/plans', payload);
        toast('Membership plan created');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save plan');
    }
  };

  const togglePlanActive = async () => {
    if (!deactivateTarget) return;
    try {
      await api.put(`/owner/plans/${deactivateTarget.id}`, { is_active: !deactivateTarget.is_active });
      toast(deactivateTarget.is_active ? 'Plan deactivated' : 'Plan activated');
      setDeactivateTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update plan status');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Membership Plans"
        subtitle="Manage Monthly, Quarterly, Half-yearly, Annual, or Custom plans. Historical purchases preserve their snapshot."
        actions={
          <button type="button" onClick={openCreate} className="gnx-btn-primary px-4 py-2.5 text-xs">
            <Plus className="h-4 w-4" />
            Create Plan
          </button>
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {loading ? (
        <LoadingState />
      ) : plans.length === 0 ? (
        <EmptyState title="No membership plans yet" description="Create your first membership plan." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {plans.map((p) => (
            <div key={p.id} className="gnx-card gnx-card-hover p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-[#111827]">{p.name}</h3>
                  <StatusBadge status={p.is_active ? 'active' : 'inactive'} />
                </div>

                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold text-[#063B2E]">{formatCurrency(p.amount)}</span>
                  <span className="text-xs font-medium text-[#6B7280]">/ {p.duration_days} days</span>
                </div>

                <p className="mt-2 text-sm text-[#6B7280]">{p.description || 'Full gym floor & tracking access.'}</p>

                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#E4F7EC] px-3 py-1 text-xs font-semibold text-[#063B2E]">
                  <Users className="h-3.5 w-3.5 text-[#079B59]" />
                  {p.active_subscriptions_count ?? 0} Active Subscriptions
                </div>

                {p.benefits && (
                  <ul className="mt-4 space-y-1.5 border-t border-[#E5EAF0] pt-3.5">
                    {p.benefits.split('\n').filter(Boolean).map((b, idx) => (
                      <li key={idx} className="flex items-center gap-2 text-xs text-[#374151]">
                        <Check className="h-3.5 w-3.5 text-[#079B59] shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-6 flex flex-wrap gap-2 border-t border-[#E5EAF0] pt-4">
                <button
                  type="button"
                  onClick={() => openSubscribers(p)}
                  className="gnx-btn-secondary flex-1 px-3 py-2 text-xs"
                >
                  <Users className="h-3.5 w-3.5" />
                  Subscribers
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(p)}
                  className="gnx-btn-secondary px-3 py-2 text-xs"
                  title="Edit plan"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeactivateTarget(p)}
                  className={`rounded-[12px] px-3 py-2 text-xs font-semibold ${
                    p.is_active ? 'bg-[#FEE2E2] text-[#DC2626]' : 'bg-[#E4F7EC] text-[#079B59]'
                  }`}
                  title={p.is_active ? 'Deactivate plan' : 'Activate plan'}
                >
                  <Power className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Plan' : 'Create Membership Plan'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editing && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] mb-1.5">Quick Presets</p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Monthly', days: '30', amt: '1200' },
                  { label: 'Quarterly', days: '90', amt: '3000' },
                  { label: 'Half-Yearly', days: '180', amt: '5500' },
                  { label: 'Annual', days: '365', amt: '9500' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset.label, preset.days, preset.amt)}
                    className="rounded-full border border-[#E5EAF0] bg-[#F5F7FB] px-3 py-1 text-xs font-semibold text-[#111827] hover:border-[#079B59]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Plan Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="gnx-input mt-1"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Duration (Days) *</label>
              <input
                type="number"
                required
                min={1}
                value={form.duration_days}
                onChange={(e) => setForm({ ...form, duration_days: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6B7280]">Amount (INR) *</label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="gnx-input mt-1"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="gnx-input mt-1"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Features / Benefits (one per line)</label>
            <textarea
              rows={3}
              value={form.benefits}
              onChange={(e) => setForm({ ...form, benefits: e.target.value })}
              className="gnx-input mt-1"
            />
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-[#111827]">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-4 w-4 accent-[#079B59]"
            />
            Plan Active (visible to members)
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="gnx-btn-secondary px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" className="gnx-btn-primary px-4 py-2 text-xs">
              Save Plan
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(subscribersPlan)}
        onClose={() => setSubscribersPlan(null)}
        title={subscribersPlan ? `${subscribersPlan.name} — Subscribers` : 'Subscribers'}
      >
        {subsLoading ? (
          <LoadingState label="Loading subscribers..." />
        ) : subscribers.length === 0 ? (
          <EmptyState title="No subscribers yet" />
        ) : (
          <div className="divide-y divide-[#E5EAF0]">
            {subscribers.map((s) => (
              <div key={s.subscription_id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-semibold text-[#111827]">{s.member_name}</p>
                  <p className="text-xs text-[#6B7280]">
                    {s.member_code} · {formatDate(s.start_date)} → {formatDate(s.end_date)}
                  </p>
                </div>
                <div className="text-right">
                  <StatusBadge status={s.status} />
                  <p className="text-xs font-semibold text-[#111827] mt-1">{formatCurrency(s.amount)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={togglePlanActive}
        title={deactivateTarget?.is_active ? 'Deactivate Membership Plan?' : 'Activate Membership Plan?'}
        description={
          deactivateTarget?.is_active
            ? `${deactivateTarget.name} will be hidden from new member purchases. Existing active subscriptions remain unaffected.`
            : `${deactivateTarget?.name} will become visible to members for purchase.`
        }
        confirmLabel={deactivateTarget?.is_active ? 'Deactivate' : 'Activate'}
        variant={deactivateTarget?.is_active ? 'danger' : 'primary'}
      />
    </div>
  );
};
