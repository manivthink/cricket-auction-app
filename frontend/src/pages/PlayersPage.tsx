import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiDownload, apiFetch } from '../lib/api';
import {
  CricketRole,
  Player,
  PlayerCategory,
  PlayerCategoryConfig,
} from '../types/auction';
import {
  AlertBanner,
  CategoryBadge,
  ConfirmModal,
  PlayerAvatar,
  ROLE_LABELS,
  StatusBadge,
} from '../components/BadgeUtils';

const EMPTY_FORM = {
  playerCode: '',
  employeeId: '',
  name: '',
  category: 'RED' as PlayerCategory,
  role: 'ALL_ROUNDER' as CricketRole,
  battingStyle: '',
  bowlingStyle: '',
  basePrice: '',
};

export const PlayersPage: React.FC = () => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [categories, setCategories] = useState<PlayerCategoryConfig[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [alert, setAlert] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Player | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const [previewPlayer, setPreviewPlayer] = useState<Player | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Player | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<any | null>(null);

  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCat, setQuickCat] = useState({
    name: '',
    defaultBasePrice: 100,
    colorHex: '#06b6d4',
  });
  const [editingCategory, setEditingCategory] =
    useState<PlayerCategoryConfig | null>(null);
  const [editCatName, setEditCatName] = useState('');

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (category !== 'ALL') qs.set('category', category);
      if (status !== 'ALL') qs.set('status', status);
      const [data, cfg] = await Promise.all([
        apiFetch<Player[]>(`/players?${qs.toString()}`),
        apiFetch<{ categories: PlayerCategoryConfig[] }>('/settings'),
      ]);
      setPlayers(data);
      setCategories(cfg.categories || []);
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [search, category, status]);

  useEffect(() => {
    loadPlayers();
  }, [loadPlayers]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      category: categories[0]?.code || 'RED',
    });
    setPhotoFile(null);
    setModalOpen(true);
  };

  const handleQuickCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await apiFetch<PlayerCategoryConfig>(
        '/settings/categories',
        {
          method: 'POST',
          body: JSON.stringify({
            name: quickCat.name,
            defaultBasePrice: Number(quickCat.defaultBasePrice),
            colorHex: quickCat.colorHex,
          }),
        },
      );
      setQuickCatOpen(false);
      setQuickCat({ name: '', defaultBasePrice: 100, colorHex: '#06b6d4' });
      setForm((prev) => ({ ...prev, category: created.code }));
      setAlert({
        type: 'success',
        text: `Category "${created.name}" (${created.code}) created!`,
      });
      await loadPlayers();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const openQuickEditCategory = (cat: PlayerCategoryConfig) => {
    setEditingCategory(cat);
    setEditCatName(cat.name);
  };

  const handleQuickEditCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    const name = editCatName.trim();
    if (!name) {
      setAlert({ type: 'error', text: 'Category name is required.' });
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/settings/categories/${editingCategory.code}`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      });
      setAlert({
        type: 'success',
        text: `Category ${editingCategory.code} renamed to "${name}".`,
      });
      setEditingCategory(null);
      setEditCatName('');
      await loadPlayers();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickDeleteCategory = async (cat: PlayerCategoryConfig) => {
    const fallback = categories.find((c) => c.code !== cat.code);
    setSaving(true);
    try {
      const qs = fallback
        ? `?reassignTo=${encodeURIComponent(fallback.code)}`
        : '';
      await apiFetch(`/settings/categories/${cat.code}${qs}`, {
        method: 'DELETE',
      });
      if (category === cat.code) setCategory('ALL');
      if (form.category === cat.code && fallback) {
        setForm((prev) => ({ ...prev, category: fallback.code }));
      }
      setAlert({
        type: 'success',
        text: `Category "${cat.name}" deleted${fallback ? ` (any players moved to ${fallback.code})` : ''}.`,
      });
      await loadPlayers();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (p: Player) => {
    setEditing(p);
    setForm({
      playerCode: p.playerCode,
      employeeId: p.employeeId,
      name: p.name,
      category: p.category,
      role: p.role,
      battingStyle: p.battingStyle || '',
      bowlingStyle: p.bowlingStyle || '',
      basePrice: String(p.basePrice),
    });
    setPhotoFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setAlert(null);
    try {
      const payload: any = {
        employeeId: form.employeeId,
        name: form.name,
        category: form.category,
        role: form.role,
        battingStyle: form.battingStyle || undefined,
        bowlingStyle: form.bowlingStyle || undefined,
      };
      if (form.playerCode.trim()) payload.playerCode = form.playerCode.trim();
      if (form.basePrice !== '') payload.basePrice = Number(form.basePrice);

      let saved: Player;
      if (editing) {
        saved = await apiFetch<Player>(`/players/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        saved = await apiFetch<Player>('/players', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      if (photoFile) {
        const fd = new FormData();
        fd.append('photo', photoFile);
        await apiFetch(`/players/${saved.id}/photo`, {
          method: 'POST',
          body: fd,
        });
      }

      setModalOpen(false);
      setAlert({
        type: 'success',
        text: editing ? 'Player updated.' : 'Player registered.',
      });
      await loadPlayers();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPhotoUpload = async (playerId: string, file: File) => {
    try {
      const fd = new FormData();
      fd.append('photo', file);
      await apiFetch(`/players/${playerId}/photo`, {
        method: 'POST',
        body: fd,
      });
      setAlert({ type: 'success', text: 'Player photo uploaded.' });
      await loadPlayers();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/players/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      setAlert({ type: 'success', text: 'Player deleted.' });
      await loadPlayers();
    } catch (err: any) {
      setDeleteTarget(null);
      setAlert({ type: 'error', text: err.message });
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      const res = await apiFetch<any>('/players/import', {
        method: 'POST',
        body: fd,
      });
      setImportResult(res);
      await loadPlayers();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">
            Player Management
          </h1>
          <p className="text-sm text-slate-400">
            Register 50–60 players, upload photos, assign categories, or bulk
            import via Excel/CSV
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => apiDownload('/players/export?format=xlsx', 'cpl-players.xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200"
          >
            <Download className="w-4 h-4" /> Export Excel
          </button>
          <button
            onClick={() => apiDownload('/players/export?format=csv', 'cpl-players.csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            onClick={() => {
              setImportResult(null);
              setImportFile(null);
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-xs font-semibold text-cyan-300"
          >
            <FileSpreadsheet className="w-4 h-4" /> Bulk Import
          </button>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
          >
            <Plus className="w-4 h-4" /> Add Player
          </button>
        </div>
      </div>

      <AlertBanner message={alert} onDismiss={() => setAlert(null)} />

      {/* Search & Filters */}
      <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by player name, ID, or employee ID..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-sm text-white"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setQuickCatOpen(true)}
            title="Create New Category"
            className="p-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 transition"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3.5 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-sm text-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="AVAILABLE">Available</option>
          <option value="IN_AUCTION">In Auction</option>
          <option value="SOLD">Sold</option>
          <option value="UNSOLD">Unsold</option>
        </select>

        <div className="text-xs text-slate-400 font-semibold px-2">
          Showing {players.length} players
        </div>
      </div>

      {/* Players Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/80 text-xs uppercase text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Player</th>
                <th className="px-4 py-3">IDs</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Base Price</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Team / Sold</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    Loading players...
                  </td>
                </tr>
              ) : players.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    No players found.
                  </td>
                </tr>
              ) : (
                players.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/30 transition">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <PlayerAvatar
                          name={p.name}
                          photoUrl={p.photoUrl}
                          category={p.category}
                          size="sm"
                        />
                        <div>
                          <div className="font-semibold text-white">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {p.battingStyle || '—'}
                            {p.bowlingStyle ? ` • ${p.bowlingStyle}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-mono text-cyan-300">
                        {p.playerCode}
                      </div>
                      <div className="text-slate-400">{p.employeeId}</div>
                    </td>
                    <td className="px-4 py-3">
                      <CategoryBadge
                        category={p.category}
                        colorHex={
                          categories.find((c) => c.code === p.category)
                            ?.colorHex
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300">
                      {ROLE_LABELS[p.role] || p.role}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-amber-300">
                      {p.basePrice}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {p.team ? (
                        <div>
                          <div className="font-semibold text-white">
                            {p.team.name}
                          </div>
                          <div className="text-amber-300 font-bold">
                            {p.soldPrice} PTS
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setPreviewPlayer(p)}
                          title="Preview Profile"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <label
                          title="Upload Photo"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleQuickPhotoUpload(p.id, f);
                            }}
                          />
                        </label>
                        <button
                          onClick={() => openEdit(p)}
                          disabled={p.status === 'SOLD' || p.status === 'IN_AUCTION'}
                          title="Edit"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 disabled:opacity-35"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(p)}
                          disabled={p.status === 'SOLD' || p.status === 'IN_AUCTION'}
                          title="Delete"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-rose-400 disabled:opacity-35"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Player Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                {editing ? `Edit ${editing.name}` : 'Register New Player'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Player ID (optional)
                </label>
                <input
                  value={form.playerCode}
                  onChange={(e) =>
                    setForm({ ...form, playerCode: e.target.value })
                  }
                  placeholder="Auto (e.g. CPL-057)"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Employee ID *
                </label>
                <input
                  required
                  value={form.employeeId}
                  onChange={(e) =>
                    setForm({ ...form, employeeId: e.target.value })
                  }
                  placeholder="EMP201"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Player Full Name *
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Arun Kumar"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs text-slate-300">
                    Category *
                  </label>
                  <button
                    type="button"
                    onClick={() => setQuickCatOpen(true)}
                    title="Add New Category"
                    className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-300 hover:text-amber-200"
                  >
                    <Plus className="w-3 h-3" /> New
                  </button>
                </div>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      category: e.target.value as PlayerCategory,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                >
                  {categories.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Cricket Role *
                </label>
                <select
                  value={form.role}
                  onChange={(e) =>
                    setForm({ ...form, role: e.target.value as CricketRole })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                >
                  <option value="BATSMAN">Batsman</option>
                  <option value="BOWLER">Bowler</option>
                  <option value="ALL_ROUNDER">All-Rounder</option>
                  <option value="WICKETKEEPER">Wicketkeeper</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Base Price
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.basePrice}
                  onChange={(e) =>
                    setForm({ ...form, basePrice: e.target.value })
                  }
                  placeholder="Default"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Batting Style (optional)
                </label>
                <input
                  value={form.battingStyle}
                  onChange={(e) =>
                    setForm({ ...form, battingStyle: e.target.value })
                  }
                  placeholder="Right-hand bat"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Bowling Style (optional)
                </label>
                <input
                  value={form.bowlingStyle}
                  onChange={(e) =>
                    setForm({ ...form, bowlingStyle: e.target.value })
                  }
                  placeholder="Right-arm medium"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Player Photograph (optional)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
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
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Player'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Preview Profile Modal */}
      {previewPlayer && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewPlayer(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-700 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-4">
              <PlayerAvatar
                name={previewPlayer.name}
                photoUrl={previewPlayer.photoUrl}
                category={previewPlayer.category}
                size="lg"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-cyan-300">
                    {previewPlayer.playerCode}
                  </span>
                  <CategoryBadge category={previewPlayer.category} />
                </div>
                <h3 className="font-display text-2xl font-bold text-white mt-1">
                  {previewPlayer.name}
                </h3>
                <p className="text-xs text-slate-400">
                  {ROLE_LABELS[previewPlayer.role]} • Emp{' '}
                  {previewPlayer.employeeId}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-slate-400">Base Price</div>
                <div className="text-lg font-bold text-amber-300">
                  {previewPlayer.basePrice} PTS
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-slate-400">Auction Status</div>
                <div className="mt-1">
                  <StatusBadge status={previewPlayer.status} />
                </div>
              </div>
            </div>
            <button
              onClick={() => setPreviewPlayer(null)}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
            >
              Close Preview
            </button>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleBulkImport}
            className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                Bulk Import Players (Excel / CSV)
              </h3>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Upload a `.xlsx` or `.csv` file with columns:{' '}
              <code className="text-cyan-300">
                Player ID, Employee ID, Player Name, Category, Cricket Role,
                Batting Style, Bowling Style, Base Price
              </code>
              .
            </p>

            <button
              type="button"
              onClick={() =>
                apiDownload(
                  '/players/import-template',
                  'cpl-players-template.xlsx',
                )
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:underline"
            >
              <Download className="w-3.5 h-3.5" /> Download Sample Excel
              Template
            </button>

            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              required
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-slate-800 file:text-cyan-300"
            />

            {importResult && (
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                <div className="text-emerald-400 font-bold">
                  Imported {importResult.importedCount} of{' '}
                  {importResult.totalRows} rows
                </div>
                {importResult.errorCount > 0 && (
                  <div className="text-rose-300 max-h-28 overflow-y-auto">
                    {importResult.errors.map((e: any) => (
                      <div key={e.row}>
                        Row {e.row}: {e.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-sm text-slate-300"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving || !importFile}
                className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm disabled:opacity-40"
              >
                {saving ? 'Importing...' : 'Import Players'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manage Categories Modal (Create + Delete) */}
      {quickCatOpen && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Manage Player Categories
              </h3>
              <button
                type="button"
                onClick={() => {
                  setQuickCatOpen(false);
                  setEditingCategory(null);
                  setEditCatName('');
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickCreateCategory} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  New Category Name *
                </label>
                <input
                  required
                  value={quickCat.name}
                  onChange={(e) =>
                    setQuickCat({ ...quickCat, name: e.target.value })
                  }
                  placeholder="Platinum"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Default Base Price *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={quickCat.defaultBasePrice}
                    onChange={(e) =>
                      setQuickCat({
                        ...quickCat,
                        defaultBasePrice: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Badge Color
                  </label>
                  <input
                    type="color"
                    value={quickCat.colorHex}
                    onChange={(e) =>
                      setQuickCat({ ...quickCat, colorHex: e.target.value })
                    }
                    className="w-full h-10 p-1 rounded-xl bg-slate-950 border border-slate-700 cursor-pointer"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />{' '}
                {saving ? 'Adding...' : 'Create Category'}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Existing Categories ({categories.length})
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {categories.map((c) => (
                  <div
                    key={c.code}
                    className="px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <CategoryBadge category={c.code} colorHex={c.colorHex} />
                        <span className="text-slate-200 font-medium truncate">
                          {c.name}
                        </span>
                        <span className="text-slate-500 shrink-0">
                          ({c.defaultBasePrice} PTS)
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => openQuickEditCategory(c)}
                          title={`Edit ${c.code} name`}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-cyan-500/20 text-cyan-300 disabled:opacity-30"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={saving || categories.length <= 1}
                          onClick={() => handleQuickDeleteCategory(c)}
                          title={`Delete ${c.code}`}
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/20 text-rose-400 disabled:opacity-30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {editingCategory?.code === c.code && (
                      <form
                        onSubmit={handleQuickEditCategory}
                        className="flex items-center gap-2"
                      >
                        <input
                          required
                          value={editCatName}
                          onChange={(e) => setEditCatName(e.target.value)}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                          placeholder="Category name"
                        />
                        <button
                          type="submit"
                          disabled={saving}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategory(null);
                            setEditCatName('');
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-slate-300"
                        >
                          Cancel
                        </button>
                      </form>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name}?`}
        description="This permanently removes the player before the auction starts."
        confirmLabel="Delete Player"
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
