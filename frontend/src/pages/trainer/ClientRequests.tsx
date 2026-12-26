import React, { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { formatDateTime } from '../../utils/format';

interface RequestRow {
  id: number;
  member_id: number;
  member_code: string;
  member_name: string;
  member_phone?: string | null;
  fitness_goal?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  status: string;
  request_message?: string | null;
  created_at: string;
}

export const TrainerClientRequests: React.FC = () => {
  const { toast } = useToast();
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<RequestRow[]>('/trainer/requests');
      setRequests(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load requests');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (id: number, action: 'accept' | 'reject') => {
    setError(null);
    try {
      await api.patch(`/trainer/requests/${id}`, { action });
      toast(action === 'accept' ? 'Client request accepted' : 'Request rejected', action === 'accept' ? 'success' : 'info');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Requests"
        subtitle="Review member profiles and accept incoming coaching requests."
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {loading ? (
        <LoadingState />
      ) : requests.length === 0 ? (
        <EmptyState title="No client requests" description="Requests from members browsing trainers will appear here." />
      ) : (
        <div className="space-y-4">
          {requests.map((r) => (
            <div
              key={r.id}
              className="gnx-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-base font-bold text-[#111827]">{r.member_name}</h3>
                  <span className="text-xs font-mono text-[#6B7280]">{r.member_code}</span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-xs text-[#4B5563]">
                  Goal: <span className="font-semibold text-[#111827]">{r.fitness_goal || 'Not specified'}</span> · Height:{' '}
                  {r.height_cm ? `${r.height_cm} cm` : '—'} · Weight: {r.weight_kg ? `${r.weight_kg} kg` : '—'}
                </p>
                {r.request_message && (
                  <p className="mt-1 rounded-[12px] bg-[#F5F7FB] px-3 py-2 text-xs text-[#374151] italic">
                    &ldquo;{r.request_message}&rdquo;
                  </p>
                )}
                <p className="text-[11px] text-[#6B7280]">Requested {formatDateTime(r.created_at)}</p>
              </div>

              {r.status === 'pending' && (
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => act(r.id, 'accept')}
                    className="gnx-btn-primary px-4 py-2 text-xs"
                  >
                    <Check className="h-4 w-4" />
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => act(r.id, 'reject')}
                    className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#FEE2E2] px-4 py-2 text-xs font-semibold text-[#DC2626] hover:bg-[#FECACA]"
                  >
                    <X className="h-4 w-4" />
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
