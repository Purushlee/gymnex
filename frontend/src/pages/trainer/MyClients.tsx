import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Dumbbell, Flame } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { StatusBadge } from '../../components/StatusBadge';
import { SearchBar } from '../../components/SearchBar';
import { ProfileAvatar } from '../../components/ProfileCard';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { formatDate } from '../../utils/format';

interface ClientCard {
  member_id: number;
  member_code: string;
  full_name: string;
  email: string;
  phone?: string;
  profile_photo_url?: string | null;
  fitness_goal?: string;
  membership_status: string;
  today_workout_title?: string | null;
  today_workout_status?: string | null;
  last_workout_date?: string | null;
  current_streak: number;
  workout_completion_percentage: number;
}

export const TrainerMyClients: React.FC = () => {
  const [clients, setClients] = useState<ClientCard[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<ClientCard[]>('/trainer/clients')
      .then(setClients)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load clients'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.full_name.toLowerCase().includes(q) ||
        c.member_code.toLowerCase().includes(q) ||
        (c.fitness_goal || '').toLowerCase().includes(q)
    );
  }, [clients, search]);

  if (loading) return <LoadingState label="Loading assigned clients..." />;
  if (error) return <ErrorBanner message={error} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Clients"
        subtitle="Accepted clients connected to your coaching profile."
        actions={
          <Link to="/trainer/workout-builder" className="gnx-btn-primary px-4 py-2.5 text-xs">
            <Dumbbell className="h-4 w-4" />
            Assign Workout
          </Link>
        }
      />

      {clients.length > 0 && (
        <div className="gnx-card p-4">
          <SearchBar value={search} onChange={setSearch} placeholder="Search clients by name, code, or goal..." />
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title={clients.length === 0 ? 'No connected clients yet' : 'No clients match your search'}
          description="Accept incoming client coaching requests to begin assigning workouts."
          action={
            clients.length === 0 ? (
              <Link to="/trainer/requests" className="gnx-btn-primary px-4 py-2 text-xs">
                View Client Requests
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((c) => (
            <div key={c.member_id} className="gnx-card gnx-card-hover p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProfileAvatar name={c.full_name} photoUrl={c.profile_photo_url} size="md" />
                    <div className="min-w-0">
                      <Link
                        to={`/trainer/clients/${c.member_id}`}
                        className="block truncate text-base font-bold text-[#111827] hover:text-[#079B59]"
                      >
                        {c.full_name}
                      </Link>
                      <p className="text-xs font-mono text-[#6B7280]">{c.member_code}</p>
                    </div>
                  </div>
                  <StatusBadge status={c.membership_status} />
                </div>

                <p className="mt-3 inline-flex rounded-full bg-[#E4F7EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#063B2E]">
                  {c.fitness_goal || 'General Fitness'}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2 rounded-[12px] bg-[#F5F7FB] p-3 text-xs">
                  <div>
                    <span className="text-[#6B7280]">Streak</span>
                    <p className="mt-0.5 flex items-center gap-1 font-bold text-[#D97706]">
                      <Flame className="h-3.5 w-3.5" />
                      {c.current_streak} days
                    </p>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">Completion</span>
                    <p className="mt-0.5 font-bold text-[#079B59]">{c.workout_completion_percentage}%</p>
                  </div>
                </div>

                <div className="mt-3 text-xs text-[#4B5563] space-y-1">
                  <p className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-semibold text-[#111827]">Today:</span>
                    {c.today_workout_title ? (
                      <>
                        <span className="truncate">{c.today_workout_title}</span>
                        <StatusBadge status={c.today_workout_status} />
                      </>
                    ) : (
                      'Not assigned'
                    )}
                  </p>
                  <p>
                    <span className="font-semibold text-[#111827]">Last Completed:</span>{' '}
                    {formatDate(c.last_workout_date)}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex gap-2 border-t border-[#E5EAF0] pt-3.5">
                <Link to={`/trainer/clients/${c.member_id}`} className="gnx-btn-secondary flex-1 py-2 text-xs">
                  View Profile
                </Link>
                <Link to={`/trainer/workout-builder?memberId=${c.member_id}`} className="gnx-btn-primary flex-1 py-2 text-xs">
                  Assign
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
