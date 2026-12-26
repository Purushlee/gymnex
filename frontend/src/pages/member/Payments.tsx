import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { api, ApiError, resolveMediaUrl } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { MembershipPlan } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatCurrency, formatDateTime } from '../../utils/format';

interface PaymentRow {
  id: number;
  plan_name: string;
  amount: number | string;
  utr_number: string;
  status: string;
  receipt_number?: string | null;
  submitted_at: string;
  rejection_reason?: string | null;
}

export const MemberPayments: React.FC = () => {
  const { gym } = useAuth();
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [utr, setUtr] = useState('');
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [plansData, paymentsData] = await Promise.all([
        api.get<MembershipPlan[]>('/plans'),
        api.get<PaymentRow[]>('/member/payments'),
      ]);
      setPlans(plansData);
      setPayments(paymentsData);
      if (plansData.length > 0) {
        setSelectedPlanId((prev) => prev ?? plansData[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load payment options');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || null;

  const copyUpi = () => {
    if (gym?.upi_id) {
      navigator.clipboard.writeText(gym.upi_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanId) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await api.post('/payments', {
        plan_id: selectedPlanId,
        utr_number: utr.trim(),
        notes: notes || null,
      });
      setUtr('');
      setNotes('');
      setSuccess('UTR submitted! Status is Pending until verified by the gym owner.');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Payment submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Membership Payment (GPay / UPI)</h1>
        <p className="text-sm text-slate-500">
          Select a plan, pay externally using the gym GPay QR or UPI ID, and submit your UTR number.
        </p>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {plans.map((p) => {
              const active = p.id === selectedPlanId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlanId(p.id)}
                  className={`rounded-[16px] border p-4 text-left transition ${
                    active
                      ? 'border-[#079B59] bg-[#E4F7EC]/60 ring-2 ring-[#079B59]/20'
                      : 'border-[#E5EAF0] bg-white hover:border-[#079B59]/40'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900">{p.name}</p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-700">{formatCurrency(p.amount)}</p>
                  <p className="text-xs text-slate-500">{p.duration_days} days</p>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="gnx-card p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Submit UTR Reference {selectedPlan ? `for ${selectedPlan.name} (${formatCurrency(selectedPlan.amount)})` : ''}
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-600">UTR / UPI Transaction Reference *</label>
              <input
                required
                minLength={6}
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
                placeholder="e.g., 432198765432"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Optional Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Paid from Arjun GPay"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !selectedPlanId}
              className="gnx-btn-primary w-full px-4 py-3 text-sm"
            >
              {submitting ? 'Submitting UTR...' : 'Submit Payment for Verification'}
            </button>
          </form>
        </div>

        <div className="gnx-card p-6 flex flex-col items-center text-center h-fit">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Scan & Pay via GPay</p>
          {gym?.gpay_qr_url ? (
            <img
              src={resolveMediaUrl(gym.gpay_qr_url) || ''}
              alt="Gym GPay QR"
              className="mt-4 h-48 w-48 rounded-2xl border border-slate-200 p-2 bg-white object-contain"
            />
          ) : (
            <div className="mt-4 flex h-48 w-48 items-center justify-center rounded-2xl border border-dashed border-slate-300 text-xs text-slate-400">
              QR not uploaded
            </div>
          )}
          {gym?.upi_id && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs font-mono font-bold text-slate-800">
              <span>{gym.upi_id}</span>
              <button type="button" onClick={copyUpi} className="text-emerald-600 hover:text-emerald-700">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">
            {gym?.payment_instructions || 'Pay the exact plan amount and enter your 12-digit UTR reference.'}
          </p>
        </div>
      </div>

      <div className="gnx-card p-5">
        <h2 className="text-base font-bold text-slate-900 mb-3">My Payment Submissions</h2>
        {payments.length === 0 ? (
          <p className="text-sm text-slate-500">No payments submitted yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-sm">
            {payments.map((p) => (
              <div key={p.id} className="flex flex-col sm:flex-row sm:items-center justify-between py-3 gap-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    {p.plan_name} · {formatCurrency(p.amount)}
                  </p>
                  <p className="text-xs font-mono text-slate-500">
                    UTR: {p.utr_number} · {formatDateTime(p.submitted_at)}
                  </p>
                  {p.rejection_reason && (
                    <p className="text-xs text-rose-600 mt-0.5">Rejected: {p.rejection_reason}</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {p.receipt_number && (
                    <span className="text-xs font-mono text-emerald-700">{p.receipt_number}</span>
                  )}
                  <StatusBadge status={p.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
