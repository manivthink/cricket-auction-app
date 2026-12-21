import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, History, RotateCcw, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { AuctionResult } from '../types/auction';
import {
  AlertBanner,
  CategoryBadge,
  ConfirmModal,
  StatusBadge,
} from '../components/BadgeUtils';

export const HistoryPage: React.FC = () => {
  const [tab, setTab] = useState<'RESULTS' | 'ACTIVITY'>('RESULTS');
  const [results, setResults] = useState<AuctionResult[]>([]);
  const [activity, setActivity] = useState<any[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [revertTarget, setRevertTarget] = useState<AuctionResult | null>(null);
  const [alert, setAlert] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const [hist, logs] = await Promise.all([
        apiFetch<{ results: AuctionResult[] }>('/auction/history'),
        apiFetch<any[]>('/auction/activity?limit=150'),
      ]);
      setResults(hist.results);
      setActivity(logs);
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleRevert = async () => {
    if (!revertTarget) return;
    try {
      await apiFetch(`/auction/revert-sale/${revertTarget.id}`, {
        method: 'POST',
        body: JSON.stringify({
          reason: 'Authorized operator sale correction from Auction History',
        }),
      });
      setRevertTarget(null);
      setAlert({
        type: 'success',
        text: 'Sale reverted. Budget refunded and player returned to Available pool.',
      });
      await loadHistory();
    } catch (err: any) {
      setRevertTarget(null);
      setAlert({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">
            Auction History &amp; Audit Logs
          </h1>
          <p className="text-sm text-slate-400">
            Complete record of every auction transaction, accepted bids, and
            operator actions
          </p>
        </div>

        <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs font-semibold">
          <button
            onClick={() => setTab('RESULTS')}
            className={`px-4 py-2 rounded-lg transition ${
              tab === 'RESULTS'
                ? 'bg-amber-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Auction Results ({results.length})
          </button>
          <button
            onClick={() => setTab('ACTIVITY')}
            className={`px-4 py-2 rounded-lg transition ${
              tab === 'ACTIVITY'
                ? 'bg-amber-500 text-slate-950 font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Audit Logs ({activity.length})
          </button>
        </div>
      </div>

      <AlertBanner message={alert} onDismiss={() => setAlert(null)} />

      {tab === 'RESULTS' ? (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/80 text-xs uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3 w-8"></th>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Base Price</th>
                  <th className="px-4 py-3">Winning Team</th>
                  <th className="px-4 py-3">Final Price</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Timestamp / Operator</th>
                  <th className="px-4 py-3 text-right">Correction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {results.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-10 text-center text-slate-400"
                    >
                      No auction transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  results.map((r) => {
                    const isOpen = expandedId === r.id;
                    return (
                      <React.Fragment key={r.id}>
                        <tr className="hover:bg-slate-800/30">
                          <td className="px-4 py-3">
                            <button
                              onClick={() =>
                                setExpandedId(isOpen ? null : r.id)
                              }
                              className="text-slate-400 hover:text-white"
                            >
                              {isOpen ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="px-4 py-3 font-semibold text-white">
                            {r.player.name}{' '}
                            <span className="text-xs font-mono text-cyan-300">
                              ({r.player.playerCode})
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <CategoryBadge category={r.player.category} />
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-300">
                            {r.basePrice}
                          </td>
                          <td className="px-4 py-3 text-cyan-300 font-semibold">
                            {r.winningTeam?.name || '—'}
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-amber-300">
                            {r.finalPrice ?? '—'}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge status={r.status} />
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-400">
                            <div>
                              {new Date(r.auctionedAt).toLocaleString()}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              By {r.operatorName}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {r.status === 'SOLD' && (
                              <button
                                onClick={() => setRevertTarget(r)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold"
                              >
                                <RotateCcw className="w-3 h-3" /> Revert Sale
                              </button>
                            )}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-slate-950/60">
                            <td colSpan={9} className="px-8 py-4">
                              <div className="text-xs font-bold uppercase text-slate-400 mb-2 flex items-center gap-1.5">
                                <History className="w-3.5 h-3.5" /> Accepted Bid
                                Timeline ({r.bids?.length || 0} bids)
                              </div>
                              {!r.bids || r.bids.length === 0 ? (
                                <p className="text-xs text-slate-500">
                                  No bids were placed.
                                </p>
                              ) : (
                                <div className="flex flex-wrap gap-2">
                                  {r.bids.map((b) => (
                                    <div
                                      key={b.id}
                                      className={`px-3 py-1.5 rounded-lg border text-xs ${
                                        b.isUndone
                                          ? 'bg-slate-900/40 border-slate-800 text-slate-500 line-through'
                                          : 'bg-slate-900 border-slate-700 text-slate-200'
                                      }`}
                                    >
                                      #{b.sequenceNo} •{' '}
                                      <strong>{b.team.name}</strong>:{' '}
                                      <span className="text-amber-300 font-bold">
                                        {b.bidAmount} PTS
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {activity.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/20">
                    <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 text-white font-semibold">
                      {log.actorName}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">
                      {log.entityType}
                    </td>
                    <td className="px-4 py-2.5 text-slate-400 font-mono max-w-md truncate">
                      {log.details || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(revertTarget)}
        title={`Revert Sale of ${revertTarget?.player.name}?`}
        description={`This authorized correction will refund ${revertTarget?.finalPrice} PTS back to ${revertTarget?.winningTeam?.name}, remove the player from their squad, and return the player to Available status.`}
        confirmLabel="Confirm Revert Sale"
        variant="danger"
        onConfirm={handleRevert}
        onCancel={() => setRevertTarget(null)}
      />
    </div>
  );
};
