import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Apple,
  Award,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Dumbbell,
  Flame,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { DailyWorkoutItem } from '../../types';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatDate } from '../../utils/format';

interface MemberDashboardData {
  member: {
    id: number;
    member_code: string;
    full_name: string;
    fitness_goal?: string | null;
  };
  subscription: {
    status: string;
    plan_name?: string | null;
    start_date?: string | null;
    end_date?: string | null;
  };
  current_trainer?: {
    id: number;
    full_name: string;
    specialization?: string | null;
  } | null;
  today_workout?: DailyWorkoutItem | null;
  onboarding_completed?: boolean;
  active_ai_plan_id?: number | null;
  active_ai_plan_title?: string | null;
  stats: {
    current_streak: number;
    longest_streak: number;
    total_completed_workouts: number;
    attendance_percentage: number;
    available_rewards_count: number;
  };
  available_rewards: {
    id: number;
    milestone_days: number;
    title: string;
    reward_value: string;
  }[];
}

export const MemberDashboard: React.FC = () => {
  const [data, setData] = useState<MemberDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<MemberDashboardData>('/member/dashboard')
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Loading your fitness dashboard..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const {
    member,
    subscription,
    current_trainer,
    today_workout,
    onboarding_completed,
    active_ai_plan_title,
    stats,
    available_rewards,
  } = data;

  return (
    <div className="space-y-6">
      {!onboarding_completed && (
        <div className="gnx-card border-[#2563EB]/25 bg-[#EFF6FF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#1E3A8A]">Complete Your Fitness Onboarding Assessment</p>
            <p className="text-xs text-[#1D4ED8]">
              Share your body stats, diet preferences, and goals so your trainer and FITMIND AI can tailor your plan.
            </p>
          </div>
          <Link
            to="/member/onboarding"
            className="rounded-[12px] bg-[#2563EB] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8] shrink-0"
          >
            Start Onboarding
          </Link>
        </div>
      )}

      <div className="gnx-card p-6 bg-gradient-to-r from-[#063B2E] via-[#063B2E] to-[#079B59] text-white border-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E4F7EC]">
              {member.member_code} · {member.fitness_goal || 'Fitness Member'}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold">Welcome back, {member.full_name}!</h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-[#E4F7EC]/90">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#16B86A]" />
                Membership: <strong className="text-white uppercase">{subscription.status}</strong>
                {subscription.end_date ? ` (Exp: ${formatDate(subscription.end_date)})` : ''}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-[#16B86A]" />
                Trainer: <strong className="text-white">{current_trainer?.full_name || 'Not Connected'}</strong>
              </span>
              {active_ai_plan_title && (
                <Link to="/member/fitmind" className="inline-flex items-center gap-1.5 hover:underline">
                  <Apple className="h-4 w-4 text-[#16B86A]" />
                  Diet & Plan: <strong className="text-white">{active_ai_plan_title}</strong>
                </Link>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              to="/member/schedule"
              className="inline-flex items-center gap-2 rounded-[12px] bg-white/15 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/25 transition"
            >
              <CalendarClock className="h-4 w-4" />
              Book Slot / QR
            </Link>
            <Link
              to="/member/today-workout"
              className="inline-flex items-center gap-2 rounded-[12px] bg-white px-5 py-2.5 text-xs font-bold text-[#063B2E] hover:bg-[#E4F7EC] transition"
            >
              <Dumbbell className="h-4 w-4" />
              {today_workout ? "Open Today's Workout" : 'Check Workouts'}
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Current Streak"
          value={`${stats.current_streak} days`}
          subtitle={`Longest: ${stats.longest_streak} days`}
          icon={Flame}
          accent="amber"
        />
        <StatCard
          title="Workouts Done"
          value={stats.total_completed_workouts}
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Attendance Rate"
          value={`${stats.attendance_percentage}%`}
          icon={CalendarCheck2}
          accent="indigo"
        />
        <StatCard
          title="Rewards Ready"
          value={stats.available_rewards_count}
          icon={Award}
          accent="sky"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="gnx-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-[#111827]">Today&apos;s Workout</h2>
            {today_workout && <StatusBadge status={today_workout.is_rest_day ? 'rest_day' : today_workout.status} />}
          </div>
          {!today_workout ? (
            <div className="py-4 text-sm text-[#6B7280]">
              No workout assigned for today yet.{' '}
              {!current_trainer && (
                <Link to="/member/find-trainer" className="font-semibold text-[#079B59] hover:underline">
                  Find a trainer
                </Link>
              )}
            </div>
          ) : today_workout.is_rest_day ? (
            <div className="rounded-[14px] bg-[#E0F2FE] p-4 text-sm text-[#0369A1]">
              <p className="font-bold">Planned Rest Day</p>
              <p className="mt-1 text-xs">Recovery preserves your attendance streak. Enjoy your rest!</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="font-bold text-[#111827]">{today_workout.title}</p>
                <p className="text-xs text-[#6B7280]">
                  {today_workout.completed_exercises} / {today_workout.total_exercises} exercises ·{' '}
                  {today_workout.completed_sets} / {today_workout.total_sets} sets completed
                </p>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#F5F7FB] overflow-hidden border border-[#E5EAF0]">
                <div
                  className="h-full bg-[#079B59] transition-all"
                  style={{ width: `${today_workout.completion_percentage}%` }}
                />
              </div>
              <Link to="/member/today-workout" className="gnx-btn-primary w-full py-2.5 text-xs">
                {today_workout.status === 'completed' || today_workout.status === 'verified'
                  ? 'View Completed Workout'
                  : 'Continue / Start Workout'}
              </Link>
            </div>
          )}
        </div>

        <div className="gnx-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-[#111827]">Available Streak Rewards</h2>
            <Link to="/member/rewards" className="text-xs font-semibold text-[#079B59] hover:underline">
              All Rewards
            </Link>
          </div>
          {available_rewards.length === 0 ? (
            <p className="py-4 text-sm text-[#6B7280]">
              Complete workouts consistently to unlock 7-day, 30-day, 60-day, and 90-day streak rewards.
            </p>
          ) : (
            <div className="space-y-3">
              {available_rewards.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-[14px] border border-[#079B59]/25 bg-[#E4F7EC]/50 p-3.5">
                  <div>
                    <p className="text-sm font-bold text-[#111827]">{r.title}</p>
                    <p className="text-xs font-medium text-[#079B59]">{r.reward_value}</p>
                  </div>
                  <Link to="/member/rewards" className="gnx-btn-primary px-3 py-1.5 text-xs">
                    Redeem
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
