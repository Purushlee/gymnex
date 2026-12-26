import React, { useCallback, useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/UIStates';

interface TrainerBrowseCard {
  id: number;
  trainer_code: string;
  full_name: string;
  specialization?: string | null;
  experience_years: number;
  description?: string | null;
  connection_status: string;
}

export const MemberFindTrainer: React.FC = () => {
  const [trainers, setTrainers] = useState<TrainerBrowseCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<TrainerBrowseCard | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<TrainerBrowseCard[]>('/member/trainers');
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

  const sendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setError(null);
    try {
      await api.post('/member/trainer-requests', {
        trainer_id: target.id,
        request_message: message || null,
      });
      setTarget(null);
      setMessage('');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send trainer request');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Find a Trainer</h1>
        <p className="text-sm text-slate-500">Browse available gym trainers and send a coaching request</p>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      {loading ? (
        <LoadingState />
      ) : trainers.length === 0 ? (
        <EmptyState title="No trainers available yet" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {trainers.map((t) => (
            <div key={t.id} className="gnx-card gnx-card-hover p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{t.full_name}</h3>
                    <p className="text-xs font-semibold text-emerald-700">{t.specialization || 'Fitness Coach'}</p>
                  </div>
                  {t.connection_status !== 'none' && <StatusBadge status={t.connection_status} />}
                </div>
                <p className="mt-2 text-xs text-slate-500">{t.experience_years} years experience</p>
                <p className="mt-2 text-sm text-slate-600">{t.description || 'Certified gym coach.'}</p>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100">
                {t.connection_status === 'accepted' ? (
                  <span className="text-xs font-bold text-emerald-700">Your Active Trainer</span>
                ) : t.connection_status === 'pending' ? (
                  <span className="text-xs font-semibold text-amber-700">Request Pending Trainer Approval</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTarget(t)}
                    className="gnx-btn-primary w-full py-2 text-xs"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Request Coaching
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title={target ? `Request ${target.full_name}` : ''}
        subtitle="Share your goal or preferred training time."
      >
        <form onSubmit={sendRequest} className="space-y-4">
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Hi! I'd like help with strength and fat loss workouts..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTarget(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold">
              Cancel
            </button>
            <button type="submit" className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600">
              Send Request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
