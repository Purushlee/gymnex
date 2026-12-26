import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Dumbbell, Mail } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../services/api';
import { getRoleHomePath } from '../../utils/format';
import { ErrorBanner } from '../../components/UIStates';
import { PasswordInput } from '../../components/PasswordInput';

const DEMO_ACCOUNTS = [
  { label: 'Gym Owner', email: 'owner@gymnex.com', badge: 'Owner' },
  { label: 'Trainer (Rahul)', email: 'trainer@gymnex.com', badge: 'Trainer' },
  { label: 'Member 1 (Arjun)', email: 'member1@gymnex.com', badge: 'Member' },
  { label: 'Member 2 (Sneha)', email: 'member2@gymnex.com', badge: 'Member' },
];

export const Login: React.FC = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={getRoleHomePath(user.role)} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const loggedIn = await login(email.trim(), password);
      navigate(getRoleHomePath(loggedIn.role), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('Gymnex@123');
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex flex-col lg:flex-row">
      <div className="lg:w-[48%] bg-[#063B2E] p-8 sm:p-12 lg:p-16 flex flex-col justify-between text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-[#16B86A] text-[#063B2E] shadow-lg">
            <Dumbbell className="h-6 w-6" />
          </div>
          <div>
            <span className="text-xl font-black tracking-wide">GYMNEX</span>
            <p className="text-xs text-[#E4F7EC]/80">Gym Management & Fitness Platform</p>
          </div>
        </div>

        <div className="my-10 lg:my-0 max-w-lg">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#079B59]/30 px-3 py-1 text-xs font-semibold text-[#E4F7EC] ring-1 ring-[#16B86A]/40">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#16B86A]" />
            Unified Gym Operations
          </span>
          <h1 className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Built for Gym Owners, Trainers, and Members.
          </h1>
          <p className="mt-4 text-white/75 text-sm sm:text-base leading-relaxed">
            Manage memberships, GPay UTR verification, slot capacities, workout assignments, Indian nutrition plans, attendance logs, and streak rewards in one fast SaaS workspace.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-3">
            <div className="rounded-[14px] bg-white/10 p-3.5 ring-1 ring-white/10">
              <p className="text-sm font-bold text-[#16B86A]">Owner</p>
              <p className="text-[11px] text-white/75 mt-1">Revenue, Slots & Ops</p>
            </div>
            <div className="rounded-[14px] bg-white/10 p-3.5 ring-1 ring-white/10">
              <p className="text-sm font-bold text-[#16B86A]">Trainer</p>
              <p className="text-[11px] text-white/75 mt-1">Workouts, Diets & AI</p>
            </div>
            <div className="rounded-[14px] bg-white/10 p-3.5 ring-1 ring-white/10">
              <p className="text-sm font-bold text-[#16B86A]">Member</p>
              <p className="text-[11px] text-white/75 mt-1">Check-ins & Streaks</p>
            </div>
          </div>
        </div>

        <p className="text-xs text-white/60">
          GYMNEX Platform · Asia/Kolkata · Role-Protected Access
        </p>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-5">
          <div className="gnx-card p-6 sm:p-8">
            <h2 className="text-2xl font-bold text-[#111827]">Sign in to GYMNEX</h2>
            <p className="mt-1 text-sm text-[#6B7280]">
              Enter your credentials to access your workspace.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <ErrorBanner message={error} onDismiss={() => setError(null)} />

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                  Email Address
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B7280]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gymnex.com"
                    className="gnx-input pl-10"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                    Password
                  </label>
                  <Link to="/forgot-password" className="text-xs font-semibold text-[#079B59] hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="mt-1.5">
                  <PasswordInput
                    showLeftIcon
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="gnx-btn-primary w-full px-4 py-3 text-sm"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          <div className="gnx-card p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">
                Demo Accounts
              </p>
              <span className="rounded-full bg-[#E4F7EC] px-2.5 py-0.5 text-[11px] font-mono font-semibold text-[#063B2E]">
                Pass: Gymnex@123
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc.email)}
                  className="flex items-center justify-between rounded-[12px] border border-[#E5EAF0] bg-white px-3 py-2 text-left text-xs hover:border-[#079B59] hover:bg-[#E4F7EC]/40 transition"
                >
                  <span className="font-semibold text-[#111827] truncate">{acc.label}</span>
                  <span className="ml-2 rounded-full bg-[#F5F7FB] px-2 py-0.5 text-[10px] font-bold text-[#6B7280]">
                    {acc.badge}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
