import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Check, CheckCheck, SlidersHorizontal } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { NotificationItem } from '../../types';
import { EmptyState, ErrorBanner, LoadingState, PageHeader } from '../../components/UIStates';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDateTime } from '../../utils/format';

const CATEGORIES = [
  { key: 'all', label: 'All' },
  { key: 'payment', label: 'Payments' },
  { key: 'trainer', label: 'Schedule & Trainer' },
  { key: 'workout', label: 'Workouts & Diet' },
  { key: 'reward', label: 'Rewards' },
  { key: 'general', label: 'System' },
];

export const NotificationsCenter: React.FC = () => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [prefs, setPrefs] = useState({
    renewals: true,
    payments: true,
    bookings: true,
    workouts: true,
    attendance: true,
  });
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    try {
      const saved = localStorage.getItem('gymnex_notif_prefs');
      if (saved) setPrefs(JSON.parse(saved));
    } catch {
      // ignore
    }
  }, []);

  const updatePref = (key: keyof typeof prefs) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem('gymnex_notif_prefs', JSON.stringify(next));
      return next;
    });
    toast('Notification preference updated', 'info');
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get<NotificationItem[]>('/notifications');
      setItems(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (readFilter === 'unread' && item.is_read) return false;
      if (readFilter === 'read' && !item.is_read) return false;
      return true;
    });
  }, [items, category, readFilter]);

  const unreadCount = items.filter((i) => !i.is_read).length;

  const markRead = async (item: NotificationItem, openLink = false) => {
    try {
      if (!item.is_read) {
        await api.patch(`/notifications/${item.id}/read`);
        setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, is_read: true } : x)));
      }
      if (openLink && item.link) navigate(item.link);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update notification');
    }
  };

  const markAllRead = async () => {
    try {
      await api.post('/notifications/read-all');
      setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
      toast('All notifications marked as read');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to mark all read');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Center"
        subtitle="Real-time alerts for renewals, payments, bookings, trainer updates, and attendance."
        actions={
          unreadCount > 0 ? (
            <button type="button" onClick={markAllRead} className="gnx-btn-primary px-4 py-2.5 text-xs">
              <CheckCheck className="h-4 w-4" />
              Mark All Read ({unreadCount})
            </button>
          ) : undefined
        }
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 space-y-4">
          <div className="gnx-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setCategory(c.key)}
                  className={`rounded-[10px] px-3 py-1.5 text-xs font-semibold transition ${
                    category === c.key
                      ? 'bg-[#079B59] text-white'
                      : 'bg-[#F5F7FB] text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5">
              {(['all', 'unread', 'read'] as const).map((rf) => (
                <button
                  key={rf}
                  type="button"
                  onClick={() => setReadFilter(rf)}
                  className={`rounded-[10px] px-3 py-1.5 text-xs font-semibold capitalize transition ${
                    readFilter === rf
                      ? 'bg-[#063B2E] text-white'
                      : 'border border-[#E5EAF0] bg-white text-[#6B7280]'
                  }`}
                >
                  {rf}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <LoadingState label="Loading notifications..." />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No notifications in this view"
              description="Updates from payments, workouts, bookings, and system events appear here."
            />
          ) : (
            <div className="gnx-card divide-y divide-[#E5EAF0] overflow-hidden">
              {filtered.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 transition ${
                    item.is_read ? 'bg-white' : 'bg-[#E4F7EC]/35'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => markRead(item, true)}
                    className="flex items-start gap-3 text-left flex-1 min-w-0"
                  >
                    <div
                      className={`mt-0.5 rounded-[12px] p-2 shrink-0 ${
                        item.is_read ? 'bg-[#F5F7FB] text-[#6B7280]' : 'bg-[#E4F7EC] text-[#079B59]'
                      }`}
                    >
                      <Bell className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#111827]">{item.title}</span>
                        <StatusBadge status={item.category} />
                        {!item.is_read && (
                          <span className="h-2 w-2 rounded-full bg-[#079B59]" aria-label="Unread" />
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#4B5563]">{item.message}</p>
                      <p className="mt-1.5 text-[11px] text-[#6B7280]">{formatDateTime(item.created_at)}</p>
                    </div>
                  </button>

                  {!item.is_read && (
                    <button
                      type="button"
                      onClick={() => markRead(item, false)}
                      className="gnx-btn-secondary px-3 py-1.5 text-xs shrink-0"
                    >
                      <Check className="h-3.5 w-3.5 text-[#079B59]" />
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="gnx-card p-5 h-fit space-y-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#079B59]" />
            <h2 className="text-sm font-bold text-[#111827]">Alert Preferences</h2>
          </div>
          <p className="text-xs text-[#6B7280]">
            Choose which alerts are highlighted in your workspace feed.
          </p>
          <div className="space-y-3 text-xs">
            {[
              { key: 'renewals', label: 'Membership Renewals' },
              { key: 'payments', label: 'Payment Reminders & Approvals' },
              { key: 'bookings', label: 'Booking Confirmations & Cancels' },
              { key: 'workouts', label: 'Workouts & Trainer Changes' },
              { key: 'attendance', label: 'Attendance & Streak Alerts' },
            ].map((opt) => {
              const k = opt.key as keyof typeof prefs;
              return (
                <label key={opt.key} className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-medium text-[#111827]">{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={prefs[k]}
                    onChange={() => updatePref(k)}
                    className="h-4 w-4 accent-[#079B59] rounded"
                  />
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
