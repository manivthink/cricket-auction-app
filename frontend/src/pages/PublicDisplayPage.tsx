import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Gavel,
  Maximize2,
  Minimize2,
  PauseCircle,
  Radio,
  Sparkles,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { getAuctionSocket } from '../lib/socket';
import { AuctionState, Team } from '../types/auction';
import {
  CategoryBadge,
  PlayerAvatar,
  ROLE_LABELS,
  StatusBadge,
  TeamBadge,
} from '../components/BadgeUtils';
import { ConfettiBurst } from '../components/ConfettiBurst';

function TournamentTitle({
  name,
  className = '',
}: {
  name: string;
  className?: string;
}) {
  const match = name.match(/^(v)(think)(.*)$/i);
  if (!match) {
    return <span className={className}>{name}</span>;
  }

  return (
    <span className={className}>
      <span className="text-red-500 normal-case">v</span>
      <span className="normal-case">Think</span>
      {match[3]}
    </span>
  );
}

function playSoldFanfare() {
  try {
    const AudioCtx =
      window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(
        0.12,
        ctx.currentTime + idx * 0.08 + 0.03,
      );
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + idx * 0.08 + 0.45,
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.08);
      osc.stop(ctx.currentTime + idx * 0.08 + 0.48);
    });
  } catch {
    // ignore audio block
  }
}

export const PublicDisplayPage: React.FC = () => {
  const [state, setState] = useState<AuctionState | null>(null);
  const [connected, setConnected] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedTeamModal, setSelectedTeamModal] = useState<Team | null>(null);
  const [soldCelebration, setSoldCelebration] = useState<any | null>(null);
  const [bottomTab, setBottomTab] = useState<'RESULTS' | 'UPCOMING'>('RESULTS');
  const stageRef = useRef<HTMLDivElement | null>(null);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/public/state');
      if (res.ok) {
        const data = (await res.json()) as AuctionState;
        setState(data);
      }
    } catch {
      // retry on next socket reconnect or interval
    }
  }, []);

  useEffect(() => {
    fetchState();
    const socket = getAuctionSocket();

    const onConnect = () => {
      setConnected(true);
      fetchState();
    };
    const onDisconnect = () => setConnected(false);
    const onState = (next: AuctionState) => {
      setState(next);
    };
    const onSold = (payload: any) => {
      setSoldCelebration(payload);
      playSoldFanfare();
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('auction:state', onState);
    socket.on('player:sold', onSold);

    if (socket.connected) setConnected(true);

    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('auction:state', onState);
      socket.off('player:sold', onSold);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [fetchState]);

  useEffect(() => {
    if (!soldCelebration) return;
    const t = setTimeout(() => setSoldCelebration(null), 7000);
    return () => clearTimeout(t);
  }, [soldCelebration]);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  };

  const toggleStageFullscreen = async () => {
    const stage = stageRef.current;
    if (!stage) return;
    try {
      if (document.fullscreenElement === stage) {
        await document.exitFullscreen();
      } else {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
        await stage.requestFullscreen();
      }
    } catch {
      // Fullscreen can be blocked by the browser or host window.
    }
  };

  if (!state) {
    return (
      <div className="min-h-screen stadium-bg flex items-center justify-center">
        <div className="text-center space-y-3">
          <Trophy className="w-12 h-12 text-amber-400 mx-auto animate-bounce" />
          <p className="text-slate-300 text-lg font-medium">
            Connecting to Live Auction Broadcast...
          </p>
        </div>
      </div>
    );
  }

  const {
    session,
    currentPlayer,
    currentBids,
    teams,
    recentResults,
    upcomingPlayers,
    categoryProgress,
    metrics,
  } = state;

  const activeSaleBanner =
    soldCelebration ||
    (!currentPlayer &&
    session.lastEventType === 'PLAYER_SOLD' &&
    session.lastEventPayload
      ? session.lastEventPayload
      : null);

  const activeUnsoldBanner =
    !currentPlayer &&
    !activeSaleBanner &&
    session.lastEventType === 'PLAYER_UNSOLD' &&
    session.lastEventPayload
      ? session.lastEventPayload
      : null;

  return (
    <div className="min-h-screen stadium-bg text-slate-100 flex flex-col">
      <ConfettiBurst
        active={Boolean(soldCelebration)}
        teamColor={soldCelebration?.teamColor}
      />

      {/* Full-Stage IPL SOLD! Celebration Overlay */}
      {soldCelebration && (
        <div
          className="fixed inset-0 z-[65] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-6 animate-pop-in"
          onClick={() => setSoldCelebration(null)}
        >
          <div
            className="relative max-w-3xl w-full rounded-[2rem] p-8 md:p-10 border-2 shadow-[0_0_90px_rgba(251,191,36,0.45)] overflow-hidden text-center"
            style={{
              background:
                'radial-gradient(circle at 50% 25%, #1e2a9e 0%, #091236 65%, #050b18 100%)',
              borderColor: soldCelebration.teamColor || '#fbbf24',
            }}
          >
            <div className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 font-bold tracking-[0.25em] uppercase text-xs mb-3">
              <Gavel className="w-4 h-4" /> Hammer Down • Successfully Auctioned
            </div>

            <div className="font-display text-7xl md:text-8xl font-extrabold tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-yellow-400 to-orange-400 drop-shadow-[0_6px_24px_rgba(251,191,36,0.5)] mb-6">
              SOLD!
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-7 bg-slate-950/75 border border-white/15 rounded-3xl p-6 text-left">
              <PlayerAvatar
                name={soldCelebration.playerName}
                photoUrl={soldCelebration.playerPhotoUrl}
                category={soldCelebration.category}
                size="xl"
              />
              <div className="flex-1 text-center sm:text-left">
                <div className="flex items-center justify-center sm:justify-start gap-2 mb-1">
                  <span className="text-xs font-mono text-cyan-300 font-bold">
                    {soldCelebration.playerCode}
                  </span>
                  <CategoryBadge category={soldCelebration.category} size="md" />
                </div>
                <h2 className="font-display text-4xl md:text-5xl font-extrabold text-white uppercase">
                  {soldCelebration.playerName}
                </h2>

                <div className="text-xs uppercase tracking-[0.25em] text-slate-400 mt-4">
                  Purchased By
                </div>
                <div className="flex items-center justify-center sm:justify-start gap-3 mt-1.5">
                  <TeamBadge
                    name={soldCelebration.teamName}
                    logoUrl={soldCelebration.teamLogoUrl}
                    color={soldCelebration.teamColor}
                    size="md"
                  />
                  <span className="font-display text-3xl font-bold text-cyan-300">
                    {soldCelebration.teamName}
                  </span>
                </div>

                <div className="mt-4 inline-flex items-baseline gap-2 px-5 py-2 rounded-2xl bg-amber-500/20 border border-amber-400/50">
                  <span className="font-display text-4xl md:text-5xl font-extrabold text-amber-300">
                    {soldCelebration.finalPrice}
                  </span>
                  <span className="font-display text-xl font-bold text-white">
                    POINTS
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Top Broadcast Header */}
      <header className="border-b border-slate-800/90 bg-slate-950/80 backdrop-blur-md px-5 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-lg shadow-amber-500/20">
            <Trophy className="w-6 h-6 text-slate-950" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl md:text-3xl font-bold tracking-wide text-white">
                <TournamentTitle name={session.tournamentName} />
              </h1>
              <StatusBadge status={session.status} />
            </div>
            <p className="text-xs text-slate-400">
              Official Public Live Auction Display • Microsoft Teams Broadcast
              Ready
            </p>
          </div>
        </div>

        {/* Category Progress Strip */}
        <div className="hidden xl:flex items-center gap-2">
          {categoryProgress.map((cp) => (
            <div
              key={cp.category}
              className="px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center gap-2 text-xs"
            >
              <CategoryBadge category={cp.category} />
              <span className="text-slate-300 font-semibold">
                {cp.sold}/{cp.total}
              </span>
              <span className="text-slate-500">Sold</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
              connected
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            }`}
          >
            <Radio
              className={`w-3.5 h-3.5 ${connected ? 'animate-pulse' : ''}`}
            />
            {connected ? 'LIVE SYNC' : 'RECONNECTING'}
          </div>

          <button
            onClick={toggleFullscreen}
            title="Toggle Fullscreen for Microsoft Teams Sharing"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-4 h-4" /> Exit Fullscreen
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4" /> Fullscreen
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Broadcast Grid */}
      <main className="flex-1 p-4 md:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 max-w-[1920px] w-full mx-auto lg:h-[calc(100vh-76px)] lg:overflow-hidden">
        {/* LEFT STAGE: 80% IPL Player Spotlight + 20% Recent Auction Results (7 cols) */}
        <section className="lg:col-span-7 flex flex-col gap-4 lg:h-full min-h-0">
          {/* TOP 80%: Primary Auction Stage Card */}
          <div
            ref={stageRef}
            className="lg:h-[60%] lg:min-h-0 min-h-[420px] flex flex-col select-none fullscreen:h-screen fullscreen:w-screen fullscreen:min-h-0 fullscreen:bg-[#050b18] fullscreen:p-4"
            onDoubleClick={() => {
              void toggleStageFullscreen();
            }}
            title="Double-click to show this stage fullscreen"
          >
            {currentPlayer ? (
              <div
                className="relative rounded-3xl overflow-hidden border-2 border-amber-400/50 shadow-2xl flex-1 flex flex-col justify-between p-4 md:p-6"
                style={{
                  background:
                    'radial-gradient(circle at 32% 48%, #2b38ff 0%, #1d26d8 48%, #10158f 100%)',
                }}
              >
                {/* Radial sunburst behind player */}
                <div
                  className="absolute inset-0 opacity-20 pointer-events-none"
                  style={{
                    background:
                      'repeating-conic-gradient(from 0deg at 30% 48%, rgba(147,197,253,0.45) 0deg 6deg, transparent 6deg 15deg)',
                  }}
                />

                {/* Left Golden/Coral Fan Rays SVG */}
                <svg
                  viewBox="0 0 220 340"
                  className="absolute left-0 top-0 h-full w-40 md:w-52 pointer-events-none opacity-85"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M0,255 Q110,275 210,340 L0,340 Z"
                    fill="url(#iplGoldGrad)"
                    opacity="0.9"
                  />
                  <g stroke="#f59e0b" strokeWidth="2.5" opacity="0.65">
                    <line x1="0" y1="0" x2="85" y2="270" />
                    <line x1="0" y1="35" x2="105" y2="275" />
                    <line x1="0" y1="75" x2="120" y2="282" />
                    <line x1="0" y1="120" x2="135" y2="292" />
                    <line x1="0" y1="170" x2="155" y2="308" />
                  </g>
                  <defs>
                    <linearGradient id="iplGoldGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#fbbf24" />
                      <stop offset="100%" stopColor="#f97316" />
                    </linearGradient>
                  </defs>
                </svg>

                {/* Right Golden/Coral Fan Rays SVG */}
                <svg
                  viewBox="0 0 220 340"
                  className="absolute right-0 top-0 h-full w-40 md:w-52 pointer-events-none opacity-85"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M220,255 Q110,275 10,340 L220,340 Z"
                    fill="url(#iplGoldGradR)"
                    opacity="0.9"
                  />
                  <g stroke="#fb923c" strokeWidth="2.5" opacity="0.65">
                    <line x1="220" y1="0" x2="135" y2="270" />
                    <line x1="220" y1="35" x2="115" y2="275" />
                    <line x1="220" y1="75" x2="100" y2="282" />
                    <line x1="220" y1="120" x2="85" y2="292" />
                    <line x1="220" y1="170" x2="65" y2="308" />
                  </g>
                  <defs>
                    <linearGradient id="iplGoldGradR" x1="1" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fbbf24" />
                      <stop offset="100%" stopColor="#f97316" />
                    </linearGradient>
                  </defs>
                </svg>

                {/* Top Status Pill Strip */}
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-lg bg-slate-950/60 border border-white/20 text-xs font-mono font-bold text-amber-300">
                      {currentPlayer.playerCode}
                    </span>
                    <CategoryBadge
                      category={currentPlayer.category}
                      size="lg"
                    />
                  </div>

                  <div
                    className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border backdrop-blur-sm ${
                      session.status === 'PAUSED'
                        ? 'bg-amber-500/30 border-amber-300 text-amber-100'
                        : session.biddingActive
                          ? 'bg-emerald-500/25 border-emerald-300/70 text-emerald-100'
                          : 'bg-slate-950/50 border-white/30 text-white'
                    }`}
                  >
                    <Gavel className="w-4 h-4" />
                    {session.status === 'PAUSED'
                      ? 'Auction Paused'
                      : session.biddingActive
                        ? 'Bidding Open'
                        : 'Player On Stage'}
                  </div>
                </div>

                {/* Main Split Stage: Large Player Portrait Left | IPL Typography Stack Right */}
                <div className="relative z-10 grid grid-cols-1 sm:grid-cols-12 items-center gap-5 my-auto py-2">
                  {/* Left: Prominent Player Portrait */}
                  <div className="sm:col-span-5 flex justify-center">
                    {currentPlayer.photoUrl ? (
                      <div className="relative">
                        <img
                          src={currentPlayer.photoUrl}
                          alt={currentPlayer.name}
                          className="w-48 h-56 md:w-56 md:h-64 xl:w-64 xl:h-72 object-cover rounded-2xl border-2 border-amber-300/60 shadow-[0_20px_50px_rgba(0,0,0,0.65)] bg-blue-950/50"
                        />
                        <div className="absolute inset-x-0 bottom-0 h-10 rounded-b-2xl bg-gradient-to-t from-blue-950/80 to-transparent pointer-events-none" />
                      </div>
                    ) : (
                      <div className="w-48 h-56 md:w-56 md:h-64 xl:w-64 xl:h-72 rounded-2xl border-2 border-amber-300/60 bg-gradient-to-b from-blue-600/50 to-blue-950/90 shadow-[0_20px_50px_rgba(0,0,0,0.65)] flex flex-col items-center justify-center">
                        <span className="font-display text-7xl font-extrabold text-amber-300">
                          {currentPlayer.name
                            .split(' ')
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((w) => w[0].toUpperCase())
                            .join('')}
                        </span>
                        <span className="text-xs uppercase tracking-widest text-blue-200 mt-2 font-semibold">
                          {currentPlayer.employeeId}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Right: Centered Bold IPL Typography Stack */}
                  <div className="sm:col-span-7 text-center flex flex-col items-center justify-center px-2">
                    <div className="text-xs md:text-sm font-extrabold italic tracking-[0.2em] text-white/95 mb-1.5 drop-shadow">
                      <TournamentTitle name={session.tournamentName} />
                    </div>

                    <h2 className="font-display text-4xl sm:text-5xl xl:text-6xl font-extrabold text-amber-400 uppercase tracking-wide leading-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.55)]">
                      {currentPlayer.name}
                    </h2>

                    <div className="mt-1.5 text-lg md:text-xl font-display font-bold text-white uppercase tracking-[0.18em] drop-shadow">
                      {ROLE_LABELS[currentPlayer.role] || currentPlayer.role}
                    </div>

                    <div className="mt-4">
                      <div className="font-display text-lg md:text-xl font-bold text-amber-300 uppercase tracking-[0.2em]">
                        BASE PRICE
                      </div>
                      <div className="font-display text-5xl xl:text-6xl font-extrabold text-amber-400 leading-none mt-0.5 drop-shadow-[0_4px_12px_rgba(0,0,0,0.55)]">
                        {currentPlayer.basePrice}{' '}
                        <span className="text-2xl md:text-3xl text-white">
                          PTS
                        </span>
                      </div>
                    </div>

                    {(currentPlayer.battingStyle || currentPlayer.bowlingStyle) && (
                      <div className="mt-3 flex flex-wrap justify-center gap-2 text-[11px] font-semibold text-blue-100">
                        {currentPlayer.battingStyle && (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-950/45 border border-white/20">
                            {currentPlayer.battingStyle}
                          </span>
                        )}
                        {currentPlayer.bowlingStyle && (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-950/45 border border-white/20">
                            {currentPlayer.bowlingStyle}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Integrated Bottom Live Bid Bar Inside 60% Stage */}
                <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-3 bg-slate-950/80 backdrop-blur-md border border-white/15 rounded-2xl p-3">
                  <div className="md:col-span-5 flex items-center justify-between md:justify-start gap-3 px-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-widest text-amber-300 font-bold flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-amber-400" />
                        Current Highest Bid
                      </div>
                      <div className="font-display text-3xl md:text-4xl font-extrabold text-white leading-none mt-1">
                        {session.currentHighestBid !== null
                          ? `${session.currentHighestBid}`
                          : `${currentPlayer.basePrice}`}
                        <span className="text-sm text-amber-400 ml-1.5">
                          {session.currentHighestBid !== null
                            ? 'PTS'
                            : 'PTS (BASE)'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-7 flex items-center justify-between gap-3 border-t md:border-t-0 md:border-l border-white/15 pt-2 md:pt-0 md:pl-4">
                    {session.currentHighestTeam ? (
                      <div className="flex items-center gap-3 min-w-0">
                        <TeamBadge
                          name={session.currentHighestTeam.name}
                          logoUrl={session.currentHighestTeam.logoUrl}
                          color={session.currentHighestTeam.primaryColor}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase tracking-widest text-cyan-300 font-bold">
                            Highest Bidder
                          </div>
                          <div className="font-display text-xl md:text-2xl font-bold text-white truncate leading-tight">
                            {session.currentHighestTeam.name}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-slate-300 text-xs">
                        <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold block">
                          Highest Bidder
                        </span>
                        Awaiting opening hand-raise bid...
                      </div>
                    )}

                    {currentBids.length > 0 && (
                      <div className="hidden xl:flex items-center gap-1.5 shrink-0">
                        {currentBids.slice(0, 3).map((b, i) => (
                          <span
                            key={b.id}
                            className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold border ${
                              i === 0
                                ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                                : 'bg-slate-900/80 border-slate-700 text-slate-300'
                            }`}
                          >
                            {b.team.teamCode}: {b.bidAmount}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="glass-panel rounded-3xl p-6 md:p-8 relative overflow-hidden flex-1 flex flex-col justify-between h-full">
              <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

              {session.status === 'PAUSED' && (
                <div className="mb-4 px-4 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center gap-2.5 text-amber-200 font-semibold text-sm">
                  <PauseCircle className="w-5 h-5 text-amber-400 shrink-0" />
                  Auction is temporarily paused by the Auction Operator. Bidding
                  will resume shortly.
                </div>
              )}

              {activeSaleBanner ? (
                /* CASE 2: Prominent SOLD! Celebration Banner */
                <div className="relative z-10 flex flex-col items-center justify-center text-center py-6 animate-pop-in">
                  <div className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold tracking-widest uppercase text-sm mb-4">
                    <Sparkles className="w-4 h-4" /> Successfully Auctioned
                  </div>
                  <div className="font-display text-6xl md:text-7xl font-extrabold tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-400 drop-shadow mb-5">
                    SOLD!
                  </div>
                  <div className="flex flex-col sm:flex-row items-center gap-6 bg-slate-900/90 border border-amber-500/40 rounded-3xl p-6 max-w-xl w-full shadow-2xl">
                    <PlayerAvatar
                      name={activeSaleBanner.playerName}
                      photoUrl={activeSaleBanner.playerPhotoUrl}
                      category={activeSaleBanner.category}
                      size="lg"
                    />
                    <div className="flex-1 text-center sm:text-left">
                      <div className="flex items-center justify-center sm:justify-start gap-2 mb-1">
                        <span className="text-xs font-mono text-cyan-300">
                          {activeSaleBanner.playerCode}
                        </span>
                        <CategoryBadge category={activeSaleBanner.category} />
                      </div>
                      <h3 className="font-display text-3xl font-bold text-white">
                        {activeSaleBanner.playerName}
                      </h3>
                      <div className="text-xs uppercase tracking-widest text-slate-400 mt-3">
                        Purchased By
                      </div>
                      <div className="flex items-center justify-center sm:justify-start gap-2.5 mt-1">
                        <TeamBadge
                          name={activeSaleBanner.teamName}
                          logoUrl={activeSaleBanner.teamLogoUrl}
                          color={activeSaleBanner.teamColor}
                          size="sm"
                        />
                        <span className="font-display text-2xl font-bold text-cyan-300">
                          {activeSaleBanner.teamName}
                        </span>
                      </div>
                      <div className="mt-3 font-display text-4xl font-bold text-amber-400">
                        {activeSaleBanner.finalPrice} POINTS
                      </div>
                    </div>
                  </div>
                </div>
              ) : activeUnsoldBanner ? (
                /* CASE 3: UNSOLD Banner */
                <div className="relative z-10 flex flex-col items-center justify-center text-center py-8 animate-pop-in">
                  <XCircle className="w-16 h-16 text-rose-400 mb-3" />
                  <div className="font-display text-5xl font-bold text-rose-300 tracking-wider mb-3">
                    UNSOLD
                  </div>
                  <div className="bg-slate-900/80 border border-rose-500/30 rounded-2xl p-5 flex items-center gap-4">
                    <PlayerAvatar
                      name={activeUnsoldBanner.playerName}
                      photoUrl={activeUnsoldBanner.playerPhotoUrl}
                      category={activeUnsoldBanner.category}
                      size="md"
                    />
                    <div className="text-left">
                      <div className="text-xl font-bold text-white">
                        {activeUnsoldBanner.playerName}
                      </div>
                      <div className="text-xs text-slate-400">
                        {activeUnsoldBanner.category} • Base{' '}
                        {activeUnsoldBanner.basePrice} PTS • Available for
                        re-auction
                      </div>
                    </div>
                  </div>
                </div>
              ) : session.status === 'NOT_STARTED' ? (
                /* CASE 4: Auction Landing Screen (SRS 7.1) */
                <div className="relative z-10 flex flex-col justify-between h-full gap-6">
                  <div>
                    <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-xs font-bold uppercase tracking-wider">
                      <Clock className="w-3.5 h-3.5" /> Pre-Auction Overview
                    </span>
                    <h2 className="font-display text-4xl md:text-5xl font-bold text-white mt-3">
                      Welcome to <TournamentTitle name={session.tournamentName} />
                    </h2>
                    <p className="text-slate-300 mt-2 max-w-2xl">
                      Captains sit together and raise hands to bid. All bids,
                      team budgets, and squad compositions update live on this
                      display.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
                      <div className="text-xs text-slate-400">
                        Registered Players
                      </div>
                      <div className="font-display text-3xl font-bold text-white mt-1">
                        {metrics.totalPlayers}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
                      <div className="text-xs text-slate-400">
                        Participating Teams
                      </div>
                      <div className="font-display text-3xl font-bold text-cyan-300 mt-1">
                        {metrics.totalTeams}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
                      <div className="text-xs text-slate-400">
                        Total Budget Pool
                      </div>
                      <div className="font-display text-3xl font-bold text-amber-400 mt-1">
                        {metrics.totalAuctionBudget.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
                      <div className="text-xs text-slate-400">
                        Players Available
                      </div>
                      <div className="font-display text-3xl font-bold text-emerald-400 mt-1">
                        {metrics.playersAvailable}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {categoryProgress.map((cp) => (
                      <div
                        key={cp.category}
                        className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 flex items-center justify-between"
                      >
                        <CategoryBadge category={cp.category} />
                        <span className="font-display text-xl font-bold text-white">
                          {cp.total}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : session.status === 'COMPLETED' ? (
                /* CASE 5: Auction Completed Summary */
                <div className="relative z-10 flex flex-col items-center justify-center text-center py-8">
                  <Trophy className="w-16 h-16 text-amber-400 mb-3" />
                  <h2 className="font-display text-5xl font-bold text-white">
                    AUCTION COMPLETED!
                  </h2>
                  <p className="text-slate-300 mt-2">
                    {metrics.playersSold} players sold across{' '}
                    {metrics.totalTeams} franchises • Total spent:{' '}
                    <strong className="text-amber-300">
                      {metrics.totalSpentBudget.toLocaleString()} PTS
                    </strong>
                  </p>
                </div>
              ) : (
                /* CASE 6: LIVE waiting for next player */
                <div className="relative z-10 flex flex-col items-center justify-center text-center py-12">
                  <Gavel className="w-14 h-14 text-cyan-400 mb-3 animate-pulse" />
                  <h3 className="font-display text-3xl font-bold text-white">
                    Waiting for Next Player...
                  </h3>
                  <p className="text-slate-400 text-sm mt-1">
                    The Auction Operator is selecting the next player from the
                    pool.
                  </p>
                </div>
              )}
            </div>
          )}

          </div>

          {/* BOTTOM 20%: Recent Auction Results */}
          <div className="lg:h-[20%] lg:min-h-0 min-h-[140px] glass-panel rounded-3xl p-4 md:p-5 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 mb-3 shrink-0">
              <h3 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Recent Auction Results ({recentResults.length})
              </h3>

              <div className="flex rounded-xl bg-slate-950/90 p-0.5 border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setBottomTab('RESULTS')}
                  className={`px-3 py-1 rounded-lg font-semibold transition ${
                    bottomTab === 'RESULTS'
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Recent Results
                </button>
                <button
                  type="button"
                  onClick={() => setBottomTab('UPCOMING')}
                  className={`px-3 py-1 rounded-lg font-semibold transition ${
                    bottomTab === 'UPCOMING'
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Upcoming ({metrics.playersAvailable})
                </button>
              </div>
            </div>

            {bottomTab === 'RESULTS' ? (
              recentResults.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
                  No completed auctions yet. Sold and unsold players will appear
                  here in real time.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 overflow-y-auto pr-1 content-start flex-1">
                  {recentResults.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-slate-900/85 border border-slate-800/90"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar
                          name={r.player.name}
                          photoUrl={r.player.photoUrl}
                          category={r.player.category}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-white truncate">
                            {r.player.name}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <CategoryBadge category={r.player.category} />
                            <span className="text-[10px] text-slate-400">
                              Base {r.basePrice}
                            </span>
                          </div>
                        </div>
                      </div>

                      {r.status === 'SOLD' && r.winningTeam ? (
                        <div className="text-right shrink-0">
                          <div className="flex items-center justify-end gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{
                                backgroundColor: r.winningTeam.primaryColor,
                              }}
                            />
                            <span className="text-xs font-semibold text-cyan-300 truncate max-w-[115px]">
                              {r.winningTeam.name}
                            </span>
                          </div>
                          <div className="font-display text-xl font-bold text-amber-300 leading-none mt-0.5">
                            {r.finalPrice} PTS
                          </div>
                        </div>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold shrink-0">
                          UNSOLD
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )
            ) : upcomingPlayers.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
                No remaining available players.
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 overflow-y-auto pr-1 content-start flex-1">
                {upcomingPlayers.map((p) => (
                  <div
                    key={p.id}
                    className="px-3 py-2.5 rounded-2xl bg-slate-900/85 border border-slate-800/90 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-100 truncate">
                        {p.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Base {p.basePrice} PTS
                      </div>
                    </div>
                    <CategoryBadge category={p.category} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT SCOREBOARD: All Participating Teams (5 cols) */}
        <section className="lg:col-span-5 glass-panel rounded-3xl p-5 flex flex-col lg:h-full lg:overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-cyan-400" />
                Team Scoreboard
              </h2>
              <p className="text-xs text-slate-400">
                Click any franchise to view current squad • Target:{' '}
                {state.composition.totalTeamSize} members/team
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">Progress</div>
              <div className="font-display text-xl font-bold text-amber-400">
                {metrics.playersSold}/{metrics.totalPlayers} Sold
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3 flex-1 content-start">
            {teams.map((team) => {
              const isLeading = session.currentHighestTeamId === team.id;
              const justWon = soldCelebration?.teamId === team.id;
              return (
                <button
                  key={team.id}
                  onClick={() => setSelectedTeamModal(team)}
                  className={`text-left rounded-2xl p-3.5 border transition-all ${
                    justWon
                      ? 'bg-emerald-500/20 border-emerald-400 shadow-lg shadow-emerald-500/25 scale-[1.02] animate-pulse'
                      : isLeading
                        ? 'bg-amber-500/15 border-amber-400 shadow-lg shadow-amber-500/15 scale-[1.01]'
                        : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamBadge
                        name={team.name}
                        logoUrl={team.logoUrl}
                        color={team.primaryColor}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-white truncate">
                          {team.name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          Capt: {team.captainName}
                        </div>
                      </div>
                    </div>
                    {justWon ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-400 text-slate-950 text-[10px] font-extrabold uppercase shrink-0">
                        WON!
                      </span>
                    ) : isLeading ? (
                      <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase shrink-0">
                        LEADING
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-end justify-between">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Remaining
                      </div>
                      <div className="font-display text-2xl font-bold text-emerald-400 leading-none mt-0.5">
                        {team.remainingBudget}
                        <span className="text-xs text-slate-400 ml-1">PTS</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Squad
                      </div>
                      <div className="font-display text-xl font-bold text-white leading-none mt-0.5">
                        {team.totalMembers}
                        <span className="text-slate-400 text-sm">
                          /{team.requiredSize}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Category Slot Pills */}
                  <div className="mt-2.5 flex flex-wrap gap-1 text-[10px] font-semibold">
                    {(
                      state.categories?.map((c) => c.code) ||
                      categoryProgress.map((cp) => cp.category)
                    ).map((c) => (
                      <div
                        key={c}
                        className="flex-1 min-w-[46px] px-1.5 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-center text-slate-300"
                      >
                        {c.slice(0, 3)}: {team.categoryCounts[c] ?? 0}/
                        {team.categoryRequired[c] ?? 0}
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Read-Only Squad Modal for Public Viewers */}
      {selectedTeamModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedTeamModal(null)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl bg-slate-900 border border-slate-700 p-6 shadow-2xl max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <TeamBadge
                  name={selectedTeamModal.name}
                  logoUrl={selectedTeamModal.logoUrl}
                  color={selectedTeamModal.primaryColor}
                  size="lg"
                />
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    {selectedTeamModal.name}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Remaining: {selectedTeamModal.remainingBudget} /{' '}
                    {selectedTeamModal.initialBudget} PTS • Squad:{' '}
                    {selectedTeamModal.totalMembers}/
                    {selectedTeamModal.requiredSize}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedTeamModal(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {selectedTeamModal.members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800"
                >
                  <div className="flex items-center gap-3">
                    <PlayerAvatar
                      name={m.memberName}
                      photoUrl={m.photoUrl}
                      category={m.category}
                      size="sm"
                    />
                    <div>
                      <div className="font-semibold text-sm text-white">
                        {m.memberName}
                      </div>
                      <div className="text-xs text-slate-400">
                        {m.cricketRole
                          ? ROLE_LABELS[m.cricketRole] || m.cricketRole
                          : m.memberType}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <CategoryBadge category={m.category} />
                    <span className="font-mono text-sm font-bold text-amber-300 w-20 text-right">
                      {m.memberType === 'CAPTAIN'
                        ? 'CAPTAIN'
                        : `${m.purchasePrice} PTS`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
