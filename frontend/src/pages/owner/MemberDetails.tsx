import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Apple,
  ArrowLeft,
  CalendarCheck2,
  CreditCard,
  Dumbbell,
  Edit3,
  ShieldCheck,
  User,
} from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AIFitnessPlanItem, DailyWorkoutItem } from '../../types';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { ProfileAvatar } from '../../components/ProfileCard';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/UIStates';
import { formatCurrency, formatDate } from '../../utils/format';

interface MemberDetailData {
  profile: {
    id: number;
    member_code: string;
    full_name: string;
    email: string;
    phone?: string | null;
    is_active: boolean;
    fitness_goal?: string | null;
    gender?: string | null;
    date_of_birth?: string | null;
    height_cm?: number | null;
    weight_kg?: number | null;
    emergency_contact?: string | null;
    notes?: string | null;
    profile_photo_url?: string | null;
    created_at: string;
  };
  attendance_summary: {
    current_streak: number;
    longest_streak: number;
    total_present: number;
    total_leave: number;
    attendance_percentage: number;
  };
  subscriptions: {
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
    receipt_number?: string;
    submitted_at: string;
  }[];
  trainer_connections: {
    id: number;
    trainer_id: number;
    trainer_name?: string;
    specialization?: string;
    status: string;
    created_at: string;
  }[];
  attendance_history: {
    id: number;
    attendance_date: string;
    status: string;
    notes?: string;
  }[];
  workouts?: DailyWorkoutItem[];
  diet_plan?: AIFitnessPlanItem | null;
}

type TabKey = 'personal' | 'membership' | 'payments' | 'attendance' | 'workouts' | 'diet';

export const OwnerMemberDetails: React.FC = () => {
  const { id } = useParams();
  const { toast } = useToast();
  const [data, setData] = useState<MemberDetailData | null>(null);
  const [tab, setTab] = useState<TabKey>('personal');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    fitness_goal: '',
    emergency_contact: '',
    notes: '',
    is_active: true,
  });

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await api.get<MemberDetailData>(`/owner/members/${id}`);
      setData(res);
      setEditForm({
        full_name: res.profile.full_name,
        phone: res.profile.phone || '',
        fitness_goal: res.profile.fitness_goal || '',
        emergency_contact: res.profile.emergency_contact || '',
        notes: res.profile.notes || '',
        is_active: res.profile.is_active,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load member details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.put(`/owner/members/${id}`, editForm);
      setEditOpen(false);
      toast('Member profile updated');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update member');
    }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const {
    profile,
    attendance_summary,
    subscriptions,
    payments,
    trainer_connections,
    attendance_history,
    workouts = [],
    diet_plan,
  } = data;

  const activeTrainer = trainer_connections.find((t) => t.status === 'accepted');

  const tabs: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'personal', label: 'Personal & Trainer', icon: User },
    { key: 'membership', label: 'Membership & Renewals', icon: ShieldCheck },
    { key: 'payments', label: 'Payments', icon: CreditCard },
    { key: 'attendance', label: 'Attendance', icon: CalendarCheck2 },
    { key: 'workouts', label: 'Workouts', icon: Dumbbell },
    { key: 'diet', label: 'Diet Plan', icon: Apple },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link to="/owner/members" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6B7280] hover:text-[#111827]">
          <ArrowLeft className="h-4 w-4" />
          Back to Members
        </Link>
        <button type="button" onClick={() => setEditOpen(true)} className="gnx-btn-secondary px-4 py-2 text-xs">
          <Edit3 className="h-4 w-4" />
          Edit Member
        </button>
      </div>

      {/* Header Profile Card */}
      <div className="gnx-card p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <ProfileAvatar name={profile.full_name} photoUrl={profile.profile_photo_url} size="lg" />
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-bold text-[#111827]">{profile.full_name}</h1>
                <StatusBadge status={profile.is_active ? 'active' : 'inactive'} />
              </div>
              <p className="mt-1 text-sm text-[#6B7280]">
                <span className="font-mono font-semibold text-[#063B2E]">{profile.member_code}</span> · {profile.email} ·{' '}
                {profile.phone || 'No phone'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
            <div className="rounded-[14px] bg-[#E4F7EC] px-2.5 sm:px-4 py-2.5">
              <p className="text-base sm:text-lg font-bold text-[#079B59]">{attendance_summary.current_streak}d</p>
              <p className="text-[10px] sm:text-[11px] font-medium text-[#063B2E]">Current Streak</p>
            </div>
            <div className="rounded-[14px] bg-[#F5F7FB] px-2.5 sm:px-4 py-2.5">
              <p className="text-base sm:text-lg font-bold text-[#111827]">{attendance_summary.total_present}</p>
              <p className="text-[10px] sm:text-[11px] text-[#6B7280]">Days Present</p>
            </div>
            <div className="rounded-[14px] bg-[#EFF6FF] px-2.5 sm:px-4 py-2.5">
              <p className="text-base sm:text-lg font-bold text-[#2563EB]">{attendance_summary.attendance_percentage}%</p>
              <p className="text-[10px] sm:text-[11px] text-[#2563EB]">Attendance</p>
            </div>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="mt-6 flex flex-wrap gap-1.5 border-t border-[#E5EAF0] pt-4">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-[12px] px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#079B59] text-white'
                    : 'bg-[#F5F7FB] text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      {tab === 'personal' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="gnx-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[#111827]">Personal & Body Information</h2>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-xs text-[#6B7280]">Fitness Goal</span>
                <p className="font-semibold text-[#111827]">{profile.fitness_goal || '—'}</p>
              </div>
              <div>
                <span className="text-xs text-[#6B7280]">Gender / DOB</span>
                <p className="font-semibold text-[#111827]">
                  {profile.gender || '—'} · {formatDate(profile.date_of_birth)}
                </p>
              </div>
              <div>
                <span className="text-xs text-[#6B7280]">Height / Weight</span>
                <p className="font-semibold text-[#111827]">
                  {profile.height_cm ? `${profile.height_cm} cm` : '—'} / {profile.weight_kg ? `${profile.weight_kg} kg` : '—'}
                </p>
              </div>
              <div>
                <span className="text-xs text-[#6B7280]">Joined Date</span>
                <p className="font-semibold text-[#111827]">{formatDate(profile.created_at)}</p>
              </div>
              <div className="col-span-2">
                <span className="text-xs text-[#6B7280]">Emergency Contact</span>
                <p className="font-semibold text-[#111827]">{profile.emergency_contact || '—'}</p>
              </div>
              {profile.notes && (
                <div className="col-span-2 rounded-[12px] bg-[#F5F7FB] p-3 text-xs text-[#4B5563]">
                  <span className="font-semibold text-[#111827]">Notes: </span>
                  {profile.notes}
                </div>
              )}
            </div>
          </div>

          <div className="gnx-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[#111827]">Trainer Assignment</h2>
            {activeTrainer ? (
              <div className="rounded-[14px] border border-[#079B59]/25 bg-[#E4F7EC]/40 p-4">
                <p className="text-sm font-bold text-[#063B2E]">{activeTrainer.trainer_name}</p>
                <p className="text-xs text-[#079B59]">{activeTrainer.specialization || 'General Training'}</p>
                <p className="mt-1 text-xs text-[#6B7280]">Connected since {formatDate(activeTrainer.created_at)}</p>
              </div>
            ) : (
              <p className="text-sm text-[#6B7280]">No active trainer assigned.</p>
            )}
            {trainer_connections.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">Connection History</p>
                {trainer_connections.map((tc) => (
                  <div key={tc.id} className="flex items-center justify-between rounded-[12px] border border-[#E5EAF0] px-3 py-2 text-xs">
                    <span className="font-medium text-[#111827]">{tc.trainer_name}</span>
                    <StatusBadge status={tc.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'membership' && (
        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-4">Membership & Renewal History</h2>
          {subscriptions.length === 0 ? (
            <EmptyState title="No subscriptions yet" />
          ) : (
            <div className="space-y-3">
              {subscriptions.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-[14px] border border-[#E5EAF0] p-4">
                  <div>
                    <p className="font-semibold text-[#111827]">{s.plan_name}</p>
                    <p className="text-xs text-[#6B7280]">
                      {formatDate(s.start_date)} to {formatDate(s.end_date)} · {s.duration_days} days
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={s.status} />
                    <p className="text-xs font-bold text-[#111827] mt-1">{formatCurrency(s.amount)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'payments' && (
        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-4">Payment History</h2>
          {payments.length === 0 ? (
            <EmptyState title="No payments submitted" />
          ) : (
            <div className="space-y-3">
              {payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-[14px] border border-[#E5EAF0] p-4">
                  <div>
                    <p className="font-semibold text-[#111827]">
                      {p.plan_name} · {formatCurrency(p.amount)}
                    </p>
                    <p className="text-xs font-mono text-[#6B7280]">UTR: {p.utr_number}</p>
                    {p.receipt_number && (
                      <p className="text-[11px] font-semibold text-[#079B59] mt-0.5">Receipt: {p.receipt_number}</p>
                    )}
                  </div>
                  <div className="text-right">
                    <StatusBadge status={p.status} />
                    <p className="text-[11px] text-[#6B7280] mt-1">{formatDate(p.submitted_at)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'attendance' && (
        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-4">Attendance History (Last 45 Entries)</h2>
          {attendance_history.length === 0 ? (
            <EmptyState title="No attendance logs yet" />
          ) : (
            <div className="flex flex-wrap gap-2">
              {attendance_history.map((a) => (
                <div key={a.id} className="flex items-center gap-2 rounded-[12px] border border-[#E5EAF0] bg-[#F5F7FB]/50 px-3 py-2 text-xs">
                  <span className="font-semibold text-[#111827]">{formatDate(a.attendance_date)}</span>
                  <StatusBadge status={a.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'workouts' && (
        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-4">Assigned Workouts</h2>
          {workouts.length === 0 ? (
            <EmptyState title="No workouts assigned yet" />
          ) : (
            <div className="space-y-3">
              {workouts.map((w) => (
                <div key={w.id} className="flex items-center justify-between rounded-[14px] border border-[#E5EAF0] p-4">
                  <div>
                    <p className="font-semibold text-[#111827]">{w.title}</p>
                    <p className="text-xs text-[#6B7280]">
                      {formatDate(w.workout_date)} · Coach: {w.trainer_name || 'Trainer'} · {w.completed_sets}/{w.total_sets} sets
                    </p>
                  </div>
                  <StatusBadge status={w.is_rest_day ? 'rest_day' : w.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'diet' && (
        <div className="gnx-card p-5">
          <h2 className="text-base font-bold text-[#111827] mb-4">Diet & Nutrition Plan</h2>
          {!diet_plan ? (
            <EmptyState
              title="No diet plan assigned yet"
              description="Assign a structured diet plan from Diet Plans or wait for FITMIND onboarding."
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#111827]">{diet_plan.title}</h3>
                  <p className="text-xs text-[#6B7280]">{diet_plan.goal_summary}</p>
                </div>
                <StatusBadge status={diet_plan.status} />
              </div>
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-[12px] bg-[#F5F7FB] p-3">
                  <p className="font-bold text-[#111827]">{diet_plan.daily_calorie_target}</p>
                  <p className="text-[#6B7280]">kcal</p>
                </div>
                <div className="rounded-[12px] bg-[#E4F7EC] p-3">
                  <p className="font-bold text-[#079B59]">{diet_plan.protein_target_g}g</p>
                  <p className="text-[#063B2E]">Protein</p>
                </div>
                <div className="rounded-[12px] bg-[#FEF3C7] p-3">
                  <p className="font-bold text-[#B45309]">{diet_plan.carbs_target_g}g</p>
                  <p className="text-[#B45309]">Carbs</p>
                </div>
                <div className="rounded-[12px] bg-[#EFF6FF] p-3">
                  <p className="font-bold text-[#2563EB]">{diet_plan.fats_target_g}g</p>
                  <p className="text-[#2563EB]">Fats</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {diet_plan.diet_plan.meals.map((m) => (
                  <div key={m.meal} className="rounded-[12px] border border-[#E5EAF0] p-3 text-xs">
                    <p className="font-bold text-[#111827]">{m.meal}</p>
                    <p className="text-[#4B5563] mt-1">{m.items}</p>
                    {m.alternatives && <p className="text-[#6B7280] mt-1 italic">Alt: {m.alternatives}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Member">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Full Name</label>
            <input
              required
              value={editForm.full_name}
              onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
              className="gnx-input mt-1"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Phone</label>
            <input
              value={editForm.phone}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              className="gnx-input mt-1"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Fitness Goal</label>
            <input
              value={editForm.fitness_goal}
              onChange={(e) => setEditForm({ ...editForm, fitness_goal: e.target.value })}
              className="gnx-input mt-1"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#6B7280]">Notes</label>
            <textarea
              rows={2}
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
              className="gnx-input mt-1"
            />
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-[#111827]">
            <input
              type="checkbox"
              checked={editForm.is_active}
              onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })}
              className="h-4 w-4 accent-[#079B59]"
            />
            Account Active
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditOpen(false)} className="gnx-btn-secondary px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" className="gnx-btn-primary px-4 py-2 text-xs">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
