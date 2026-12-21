import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Coins,
  ExternalLink,
  Gavel,
  Shield,
  TrendingUp,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { AuctionState } from '../types/auction';
import { CategoryBadge, StatusBadge, TeamBadge } from '../components/BadgeUtils';

export const DashboardPage: React.FC = () => {
  const [state, setState] = useState<AuctionState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<AuctionState>('/auction/state')
      .then(setState)
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <div className="p-6 text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-2xl">
        {error}
      </div>
    );
  }
  if (!state) return <div className="p-6 text-slate-400">Loading dashboard...</div>;

  const { metrics, categoryProgress, teams, session } = state;

  const kpis = [
    {
      label: 'Total Players',
      value: metrics.totalPlayers,
      icon: Users,
      color: 'text-cyan-300',
    },
    {
      label: 'Total Teams',
      value: metrics.totalTeams,
      icon: Shield,
      color: 'text-indigo-300',
    },
    {
      label: 'Total Captains',
      value: metrics.totalCaptains,
      icon: UserCheck,
      color: 'text-purple-300',
    },
    {
      label: 'Players Sold',
      value: metrics.playersSold,
      icon: CheckCircle2,
      color: 'text-emerald-400',
    },
    {
      label: 'Players Available',
      value: metrics.playersAvailable,
      icon: Gavel,
      color: 'text-sky-300',
    },
    {
      label: 'Players Unsold',
      value: metrics.playersUnsold,
      icon: XCircle,
      color: 'text-rose-400',
    },
    {
      label: 'Total Auction Budget',
      value: metrics.totalAuctionBudget.toLocaleString(),
      icon: Coins,
      color: 'text-amber-400',
    },
    {
      label: 'Auction Progress',
      value: `${metrics.auctionProgressPercent}%`,
      icon: TrendingUp,
      color: 'text-amber-300',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-3xl font-bold text-white">
              {session.tournamentName} Dashboard
            </h1>
            <StatusBadge status={session.status} />
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Tournament overview, category progress, and franchise budgets
          </p>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/public"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-cyan-300"
          >
            <ExternalLink className="w-4 h-4" /> Public Screen
          </a>
          <Link
            to="/admin/live"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
          >
            <Gavel className="w-4 h-4" /> Go to Live Auction
          </Link>
        </div>
      </div>

      {/* 8 KPI Cards (SRS 11) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="glass-panel rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 font-medium">
                  {k.label}
                </span>
                <Icon className={`w-4 h-4 ${k.color}`} />
              </div>
              <div className={`font-display text-3xl font-bold mt-2 ${k.color}`}>
                {k.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Category Progress */}
      <div className="glass-panel rounded-2xl p-5">
        <h2 className="font-bold text-sm uppercase tracking-wider text-slate-300 mb-4">
          Category-Wise Auction Breakdown
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {categoryProgress.map((cp) => (
            <div
              key={cp.category}
              className="rounded-xl bg-slate-950/75 border border-slate-800 p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <CategoryBadge category={cp.category} size="md" />
                <span className="font-display text-xl font-bold text-white">
                  {cp.total} Total
                </span>
              </div>
              <div className="grid grid-cols-3 text-center pt-2 border-t border-slate-800/80 text-xs">
                <div>
                  <div className="text-emerald-400 font-bold">{cp.sold}</div>
                  <div className="text-slate-500 text-[10px]">Sold</div>
                </div>
                <div>
                  <div className="text-cyan-300 font-bold">{cp.available}</div>
                  <div className="text-slate-500 text-[10px]">Avail</div>
                </div>
                <div>
                  <div className="text-rose-400 font-bold">{cp.unsold}</div>
                  <div className="text-slate-500 text-[10px]">Unsold</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Team Budgets */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-sm uppercase tracking-wider text-slate-300">
            Franchise Budget &amp; Squad Snapshot
          </h2>
          <Link
            to="/admin/squads"
            className="text-xs font-semibold text-cyan-300 hover:underline"
          >
            View Detailed Squads →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {teams.map((t) => {
            const pct =
              t.initialBudget > 0
                ? Math.round((t.remainingBudget / t.initialBudget) * 100)
                : 0;
            return (
              <div
                key={t.id}
                className="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <TeamBadge
                      name={t.name}
                      logoUrl={t.logoUrl}
                      color={t.primaryColor}
                      size="sm"
                    />
                    <div>
                      <div className="font-bold text-sm text-white">
                        {t.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Capt: {t.captainName} • Squad {t.totalMembers}/
                        {t.requiredSize}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-xl font-bold text-emerald-400">
                      {t.remainingBudget}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      of {t.initialBudget} PTS
                    </div>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: t.primaryColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
