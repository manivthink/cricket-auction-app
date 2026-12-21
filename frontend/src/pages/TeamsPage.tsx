import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Shield, Trash2, Upload, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { Player, Team } from '../types/auction';
import {
  AlertBanner,
  ConfirmModal,
  TeamBadge,
} from '../components/BadgeUtils';

const EMPTY_TEAM = {
  teamCode: '',
  name: '',
  primaryColor: '#06b6d4',
  captainName: '',
  captainEmployeeId: '',
  captainPlayerId: '',
  initialBudget: '1000',
};

export const TeamsPage: React.FC = () => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [availablePlayers, setAvailablePlayers] = useState<Player[]>([]);
  const [alert, setAlert] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Team | null>(null);
  const [form, setForm] = useState(EMPTY_TEAM);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);

  const loadTeams = useCallback(async () => {
    try {
      const [data, playersData] = await Promise.all([
        apiFetch<Team[]>('/teams'),
        apiFetch<Player[]>('/players?status=AVAILABLE'),
      ]);
      setTeams(data);
      setAvailablePlayers(playersData);
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    }
  }, []);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_TEAM);
    setLogoFile(null);
    loadTeams();
    setModalOpen(true);
  };

  const openEdit = (t: Team) => {
    setEditing(t);
    setForm({
      teamCode: t.teamCode,
      name: t.name,
      primaryColor: t.primaryColor,
      captainName: t.captainName,
      captainEmployeeId: t.captainEmployeeId || '',
      captainPlayerId: '',
      initialBudget: String(t.initialBudget),
    });
    setLogoFile(null);
    loadTeams();
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: any = {
        name: form.name,
        primaryColor: form.primaryColor,
        captainName: form.captainName,
        captainEmployeeId: form.captainEmployeeId || undefined,
        captainPlayerId: form.captainPlayerId || undefined,
        initialBudget: Number(form.initialBudget) || 1000,
      };
      if (form.teamCode.trim()) payload.teamCode = form.teamCode.trim();

      let saved: Team;
      if (editing) {
        saved = await apiFetch<Team>(`/teams/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        saved = await apiFetch<Team>('/teams', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      if (logoFile) {
        const fd = new FormData();
        fd.append('logo', logoFile);
        await apiFetch(`/teams/${saved.id}/logo`, {
          method: 'POST',
          body: fd,
        });
      }

      setModalOpen(false);
      setAlert({
        type: 'success',
        text: editing ? 'Team updated.' : 'Team created with captain assigned.',
      });
      await loadTeams();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickLogo = async (teamId: string, file: File) => {
    try {
      const fd = new FormData();
      fd.append('logo', file);
      await apiFetch(`/teams/${teamId}/logo`, { method: 'POST', body: fd });
      setAlert({ type: 'success', text: 'Team logo updated.' });
      await loadTeams();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/teams/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      setAlert({ type: 'success', text: 'Team removed.' });
      await loadTeams();
    } catch (err: any) {
      setDeleteTarget(null);
      setAlert({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">
            Teams &amp; Captain Management
          </h1>
          <p className="text-sm text-slate-400">
            Configure 6–8 franchises, logos, budgets, and pre-assigned captains
            (captains do not require login accounts)
          </p>
        </div>

        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
        >
          <Plus className="w-4 h-4" /> Create Team
        </button>
      </div>

      <AlertBanner message={alert} onDismiss={() => setAlert(null)} />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {teams.map((t) => (
          <div
            key={t.id}
            className="glass-panel rounded-2xl p-5 space-y-4 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <TeamBadge
                    name={t.name}
                    logoUrl={t.logoUrl}
                    color={t.primaryColor}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <span className="text-[11px] font-mono text-cyan-300">
                      {t.teamCode}
                    </span>
                    <h3 className="font-display text-xl font-bold text-white truncate">
                      {t.name}
                    </h3>
                  </div>
                </div>
              </div>

              <div className="mt-4 p-3 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1 text-xs">
                <div className="text-slate-400">Assigned Captain</div>
                <div className="font-bold text-white flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-cyan-400" />
                  {t.captainName}
                </div>
                {t.captainEmployeeId && (
                  <div className="text-[11px] text-slate-400">
                    Emp ID: {t.captainEmployeeId}
                  </div>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800">
                  <div className="text-slate-400 text-[10px]">Remaining</div>
                  <div className="font-display text-xl font-bold text-emerald-400">
                    {t.remainingBudget}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    of {t.initialBudget} PTS
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/75 border border-slate-800">
                  <div className="text-slate-400 text-[10px]">Squad</div>
                  <div className="font-display text-xl font-bold text-white">
                    {t.totalMembers}/{t.requiredSize}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {t.purchasedCount} bought
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
              <label
                title="Upload Team Logo"
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-medium cursor-pointer inline-flex items-center gap-1"
              >
                <Upload className="w-3.5 h-3.5" /> Logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleQuickLogo(t.id, f);
                  }}
                />
              </label>
              <button
                onClick={() => openEdit(t)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-medium inline-flex items-center gap-1"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
              <button
                onClick={() => setDeleteTarget(t)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                {editing ? `Edit ${editing.name}` : 'Create Franchise Team'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Team Code
                </label>
                <input
                  value={form.teamCode}
                  onChange={(e) =>
                    setForm({ ...form, teamCode: e.target.value })
                  }
                  placeholder="Auto"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-300 mb-1">
                  Team Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Chennai Warriors"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
            </div>

            {availablePlayers.length > 0 && (
              <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 space-y-1.5">
                <label className="block text-xs font-semibold text-cyan-300">
                  Pick Captain from Registered Players (optional)
                </label>
                <select
                  value={form.captainPlayerId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const p = availablePlayers.find((x) => x.id === pid);
                    if (p) {
                      setForm({
                        ...form,
                        captainPlayerId: pid,
                        captainName: p.name,
                        captainEmployeeId: p.employeeId,
                      });
                    } else {
                      setForm({ ...form, captainPlayerId: '' });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  <option value="">-- Or type captain details below --</option>
                  {availablePlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.employeeId} • {p.playerCode})
                    </option>
                  ))}
                </select>
                {form.captainPlayerId && (
                  <p className="text-[11px] text-cyan-200/80">
                    Selected player &amp; photo will be assigned as Team Captain
                    and removed from the auction pool.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Captain Name *
                </label>
                <input
                  required
                  value={form.captainName}
                  onChange={(e) =>
                    setForm({ ...form, captainName: e.target.value })
                  }
                  placeholder="Karthik S"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Captain Emp ID
                </label>
                <input
                  value={form.captainEmployeeId}
                  onChange={(e) =>
                    setForm({ ...form, captainEmployeeId: e.target.value })
                  }
                  placeholder="EMP001"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
            </div>

            {availablePlayers.length > 0 && (
              <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 space-y-1.5">
                <label className="block text-xs font-semibold text-cyan-300">
                  Pick Captain from Registered Players (optional)
                </label>
                <select
                  value={form.captainPlayerId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const p = availablePlayers.find((x) => x.id === pid);
                    if (p) {
                      setForm({
                        ...form,
                        captainPlayerId: pid,
                        captainName: p.name,
                        captainEmployeeId: p.employeeId,
                      });
                    } else {
                      setForm({ ...form, captainPlayerId: '' });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  <option value="">-- Or type captain details below --</option>
                  {availablePlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.employeeId} • {p.playerCode})
                    </option>
                  ))}
                </select>
                {form.captainPlayerId && (
                  <p className="text-[11px] text-cyan-200/80">
                    Selected player &amp; photo will be assigned as Team Captain
                    and removed from the auction pool.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Initial Budget (PTS) *
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={form.initialBudget}
                  onChange={(e) =>
                    setForm({ ...form, initialBudget: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Brand Color
                </label>
                <input
                  type="color"
                  value={form.primaryColor}
                  onChange={(e) =>
                    setForm({ ...form, primaryColor: e.target.value })
                  }
                  className="w-full h-10 p-1 rounded-xl bg-slate-950 border border-slate-700 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Team Logo (optional)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-cyan-300"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-sm text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
              >
                {saving ? 'Saving...' : editing ? 'Save Team' : 'Create Team'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name}?`}
        description="This permanently deletes the team before the auction starts."
        confirmLabel="Delete Team"
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
