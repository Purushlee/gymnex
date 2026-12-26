import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer, QrCode, Receipt } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/format';

interface SubResponse {
  current_subscription?: {
    id: number;
    plan_name: string;
    duration_days: number;
    amount: number;
    start_date?: string;
    end_date?: string;
    status: string;
  } | null;
  subscription_history: {
    id: number;
    plan_name: string;
    duration_days: number;
    amount: number;
    start_date?: string;
    end_date?: string;
    status: string;
  }[];
  payments: {
    id: number;
    plan_name: string;
    amount: number;
    utr_number: string;
    status: string;
    receipt_number?: string | null;
    submitted_at: string;
    reviewed_at?: string | null;
    rejection_reason?: string | null;
  }[];
}

export const MemberMembership: React.FC = () => {
  const { user, gym } = useAuth();
  const [data, setData] = useState<SubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubResponse['payments'][number] | null>(null);

  useEffect(() => {
    api
      .get<SubResponse>('/members/me/subscription')
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load membership'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const { current_subscription, subscription_history, payments } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Membership</h1>
          <p className="text-sm text-slate-500">Current plan status, renewal history, and payment receipts</p>
        </div>
        <Link to="/member/payments" className="gnx-btn-primary px-4 py-2.5 text-xs">
          <QrCode className="h-4 w-4" />
          Renew / Pay via GPay
        </Link>
      </div>

      <div className="gnx-card p-6">
        {current_subscription ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-bold text-slate-900">{current_subscription.plan_name}</h2>
                <StatusBadge status={current_subscription.status} />
              </div>
              <p className="mt-1 text-sm text-slate-600">
                Valid from <strong>{formatDate(current_subscription.start_date)}</strong> to{' '}
                <strong>{formatDate(current_subscription.end_date)}</strong>
              </p>
            </div>
            <p className="text-2xl font-extrabold text-slate-900">
              {formatCurrency(current_subscription.amount)}
            </p>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">No Active Membership</h2>
              <p className="text-sm text-slate-500">Select a membership plan and submit your GPay UTR to activate.</p>
            </div>
            <Link
              to="/member/payments"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
            >
              Choose Plan
            </Link>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gnx-card p-5">
          <h3 className="text-base font-bold text-slate-900 mb-3">Payment & Receipt History</h3>
          {payments.length === 0 ? (
            <p className="text-sm text-slate-500">No payments submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {payments.map((p) => (
                <div key={p.id} className="rounded-xl border border-slate-100 p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {p.plan_name} · {formatCurrency(p.amount)}
                    </p>
                    <p className="text-xs font-mono text-slate-500">UTR: {p.utr_number}</p>
                    {p.rejection_reason && (
                      <p className="text-xs text-rose-600 mt-0.5">Reason: {p.rejection_reason}</p>
                    )}
                  </div>
                  <div className="text-right space-y-1">
                    <StatusBadge status={p.status} />
                    {p.receipt_number && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setReceipt(p)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Receipt
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="gnx-card p-5">
          <h3 className="text-base font-bold text-[#111827] mb-3">Subscription History</h3>
          {subscription_history.length === 0 ? (
            <p className="text-sm text-slate-500">No subscription history.</p>
          ) : (
            <div className="space-y-3">
              {subscription_history.map((s) => (
                <div key={s.id} className="rounded-xl border border-slate-100 p-3.5 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-slate-900">{s.plan_name}</p>
                    <p className="text-xs text-slate-500">
                      {formatDate(s.start_date)} → {formatDate(s.end_date)}
                    </p>
                  </div>
                  <StatusBadge status={s.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal open={Boolean(receipt)} onClose={() => setReceipt(null)} title="Payment Receipt">
        {receipt && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Gym</span>
                <span className="font-bold text-slate-900">{gym?.gym_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt No</span>
                <span className="font-mono font-bold text-emerald-700">{receipt.receipt_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Member</span>
                <span className="font-semibold">{user?.full_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Plan</span>
                <span className="font-semibold">{receipt.plan_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">UTR Reference</span>
                <span className="font-mono">{receipt.utr_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Approved Date</span>
                <span>{formatDateTime(receipt.reviewed_at || receipt.submitted_at)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold">
                <span>Amount Paid</span>
                <span className="text-emerald-700">{formatCurrency(receipt.amount)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white"
            >
              <Printer className="h-4 w-4" />
              Print Receipt
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};
