import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, TrendingUp } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { formatDate } from '../../utils/format';

interface ClientSummary {
  member_id: number;
  member_code: string;
  full_name: string;
  fitness_goal?: string;
  current_streak: number;
  workout_completion_percentage: number;
  last_workout_date?: string | null;
}

export const TrainerClientProgress: React.FC = () => {
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<ClientSummary[]>('/trainer/clients')
      .then(setClients)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load client progress'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Progress"
        subtitle="Compare workout adherence, attendance streaks, and milestones across your clients."
      />

      {clients.length === 0 ? (
        <EmptyState title="No active clients to track" />
      ) : (
        <div className="space-y-4">
          {clients.map((c) => (
            <div
              key={c.member_id}
              className="gnx-card gnx-card-hover p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <Link
                  to={`/trainer/clients/${c.member_id}`}
                  className="text-base font-bold text-[#111827] hover:text-[#079B59]"
                >
                  {c.full_name}
                </Link>
                <p className="text-xs text-[#6B7280]">
                  {c.member_code} · Goal: {c.fitness_goal || 'General'} · Last Workout:{' '}
                  {formatDate(c.last_workout_date)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                <div className="flex items-center gap-1.5 text-sm font-bold text-[#D97706]">
                  <Flame className="h-4 w-4" />
                  {c.current_streak}d streak
                </div>
                <div className="flex items-center gap-1.5 text-sm font-bold text-[#079B59]">
                  <TrendingUp className="h-4 w-4" />
                  {c.workout_completion_percentage}% completion
                </div>
                <Link to={`/trainer/clients/${c.member_id}`} className="gnx-btn-secondary px-3 py-1.5 text-xs">
                  Full Report
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
