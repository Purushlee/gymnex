import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { DailyWorkoutItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatDate } from '../../utils/format';

interface MyTrainerData {
  trainer?: {
    id: number;
    trainer_code: string;
    full_name: string;
    specialization?: string | null;
    experience_years: number;
    description?: string | null;
    phone?: string | null;
    email?: string | null;
    connection_status: string;
    connected_since: string;
  } | null;
  pending_request?: {
    trainer_name: string;
    status: string;
    created_at: string;
  } | null;
  workouts: DailyWorkoutItem[];
}

export const MemberMyTrainer: React.FC = () => {
  const [data, setData] = useState<MyTrainerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<MyTrainerData>('/member/my-trainer')
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load trainer'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Trainer</h1>
        <p className="text-sm text-slate-500">Your active coach and assigned workout schedule</p>
      </div>

      {!data.trainer ? (
        <EmptyState
          title={data.pending_request ? `Request pending with ${data.pending_request.trainer_name}` : 'No active trainer'}
          description="Browse trainers and send a request to start receiving personalized daily workouts."
          action={
            <Link to="/member/find-trainer" className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white">
              Browse Trainers
            </Link>
          }
        />
      ) : (
        <>
          <div className="gnx-card p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-bold text-slate-900">{data.trainer.full_name}</h2>
                  <StatusBadge status={data.trainer.connection_status} />
                </div>
                <p className="text-sm font-semibold text-emerald-700 mt-0.5">
                  {data.trainer.specialization || 'Fitness Coach'} · {data.trainer.experience_years} yrs experience
                </p>
                <p className="mt-2 text-sm text-slate-600">{data.trainer.description}</p>
              </div>
              {(data.trainer.phone || data.trainer.email) && (
                <div className="space-y-1.5 text-xs text-slate-700 bg-slate-50 rounded-xl p-3.5">
                  {data.trainer.phone && (
                    <p className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-emerald-600" />
                      {data.trainer.phone}
                    </p>
                  )}
                  {data.trainer.email && (
                    <p className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-emerald-600" />
                      {data.trainer.email}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="gnx-card p-5">
            <h3 className="text-base font-bold text-slate-900 mb-3">Workouts Assigned by {data.trainer.full_name}</h3>
            {data.workouts.length === 0 ? (
              <p className="text-sm text-slate-500">No workouts assigned yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {data.workouts.map((w) => (
                  <div key={w.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="font-semibold text-slate-900">{w.title}</p>
                      <p className="text-xs text-slate-500">
                        {formatDate(w.workout_date)} · {w.completed_sets}/{w.total_sets} sets ({w.completion_percentage}%)
                      </p>
                    </div>
                    <StatusBadge status={w.is_rest_day ? 'rest_day' : w.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
