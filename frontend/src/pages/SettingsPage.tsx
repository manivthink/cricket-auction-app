import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { PlayerCategoryConfig } from '../types/auction';
import {
  AlertBanner,
  CategoryBadge,
  ConfirmModal,
} from '../components/BadgeUtils';

export const SettingsPage: React.FC = () => {
  const [config, setConfig] = useState<any>(null);
  const [categories, setCategories] = useState<PlayerCategoryConfig[]>([]);
  const [alert, setAlert] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  // Composition form (dynamic category quotas)
  const [totalTeamSize, setTotalTeamSize] = useState(8);
  const [captainCount, setCaptainCount] = useState(1);
  const [categoryQuotas, setCategoryQuotas] = useState<Record<string, number>>(
    {},
  );

  // Auction rules form
  const [rules, setRules] = useState({
    tournamentName: 'vThink Premier League',
    defaultBudget: 1000,
    maxBudget: 1000,
    minBidIncrement: 10,
    quickIncrementsText: '10, 20, 50',
    allowUnsoldReauction: true,
    applyBudgetToAllTeams: true,
  });

  const [catPrices, setCatPrices] = useState<Record<string, number>>({});
  const [categorySequence, setCategorySequence] = useState<string[]>([]);

  // Create category modal
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCat, setNewCat] = useState({
    name: '',
    code: '',
    defaultBasePrice: 100,
    colorHex: '#06b6d4',
    description: '',
  });
  const [deleteCatTarget, setDeleteCatTarget] =
    useState<PlayerCategoryConfig | null>(null);
  const [deleteCatAction, setDeleteCatAction] = useState<'REASSIGN' | 'DELETE_PLAYERS'>('REASSIGN');
  const [reassignTargetCode, setReassignTargetCode] = useState<string>('');
  const [editCatTarget, setEditCatTarget] =
    useState<PlayerCategoryConfig | null>(null);
  const [editCat, setEditCat] = useState({
    name: '',
    description: '',
    colorHex: '#06b6d4',
  });

  const loadConfig = useCallback(async () => {
    try {
      const data = await apiFetch<any>('/settings');
      setConfig(data);
      const cats: PlayerCategoryConfig[] = data.categories || [];
      setCategories(cats);

      setTotalTeamSize(data.composition.totalTeamSize);
      setCaptainCount(data.composition.captainCount);
      const quotas: Record<string, number> = {};
      const incomingQuotas = data.composition.categoryQuotas || {};
      for (const c of cats) {
        quotas[c.code] = incomingQuotas[c.code] ?? 0;
      }
      setCategoryQuotas(quotas);

      setRules({
        tournamentName: data.settings.tournamentName,
        defaultBudget: data.settings.defaultBudget,
        maxBudget: data.settings.maxBudget,
        minBidIncrement: data.settings.minBidIncrement,
        quickIncrementsText: (data.settings.quickIncrements || [10, 20, 50]).join(', '),
        allowUnsoldReauction: data.settings.allowUnsoldReauction,
        applyBudgetToAllTeams: true,
      });

      const prices: Record<string, number> = {};
      for (const c of cats) {
        prices[c.code] = c.defaultBasePrice;
      }
      setCatPrices(prices);

      const rawSeq: string[] = data.settings.categorySequence || [];
      const activeCodes = cats.map((c) => c.code);
      const mergedSeq = [
        ...rawSeq.filter((c) => activeCodes.includes(c)),
        ...activeCodes.filter((c) => !rawSeq.includes(c)),
      ];
      setCategorySequence(mergedSeq);
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const applyPreset = (size: 6 | 7 | 8) => {
    const next: Record<string, number> = {};
    for (const c of categories) {
      next[c.code] = 0;
    }
    const hasBlue = 'BLUE' in next || 'MENTOR' in next;
    const blueKey = 'BLUE' in next ? 'BLUE' : 'MENTOR';
    const redKey = 'RED' in next ? 'RED' : 'GOLD';
    const whiteKey = 'WHITE' in next ? 'WHITE' : 'SILVER';
    const yellowKey = 'YELLOW' in next ? 'YELLOW' : 'BRONZE';
    if (size === 6) {
      if (hasBlue) next[blueKey] = 1;
      if (redKey in next) next[redKey] = 1;
      if (whiteKey in next) next[whiteKey] = 1;
      if (yellowKey in next) next[yellowKey] = hasBlue ? 2 : 3;
    } else if (size === 7) {
      if (hasBlue) next[blueKey] = 1;
      if (redKey in next) next[redKey] = 2;
      if (whiteKey in next) next[whiteKey] = 1;
      if (yellowKey in next) next[yellowKey] = hasBlue ? 2 : 3;
    } else {
      if (hasBlue) next[blueKey] = 1;
      if (redKey in next) next[redKey] = 2;
      if (whiteKey in next) next[whiteKey] = 2;
      if (yellowKey in next) next[yellowKey] = hasBlue ? 2 : 3;
    }
    const sum =
      1 + Object.values(next).reduce((acc, val) => acc + (val || 0), 0);
    setTotalTeamSize(sum);
    setCaptainCount(1);
    setCategoryQuotas(next);
  };

  const saveComposition = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/settings/composition', {
        method: 'PATCH',
        body: JSON.stringify({
          totalTeamSize,
          captainCount,
          categoryQuotas,
        }),
      });
      setAlert({ type: 'success', text: 'Team composition saved.' });
      await loadConfig();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const saveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const quickIncrements = rules.quickIncrementsText
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => !Number.isNaN(n) && n > 0);

      await apiFetch('/settings/auction', {
        method: 'PATCH',
        body: JSON.stringify({
          tournamentName: rules.tournamentName,
          defaultBudget: Number(rules.defaultBudget),
          maxBudget: Math.max(
            Number(rules.defaultBudget),
            Number(rules.maxBudget),
          ),
          minBidIncrement: Number(rules.minBidIncrement),
          quickIncrements,
          categorySequence,
          allowUnsoldReauction: rules.allowUnsoldReauction,
          applyBudgetToAllTeams: rules.applyBudgetToAllTeams,
        }),
      });
      await apiFetch('/auction/broadcast', { method: 'POST' }).catch(() => {});
      setAlert({
        type: 'success',
        text: 'Auction settings saved and applied to all teams.',
      });
      await loadConfig();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/settings/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: newCat.name,
          code: newCat.code || undefined,
          defaultBasePrice: Number(newCat.defaultBasePrice),
          colorHex: newCat.colorHex,
          description: newCat.description || undefined,
        }),
      });
      setNewCatOpen(false);
      setNewCat({
        name: '',
        code: '',
        defaultBasePrice: 100,
        colorHex: '#06b6d4',
        description: '',
      });
      setAlert({ type: 'success', text: 'Category created!' });
      await loadConfig();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const saveCategoryPrice = async (code: string) => {
    setSaving(true);
    try {
      await apiFetch(`/settings/categories/${code}`, {
        method: 'PATCH',
        body: JSON.stringify({
          defaultBasePrice: Number(catPrices[code]),
          applyToExistingPlayers: true,
        }),
      });
      setAlert({
        type: 'success',
        text: `Updated ${code} default base price (applied to Available players).`,
      });
      await loadConfig();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const openEditCategory = (cat: PlayerCategoryConfig) => {
    setEditCatTarget(cat);
    setEditCat({
      name: cat.name,
      description: cat.description || '',
      colorHex: cat.colorHex || '#06b6d4',
    });
  };

  const handleEditCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCatTarget) return;
    const name = editCat.name.trim();
    if (!name) {
      setAlert({ type: 'error', text: 'Category name is required.' });
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/settings/categories/${editCatTarget.code}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          description: editCat.description,
          colorHex: editCat.colorHex,
        }),
      });
      setEditCatTarget(null);
      setAlert({
        type: 'success',
        text: `Category ${editCatTarget.code} renamed to "${name}".`,
      });
      await loadConfig();
    } catch (err: any) {
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const openDeleteCategory = (cat: PlayerCategoryConfig) => {
    const fallback = categories.find((c) => c.code !== cat.code);
    setReassignTargetCode(fallback?.code || '');
    setDeleteCatAction('REASSIGN');
    setDeleteCatTarget(cat);
  };

  const handleDeleteCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteCatTarget) return;
    setSaving(true);
    try {
      const qs = new URLSearchParams();
      if (deleteCatAction === 'REASSIGN' && reassignTargetCode) {
        qs.set('reassignTo', reassignTargetCode);
      } else if (deleteCatAction === 'DELETE_PLAYERS') {
        qs.set('deletePlayers', 'true');
      }
      await apiFetch(
        `/settings/categories/${deleteCatTarget.code}?${qs.toString()}`,
        {
          method: 'DELETE',
        },
      );
      setDeleteCatTarget(null);
      setAlert({
        type: 'success',
        text: `Category ${deleteCatTarget.name} removed.`,
      });
      await loadConfig();
    } catch (err: any) {
      setDeleteCatTarget(null);
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleResetAuction = async () => {
    setSaving(true);
    try {
      await apiFetch('/auction/reset', { method: 'POST' });
      setResetOpen(false);
      setAlert({
        type: 'success',
        text: 'Auction reset! Budgets restored, players marked Available, and team composition unlocked.',
      });
      await loadConfig();
    } catch (err: any) {
      setResetOpen(false);
      setAlert({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  if (!config) {
    return <div className="p-6 text-slate-400">Loading settings...</div>;
  }

  const quotaSum = categories.reduce(
    (sum, c) => sum + (Number(categoryQuotas[c.code]) || 0),
    0,
  );
  const compSum = captainCount + quotaSum;
  const isLocked =
    config.composition.isLocked || config.auctionStatus !== 'NOT_STARTED';

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-display text-3xl font-bold text-white flex items-center gap-2.5">
          <Settings className="w-7 h-7 text-amber-400" />
          Tournament, Categories &amp; Squad Configuration
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Add or remove player categories, customize squad quotas, budgets,
          increments, and tournament settings
        </p>
      </div>

      <AlertBanner message={alert} onDismiss={() => setAlert(null)} />

      {/* Dynamic Player Categories Management */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-lg text-white">
              Player Categories ({categories.length})
            </h2>
            <p className="text-xs text-slate-400">
              Create new categories, edit category names, customize base prices,
              or remove categories you don&apos;t need
            </p>
          </div>
          <button
            type="button"
            onClick={() => setNewCatOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow"
          >
            <Plus className="w-4 h-4" /> Add Category
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {categories.map((cat) => (
            <div
              key={cat.code}
              className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5 flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CategoryBadge category={cat.code} colorHex={cat.colorHex} />
                  <div className="text-xs font-semibold text-white mt-1.5">
                    {cat.name}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditCategory(cat)}
                    title="Edit Category Name"
                    className="p-1.5 rounded-lg bg-slate-900 hover:bg-cyan-500/20 text-cyan-300"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={config.auctionStatus !== 'NOT_STARTED' || categories.length <= 1}
                    onClick={() => openDeleteCategory(cat)}
                    title="Delete Category"
                    className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/20 text-rose-400 disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase text-slate-400 mb-1">
                  Default Base Price
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={catPrices[cat.code] ?? cat.defaultBasePrice}
                    onChange={(e) =>
                      setCatPrices({
                        ...catPrices,
                        [cat.code]: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={() => saveCategoryPrice(cat.code)}
                    disabled={saving}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-cyan-300"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Dynamic Team Composition (SRS 5) */}
      <form
        onSubmit={saveComposition}
        className="glass-panel rounded-2xl p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-lg text-white flex items-center gap-2">
              Team Composition Settings
              {isLocked && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs border border-amber-500/40">
                  <Lock className="w-3 h-3" /> Locked (Auction Started)
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-400">
              Total category quotas + Captain must equal Total Team Size
            </p>
          </div>

          <div className="flex items-center gap-2">
            {([6, 7, 8] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                disabled={isLocked}
                onClick={() => applyPreset(sz)}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-cyan-300 disabled:opacity-40"
              >
                {sz}-Player Preset
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Total Size
            </label>
            <input
              type="number"
              min={2}
              disabled={isLocked}
              value={totalTeamSize}
              onChange={(e) => setTotalTeamSize(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Captain</label>
            <input
              type="number"
              min={1}
              max={1}
              disabled
              value={captainCount}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-400"
            />
          </div>
          {categories.map((cat) => (
            <div key={cat.code}>
              <label className="block text-xs text-slate-300 mb-1 truncate">
                {cat.code}
              </label>
              <input
                type="number"
                min={0}
                disabled={isLocked}
                value={categoryQuotas[cat.code] ?? 0}
                onChange={(e) =>
                  setCategoryQuotas({
                    ...categoryQuotas,
                    [cat.code]: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white disabled:opacity-50"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div
            className={`text-xs font-semibold ${
              compSum === totalTeamSize
                ? 'text-emerald-400'
                : 'text-rose-400'
            }`}
          >
            Calculated Total: {compSum} / {totalTeamSize}{' '}
            {compSum === totalTeamSize ? '✓ Valid' : '(Must match!)'}
          </div>

          <button
            type="submit"
            disabled={isLocked || saving || compSum !== totalTeamSize}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs disabled:opacity-40"
          >
            <Save className="w-4 h-4" /> Save Composition
          </button>
        </div>
      </form>

      {/* Auction Rules & Budget (SRS 6 & 13) */}
      <form onSubmit={saveRules} className="glass-panel rounded-2xl p-6 space-y-4">
        <h2 className="font-bold text-lg text-white">
          Auction Rules &amp; Budget Settings
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Tournament Name
            </label>
            <input
              value={rules.tournamentName}
              onChange={(e) =>
                setRules({ ...rules, tournamentName: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Quick Increment Buttons (comma-separated)
            </label>
            <input
              value={rules.quickIncrementsText}
              onChange={(e) =>
                setRules({ ...rules, quickIncrementsText: e.target.value })
              }
              placeholder="10, 20, 50"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Total Team Bidding Budget (Points)
            </label>
            <input
              type="number"
              min={100}
              value={rules.defaultBudget}
              onChange={(e) =>
                setRules({ ...rules, defaultBudget: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">
              Minimum Bid Increment (Points)
            </label>
            <input
              type="number"
              min={1}
              value={rules.minBidIncrement}
              onChange={(e) =>
                setRules({ ...rules, minBidIncrement: Number(e.target.value) })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1 text-xs text-slate-300">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rules.allowUnsoldReauction}
              onChange={(e) =>
                setRules({ ...rules, allowUnsoldReauction: e.target.checked })
              }
              className="rounded border-slate-600 bg-slate-900"
            />
            Allow re-auctioning Unsold players
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rules.applyBudgetToAllTeams}
              onChange={(e) =>
                setRules({
                  ...rules,
                  applyBudgetToAllTeams: e.target.checked,
                })
              }
              className="rounded border-slate-600 bg-slate-900"
            />
            Apply total budget to all existing teams
          </label>
        </div>

        <div className="pt-2">
          <label className="block text-xs font-semibold text-slate-300 mb-2">
            Auction Category Order (Sequence)
          </label>
          <div className="flex flex-wrap gap-2">
            {categorySequence.map((code, idx) => (
              <div
                key={code}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs"
              >
                <span className="text-slate-500 font-bold">#{idx + 1}</span>
                <CategoryBadge category={code} />
                <div className="flex items-center gap-0.5 ml-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => {
                      const next = [...categorySequence];
                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                      setCategorySequence(next);
                    }}
                    title="Move Up"
                    className="p-1 rounded hover:bg-slate-800 text-slate-300 disabled:opacity-25"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === categorySequence.length - 1}
                    onClick={() => {
                      const next = [...categorySequence];
                      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                      setCategorySequence(next);
                    }}
                    title="Move Down"
                    className="p-1 rounded hover:bg-slate-800 text-slate-300 disabled:opacity-25"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs"
          >
            <Save className="w-4 h-4" /> Save Auction Settings
          </button>
        </div>
      </form>

      {/* Authorized Auction Reset */}
      <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-bold text-base text-white">
              Reset Tournament Auction
            </h3>
            <p className="text-xs text-rose-200/80 max-w-xl mt-0.5">
              Clears all bids and sale results, restores every team&apos;s
              remaining budget to initial budget, returns all players to
              Available status, and unlocks Team Composition settings.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs"
        >
          <RotateCcw className="w-4 h-4" /> Reset Auction
        </button>
      </div>

      {/* Add Category Modal */}
      {newCatOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCategory}
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                Create New Category
              </h3>
              <button
                type="button"
                onClick={() => setNewCatOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Category Name *
                </label>
                <input
                  required
                  value={newCat.name}
                  onChange={(e) =>
                    setNewCat({ ...newCat, name: e.target.value })
                  }
                  placeholder="Platinum Players"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Short Code (optional)
                </label>
                <input
                  value={newCat.code}
                  onChange={(e) =>
                    setNewCat({ ...newCat, code: e.target.value.toUpperCase() })
                  }
                  placeholder="PLATINUM"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white uppercase"
                />
              </div>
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
                  value={newCat.defaultBasePrice}
                  onChange={(e) =>
                    setNewCat({
                      ...newCat,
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
                  value={newCat.colorHex}
                  onChange={(e) =>
                    setNewCat({ ...newCat, colorHex: e.target.value })
                  }
                  className="w-full h-10 p-1 rounded-xl bg-slate-950 border border-slate-700 cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Description (optional)
              </label>
              <input
                value={newCat.description}
                onChange={(e) =>
                  setNewCat({ ...newCat, description: e.target.value })
                }
                placeholder="Top-tier marquee players"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setNewCatOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-sm text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
              >
                {saving ? 'Creating...' : 'Create Category'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Category Modal */}
      {editCatTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleEditCategory}
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                Edit Category &quot;{editCatTarget.code}&quot;
              </h3>
              <button
                type="button"
                onClick={() => setEditCatTarget(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Category Code
              </label>
              <input
                value={editCatTarget.code}
                disabled
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                Category Name *
              </label>
              <input
                required
                value={editCat.name}
                onChange={(e) =>
                  setEditCat({ ...editCat, name: e.target.value })
                }
                placeholder="Gold Players"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Description (optional)
                </label>
                <input
                  value={editCat.description}
                  onChange={(e) =>
                    setEditCat({ ...editCat, description: e.target.value })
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
                  value={editCat.colorHex}
                  onChange={(e) =>
                    setEditCat({ ...editCat, colorHex: e.target.value })
                  }
                  className="w-full h-10 p-1 rounded-xl bg-slate-950 border border-slate-700 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditCatTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-sm text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
              >
                {saving ? 'Saving...' : 'Save Category'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Category Modal with Player Reassignment */}
      {deleteCatTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleDeleteCategory}
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">
                Delete Category &quot;{deleteCatTarget.name}&quot;?
              </h3>
              <button
                type="button"
                onClick={() => setDeleteCatTarget(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              If any players are currently in <strong>{deleteCatTarget.code}</strong>,
              choose what should happen to them:
            </p>
            <div className="space-y-2.5 text-xs">
              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input
                  type="radio"
                  checked={deleteCatAction === 'REASSIGN'}
                  onChange={() => setDeleteCatAction('REASSIGN')}
                />
                <span className="text-slate-200">Move existing players to:</span>
                <select
                  value={reassignTargetCode}
                  onChange={(e) => setReassignTargetCode(e.target.value)}
                  disabled={deleteCatAction !== 'REASSIGN'}
                  className="ml-auto px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white"
                >
                  {categories
                    .filter((c) => c.code !== deleteCatTarget.code)
                    .map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                </select>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input
                  type="radio"
                  checked={deleteCatAction === 'DELETE_PLAYERS'}
                  onChange={() => setDeleteCatAction('DELETE_PLAYERS')}
                />
                <span className="text-rose-300">
                  Delete players currently in {deleteCatTarget.code}
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteCatTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs"
              >
                {saving ? 'Deleting...' : 'Delete Category'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={resetOpen}
        title="Reset Entire Tournament Auction?"
        description="This will erase all recorded bids and sold/unsold outcomes, refund all team budgets, and unlock team composition. Registered players, teams, and captains are preserved."
        confirmLabel="Yes, Reset Auction"
        variant="danger"
        onConfirm={handleResetAuction}
        onCancel={() => setResetOpen(false)}
        busy={saving}
      />
    </div>
  );
};
