import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Apple, Brain, CheckCircle2, CheckSquare, Clock, Dumbbell, UserCheck, Users } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { DailyWorkoutItem } from '../../types';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatDate } from '../../utils/format';

interface TrainerDash {
  metrics: {
    total_active_clients: number;
    pending_client_requests: number;
    todays_assigned_workouts: number;
    completed_workouts: number;
    incomplete_workouts: number;
    pending_verifications: number;
    pending_ai_reviews: number;
    missed_workouts: number;
  };
  todays_workouts: DailyWorkoutItem[];
  recent_activity: DailyWorkoutItem[];
}

export const TrainerDashboard: React.FC = () => {
  const [data, setData] = useState<TrainerDash | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<TrainerDash>('/trainer/dashboard')
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load trainer dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Loading trainer workspace..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const { metrics, todays_workouts, recent_activity } = data;

  return (
    <div className="space-y-6">
      <div className="gnx-card p-6 bg-gradient-to-r from-[#063B2E] to-[#079B59] text-white border-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Welcome back, Coach!</h1>
          <p className="mt-1 text-sm text-[#E4F7EC]/85">
            Track assigned clients, verify workouts, manage diet plans, and monitor today&apos;s sessions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/trainer/verifications"
            className="rounded-[12px] bg-[#F59E0B] px-4 py-2 text-xs font-bold text-[#111827] hover:bg-[#D97706] hover:text-white transition"
          >
            Verify Workouts ({metrics.pending_verifications})
          </Link>
          <Link
            to="/trainer/diet-plans"
            className="inline-flex items-center gap-1.5 rounded-[12px] bg-white/15 px-4 py-2 text-xs font-bold text-white hover:bg-white/25 transition"
          >
            <Apple className="h-3.5 w-3.5" />
            Diet Plans
          </Link>
          <Link
            to="/trainer/workout-builder"
            className="rounded-[12px] bg-white px-4 py-2 text-xs font-bold text-[#063B2E] hover:bg-[#E4F7EC] transition"
          >
            + Assign Workout
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Assigned Members" value={metrics.total_active_clients} icon={Users} accent="emerald" />
        <StatCard title="Pending Verifications" value={metrics.pending_verifications} icon={CheckSquare} accent="amber" />
        <StatCard title="FITMIND AI Reviews" value={metrics.pending_ai_reviews} icon={Brain} accent="indigo" />
        <StatCard title="Client Requests" value={metrics.pending_client_requests} icon={UserCheck} accent="sky" />
        <StatCard title="Today's Sessions" value={metrics.todays_assigned_workouts} icon={Dumbbell} accent="sky" />
        <StatCard title="Verified Today" value={metrics.completed_workouts} icon={CheckCircle2} accent="emerald" />
        <StatCard title="In Progress / Open" value={metrics.incomplete_workouts} icon={Clock} accent="amber" />
        <StatCard title="Missed Workouts" value={metrics.missed_workouts} icon={Clock} accent="rose" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gnx-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#111827]">Today&apos;s Client Workouts</h2>
            <Link to="/trainer/assigned-workouts" className="text-xs font-semibold text-[#079B59] hover:underline">
              View All
            </Link>
          </div>
          {todays_workouts.length === 0 ? (
            <EmptyState title="No workouts assigned today" description="Use Workout Builder to assign today's routines." />
          ) : (
            <div className="space-y-3">
              {todays_workouts.map((w) => (
                <div key={w.id} className="rounded-[14px] border border-[#E5EAF0] p-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-[#111827]">{w.member_name}</p>
                      <p className="text-xs text-[#6B7280]">{w.title}</p>
                    </div>
                    <StatusBadge status={w.is_rest_day ? 'rest_day' : w.status} />
                  </div>
                  {!w.is_rest_day && (
                    <div className="mt-2.5">
                      <div className="flex justify-between text-[11px] text-[#6B7280] mb-1">
                        <span>{w.completed_sets} / {w.total_sets} sets</span>
                        <span className="font-semibold text-[#079B59]">{w.completion_percentage}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#F5F7FB] overflow-hidden border border-[#E5EAF0]">
                        <div
                          className="h-full bg-[#079B59] transition-all"
                          style={{ width: `${w.completion_percentage}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-4">Recent Client Activity</h2>
          {recent_activity.length === 0 ? (
            <EmptyState title="No workout activity yet" />
          ) : (
            <div className="divide-y divide-[#E5EAF0]">
              {recent_activity.map((w) => (
                <div key={w.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-semibold text-[#111827]">{w.member_name}</p>
                    <p className="text-xs text-[#6B7280]">
                      {w.title} · {formatDate(w.workout_date)}
                    </p>
                  </div>
                  <StatusBadge status={w.is_rest_day ? 'rest_day' : w.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
