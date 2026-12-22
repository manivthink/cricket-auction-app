import React from 'react';
import { AlertTriangle, CheckCircle2, Shield, Trophy, X } from 'lucide-react';
import { PlayerCategory } from '../types/auction';

export const CATEGORY_STYLES: Record<
  string,
  { bg: string; text: string; border: string; label: string }
> = {
  RED: {
    bg: 'bg-red-500/20',
    text: 'text-red-300',
    border: 'border-red-400/50',
    label: 'RED',
  },
  WHITE: {
    bg: 'bg-slate-100/15',
    text: 'text-slate-100',
    border: 'border-slate-100/50',
    label: 'WHITE',
  },
  YELLOW: {
    bg: 'bg-yellow-400/20',
    text: 'text-yellow-300',
    border: 'border-yellow-300/50',
    label: 'YELLOW',
  },
  BLUE: {
    bg: 'bg-blue-500/20',
    text: 'text-blue-300',
    border: 'border-blue-400/50',
    label: 'BLUE',
  },
  GREEN: {
    bg: 'bg-emerald-500/20',
    text: 'text-emerald-300',
    border: 'border-emerald-400/50',
    label: 'GREEN',
  },
  GOLD: {
    bg: 'bg-red-500/20',
    text: 'text-red-300',
    border: 'border-red-400/50',
    label: 'RED',
  },
  SILVER: {
    bg: 'bg-slate-100/15',
    text: 'text-slate-100',
    border: 'border-slate-100/50',
    label: 'WHITE',
  },
  BRONZE: {
    bg: 'bg-yellow-400/20',
    text: 'text-yellow-300',
    border: 'border-yellow-300/50',
    label: 'YELLOW',
  },
  MENTOR: {
    bg: 'bg-blue-500/20',
    text: 'text-blue-300',
    border: 'border-blue-400/50',
    label: 'BLUE',
  },
  CAPTAIN: {
    bg: 'bg-cyan-500/20',
    text: 'text-cyan-300',
    border: 'border-cyan-400/50',
    label: 'CAPTAIN',
  },
};

export const ROLE_LABELS: Record<string, string> = {
  BATSMAN: 'Batsman',
  BOWLER: 'Bowler',
  ALL_ROUNDER: 'All-Rounder',
  WICKETKEEPER: 'Wicketkeeper',
  CAPTAIN: 'Captain',
};

export const CategoryBadge: React.FC<{
  category: string;
  size?: 'sm' | 'md' | 'lg';
  colorHex?: string;
}> = ({ category, size = 'sm', colorHex }) => {
  const s = CATEGORY_STYLES[category];
  const sizing =
    size === 'lg'
      ? 'px-3.5 py-1 text-sm tracking-widest'
      : size === 'md'
        ? 'px-2.5 py-0.5 text-xs tracking-wider'
        : 'px-2 py-0.5 text-[11px] tracking-wider';

  if (colorHex || !s) {
    const hex = colorHex || '#06b6d4';
    return (
      <span
        className={`inline-flex items-center font-bold uppercase rounded-full border ${sizing}`}
        style={{
          backgroundColor: `${hex}28`,
          color: hex,
          borderColor: `${hex}80`,
        }}
      >
        {s?.label || category}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center font-bold uppercase rounded-full border ${s.bg} ${s.text} ${s.border} ${sizing}`}
    >
      {s.label}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, string> = {
    AVAILABLE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    IN_AUCTION: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50 animate-pulse',
    SOLD: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
    UNSOLD: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    REVERTED: 'bg-slate-600/25 text-slate-400 border-slate-500/40',
    NOT_STARTED: 'bg-slate-700/40 text-slate-300 border-slate-600',
    LIVE: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50',
    PAUSED: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
    COMPLETED: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/50',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${map[status] || map.AVAILABLE}`}
    >
      {status.replace('_', ' ')}
    </span>
  );
};

export function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export const PlayerAvatar: React.FC<{
  name: string;
  photoUrl?: string | null;
  category?: PlayerCategory | string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}> = ({ name, photoUrl, category = 'RED', size = 'md' }) => {
  const dims =
    size === 'xl'
      ? 'w-44 h-44 text-5xl rounded-2xl'
      : size === 'lg'
        ? 'w-28 h-28 text-3xl rounded-2xl'
        : size === 'md'
          ? 'w-12 h-12 text-base rounded-xl'
          : 'w-9 h-9 text-xs rounded-lg';

  const gradMap: Record<string, string> = {
    RED: 'from-red-500/40 via-red-700/30 to-slate-900 border-red-400/50',
    WHITE: 'from-slate-100/30 via-slate-400/30 to-slate-900 border-slate-100/40',
    YELLOW: 'from-yellow-400/35 via-yellow-700/30 to-slate-900 border-yellow-300/50',
    BLUE: 'from-blue-500/35 via-blue-800/30 to-slate-900 border-blue-400/50',
    GREEN: 'from-emerald-500/35 via-emerald-800/30 to-slate-900 border-emerald-400/50',
    GOLD: 'from-red-500/40 via-red-700/30 to-slate-900 border-red-400/50',
    SILVER: 'from-slate-100/30 via-slate-400/30 to-slate-900 border-slate-100/40',
    BRONZE: 'from-yellow-400/35 via-yellow-700/30 to-slate-900 border-yellow-300/50',
    MENTOR: 'from-blue-500/35 via-blue-800/30 to-slate-900 border-blue-400/50',
    CAPTAIN: 'from-cyan-500/35 via-cyan-800/30 to-slate-900 border-cyan-400/50',
  };

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        className={`${dims} object-cover border border-slate-600/70 bg-slate-800 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dims} bg-gradient-to-br ${gradMap[category] || gradMap.RED} border flex items-center justify-center font-display font-bold text-white shrink-0 shadow-inner`}
    >
      {getInitials(name)}
    </div>
  );
};

export const TeamBadge: React.FC<{
  name: string;
  logoUrl?: string | null;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ name, logoUrl, color = '#06b6d4', size = 'md' }) => {
  const dims =
    size === 'lg'
      ? 'w-14 h-14 text-lg rounded-xl'
      : size === 'md'
        ? 'w-10 h-10 text-sm rounded-lg'
        : 'w-7 h-7 text-[11px] rounded-md';

  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={name}
        className={`${dims} object-cover border border-white/20 bg-slate-900 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dims} flex items-center justify-center font-display font-bold text-white shrink-0 border border-white/20 shadow`}
      style={{ backgroundColor: color }}
    >
      {getInitials(name)}
    </div>
  );
};

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: 'primary' | 'danger' | 'success';
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  variant = 'primary',
  onConfirm,
  onCancel,
  busy = false,
}) => {
  if (!open) return null;

  const btnStyle =
    variant === 'danger'
      ? 'bg-rose-600 hover:bg-rose-500 text-white'
      : variant === 'success'
        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
        : 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-6 shadow-2xl animate-pop-in">
        <div className="flex items-start gap-3">
          <div
            className={`p-2.5 rounded-xl shrink-0 ${
              variant === 'danger'
                ? 'bg-rose-500/20 text-rose-400'
                : variant === 'success'
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-amber-500/20 text-amber-400'
            }`}
          >
            {variant === 'success' ? (
              <Trophy className="w-6 h-6" />
            ) : variant === 'danger' ? (
              <AlertTriangle className="w-6 h-6" />
            ) : (
              <Shield className="w-6 h-6" />
            )}
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-bold text-white">{title}</h3>
            <p className="text-sm text-slate-300 mt-1 leading-relaxed">
              {description}
            </p>
          </div>
          <button
            onClick={onCancel}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className={`px-5 py-2 rounded-lg text-sm font-semibold transition disabled:opacity-50 ${btnStyle}`}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export const AlertBanner: React.FC<{
  message: { type: 'error' | 'success'; text: string } | null;
  onDismiss: () => void;
}> = ({ message, onDismiss }) => {
  if (!message) return null;
  const isErr = message.type === 'error';
  return (
    <div
      className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm font-medium ${
        isErr
          ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
          : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
      }`}
    >
      <div className="flex items-center gap-2">
        {isErr ? (
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
        ) : (
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
        )}
        <span>{message.text}</span>
      </div>
      <button onClick={onDismiss} className="opacity-70 hover:opacity-100">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
