import React, { useEffect, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { apiDownload, apiFetch } from '../lib/api';

const REPORT_TYPES = [
  { id: 'complete-players', label: 'Complete Player Auction Report' },
  { id: 'team-squads', label: 'Team-wise Squad Report' },
  { id: 'team-budgets', label: 'Team-wise Budget Report' },
  { id: 'category-players', label: 'Category-wise Player Report' },
  { id: 'sold-unsold', label: 'Sold & Unsold Player Report' },
  { id: 'highest-priced', label: 'Highest-Priced Players Report' },
  { id: 'bidding-history', label: 'Complete Bidding History' },
  { id: 'final-composition', label: 'Final Team Composition Report' },
] as const;

export const ReportsPage: React.FC = () => {
  const [selected, setSelected] = useState<string>('complete-players');
  const [report, setReport] = useState<{
    title: string;
    columns: string[];
    rows: Record<string, any>[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ title: string; columns: string[]; rows: Record<string, any>[] }>(
      `/reports/${selected}`,
    )
      .then(setReport)
      .finally(() => setLoading(false));
  }, [selected]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">
            Auction Reports &amp; Exports
          </h1>
          <p className="text-sm text-slate-400">
            Generate and export all 8 tournament reports in Excel, CSV, or PDF
            format
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() =>
              apiDownload(
                `/reports/${selected}/export?format=xlsx`,
                `${selected}.xlsx`,
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel (.xlsx)
          </button>
          <button
            onClick={() =>
              apiDownload(
                `/reports/${selected}/export?format=csv`,
                `${selected}.csv`,
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            onClick={() =>
              apiDownload(
                `/reports/${selected}/export?format=pdf`,
                `${selected}.pdf`,
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
          >
            <FileText className="w-4 h-4" /> Export PDF
          </button>
        </div>
      </div>

      {/* Report Selector Tabs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt.id}
            onClick={() => setSelected(rt.id)}
            className={`text-left px-3.5 py-3 rounded-xl border text-xs font-semibold transition flex items-center gap-2 ${
              selected === rt.id
                ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span className="truncate">{rt.label}</span>
          </button>
        ))}
      </div>

      {/* Live Preview Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h2 className="font-bold text-sm text-white">
            {report?.title || 'Loading report...'}
          </h2>
          <span className="text-xs text-slate-400">
            {report?.rows.length ?? 0} rows
          </span>
        </div>

        <div className="overflow-x-auto max-h-[540px]">
          {loading || !report ? (
            <div className="p-8 text-center text-slate-400 text-sm">
              Generating report preview...
            </div>
          ) : report.rows.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">
              No records available for this report yet.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/90 uppercase text-slate-400 sticky top-0 border-b border-slate-800">
                <tr>
                  {report.columns.map((col) => (
                    <th key={col} className="px-4 py-3 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {report.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-800/25">
                    {report.columns.map((col) => (
                      <td
                        key={col}
                        className="px-4 py-2.5 text-slate-200 whitespace-nowrap"
                      >
                        {String(row[col] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
