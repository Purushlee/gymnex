import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { ErrorBanner, SuccessBanner } from '../../components/UIStates';
import { PasswordInput } from '../../components/PasswordInput';

export const ForgotPassword: React.FC = () => {
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      const res = await api.post<{ message: string }>('/auth/reset-password', {
        email: email.trim(),
        new_password: newPassword,
      });
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to reset password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-6">
      <div className="gnx-card w-full max-w-md p-8">
        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] hover:text-[#111827]">
          <ArrowLeft className="h-4 w-4" />
          Back to Login
        </Link>

        <div className="mt-5 flex items-center gap-3">
          <div className="rounded-[12px] bg-[#E4F7EC] p-2.5 text-[#079B59]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#111827]">Reset Password</h1>
            <p className="text-xs text-[#6B7280]">Update your password or contact the gym owner.</p>
          </div>
        </div>

        <form onSubmit={handleReset} className="mt-6 space-y-4">
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
          <SuccessBanner message={message} />

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Registered Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="member1@gymnex.com"
              className="gnx-input mt-1.5"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              New Password
            </label>
            <PasswordInput
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="mt-1.5"
            />
          </div>

          <button type="submit" disabled={submitting} className="gnx-btn-primary w-full px-4 py-2.5 text-sm">
            {submitting ? 'Updating...' : 'Reset Password'}
          </button>
        </form>
      </div>
    </div>
  );
};
