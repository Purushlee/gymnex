import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Flame, Lock } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { StatusBadge } from '../../components/StatusBadge';
import { ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatDate } from '../../utils/format';

interface RewardRow {
  id: number;
  milestone_days: number;
  title: string;
  reward_type: string;
  reward_value: string;
  status: string;
  generated_at: string;
  expires_at?: string | null;
  redeemed_at?: string | null;
}

interface RewardsResp {
  current_streak: number;
  longest_streak: number;
  rewards: RewardRow[];
}

const MILESTONE_TARGETS = [
  { days: 7, label: '7-Day Streak', desc: 'Achievement Badge' },
  { days: 30, label: '30-Day Streak', desc: '10% Renewal Discount or 500 Fit-Credits' },
  { days: 60, label: '60-Day Streak', desc: '1000 Fit-Credits' },
  { days: 90, label: '90-Day Streak', desc: '20% Renewal Discount' },
];

export const MemberRewards: React.FC = () => {
  const [data, setData] = useState<RewardsResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [redeemingId, setRedeemingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<RewardsResp>('/member/rewards');
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load rewards');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRedeem = async (id: number) => {
    setRedeemingId(id);
    setError(null);
    try {
      await api.post(`/member/rewards/${id}/redeem`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to redeem reward');
    } finally {
      setRedeemingId(null);
    }
  };

  if (loading) return <LoadingState />;
  if (error && !data) return <ErrorBanner message={error} />;
  if (!data) return null;

  const rewardByMilestone = new Map(data.rewards.map((r) => [r.milestone_days, r]));

  return (
    <div className="space-y-6">
      <div className="gnx-card bg-gradient-to-r from-[#063B2E] to-[#079B59] p-6 text-white border-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amber-100">Streak Milestone Engine</p>
            <h1 className="mt-1 text-2xl font-extrabold">Your Consistency Rewards</h1>
            <p className="mt-1 text-sm text-white/90">
              Complete daily assigned workouts consecutively to unlock rewards without duplicates.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl bg-slate-950/25 px-5 py-3 backdrop-blur-xs">
            <Flame className="h-6 w-6 text-amber-200" />
            <div>
              <p className="text-2xl font-black leading-none">{data.current_streak} Days</p>
              <p className="text-[11px] text-amber-100 mt-0.5">Current Streak</p>
            </div>
          </div>
        </div>
      </div>

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {MILESTONE_TARGETS.map((m) => {
          const unlocked = rewardByMilestone.get(m.days);
          const pct = Math.min(100, Math.round((data.current_streak / m.days) * 100));
          return (
            <div key={m.days} className="gnx-card gnx-card-hover p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`rounded-xl p-2.5 ${
                        unlocked ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {unlocked ? <Award className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900">{m.label}</h3>
                      <p className="text-xs text-slate-500">{m.desc}</p>
                    </div>
                  </div>
                  {unlocked && <StatusBadge status={unlocked.status} />}
                </div>

                <div className="mt-4">
                  <div className="flex justify-between text-xs text-slate-500 mb-1">
                    <span>Progress</span>
                    <span>
                      {Math.min(data.current_streak, m.days)} / {m.days} days
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full ${unlocked ? 'bg-emerald-500' : 'bg-amber-500'}`}
                      style={{ width: `${unlocked ? 100 : pct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                {unlocked ? (
                  <>
                    <div className="text-slate-500">
                      <p>Earned: {formatDate(unlocked.generated_at)}</p>
                      {unlocked.expires_at && <p>Expires: {formatDate(unlocked.expires_at)}</p>}
                    </div>
                    {unlocked.status === 'available' ? (
                      <button
                        type="button"
                        disabled={redeemingId === unlocked.id}
                        onClick={() => handleRedeem(unlocked.id)}
                        className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-emerald-600"
                      >
                        {redeemingId === unlocked.id ? 'Redeeming...' : 'Redeem Reward'}
                      </button>
                    ) : unlocked.status === 'redeemed' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                        <CheckCircle2 className="h-4 w-4" />
                        Redeemed {formatDate(unlocked.redeemed_at)}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-slate-400">
                    {m.days - data.current_streak} more day(s) to unlock
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
