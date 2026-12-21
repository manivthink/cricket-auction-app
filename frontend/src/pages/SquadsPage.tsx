import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { getAuctionSocket } from '../lib/socket';
import { Team } from '../types/auction';
import {
  CategoryBadge,
  PlayerAvatar,
  ROLE_LABELS,
  TeamBadge,
} from '../components/BadgeUtils';

export const SquadsPage: React.FC = () => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSquads = useCallback(async () => {
    try {
      const data = await apiFetch<Team[]>('/teams');
      setTeams(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSquads();
    const socket = getAuctionSocket();
    const onState = () => loadSquads();
    socket.on('auction:state', onState);
    return () => {
      socket.off('auction:state', onState);
    };
  }, [loadSquads]);

  if (loading) {
    return <div className="p-6 text-slate-400">Loading team squads...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-white">
          Team Squads &amp; Composition Progress
        </h1>
        <p className="text-sm text-slate-400">
          Live breakdown of budgets, category slots (Captain, Mentor, Gold,
          Silver, Bronze), and acquired players
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {teams.map((t) => (
          <div key={t.id} className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <TeamBadge
                  name={t.name}
                  logoUrl={t.logoUrl}
                  color={t.primaryColor}
                  size="lg"
                />
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    {t.name}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Captain: <strong className="text-slate-200">{t.captainName}</strong> • Squad Completion:{' '}
                    <strong className="text-cyan-300">
                      {t.totalMembers} / {t.requiredSize} ({t.completionPercent}%)
                    </strong>
                  </p>
                </div>
              </div>

              <div className="flex gap-4 text-right">
                <div>
                  <div className="text-[10px] uppercase text-slate-400">
                    Initial
                  </div>
                  <div className="font-display text-lg font-bold text-slate-300">
                    {t.initialBudget}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">
                    Spent
                  </div>
                  <div className="font-display text-lg font-bold text-amber-300">
                    {t.totalSpent}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">
                    Remaining
                  </div>
                  <div className="font-display text-xl font-bold text-emerald-400">
                    {t.remainingBudget}
                  </div>
                </div>
              </div>
            </div>

            {/* Category Table (SRS 10) */}
            <div className="flex flex-wrap gap-2 text-center text-xs">
              {Object.keys(t.categoryRequired).map((cat) => {
                const sel = t.categoryCounts[cat] ?? 0;
                const req = t.categoryRequired[cat] ?? 0;
                const full = sel >= req;
                return (
                  <div
                    key={cat}
                    className={`flex-1 min-w-[72px] p-2 rounded-xl border ${
                      full
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="text-[10px] font-bold truncate">{cat}</div>
                    <div className="font-display text-lg font-bold mt-0.5">
                      {sel}/{req}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Roster List */}
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {t.members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/75 border border-slate-800/90 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar
                      name={m.memberName}
                      photoUrl={m.photoUrl}
                      category={m.category}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">
                        {m.memberName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {m.cricketRole
                          ? ROLE_LABELS[m.cricketRole] || m.cricketRole
                          : m.memberType}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <CategoryBadge category={m.category} />
                    <span className="font-mono font-bold text-amber-300 w-16 text-right">
                      {m.memberType === 'CAPTAIN'
                        ? 'CAPT'
                        : `${m.purchasePrice} PTS`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
