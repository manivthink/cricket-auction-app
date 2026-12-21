import React from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ExternalLink,
  Gavel,
  History,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/admin/live', label: 'Live Auction', icon: Gavel, highlight: true },
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/players', label: 'Players', icon: Users },
  { to: '/admin/teams', label: 'Teams & Captains', icon: Shield },
  { to: '/admin/squads', label: 'Team Squads', icon: UserCheck },
  { to: '/admin/history', label: 'Auction History', icon: History },
  { to: '/admin/reports', label: 'Reports & Export', icon: BarChart3 },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export const AdminLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen stadium-bg text-slate-100 flex">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r border-slate-800/90 bg-slate-950/90 flex flex-col">
        <div className="p-5 border-b border-slate-800/90">
          <Link to="/admin/live" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-lg shadow-amber-500/20">
              <Trophy className="w-5 h-5 text-slate-950" />
            </div>
            <div>
              <div className="font-display text-lg font-bold text-white leading-tight">
                vThink AUCTION
              </div>
              <div className="text-[11px] text-cyan-400 font-medium">
                Operator Console
              </div>
            </div>
          </Link>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                    isActive
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : item.highlight
                        ? 'text-cyan-300 hover:bg-slate-800/80 border border-transparent'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-800/80">
            <a
              href="/public"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-xs font-semibold transition"
            >
              <span>Public Teams Display</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-800/90 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">
              {user?.displayName || 'Operator'}
            </div>
            <div className="text-[10px] text-slate-400">
              Admin / Operator Role
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign Out"
            className="p-2 rounded-lg bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-800 transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-y-auto p-5 md:p-6">
        <Outlet />
      </main>
    </div>
  );
};
