import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { NotificationItem } from '../types';
import { formatDateTime } from '../utils/format';

export const NotificationBell: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const navigate = useNavigate();

  const load = async () => {
    try {
      const data = await api.get<NotificationItem[]>('/notifications');
      setItems(data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const unreadCount = items.filter((i) => !i.is_read).length;

  const markRead = async (item: NotificationItem) => {
    if (!item.is_read) {
      await api.patch(`/notifications/${item.id}/read`);
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, is_read: true } : x)));
    }
    setOpen(false);
    if (item.link) navigate(item.link);
  };

  const markAllRead = async () => {
    await api.post('/notifications/read-all');
    setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        className="relative rounded-[12px] border border-[#E5EAF0] bg-white p-2.5 text-[#6B7280] hover:bg-[#F5F7FB] hover:text-[#111827] transition"
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] sm:w-96 rounded-[16px] border border-[#E5EAF0] bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E5EAF0] px-4 py-3">
              <span className="text-sm font-bold text-[#111827]">Notifications</span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#079B59] hover:text-[#063B2E]"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[#E5EAF0]">
              {items.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-[#6B7280]">No notifications yet</p>
              ) : (
                items.slice(0, 10).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => markRead(item)}
                    className={`w-full px-4 py-3 text-left transition hover:bg-[#F5F7FB] ${
                      item.is_read ? 'bg-white' : 'bg-[#E4F7EC]/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#111827]">{item.title}</span>
                      {!item.is_read && <span className="h-2 w-2 rounded-full bg-[#079B59] shrink-0" />}
                    </div>
                    <p className="mt-1 text-xs text-[#6B7280] line-clamp-2">{item.message}</p>
                    <p className="mt-1 text-[11px] text-[#9CA3AF]">{formatDateTime(item.created_at)}</p>
                  </button>
                ))
              )}
            </div>
            <div className="border-t border-[#E5EAF0] bg-[#F5F7FB] px-4 py-2.5 text-center">
              <Link
                to="/notifications"
                onClick={() => setOpen(false)}
                className="text-xs font-semibold text-[#079B59] hover:text-[#063B2E]"
              >
                Open Notification Center
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
