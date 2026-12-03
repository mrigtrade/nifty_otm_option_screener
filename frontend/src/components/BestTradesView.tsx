import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Flame,
  Filter,
  Search,
  Sparkles,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  AlertTriangle,
  Layers,
  ArrowUpRight,
  RefreshCw,
  Compass,
  Clock
} from 'lucide-react';
import { BestOptionTrade, BestTradesResponse, OptionMatch } from '../types';
import { getBestTrades } from '../services/api';

interface BestTradesViewProps {
  theme: 'dark' | 'light';
  onSelectStrike: (match: OptionMatch) => void;
  onJumpToTerminal: () => void;
}

type SideFilter = 'ALL' | 'PE' | 'CE';
type HorizonFilter = 'POSITIONAL' | 'MONTHLY_POS' | 'QUARTERLY_FAR' | 'LEAPS_FAR' | 'ALL';
type TimeframeFilter = 'ALL' | 'POS_TF' | '1d' | '75m';
type TierFilter = 'ALL' | 'S-Tier' | 'A-Tier' | 'B-Tier';

export const BestTradesView: React.FC<BestTradesViewProps> = ({
  theme,
  onSelectStrike,
  onJumpToTerminal
}) => {
  const isDark = theme === 'dark';
  const [data, setData] = useState<BestTradesResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Filters (Default focused strictly on Positional >= 20 DTE)
  const [sideFilter, setSideFilter] = useState<SideFilter>('ALL');
  const [horizonFilter, setHorizonFilter] = useState<HorizonFilter>('POSITIONAL');
  const [tfFilter, setTfFilter] = useState<TimeframeFilter>('ALL');
  const [tierFilter, setTierFilter] = useState<TierFilter>('ALL');
  const [nearOnly, setNearOnly] = useState<boolean>(false);
  const [regimeSafeOnly, setRegimeSafeOnly] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');

  const loadData = async () => {
    setIsLoading(true);
    try {
      const res = await getBestTrades('ALL');
      setData(res);
    } catch (err) {
      console.error('Error loading best trades:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const topTrades = data?.top_trades || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return topTrades.filter((item) => {
      if (horizonFilter === 'POSITIONAL' && item.dte < 20) return false;
      if (
        horizonFilter !== 'ALL' &&
        horizonFilter !== 'POSITIONAL' &&
        item.horizon_bucket !== horizonFilter
      ) {
        return false;
      }
      if (sideFilter !== 'ALL' && item.option_type !== sideFilter) return false;
      if (tierFilter !== 'ALL' && item.tier !== tierFilter) return false;

      if (tfFilter === 'POS_TF') {
        if (!item.timeframes.some((t) => t === '1d' || t === 'weekly' || t === 'monthly')) return false;
      } else if (tfFilter !== 'ALL') {
        if (!item.timeframes.includes(tfFilter)) return false;
      }

      if (nearOnly && item.proximity !== 'Near L1' && item.proximity !== 'Near Disc1') return false;
      if (regimeSafeOnly && item.regime_alignment === 'SQUEEZE_CAUTION') return false;

      if (q) {
        const hay = `${item.symbol} ${item.strike} ${item.expiry_label} ${item.aligned_patterns.join(' ')} ${item.reasons.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [topTrades, horizonFilter, sideFilter, tfFilter, tierFilter, nearOnly, regimeSafeOnly, search]);

  const handleOpenChart = (item: BestOptionTrade) => {
    const tf = (item.timeframes.includes('weekly')
      ? 'weekly'
      : item.timeframes.includes('1d')
      ? '1d'
      : item.timeframes[0] || '75m') as OptionMatch['timeframe'];

    onSelectStrike({
      symbol: item.symbol,
      token: item.token || item.symbol,
      strike: item.strike,
      expiry: item.expiry,
      option_type: item.option_type,
      timeframe: tf,
      pattern: item.aligned_patterns[0] || 'Dhurandar',
      direction: (item.direction === 'BEARISH' ? 'BEARISH' : 'BULLISH') as 'BULLISH' | 'BEARISH',
      date: item.latest_date,
      ltp: item.ltp
    });
  };

  const horizonTag = (bucket: string) => {
    if (bucket === 'QUARTERLY_FAR') {
      return {
        label: 'Mar/Jun Far-DTE',
        cls: isDark ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' : 'bg-indigo-50 text-indigo-700 border-indigo-200'
      };
    }
    if (bucket === 'LEAPS_FAR') {
      return {
        label: 'Annual LEAPS',
        cls: isDark ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' : 'bg-purple-50 text-purple-700 border-purple-200'
      };
    }
    if (bucket === 'MONTHLY_POS') {
      return {
        label: 'Positional Monthly',
        cls: isDark ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' : 'bg-cyan-50 text-cyan-700 border-cyan-200'
      };
    }
    return {
      label: 'Short Duration',
      cls: isDark ? 'bg-slate-800 text-slate-400 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'
    };
  };

  const tierStyles = (tier: BestOptionTrade['tier']) => {
    if (tier === 'S-Tier') {
      return isDark
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
        : 'bg-amber-50 text-amber-800 border-amber-300 shadow-xs';
    }
    if (tier === 'A-Tier') {
      return isDark
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
        : 'bg-emerald-50 text-emerald-800 border-emerald-200';
    }
    return isDark
      ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
      : 'bg-sky-50 text-sky-800 border-sky-200';
  };

  if (isLoading && !data) {
    return (
      <div className="p-12 text-center">
        <RefreshCw className="h-8 w-8 animate-spin text-amber-500 mx-auto mb-3" />
        <p className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
          Scoring positional OTM candidates across Monthly, Mar/Jun '27 & Dec '27 chains...
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header Banner (Modeled on pattern_recognition BestTradesView) */}
      <div className={`rounded-2xl border p-5 shadow-sm transition-colors ${
        isDark
          ? 'bg-gradient-to-br from-slate-900 via-amber-950/20 to-slate-900 border-amber-500/30'
          : 'bg-gradient-to-br from-white via-amber-50/40 to-orange-50/40 border-amber-200'
      }`}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isDark ? 'bg-amber-500/20 border-amber-500/30 text-amber-400' : 'bg-amber-100 border-amber-200 text-amber-700'
            }`}>
              <Award className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className={`text-lg font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Engine Top Picks • Best Positional Option Trades
                </h1>
                <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  isDark ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' : 'bg-amber-100 text-amber-800 border-amber-300'
                }`}>
                  Quick Reference Shortlist (/100)
                </span>
                <button
                  onClick={loadData}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition ${
                    isDark ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
              <p className={`text-xs mt-1 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                Highest-conviction positional OTM contracts across <strong>Monthly (20–85d)</strong> and <strong>Far-DTE (Mar/Jun/Dec '27)</strong>, anchored by multi-pattern confluence, Black-Scholes POP %, waterline proximity, and live <strong>Microstructure + FII Paradox</strong> regime alignment.
              </p>
            </div>
          </div>

          {/* 4 Executive Counter Boxes */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
            <div className={`px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-white border-slate-200'}`}>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Positional Picks</div>
              <div className={`text-base font-bold font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {data?.summary.positional_count ?? filtered.length}
              </div>
            </div>
            <div className={`px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-950/60 border-amber-500/30' : 'bg-white border-amber-200'}`}>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-500">S-Tier (≥75)</div>
              <div className="text-base font-bold font-mono text-amber-400">{data?.summary.s_tier_count ?? 0}</div>
            </div>
            <div className={`px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-950/60 border-emerald-500/30' : 'bg-white border-emerald-200'}`}>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">PE / CE Split</div>
              <div className="text-base font-bold font-mono">
                <span className="text-emerald-400">{data?.summary.pe_count ?? 0}</span>
                <span className="text-slate-500 mx-1">/</span>
                <span className="text-rose-400">{data?.summary.ce_count ?? 0}</span>
              </div>
            </div>
            <div className={`px-3 py-2 rounded-xl border ${isDark ? 'bg-slate-950/60 border-indigo-500/30' : 'bg-white border-indigo-200'}`}>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-400">Far-DTE ('27)</div>
              <div className="text-base font-bold font-mono text-indigo-400">{data?.summary.far_dte_count ?? 0}</div>
            </div>
          </div>
        </div>

        {/* Scoring Rubric + Regime Notice Strip */}
        <div className={`mt-4 pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-[11px] ${
          isDark ? 'border-amber-500/20 text-slate-300' : 'border-amber-200/70 text-slate-600'
        }`}>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className={`font-semibold flex items-center gap-1 ${isDark ? 'text-amber-300' : 'text-slate-800'}`}>
              <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Conviction Score Rubric:
            </span>
            <span>Pattern/TF Confluence <strong className={isDark ? 'text-white' : 'text-slate-900'}>32 pts</strong></span>
            <span>Positional DTE + OTM/POP <strong className={isDark ? 'text-white' : 'text-slate-900'}>24 pts</strong></span>
            <span>Proximity &amp; Freshness <strong className={isDark ? 'text-white' : 'text-slate-900'}>24 pts</strong></span>
            <span>Microstructure &amp; FII Alignment <strong className={isDark ? 'text-white' : 'text-slate-900'}>20 pts</strong></span>
          </div>

          <button
            onClick={onJumpToTerminal}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold border transition cursor-pointer ${
              isDark ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/25' : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Open Multi-Leg Far-DTE Terminal (Condors &amp; Calendars)</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Regime Context Banner */}
      {data?.regime && (
        <div className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
          data.regime.veto_naked_calls
            ? isDark ? 'bg-rose-950/20 border-rose-500/30 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-900'
            : isDark ? 'bg-slate-900/70 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-700'
        }`}>
          <div className="flex items-center gap-2 flex-wrap">
            {data.regime.veto_naked_calls ? (
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            )}
            <span className="font-bold">Live Engine Regime Gate:</span>
            <span className="font-mono font-semibold">
              Spot {data.spot.toLocaleString('en-IN')} | VIX {data.vix.toFixed(2)}% | {data.regime.quad_id} | FII L/S {data.regime.fii_ls_pct.toFixed(1)}%
            </span>
            <span className="opacity-85">— {data.regime.directive}</span>
          </div>
          <span className="font-mono text-[11px] opacity-80">{data.vrp.vrp_label}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className={`rounded-2xl border p-3.5 flex flex-wrap items-center gap-3 shadow-sm ${
        isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-white border-slate-200'
      }`}>
        {/* Side Switcher */}
        <div className={`flex items-center rounded-xl p-0.5 text-xs font-bold ${isDark ? 'bg-slate-950' : 'bg-slate-100'}`}>
          {([
            { id: 'ALL', label: 'All Sides' },
            { id: 'PE', label: 'PE Put Floors' },
            { id: 'CE', label: 'CE Call Ceilings' },
          ] as Array<{ id: SideFilter; label: string }>).map((s) => (
            <button
              key={s.id}
              onClick={() => setSideFilter(s.id)}
              className={`px-3 py-1.5 rounded-lg transition ${
                sideFilter === s.id
                  ? s.id === 'PE'
                    ? 'bg-emerald-600 text-white'
                    : s.id === 'CE'
                    ? 'bg-rose-600 text-white'
                    : isDark ? 'bg-slate-800 text-white' : 'bg-white text-slate-900 shadow-xs'
                  : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter strike, expiry, pattern..."
            className={`w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border focus:outline-none ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-slate-100 placeholder-slate-500'
                : 'bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400'
            }`}
          />
        </div>

        {/* Positional Horizon Filter */}
        <div className="flex items-center gap-1.5 text-xs">
          <Clock className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={horizonFilter}
            onChange={(e) => setHorizonFilter(e.target.value as HorizonFilter)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold border focus:outline-none ${
              isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            <option value="POSITIONAL">All Positional (≥20 DTE)</option>
            <option value="MONTHLY_POS">Monthly Positional (20–88 DTE)</option>
            <option value="QUARTERLY_FAR">Quarterly Mar/Jun '27 (89–230 DTE)</option>
            <option value="LEAPS_FAR">Annual LEAPS Sep/Dec '27 (&gt;230 DTE)</option>
            <option value="ALL">Include Short Duration (&lt;20 DTE)</option>
          </select>
        </div>

        {/* Timeframe Filter */}
        <div className={`flex items-center rounded-lg p-0.5 text-xs font-medium ${isDark ? 'bg-slate-950' : 'bg-slate-100'}`}>
          {([
            { id: 'ALL', label: 'All TFs' },
            { id: 'POS_TF', label: '1D+1W+1M' },
            { id: '1d', label: '1D' },
            { id: '75m', label: '75m' },
          ] as Array<{ id: TimeframeFilter; label: string }>).map((tf) => (
            <button
              key={tf.id}
              onClick={() => setTfFilter(tf.id)}
              className={`px-2.5 py-1 rounded-md transition ${
                tfFilter === tf.id
                  ? isDark ? 'bg-slate-800 text-white' : 'bg-white text-slate-900 shadow-xs'
                  : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>

        {/* Tier */}
        <div className="flex items-center gap-1.5">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as TierFilter)}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border focus:outline-none ${
              isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            <option value="ALL">All Tiers</option>
            <option value="S-Tier">S-Tier (≥75)</option>
            <option value="A-Tier">A-Tier (58–74)</option>
            <option value="B-Tier">B-Tier (45–57)</option>
          </select>
        </div>

        <button
          onClick={() => setNearOnly((v) => !v)}
          className={`px-2.5 py-1.5 rounded-lg text-xs border font-semibold transition ${
            nearOnly
              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
              : isDark ? 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white' : 'bg-white border-slate-200 text-slate-600'
          }`}
        >
          Near Waterline (≤3%)
        </button>

        <button
          onClick={() => setRegimeSafeOnly((v) => !v)}
          className={`px-2.5 py-1.5 rounded-lg text-xs border font-semibold transition ${
            regimeSafeOnly
              ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
              : isDark ? 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white' : 'bg-white border-slate-200 text-slate-600'
          }`}
        >
          Regime Safe Only
        </button>

        <span className="ml-auto text-xs text-slate-400">
          Showing <strong className={isDark ? 'text-white' : 'text-slate-900'}>{filtered.length}</strong> setups
        </span>
      </div>

      {/* Cards Grid (2 Columns, Rich Pattern Recognition Aesthetic) */}
      {filtered.length === 0 ? (
        <div className={`rounded-2xl border p-10 text-center text-sm ${
          isDark ? 'bg-slate-900/60 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-500'
        }`}>
          No positional option setups match your active filters. Try widening the Horizon or Tier filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((item, idx) => {
            const isPut = item.option_type === 'PE';
            const hTag = horizonTag(item.horizon_bucket);
            const isNear = item.proximity === 'Near L1' || item.proximity === 'Near Disc1';
            const isCaution = item.regime_alignment === 'SQUEEZE_CAUTION';

            return (
              <div
                key={item.symbol}
                className={`rounded-2xl border p-4 transition-all hover:shadow-lg ${
                  isDark
                    ? isPut
                      ? 'bg-slate-900/80 border-emerald-500/25 hover:border-emerald-500/50'
                      : 'bg-slate-900/80 border-rose-500/25 hover:border-rose-500/50'
                    : isPut
                    ? 'bg-white border-emerald-200 hover:border-emerald-300'
                    : 'bg-white border-rose-200 hover:border-rose-300'
                }`}
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-mono text-slate-400">#{idx + 1}</span>
                      <button
                        onClick={() => handleOpenChart(item)}
                        className={`text-base font-bold font-mono transition-colors truncate cursor-pointer ${
                          isDark ? 'text-white hover:text-emerald-400' : 'text-slate-900 hover:text-emerald-700'
                        }`}
                      >
                        {item.strike.toLocaleString('en-IN')} {item.option_type}
                      </button>
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${hTag.cls}`}>
                        {hTag.label}
                      </span>
                      <span className={`text-[10px] font-semibold font-mono px-1.5 py-0.5 rounded border ${
                        isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}>
                        {item.expiry_label} ({item.dte}d)
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border ${
                        isPut
                          ? isDark ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : isDark ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        {isPut ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        {isPut ? 'SELL PUT FLOOR' : 'SELL CALL CAP'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">
                      {item.symbol} • Signal Date <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{item.latest_date}</span>
                    </div>
                  </div>

                  {/* Conviction Score Pill */}
                  <div className={`px-2.5 py-1 rounded-xl border text-right shrink-0 ${tierStyles(item.tier)}`}>
                    <div className="text-[10px] font-bold uppercase tracking-wider flex items-center justify-end gap-1">
                      {item.tier === 'S-Tier' && <Flame className="w-3 h-3" />}
                      {item.tier}
                    </div>
                    <div className="text-sm font-extrabold font-mono leading-tight">
                      {item.score}
                      <span className="text-[10px] font-medium opacity-75">/100</span>
                    </div>
                  </div>
                </div>

                {/* Aligned Patterns + Timeframes + Regime Alignment Badges */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {item.aligned_pattern_labels.map((pat) => (
                    <span
                      key={pat}
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg border ${
                        isDark ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      }`}
                    >
                      {pat}
                    </span>
                  ))}
                  {item.timeframes.map((tf) => (
                    <span
                      key={tf}
                      className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md border ${
                        isDark ? 'bg-slate-800 text-cyan-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {tf}
                    </span>
                  ))}
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ml-auto ${
                    item.regime_alignment === 'ALIGNED'
                      ? isDark ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : isCaution
                      ? isDark ? 'bg-rose-500/20 text-rose-300 border-rose-500/40' : 'bg-rose-50 text-rose-700 border-rose-300'
                      : isDark ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}>
                    {item.regime_alignment === 'ALIGNED'
                      ? 'Regime Aligned'
                      : item.regime_alignment === 'SHIFTED_SAFE_WING'
                      ? 'Safe Shifted Wing'
                      : isCaution
                      ? 'Squeeze Caution (Use Spread)'
                      : 'Regime Neutral'}
                  </span>
                </div>

                {/* 4-Column Metrics Row */}
                <div className={`mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl border p-2.5 text-xs ${
                  isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}>
                  <div>
                    <div className="text-[10px] text-slate-400 font-medium">LTP / OTM Cushion</div>
                    <div className={`font-mono font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      ₹{item.ltp.toFixed(2)}{' '}
                      <span className="text-emerald-400 font-semibold">({item.otm_pct.toFixed(1)}%)</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-medium">Trigger Level</div>
                    <div className={`font-mono font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      {item.trigger_level > 0 ? `₹${item.trigger_level.toFixed(2)}` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-medium">BS Short POP %</div>
                    <div className="font-mono font-bold text-indigo-400">
                      {item.pop_pct.toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-medium">Status / Proximity</div>
                    <div className={`font-bold ${isNear ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {isNear
                        ? item.proximity
                        : item.dist_trigger_pct !== null
                        ? `${item.dist_trigger_pct.toFixed(1)}% away`
                        : `${item.signal_count} sigs`}
                    </div>
                  </div>
                </div>

                {/* Why Selected Reasons */}
                <div className="mt-3 space-y-1">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Layers className="w-3 h-3 text-amber-500" /> Why Selected
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {item.score_breakdown.confluence_pts}+{item.score_breakdown.otm_pop_pts}+{item.score_breakdown.timing_pts}+{item.score_breakdown.regime_pts} pts
                    </span>
                  </div>
                  <ul className={`space-y-0.5 text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    {item.reasons.map((r, rIdx) => (
                      <li key={rIdx} className="flex items-start gap-1.5">
                        <span className={isPut ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>•</span>
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Footer Action */}
                <div className={`mt-3 pt-2.5 border-t flex items-center justify-between gap-2 ${
                  isDark ? 'border-slate-800' : 'border-slate-100'
                }`}>
                  <p className="text-[11px] text-slate-400 truncate">{item.headline_commentary}</p>
                  <button
                    onClick={() => handleOpenChart(item)}
                    className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      isDark
                        ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/30'
                        : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                    }`}
                  >
                    Chart <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
