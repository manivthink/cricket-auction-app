import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  Gavel,
  ListOrdered,
  Pause,
  Play,
  RotateCcw,
  Search,
  SkipForward,
  Trophy,
  Undo2,
  XCircle,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getAuctionSocket } from '../lib/socket';
import { AuctionState, Player, Team } from '../types/auction';
import {
  AlertBanner,
  CategoryBadge,
  ConfirmModal,
  PlayerAvatar,
  ROLE_LABELS,
  StatusBadge,
  TeamBadge,
} from '../components/BadgeUtils';

export const LiveAuctionPage: React.FC = () => {
  const [state, setState] = useState<AuctionState | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'AVAILABLE' | 'UNSOLD'>(
    'AVAILABLE',
  );
  const [search, setSearch] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [bidAmount, setBidAmount] = useState<string>('');
  const [orderOpen, setOrderOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const [confirmAction, setConfirmAction] = useState<{
    type: 'SOLD' | 'UNSOLD' | 'COMPLETE' | 'SKIP' | 'CANCEL';
    title: string;
    description: string;
    confirmLabel: string;
    variant: 'primary' | 'danger' | 'success';
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [auctionState, playerList] = await Promise.all([
        apiFetch<AuctionState>('/auction/state'),
        apiFetch<Player[]>('/players'),
      ]);
      setState(auctionState);
      setPlayers(playerList);
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    }
  }, []);

  useEffect(() => {
    loadData();
    const socket = getAuctionSocket();
    const onState = (next: AuctionState) => {
      setState(next);
      apiFetch<Player[]>('/players')
        .then(setPlayers)
        .catch(() => {});
    };
    socket.on('auction:state', onState);
    return () => {
      socket.off('auction:state', onState);
    };
  }, [loadData]);

  // Keep bidAmount pre-filled with the next valid minimum bid when player or highest bid changes
  useEffect(() => {
    if (!state?.currentPlayer) {
      setBidAmount('');
      setSelectedTeamId('');
      return;
    }
    const minInc = state.settings?.minBidIncrement ?? 10;
    const nextMin =
      state.session.currentHighestBid !== null
        ? state.session.currentHighestBid + minInc
        : state.currentPlayer.basePrice;
    setBidAmount(String(nextMin));

    // Clear selected team if it just became the leading team or ineligible
    if (selectedTeamId) {
      const t = state.teams.find((x) => x.id === selectedTeamId);
      if (!t || !t.canBid) {
        setSelectedTeamId('');
      }
    }
  }, [
    state?.currentPlayer?.id,
    state?.session.currentHighestBid,
    state?.session.currentHighestTeamId,
    state?.settings?.minBidIncrement,
  ]);

  const runAction = async (
    endpoint: string,
    body?: Record<string, unknown>,
    successMsg?: string,
  ) => {
    setBusy(true);
    setAlert(null);
    try {
      const next = await apiFetch<AuctionState>(endpoint, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      setState(next);
      const playerList = await apiFetch<Player[]>('/players');
      setPlayers(playerList);
      if (successMsg) {
        setAlert({ type: 'success', text: successMsg });
      }
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const filteredPool = useMemo(() => {
    const seq = state?.settings?.categorySequence || [
      'RED',
      'WHITE',
      'YELLOW',
      'BLUE',
      'GREEN',
    ];
    const seqIdx = new Map(seq.map((c, i) => [c, i]));

    return players
      .filter((p) => p.status === statusFilter)
      .filter((p) =>
        categoryFilter === 'ALL' ? true : p.category === categoryFilter,
      )
      .filter((p) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.playerCode.toLowerCase().includes(q) ||
          p.employeeId.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const diff =
          (seqIdx.get(a.category) ?? 99) - (seqIdx.get(b.category) ?? 99);
        if (diff !== 0) return diff;
        return a.playerCode.localeCompare(b.playerCode);
      });
  }, [players, statusFilter, categoryFilter, search, state?.settings?.categorySequence]);

  const selectedTeam: Team | undefined = state?.teams.find(
    (t) => t.id === selectedTeamId,
  );

  if (!state) {
    return (
      <div className="p-8 text-slate-400">Loading Live Auction Console...</div>
    );
  }

  const { session, currentPlayer, currentBids, teams, metrics, settings } =
    state;
  const minInc = settings?.minBidIncrement ?? 10;
  const quickIncrements = settings?.quickIncrements ?? [10, 20, 50];
  const minRequiredBid = currentPlayer
    ? session.currentHighestBid !== null
      ? session.currentHighestBid + minInc
      : currentPlayer.basePrice
    : 0;

  const handleRecordBid = async () => {
    if (!selectedTeamId) {
      setAlert({
        type: 'error',
        text: 'Select the team whose captain raised their hand.',
      });
      return;
    }
    const amt = Number(bidAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      setAlert({ type: 'error', text: 'Enter a valid bid amount.' });
      return;
    }
    await runAction('/auction/bid', {
      teamId: selectedTeamId,
      bidAmount: amt,
    });
  };

  const handleConfirmModal = async () => {
    if (!confirmAction) return;
    const type = confirmAction.type;
    setConfirmAction(null);
    if (type === 'SOLD') {
      await runAction(
        '/auction/sold',
        undefined,
        `Sold ${currentPlayer?.name} to ${session.currentHighestTeam?.name} for ${session.currentHighestBid} PTS!`,
      );
    } else if (type === 'UNSOLD') {
      await runAction(
        '/auction/unsold',
        undefined,
        `Marked ${currentPlayer?.name} as Unsold.`,
      );
    } else if (type === 'COMPLETE') {
      await runAction('/auction/complete', undefined, 'Auction completed!');
    } else if (type === 'SKIP') {
      await runAction('/auction/skip', undefined, 'Player skipped.');
    } else if (type === 'CANCEL') {
      await runAction(
        '/auction/cancel-player',
        undefined,
        'Player selection cancelled.',
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Operator Command Header */}
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400">
            <Gavel className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold text-white">
                {session.tournamentName} — Operator Control
              </h1>
              <StatusBadge status={session.status} />
            </div>
            <p className="text-xs text-slate-400">
              {metrics.playersSold} Sold • {metrics.playersAvailable} Available
              • {metrics.playersUnsold} Unsold • Min Increment: {minInc} PTS
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/public"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-semibold transition"
          >
            <ExternalLink className="w-4 h-4" /> Open Public Display
          </a>

          {session.status === 'NOT_STARTED' && (
            <button
              onClick={() =>
                runAction('/auction/start', undefined, 'Auction is now LIVE!')
              }
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20 transition"
            >
              <Play className="w-4 h-4" /> Start Auction
            </button>
          )}

          {session.status === 'LIVE' && (
            <button
              onClick={() =>
                runAction('/auction/pause', undefined, 'Auction paused.')
              }
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-semibold transition"
            >
              <Pause className="w-4 h-4" /> Pause Auction
            </button>
          )}

          {session.status === 'PAUSED' && (
            <button
              onClick={() =>
                runAction('/auction/resume', undefined, 'Auction resumed!')
              }
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition"
            >
              <Play className="w-4 h-4" /> Resume Auction
            </button>
          )}

          {(session.status === 'LIVE' || session.status === 'PAUSED') &&
            !currentPlayer && (
              <button
                onClick={() =>
                  setConfirmAction({
                    type: 'COMPLETE',
                    title: 'Complete Tournament Auction?',
                    description:
                      'This will mark the auction session as COMPLETED. Make sure all desired rounds and re-auctions are finished.',
                    confirmLabel: 'Complete Auction',
                    variant: 'primary',
                  })
                }
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-300 text-xs font-semibold transition"
              >
                <Trophy className="w-4 h-4" /> Complete Auction
              </button>
            )}
        </div>
      </div>

      <AlertBanner message={alert} onDismiss={() => setAlert(null)} />

      {/* Pre-Start Landing View (SRS 7.1) */}
      {session.status === 'NOT_STARTED' ? (
        <div className="glass-panel rounded-3xl p-8 text-center space-y-6">
          <Trophy className="w-16 h-16 text-amber-400 mx-auto" />
          <div>
            <h2 className="font-display text-3xl font-bold text-white">
              Ready to Begin {session.tournamentName}?
            </h2>
            <p className="text-sm text-slate-400 mt-1 max-w-xl mx-auto">
              Verify players, teams, captains, and squad rules before starting.
              Team composition will lock automatically once the auction begins.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto">
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4">
              <div className="text-xs text-slate-400">Players Available</div>
              <div className="font-display text-3xl font-bold text-emerald-400 mt-1">
                {metrics.playersAvailable}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4">
              <div className="text-xs text-slate-400">Teams Ready</div>
              <div className="font-display text-3xl font-bold text-cyan-300 mt-1">
                {metrics.totalTeams}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4">
              <div className="text-xs text-slate-400">Total Budget Pool</div>
              <div className="font-display text-3xl font-bold text-amber-400 mt-1">
                {metrics.totalAuctionBudget.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4">
              <div className="text-xs text-slate-400">Squad Target</div>
              <div className="font-display text-3xl font-bold text-white mt-1">
                {state.composition.totalTeamSize} / team
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            {state.categoryProgress.map((cp) => (
              <div
                key={cp.category}
                className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-2.5 text-sm"
              >
                <CategoryBadge category={cp.category} />
                <span className="font-bold text-white">{cp.total}</span>
                <span className="text-slate-400 text-xs">Players</span>
              </div>
            ))}
          </div>

          <button
            onClick={() =>
              runAction('/auction/start', undefined, 'Auction started!')
            }
            disabled={busy}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-base shadow-xl shadow-amber-500/20 transition"
          >
            <Play className="w-5 h-5" /> Launch Live Auction Now
          </button>
        </div>
      ) : (
        /* Active 3-Column Auctioneer Cockpit */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN: Player Pool Queue (3 cols) */}
          <div className="xl:col-span-3 glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-white uppercase tracking-wider">
                Player Pool ({filteredPool.length})
              </h2>
              <div className="flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-xs">
                <button
                  onClick={() => setStatusFilter('AVAILABLE')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition ${
                    statusFilter === 'AVAILABLE'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Available
                </button>
                <button
                  onClick={() => setStatusFilter('UNSOLD')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition ${
                    statusFilter === 'UNSOLD'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Unsold ({metrics.playersUnsold})
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player or ID..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                'ALL',
                ...(settings?.categorySequence ||
                  state.categories?.map((c) => c.code) ||
                  state.categoryProgress.map((cp) => cp.category)),
              ].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                    categoryFilter === cat
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setOrderOpen((v) => !v)}
                title="Set Category Auction Order"
                className={`ml-auto px-2 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 transition ${
                  orderOpen
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                <ListOrdered className="w-3.5 h-3.5" /> Order
              </button>
            </div>

            {orderOpen && settings?.categorySequence && (
              <div className="p-2.5 rounded-xl bg-slate-950/90 border border-cyan-500/30 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  Live Category Order (Next Player follows this)
                </div>
                {settings.categorySequence.map((code, idx) => (
                  <div
                    key={code}
                    className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-400">
                        #{idx + 1}
                      </span>
                      <CategoryBadge category={code} />
                    </div>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={busy || idx === 0}
                        onClick={() => {
                          const next = [...settings.categorySequence];
                          [next[idx - 1], next[idx]] = [
                            next[idx],
                            next[idx - 1],
                          ];
                          runAction(
                            '/auction/category-sequence',
                            { categorySequence: next },
                            `Category order updated: ${next.join(' → ')}`,
                          );
                        }}
                        className="p-1 rounded hover:bg-slate-800 text-slate-300 disabled:opacity-25"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={
                          busy || idx === settings.categorySequence.length - 1
                        }
                        onClick={() => {
                          const next = [...settings.categorySequence];
                          [next[idx + 1], next[idx]] = [
                            next[idx],
                            next[idx + 1],
                          ];
                          runAction(
                            '/auction/category-sequence',
                            { categorySequence: next },
                            `Category order updated: ${next.join(' → ')}`,
                          );
                        }}
                        className="p-1 rounded hover:bg-slate-800 text-slate-300 disabled:opacity-25"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {statusFilter === 'UNSOLD' &&
              metrics.playersUnsold > 0 &&
              settings?.allowUnsoldReauction && (
                <button
                  onClick={() =>
                    runAction(
                      '/auction/reauction-all',
                      undefined,
                      'All unsold players moved back to Available pool.',
                    )
                  }
                  disabled={busy}
                  className="w-full py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Re-auction All Unsold
                </button>
              )}

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {filteredPool.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500">
                  No players match this filter.
                </div>
              ) : (
                filteredPool.map((p) => (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800/90 hover:border-slate-700 transition flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar
                        name={p.name}
                        photoUrl={p.photoUrl}
                        category={p.category}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {p.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <CategoryBadge category={p.category} />
                          <span className="text-[10px] text-amber-300 font-semibold">
                            {p.basePrice} PTS
                          </span>
                        </div>
                      </div>
                    </div>

                    {p.status === 'UNSOLD' ? (
                      <button
                        onClick={() =>
                          runAction(
                            `/auction/reauction/${p.id}`,
                            undefined,
                            `${p.name} moved to Available pool.`,
                          )
                        }
                        disabled={busy || session.status !== 'LIVE'}
                        title="Move back to Available"
                        className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-[11px] font-bold shrink-0 disabled:opacity-40"
                      >
                        Re-add
                      </button>
                    ) : (
                      <button
                        onClick={() =>
                          runAction('/auction/select-player', {
                            playerId: p.id,
                            autoStartBidding: true,
                          })
                        }
                        disabled={
                          busy ||
                          Boolean(currentPlayer) ||
                          session.status !== 'LIVE'
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold shrink-0 disabled:opacity-40"
                      >
                        Select
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* CENTER COLUMN: Active Player Stage & Controls (4 cols) */}
          <div className="xl:col-span-4 space-y-4">
            <div className="glass-panel rounded-2xl p-5 space-y-5">
              {currentPlayer ? (
                <>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-mono font-bold text-cyan-300">
                        {currentPlayer.playerCode}
                      </span>
                      <CategoryBadge
                        category={currentPlayer.category}
                        size="md"
                      />
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase ${
                        session.biddingActive
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      }`}
                    >
                      {session.biddingActive ? 'Bidding Active' : 'Selected'}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <PlayerAvatar
                      name={currentPlayer.name}
                      photoUrl={currentPlayer.photoUrl}
                      category={currentPlayer.category}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-3xl font-bold text-white truncate">
                        {currentPlayer.name}
                      </h2>
                      <p className="text-sm text-cyan-300 font-semibold">
                        {ROLE_LABELS[currentPlayer.role] || currentPlayer.role}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        Base Price:{' '}
                        <strong className="text-amber-300">
                          {currentPlayer.basePrice} PTS
                        </strong>
                      </p>
                    </div>
                  </div>

                  {/* Current Highest Bid Box */}
                  <div className="rounded-2xl bg-slate-950/85 border border-amber-500/40 p-4 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                        Current Highest Bid
                      </div>
                      <div className="font-display text-4xl font-bold text-amber-400">
                        {session.currentHighestBid !== null
                          ? `${session.currentHighestBid} PTS`
                          : 'No Bids Yet'}
                      </div>
                    </div>
                    {session.currentHighestTeam && (
                      <div className="text-right">
                        <div className="text-[11px] uppercase tracking-wider text-cyan-300 font-semibold">
                          Leading Team
                        </div>
                        <div className="font-bold text-white text-base">
                          {session.currentHighestTeam.name}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Auctioneer Action Controls */}
                  {!session.biddingActive && session.status === 'LIVE' && (
                    <button
                      onClick={() => runAction('/auction/start-bidding')}
                      disabled={busy}
                      className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2"
                    >
                      <Play className="w-4 h-4" /> Start Bidding
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      onClick={() =>
                        setConfirmAction({
                          type: 'SOLD',
                          title: `Confirm SOLD to ${session.currentHighestTeam?.name}?`,
                          description: `${currentPlayer.name} will be assigned to ${session.currentHighestTeam?.name} and ${session.currentHighestBid} points will be deducted from their budget.`,
                          confirmLabel: `Confirm Sold (${session.currentHighestBid} PTS)`,
                          variant: 'success',
                        })
                      }
                      disabled={
                        busy ||
                        !session.currentHighestTeamId ||
                        session.status !== 'LIVE'
                      }
                      className="py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-35 transition"
                    >
                      <CheckCircle2 className="w-4 h-4" /> SOLD
                    </button>

                    <button
                      onClick={() =>
                        setConfirmAction({
                          type: 'UNSOLD',
                          title: `Mark ${currentPlayer.name} as Unsold?`,
                          description:
                            'The player will be marked UNSOLD and remain available for re-auction later.',
                          confirmLabel: 'Mark Unsold',
                          variant: 'danger',
                        })
                      }
                      disabled={
                        busy ||
                        session.currentHighestBid !== null ||
                        session.status !== 'LIVE'
                      }
                      className="py-3 px-4 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-35 transition"
                    >
                      <XCircle className="w-4 h-4" /> UNSOLD
                    </button>

                    <button
                      onClick={() =>
                        setConfirmAction({
                          type: 'SKIP',
                          title: `Skip ${currentPlayer.name}?`,
                          description:
                            'Returns player to Available pool without recording a sale or unsold result.',
                          confirmLabel: 'Skip Player',
                          variant: 'primary',
                        })
                      }
                      disabled={busy}
                      className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <SkipForward className="w-3.5 h-3.5" /> Skip Player
                    </button>

                    <button
                      onClick={() =>
                        setConfirmAction({
                          type: 'CANCEL',
                          title: `Cancel Selection of ${currentPlayer.name}?`,
                          description:
                            'Cancels an accidentally selected player before bidding starts.',
                          confirmLabel: 'Cancel Selection',
                          variant: 'primary',
                        })
                      }
                      disabled={busy || session.currentHighestBid !== null}
                      className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-35"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Cancel Player
                    </button>
                  </div>

                  {/* Live Bid Tape */}
                  <div className="pt-3 border-t border-slate-800">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Active Bid Log ({currentBids.length})
                      </span>
                      {currentBids.length > 0 && (
                        <button
                          onClick={() =>
                            runAction(
                              '/auction/undo-bid',
                              undefined,
                              'Last bid undone.',
                            )
                          }
                          disabled={busy}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[11px] font-semibold"
                        >
                          <Undo2 className="w-3 h-3" /> Undo Last Bid
                        </button>
                      )}
                    </div>

                    {currentBids.length === 0 ? (
                      <p className="text-xs text-slate-500 py-3 text-center">
                        Waiting for first captain hand-raise...
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                        {currentBids.map((b, idx) => (
                          <div
                            key={b.id}
                            className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs border ${
                              idx === 0
                                ? 'bg-amber-500/15 border-amber-400/50 text-white font-bold'
                                : 'bg-slate-950/60 border-slate-800 text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-slate-500">
                                #{b.sequenceNo}
                              </span>
                              <span>{b.team.name}</span>
                            </div>
                            <span className="font-mono font-bold text-amber-300">
                              {b.bidAmount} PTS
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-center py-12 space-y-4">
                  <Gavel className="w-12 h-12 text-cyan-400 mx-auto" />
                  <div>
                    <h3 className="font-display text-2xl font-bold text-white">
                      No Player On Stage
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Select a player from the left pool or click Next Available
                      Player below.
                    </p>
                  </div>
                  {filteredPool.length > 0 &&
                    statusFilter === 'AVAILABLE' &&
                    session.status === 'LIVE' && (
                      <button
                        onClick={() =>
                          runAction('/auction/select-player', {
                            playerId: filteredPool[0].id,
                            autoStartBidding: true,
                          })
                        }
                        disabled={busy}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
                      >
                        <Zap className="w-4 h-4" /> Next Player:{' '}
                        {filteredPool[0].name}
                      </button>
                    )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Operator Bid Entry Control (5 cols) */}
          <div className="xl:col-span-5 glass-panel rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-bold text-sm text-white uppercase tracking-wider">
                Operator — Bid Control (Physical Hand-Raise)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                1. Spot raising captain &amp; click their team • 2. Adjust bid
                if needed • 3. Record Bid
              </p>
            </div>

            {/* Team Selector Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {teams.map((t) => {
                const isSelected = selectedTeamId === t.id;
                const isLeading = session.currentHighestTeamId === t.id;
                const disabled =
                  !currentPlayer ||
                  !session.biddingActive ||
                  session.status !== 'LIVE' ||
                  !t.canBid;

                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedTeamId(t.id)}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      isSelected
                        ? 'bg-cyan-500/20 border-cyan-400 ring-2 ring-cyan-400/40'
                        : isLeading
                          ? 'bg-amber-500/15 border-amber-400/60'
                          : disabled
                            ? 'bg-slate-950/40 border-slate-800/60 opacity-50 cursor-not-allowed'
                            : 'bg-slate-950/80 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <TeamBadge
                          name={t.name}
                          logoUrl={t.logoUrl}
                          color={t.primaryColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {t.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            Capt: {t.captainName}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-emerald-400">
                          {t.remainingBudget} PTS
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {t.totalMembers}/{t.requiredSize}
                        </div>
                      </div>
                    </div>

                    {currentPlayer && (
                      <div className="mt-2 pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[10px]">
                        <span className="text-slate-400">
                          {currentPlayer.category}:{' '}
                          <strong className="text-slate-200">
                            {t.categoryCounts[currentPlayer.category]}/
                            {t.categoryRequired[currentPlayer.category]}
                          </strong>
                        </span>
                        {t.ineligibleReason ? (
                          <span className="text-amber-300 font-semibold truncate max-w-[140px]">
                            {t.ineligibleReason}
                          </span>
                        ) : (
                          <span className="text-cyan-300 font-semibold">
                            Max Bid: {t.maxAllowedBid}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Bid Amount & Quick Increments */}
            <div className="rounded-2xl bg-slate-950/85 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Selected Team:</span>
                <span className="font-bold text-cyan-300">
                  {selectedTeam ? selectedTeam.name : 'None selected'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Next Bid Amount (Min required: {minRequiredBid} PTS)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={minRequiredBid}
                    step={minInc}
                    value={bidAmount}
                    onChange={(e) => setBidAmount(e.target.value)}
                    disabled={!currentPlayer || !session.biddingActive}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-display text-2xl font-bold focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setBidAmount(String(minRequiredBid))}
                    disabled={!currentPlayer || !session.biddingActive}
                    className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300"
                  >
                    Reset Min
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {quickIncrements.map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    disabled={!currentPlayer || !session.biddingActive}
                    onClick={() => {
                      const base = Number(bidAmount) || minRequiredBid;
                      setBidAmount(String(base + inc));
                    }}
                    className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-sm disabled:opacity-40 transition"
                  >
                    +{inc}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleRecordBid}
                disabled={
                  busy ||
                  !currentPlayer ||
                  !session.biddingActive ||
                  session.status !== 'LIVE' ||
                  !selectedTeamId
                }
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-extrabold text-base shadow-lg shadow-amber-500/20 disabled:opacity-35 transition"
              >
                Record Bid {bidAmount ? `(${bidAmount} PTS)` : ''}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        description={confirmAction?.description || ''}
        confirmLabel={confirmAction?.confirmLabel || 'Confirm'}
        variant={confirmAction?.variant || 'primary'}
        onConfirm={handleConfirmModal}
        onCancel={() => setConfirmAction(null)}
        busy={busy}
      />
    </div>
  );
};
