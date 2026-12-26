import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Download, IndianRupee, Printer, Receipt, ShieldCheck, XCircle } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { SearchBar } from '../../components/SearchBar';
import { DataTable, ColumnDef } from '../../components/DataTable';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { formatCurrency, formatDateTime } from '../../utils/format';

interface PaymentRow {
  id: number;
  member_id: number;
  member_code: string;
  member_name: string;
  member_phone?: string | null;
  plan_name: string;
  duration_days: number;
  amount: number | string;
  utr_number: string;
  payment_method: string;
  status: string;
  receipt_number?: string | null;
  submitted_at: string;
  reviewed_at?: string | null;
  rejection_reason?: string | null;
  notes?: string | null;
}

export const OwnerPayments: React.FC = () => {
  const { gym } = useAuth();
  const { toast } = useToast();
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [filter, setFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approveTarget, setApproveTarget] = useState<PaymentRow | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PaymentRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [receiptTarget, setReceiptTarget] = useState<PaymentRow | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filter ? `?status_filter=${filter}` : '';
      const data = await api.get<PaymentRow[]>(`/owner/payments${qs}`);
      setPayments(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load payments');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (q) {
        const hit =
          p.member_name.toLowerCase().includes(q) ||
          p.member_code.toLowerCase().includes(q) ||
          p.utr_number.toLowerCase().includes(q) ||
          (p.receipt_number || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      const d = p.submitted_at.slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    });
  }, [payments, search, dateFrom, dateTo]);

  const summary = useMemo(() => {
    const approved = filtered.filter((p) => p.status === 'approved');
    const pending = filtered.filter((p) => p.status === 'pending');
    const nowMonth = new Date().toISOString().slice(0, 7);
    const totalRevenue = approved.reduce((s, p) => s + Number(p.amount), 0);
    const monthlyRevenue = approved
      .filter((p) => (p.reviewed_at || p.submitted_at).slice(0, 7) === nowMonth)
      .reduce((s, p) => s + Number(p.amount), 0);
    const pendingAmount = pending.reduce((s, p) => s + Number(p.amount), 0);
    return {
      totalRevenue,
      monthlyRevenue,
      pendingAmount,
      pendingCount: pending.length,
      completedCount: approved.length,
    };
  }, [filtered]);

  const handleApprove = async () => {
    if (!approveTarget) return;
    setBusyId(approveTarget.id);
    setError(null);
    try {
      const res = await api.patch<{ message: string; receipt_number: string }>(
        `/owner/payments/${approveTarget.id}/approve`
      );
      toast(`Approved! Receipt ${res.receipt_number}`);
      setApproveTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Approval failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    setError(null);
    try {
      await api.patch(`/owner/payments/${rejectTarget.id}/reject`, { reason: rejectReason });
      setRejectTarget(null);
      setRejectReason('');
      toast('Payment rejected and member notified', 'info');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Rejection failed');
    } finally {
      setBusyId(null);
    }
  };

  const columns: ColumnDef<PaymentRow>[] = [
    {
      key: 'utr_number',
      header: 'Transaction ID / UTR',
      sortable: true,
      sortValue: (p) => p.utr_number,
      render: (p) => (
        <div>
          <span className="font-mono text-xs font-bold text-[#111827] bg-[#F5F7FB] px-2 py-1 rounded-[8px]">
            {p.utr_number}
          </span>
          {p.receipt_number && (
            <p className="mt-1 text-[11px] font-semibold text-[#079B59]">{p.receipt_number}</p>
          )}
        </div>
      ),
    },
    {
      key: 'member_name',
      header: 'Member',
      sortable: true,
      sortValue: (p) => p.member_name.toLowerCase(),
      render: (p) => (
        <div>
          <Link to={`/owner/members/${p.member_id}`} className="font-semibold text-[#111827] hover:text-[#079B59]">
            {p.member_name}
          </Link>
          <p className="text-[11px] text-[#6B7280]">
            {p.member_code} · {p.plan_name}
          </p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      sortable: true,
      sortValue: (p) => Number(p.amount),
      render: (p) => (
        <span className="font-bold text-[#063B2E]">{formatCurrency(p.amount)}</span>
      ),
    },
    {
      key: 'submitted_at',
      header: 'Payment Date',
      sortable: true,
      sortValue: (p) => p.submitted_at,
      render: (p) => <span className="text-xs text-[#6B7280]">{formatDateTime(p.submitted_at)}</span>,
    },
    {
      key: 'payment_method',
      header: 'Method',
      render: (p) => <span className="text-xs font-medium text-[#4B5563]">{p.payment_method}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (p) => p.status,
      render: (p) => (
        <div>
          <StatusBadge status={p.status} />
          {p.rejection_reason && (
            <p className="mt-1 text-[11px] text-[#DC2626] max-w-[180px] truncate">{p.rejection_reason}</p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (p) => (
        <div className="inline-flex items-center gap-1.5">
          {p.status === 'pending' ? (
            <>
              <button
                type="button"
                disabled={busyId === p.id}
                onClick={() => setApproveTarget(p)}
                className="gnx-btn-primary px-3 py-1.5 text-xs"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve
              </button>
              <button
                type="button"
                disabled={busyId === p.id}
                onClick={() => {
                  setRejectTarget(p);
                  setRejectReason('');
                }}
                className="rounded-[10px] bg-[#FEE2E2] px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#FECACA]"
              >
                <XCircle className="h-3.5 w-3.5 inline mr-1" />
                Reject
              </button>
            </>
          ) : p.receipt_number ? (
            <button
              type="button"
              onClick={() => setReceiptTarget(p)}
              className="gnx-btn-secondary px-3 py-1.5 text-xs"
            >
              <Receipt className="h-3.5 w-3.5 text-[#079B59]" />
              Receipt
            </button>
          ) : (
            <span className="text-xs text-[#6B7280]">Reviewed</span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment Management"
        subtitle="Verify GPay / UPI UTR submissions, generate payment receipts, and manage subscriptions."
        actions={
          <>
            <Link to="/owner/subscriptions" className="gnx-btn-secondary px-3.5 py-2.5 text-xs">
              <ShieldCheck className="h-4 w-4 text-[#079B59]" />
              Subscriptions
            </Link>
            <button
              type="button"
              onClick={() => api.downloadCsv('/owner/reports?export=payments_csv', 'gymnex-payments-report.csv')}
              className="gnx-btn-primary px-4 py-2.5 text-xs"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Revenue"
          value={formatCurrency(summary.totalRevenue)}
          icon={IndianRupee}
          accent="emerald"
        />
        <StatCard
          title="Monthly Revenue"
          value={formatCurrency(summary.monthlyRevenue)}
          icon={IndianRupee}
          accent="indigo"
        />
        <StatCard
          title="Pending Payments"
          value={formatCurrency(summary.pendingAmount)}
          subtitle={`${summary.pendingCount} awaiting UTR verification`}
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="Completed Payments"
          value={summary.completedCount}
          icon={CheckCircle2}
          accent="emerald"
        />
      </div>

      <div className="gnx-card p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'All', value: '' },
            { label: 'Pending', value: 'pending' },
            { label: 'Approved', value: 'approved' },
            { label: 'Rejected', value: 'rejected' },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              onClick={() => setFilter(tab.value)}
              className={`rounded-[10px] px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === tab.value ? 'bg-[#079B59] text-white' : 'bg-[#F5F7FB] text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search member, UTR, or receipt..."
          rightSlot={
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="gnx-input w-auto py-1.5 text-xs"
                aria-label="From date"
              />
              <span className="text-[#6B7280]">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="gnx-input w-auto py-1.5 text-xs"
                aria-label="To date"
              />
            </div>
          }
        />
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <EmptyState title="No payments in this view" description="Member UTR submissions will appear here." />
      ) : (
        <DataTable data={filtered} columns={columns} rowKey={(p) => p.id} pageSize={10} />
      )}

      <ConfirmDialog
        open={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        onConfirm={handleApprove}
        title="Approve Payment & Activate Membership?"
        description={
          approveTarget
            ? `Confirm UTR ${approveTarget.utr_number} (${formatCurrency(approveTarget.amount)}) from ${approveTarget.member_name}. A receipt will be issued and subscription activated.`
            : ''
        }
        confirmLabel="Approve Payment"
        variant="primary"
        busy={busyId !== null}
      />

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Payment Submission"
        subtitle={rejectTarget ? `UTR: ${rejectTarget.utr_number} · ${rejectTarget.member_name}` : ''}
      >
        <form onSubmit={handleReject} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Rejection Reason *</label>
            <textarea
              required
              minLength={3}
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., UTR not matched in bank statement or incorrect amount"
              className="gnx-input mt-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectTarget(null)} className="gnx-btn-secondary px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" className="rounded-[12px] bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white">
              Confirm Reject
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(receiptTarget)} onClose={() => setReceiptTarget(null)} title="Payment Receipt">
        {receiptTarget && (
          <div className="space-y-4">
            <div className="rounded-[14px] border border-[#E5EAF0] bg-[#F5F7FB] p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Gym</span>
                <span className="font-bold text-[#111827]">{gym?.gym_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Receipt No</span>
                <span className="font-mono font-bold text-[#079B59]">{receiptTarget.receipt_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Member</span>
                <span className="font-semibold">{receiptTarget.member_name} ({receiptTarget.member_code})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Plan</span>
                <span className="font-semibold">{receiptTarget.plan_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">UTR Reference</span>
                <span className="font-mono">{receiptTarget.utr_number}</span>
              </div>
              <div className="flex justify-between border-t border-[#E5EAF0] pt-2 font-bold">
                <span>Amount Paid</span>
                <span className="text-[#079B59]">{formatCurrency(receiptTarget.amount)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print gnx-btn-primary w-full py-2.5 text-xs"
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
