import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Apple,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Brain,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  Dumbbell,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Ruler,
  Search,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, resolveMediaUrl } from '../services/api';
import { NotificationBell } from '../components/NotificationBell';
import { ProfileAvatar } from '../components/ProfileCard';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_BY_ROLE: Record<string, NavItem[]> = {
  owner: [
    { label: 'Overview', to: '/owner/dashboard', icon: LayoutDashboard },
    { label: 'Members', to: '/owner/members', icon: Users },
    { label: 'Trainers', to: '/owner/trainers', icon: UserCheck },
    { label: 'Membership Plans', to: '/owner/plans', icon: CreditCard },
    { label: 'Workouts', to: '/owner/workouts', icon: Dumbbell },
    { label: 'Diet Plans', to: '/owner/diet-plans', icon: Apple },
    { label: 'Attendance', to: '/owner/attendance', icon: CalendarCheck2 },
    { label: 'Slot Booking', to: '/owner/schedule', icon: CalendarClock },
    { label: 'Payments', to: '/owner/payments', icon: QrCode },
    { label: 'Reports', to: '/owner/reports', icon: BarChart3 },
    { label: 'Notifications', to: '/notifications', icon: Bell },
    { label: 'Settings', to: '/owner/settings', icon: Settings },
  ],
  trainer: [
    { label: 'Overview', to: '/trainer/dashboard', icon: LayoutDashboard },
    { label: 'My Clients', to: '/trainer/clients', icon: Users },
    { label: 'Client Requests', to: '/trainer/requests', icon: UserCheck },
    { label: 'Verifications', to: '/trainer/verifications', icon: CheckSquare },
    { label: 'Workout Builder', to: '/trainer/workout-builder', icon: Dumbbell },
    { label: 'Assigned Workouts', to: '/trainer/assigned-workouts', icon: ClipboardList },
    { label: 'Exercise Library', to: '/trainer/exercises', icon: BookOpen },
    { label: 'Diet Plans', to: '/trainer/diet-plans', icon: Apple },
    { label: 'FITMIND AI', to: '/trainer/fitmind', icon: Brain },
    { label: 'Slot Schedule', to: '/trainer/schedule', icon: CalendarClock },
    { label: 'Client Progress', to: '/trainer/progress', icon: TrendingUp },
    { label: 'Notifications', to: '/notifications', icon: Bell },
  ],
  member: [
    { label: 'Overview', to: '/member/dashboard', icon: LayoutDashboard },
    { label: "Today's Workout", to: '/member/today-workout', icon: Dumbbell },
    { label: 'Diet & FITMIND', to: '/member/fitmind', icon: Apple },
    { label: 'Slot Booking', to: '/member/schedule', icon: CalendarClock },
    { label: 'Attendance', to: '/member/attendance', icon: CalendarCheck2 },
    { label: 'Measurements', to: '/member/measurements', icon: Ruler },
    { label: 'Rewards', to: '/member/rewards', icon: Award },
    { label: 'Workout History', to: '/member/workout-history', icon: History },
    { label: 'Find Trainer', to: '/member/find-trainer', icon: Search },
    { label: 'My Trainer', to: '/member/my-trainer', icon: UserCheck },
    { label: 'My Membership', to: '/member/membership', icon: ShieldCheck },
    { label: 'Pay / Renew', to: '/member/payments', icon: QrCode },
    { label: 'Onboarding', to: '/member/onboarding', icon: ClipboardCheck },
    { label: 'Notifications', to: '/notifications', icon: Bell },
    { label: 'My Profile', to: '/member/profile', icon: UserCircle },
  ],
};

const ROUTE_TITLES: Record<string, string> = {
  '/owner/dashboard': 'Overview',
  '/owner/members': 'Members Management',
  '/owner/trainers': 'Trainer Management',
  '/owner/plans': 'Membership Plans',
  '/owner/workouts': 'Workout Management',
  '/owner/diet-plans': 'Diet Plan Management',
  '/owner/attendance': 'Attendance Management',
  '/owner/schedule': 'Smart Slot Booking',
  '/owner/payments': 'Payment Management',
  '/owner/subscriptions': 'Subscriptions',
  '/owner/reports': 'Reports & Analytics',
  '/owner/settings': 'Settings Center',
  '/trainer/dashboard': 'Trainer Overview',
  '/trainer/clients': 'Assigned Clients',
  '/trainer/requests': 'Client Requests',
  '/trainer/verifications': 'Workout Verifications',
  '/trainer/workout-builder': 'Workout Builder',
  '/trainer/assigned-workouts': 'Assigned Workouts',
  '/trainer/exercises': 'Exercise Library',
  '/trainer/exercises/new': 'Exercise Builder',
  '/trainer/diet-plans': 'Diet Plan Management',
  '/trainer/fitmind': 'FITMIND AI Review',
  '/trainer/schedule': 'Slot Schedule',
  '/trainer/progress': 'Client Progress',
  '/member/dashboard': 'Member Overview',
  '/member/today-workout': "Today's Workout",
  '/member/fitmind': 'Diet & FITMIND Plan',
  '/member/schedule': 'Slot Booking & QR Check-In',
  '/member/attendance': 'Attendance History',
  '/member/measurements': 'Body Measurements',
  '/member/rewards': 'Streak Rewards',
  '/member/workout-history': 'Workout History',
  '/member/find-trainer': 'Find Trainer',
  '/member/my-trainer': 'My Trainer',
  '/member/membership': 'My Membership',
  '/member/payments': 'Payments & Renewal',
  '/member/onboarding': 'Fitness Onboarding',
  '/member/profile': 'My Profile',
  '/notifications': 'Notification Center',
};

interface SearchHit {
  type: string;
  title: string;
  subtitle: string;
  link: string;
}

export const DashboardLayout: React.FC = () => {
  const { user, gym, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('gymnex_sidebar_collapsed') === 'true';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('gymnex_sidebar_collapsed', String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.get<SearchHit[]>(`/search?q=${encodeURIComponent(q)}`);
        setSearchResults(res);
      } catch {
        setSearchResults([]);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  if (!user) return null;
  const navItems = NAV_BY_ROLE[user.role] || [];
  const logoSrc = resolveMediaUrl(gym?.logo_url);
  const mobileBottomItems = navItems.slice(0, 5);

  const pageTitle =
    ROUTE_TITLES[location.pathname] ||
    (location.pathname.startsWith('/owner/members/')
      ? 'Member Profile'
      : location.pathname.startsWith('/owner/trainers/')
      ? 'Trainer Profile'
      : location.pathname.startsWith('/trainer/clients/')
      ? 'Client Profile'
      : location.pathname.includes('/exercises/')
      ? 'Exercise Editor'
      : 'GYMNEX');

  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#063B2E]/50 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 flex flex-col bg-[#063B2E] text-white transition-all duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'lg:w-[78px] w-64' : 'w-64'}`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            {logoSrc ? (
              <img
                src={logoSrc}
                alt="Gym Logo"
                className="h-9 w-9 shrink-0 rounded-[12px] object-cover bg-white ring-1 ring-white/20"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#16B86A] text-[#063B2E] font-black shadow-sm">
                G
              </div>
            )}
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-extrabold tracking-wide text-white">GYMNEX</p>
                <p className="text-[11px] text-[#E4F7EC]/75 truncate">
                  {gym?.gym_name || 'Fitness Studio'}
                </p>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-white/70 hover:bg-white/10 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex rounded-[10px] p-1.5 text-white/70 hover:bg-white/10 hover:text-white transition"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {!collapsed && (
          <div className="px-4 py-3 border-b border-white/10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#079B59]/25 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#E4F7EC] ring-1 ring-inset ring-[#16B86A]/40">
              <span className="h-1.5 w-1.5 rounded-full bg-[#16B86A]" />
              {user.role} Workspace
            </span>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              location.pathname === item.to ||
              (item.to !== '/owner/dashboard' &&
                item.to !== '/trainer/dashboard' &&
                item.to !== '/member/dashboard' &&
                location.pathname.startsWith(item.to + '/')) ||
              (item.to === '/owner/payments' && location.pathname === '/owner/subscriptions');

            return (
              <Link
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                onClick={() => setSidebarOpen(false)}
                className={`group relative flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-[13px] font-medium transition ${
                  collapsed ? 'lg:justify-center lg:px-2' : ''
                } ${
                  active
                    ? 'bg-[#079B59] text-white font-semibold shadow-sm'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {collapsed && (
                  <span className="pointer-events-none absolute left-full ml-3 hidden whitespace-nowrap rounded-[10px] bg-[#111827] px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg group-hover:lg:block z-50">
                    {item.label}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className={`mb-2.5 flex items-center gap-2.5 ${collapsed ? 'lg:justify-center' : 'px-1'}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#079B59] text-sm font-bold text-white ring-2 ring-white/15">
              {user.full_name.charAt(0).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">{user.full_name}</p>
                <p className="truncate text-[11px] text-white/60">{user.email}</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title={collapsed ? 'Sign Out' : undefined}
            className={`flex w-full items-center justify-center gap-2 rounded-[12px] border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white/90 hover:bg-[#DC2626] hover:border-[#DC2626] transition ${
              collapsed ? 'lg:px-2' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-24 lg:pb-0">
        <header className="no-print sticky top-0 z-20 border-b border-[#E5EAF0] gnx-glass px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="rounded-[12px] border border-[#E5EAF0] bg-white p-2 text-[#6B7280] hover:bg-[#F5F7FB] lg:hidden shrink-0"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-sm sm:text-base font-bold text-[#111827]">{pageTitle}</h2>
                  <span className="hidden md:inline-flex items-center rounded-full bg-[#E4F7EC] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#063B2E] shrink-0">
                    {user.role}
                  </span>
                </div>
                <p className="text-xs text-[#6B7280] hidden sm:block truncate">
                  Welcome back, {user.full_name}
                </p>
              </div>
            </div>

            {/* Global Search (Desktop & Tablet) */}
            <div className="relative hidden md:block flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B7280]" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Quick search members, trainers, plans..."
                className="gnx-input pl-10 pr-4 py-2 text-xs"
              />
              {searchOpen && searchQuery.trim() && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-[14px] border border-[#E5EAF0] bg-white shadow-xl overflow-hidden z-40">
                  {searchResults.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-[#6B7280]">No matches found.</p>
                  ) : (
                    <div className="max-h-64 overflow-y-auto divide-y divide-[#E5EAF0]">
                      {searchResults.map((hit, idx) => (
                        <button
                          key={`${hit.link}-${idx}`}
                          type="button"
                          onMouseDown={() => {
                            setSearchQuery('');
                            setSearchOpen(false);
                            navigate(hit.link);
                          }}
                          className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-[#F5F7FB] transition"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#111827]">{hit.title}</p>
                            <p className="truncate text-[11px] text-[#6B7280]">{hit.subtitle}</p>
                          </div>
                          <span className="ml-2 rounded-full bg-[#E4F7EC] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#079B59]">
                            {hit.type}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMobileSearchOpen((v) => !v)}
                className="md:hidden rounded-[12px] border border-[#E5EAF0] bg-white p-2 text-[#6B7280] hover:bg-[#F5F7FB]"
                aria-label="Toggle search"
              >
                <Search className="h-4 w-4" />
              </button>
              <div className="hidden xl:inline-flex items-center gap-1.5 rounded-[12px] border border-[#E5EAF0] bg-white px-3 py-2 text-xs font-medium text-[#6B7280]">
                <Calendar className="h-3.5 w-3.5 text-[#079B59]" />
                <span>{todayFormatted}</span>
              </div>
              <NotificationBell />
              <div className="hidden sm:flex items-center gap-2.5 rounded-[12px] border border-[#E5EAF0] bg-white px-2.5 py-1.5">
                <ProfileAvatar name={user.full_name} size="sm" />
                <div className="hidden md:flex flex-col leading-tight">
                  <span className="text-xs font-semibold text-[#111827]">{user.full_name}</span>
                  <span className="text-[11px] capitalize text-[#6B7280]">{user.role}</span>
                </div>
              </div>
            </div>
          </div>

          {mobileSearchOpen && (
            <div className="relative mt-2.5 md:hidden">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B7280]" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search members, trainers, plans..."
                className="gnx-input pl-10 pr-4 py-2 text-xs"
              />
              {searchOpen && searchQuery.trim() && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-[14px] border border-[#E5EAF0] bg-white shadow-xl overflow-hidden z-40">
                  {searchResults.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-[#6B7280]">No matches found.</p>
                  ) : (
                    <div className="max-h-60 overflow-y-auto divide-y divide-[#E5EAF0]">
                      {searchResults.map((hit, idx) => (
                        <button
                          key={`m-${hit.link}-${idx}`}
                          type="button"
                          onMouseDown={() => {
                            setSearchQuery('');
                            setSearchOpen(false);
                            setMobileSearchOpen(false);
                            navigate(hit.link);
                          }}
                          className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-[#F5F7FB]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#111827]">{hit.title}</p>
                            <p className="truncate text-[11px] text-[#6B7280]">{hit.subtitle}</p>
                          </div>
                          <span className="ml-2 rounded-full bg-[#E4F7EC] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#079B59]">
                            {hit.type}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto overflow-x-hidden">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="no-print fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t border-[#E5EAF0] bg-white/95 backdrop-blur-sm py-1.5 px-1 lg:hidden">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active =
            location.pathname === item.to ||
            (item.to !== '/owner/dashboard' &&
              item.to !== '/trainer/dashboard' &&
              item.to !== '/member/dashboard' &&
              location.pathname.startsWith(item.to + '/'));
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-[10px] px-1 py-1 text-[10px] font-semibold transition min-w-0 ${
                active ? 'text-[#079B59]' : 'text-[#6B7280]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="w-full truncate text-center">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
};
