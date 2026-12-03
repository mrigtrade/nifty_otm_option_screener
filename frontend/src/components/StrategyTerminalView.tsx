import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart2,
  CheckCircle2,
  Compass,
  DollarSign,
  Flame,
  Layers,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp
} from 'lucide-react';
import {
  OptionMatch,
  RecommendedPositionalSetup,
  StrategyTerminalPayload
} from '../types';
import { getStrategyTerminal, syncStrategyTerminal } from '../services/api';

interface StrategyTerminalViewProps {
  theme: 'dark' | 'light';
  onSelectStrike: (match: OptionMatch) => void;
}

const STORAGE_KEY = 'otm_strategy_terminal_collateral_v1';

export const StrategyTerminalView: React.FC<StrategyTerminalViewProps> = ({
  theme,
  onSelectStrike
}) => {
  const isDark = theme === 'dark';
  const [data, setData] = useState<StrategyTerminalPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [selectedExpiry, setSelectedExpiry] = useState<string>('');
  const [activeScannerTab, setActiveScannerTab] = useState<'positional' | 'leaps' | 'execution'>('positional');
  const [liqFilter, setLiqFilter] = useState<'ALL' | 'TRADABLE' | 'PE' | 'CE'>('ALL');
  const [syncMsg, setSyncMsg] = useState<string>('');

  // Liquid ETF Collateral & 1-2-3 Pyramid Simulator state (persisted)
  const [collateralInr, setCollateralInr] = useState<number>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        return Number(JSON.parse(saved).collateralInr) || 500000;
      } catch {}
    }
    return 500000;
  });
  const [freeCashInr, setFreeCashInr] = useState<number>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        return Number(JSON.parse(saved).freeCashInr) || 50000;
      } catch {}
    }
    return 50000;
  });
  const [monthlyCondorLots, setMonthlyCondorLots] = useState<number>(1);
  const [marCondorLots, setMarCondorLots] = useState<number>(1);
  const [farStrangleLots, setFarStrangleLots] = useState<number>(0);
  const [vixShockPts, setVixShockPts] = useState<number>(6);
  const [loadedSetupNote, setLoadedSetupNote] = useState<string>('');

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ collateralInr, freeCashInr })
      );
    } catch {}
  }, [collateralInr, freeCashInr]);

  const loadTerminal = async (force: boolean = false) => {
    setIsLoading(true);
    try {
      const res = await getStrategyTerminal(force);
      setData(res);
      if (res.expiries?.length > 0 && !selectedExpiry) {
        // Default to quarterly Mar 2027 if present, else first expiry
        const mar = res.expiries.find((e) => e.label.includes('MAR-2027'));
        setSelectedExpiry(mar ? mar.expiry : res.expiries[0].expiry);
      }
    } catch (err) {
      console.error('Strategy Terminal load error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTerminal(false);
  }, []);

  const handleSyncLive = async () => {
    setIsSyncing(true);
    setSyncMsg('Fetching live SmartAPI chains across Dec ’26, Jan/Feb/Mar/Jun/Dec ’27...');
    try {
      const res = await syncStrategyTerminal();
      setData(res);
      setSyncMsg(`Live chain synced (${res.data_source}) at ${res.sync_timestamp}`);
    } catch (err: any) {
      setSyncMsg(err?.message || 'Sync completed with cached fallback');
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncMsg(''), 5000);
    }
  };

  const activeExpiryMeta = useMemo(() => {
    if (!data?.expiries?.length) return null;
    return data.expiries.find((e) => e.expiry === selectedExpiry) || data.expiries[0];
  }, [data, selectedExpiry]);

  const activeChainRows = useMemo(() => {
    if (!data || !activeExpiryMeta) return [];
    const rows = data.chains_by_expiry[activeExpiryMeta.expiry] || [];
    return rows.filter((r) => {
      if (liqFilter === 'TRADABLE') return r.liquidity_status === 'Tradable';
      if (liqFilter === 'PE') return r.option_type === 'PE';
      if (liqFilter === 'CE') return r.option_type === 'CE';
      return true;
    });
  }, [data, activeExpiryMeta, liqFilter]);

  const leapsChainRows = useMemo(() => {
    if (!data) return [];
    const out: Array<any> = [];
    Object.values(data.chains_by_expiry || {}).forEach((rows) => {
      rows.forEach((r) => {
        if (r.dte > 140 && Math.abs(r.dist_pts) >= 3500) {
          out.push(r);
        }
      });
    });
    out.sort((a, b) => a.dte - b.dte || a.option_type.localeCompare(b.option_type) || a.strike - b.strike);
    return out;
  }, [data]);

  const oiBars = useMemo(() => {
    if (!data || !activeExpiryMeta) return [];
    return data.oi_charts_by_expiry[activeExpiryMeta.expiry] || [];
  }, [data, activeExpiryMeta]);

  const maxOiBarVal = useMemo(() => {
    if (!oiBars.length) return 1;
    return Math.max(1, ...oiBars.map((b) => Math.max(b.ce_oi, b.pe_oi)));
  }, [oiBars]);

  // Margin & Stress computations
  const blockedMargin = monthlyCondorLots * 48000 + marCondorLots * 45000 + farStrangleLots * 125000;
  const stressedMargin = Math.round(blockedMargin * (1 + vixShockPts * 0.04));
  const utilPct = collateralInr > 0 ? (blockedMargin / collateralInr) * 100 : 0;
  const stressedUtilPct = collateralInr > 0 ? (stressedMargin / collateralInr) * 100 : 0;
  const totalLots = monthlyCondorLots + marCondorLots + farStrangleLots;
  const recommendedCash = totalLots * 20000;
  const lotSize = data?.lot_size || 65;

  const estTotalCredit = useMemo(() => {
    const moCredit = data?.recommended_monthly?.[0]?.credit_inr || 1170;
    const marCredit = data?.recommended_far_dte?.find((s) => s.id.includes('far_mar_ic'))?.credit_inr || 1388;
    const strCredit = data?.recommended_far_dte?.find((s) => s.id.includes('str'))?.credit_inr || 2629;
    return Math.round(monthlyCondorLots * moCredit + marCondorLots * marCredit + farStrangleLots * strCredit);
  }, [data, monthlyCondorLots, marCondorLots, farStrangleLots]);

  const loadSetupIntoSimulator = (setup: RecommendedPositionalSetup) => {
    if (setup.bucket === 'MONTHLY') {
      setMonthlyCondorLots(1);
    } else if (setup.defined_risk) {
      setMarCondorLots(1);
    } else {
      setFarStrangleLots(1);
    }
    setLoadedSetupNote(`Loaded "${setup.title}" (${setup.legs_text}) into Collateral & 1-2-3 Risk Monitor below.`);
    const el = document.getElementById('collateral-stress-monitor');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const openLegChart = (leg: { symbol: string; token: string; strike: number; expiry: string; type: 'CE' | 'PE'; ltp: number }) => {
    onSelectStrike({
      symbol: leg.symbol,
      token: leg.token || leg.symbol,
      strike: leg.strike,
      expiry: leg.expiry,
      option_type: leg.type,
      timeframe: '1d',
      pattern: 'Positional Terminal',
      direction: leg.type === 'PE' ? 'BULLISH' : 'BEARISH',
      date: new Date().toISOString(),
      ltp: leg.ltp
    });
  };

  if (isLoading && !data) {
    return (
      <div className="p-12 text-center">
        <RefreshCw className="h-8 w-8 animate-spin text-emerald-500 mx-auto mb-3" />
        <p className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
          Initializing Positional Strategy &amp; Far-DTE Terminal (Dec ’26 through Dec ’27)...
        </p>
      </div>
    );
  }

  if (!data) return null;

  const frontFut = data.futures?.[0];
  const vrp = data.technicals_vrp;
  const reg = data.regime_context;
  const fii = data.participant_oi?.fii;

  const renderSetupCard = (setup: RecommendedPositionalSetup, idx: number) => {
    const isCaution = setup.regime_status === 'SQUEEZE_CAUTION';
    const isDefFav = setup.regime_status === 'DEFINED_RISK_FAVORED';
    return (
      <div
        key={setup.id}
        onClick={() => loadSetupIntoSimulator(setup)}
        className={`p-4 rounded-xl border transition-all cursor-pointer space-y-2.5 ${
          isDark
            ? isCaution
              ? 'bg-slate-950/70 border-rose-500/35 hover:border-rose-400'
              : 'bg-slate-950/70 border-slate-800 hover:border-emerald-500/50'
            : isCaution
            ? 'bg-rose-50/40 border-rose-200 hover:border-rose-400'
            : 'bg-white border-slate-200 hover:border-emerald-400 shadow-xs'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold font-mono">
                #{idx + 1}
              </span>
              <span className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {setup.title}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">{setup.why}</p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono border ${
              setup.edge_score >= 85
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : setup.edge_score >= 70
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
            }`}>
              Edge: {setup.edge_score}/100
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
              POP: {setup.pop_pct.toFixed(1)}%
            </span>
          </div>
        </div>

        {/* Legs Strip */}
        <div className={`px-3 py-2 rounded-lg border text-xs font-mono ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
        }`}>
          {setup.legs_text}
        </div>

        {/* Metrics Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <span>
            Credit: <strong className="text-emerald-400">₹{setup.credit_inr.toLocaleString('en-IN')}/lot</strong> ({setup.net_pts.toFixed(2)} pts)
          </span>
          <span>
            Margin: <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>~₹{setup.est_margin.toLocaleString('en-IN')}</strong>
          </span>
          <span>
            Yield: <strong className="text-cyan-400">+{setup.ann_yield_pct}%</strong>{' '}
            <span className="text-slate-400">({setup.stacked_yield_pct}% w/ ETF)</span>
          </span>
        </div>

        {/* Regime Note + Rule */}
        <div className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] ${
          isDark ? 'border-slate-800/80' : 'border-slate-100'
        }`}>
          <span className="font-mono text-slate-400">
            BE: {setup.lower_be ? setup.lower_be.toLocaleString('en-IN') : 'None'} – {setup.upper_be ? setup.upper_be.toLocaleString('en-IN') : 'None'}
          </span>
          <span className={`font-semibold px-2 py-0.5 rounded border ${
            isCaution
              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
              : isDefFav
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-slate-800 text-slate-300 border-slate-700'
          }`}>
            {setup.regime_note}
          </span>
        </div>
        <div className="text-[10px] text-amber-400/90 font-medium">
          Execution Rule: {setup.rule}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* 1. Top Command Header & Expiry Switcher */}
      <div className={`rounded-2xl border p-5 shadow-sm transition-colors ${
        isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
      }`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800/60">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-cyan-600 flex items-center justify-center text-white font-bold shadow-lg shadow-emerald-500/20 shrink-0">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className={`text-lg font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  Positional Strategy &amp; Far-DTE Terminal
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  Monthly + Mar/Jun/Dec ’27 LEAPS
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  {data.data_source}
                </span>
              </div>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Live SmartAPI positional chain engine for Pledged Liquid ETF collateral workflows • Auto-coupled with FII Paradox &amp; 4-Quadrant risk gates
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={activeExpiryMeta?.expiry || ''}
              onChange={(e) => setSelectedExpiry(e.target.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold font-mono border focus:outline-none ${
                isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
              }`}
            >
              {data.expiries.map((e) => (
                <option key={e.expiry} value={e.expiry}>
                  {e.label} ({e.dte} DTE • {e.horizon === 'MONTHLY_POS' ? 'Positional Monthly' : e.horizon === 'QUARTERLY_FAR' ? 'Far Quarterly' : 'Annual LEAPS'})
                </option>
              ))}
            </select>

            <button
              onClick={handleSyncLive}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing SmartAPI...' : 'Sync Live Far-DTE Chain'}</span>
            </button>
          </div>
        </div>

        {syncMsg && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300 font-medium">
            {syncMsg}
          </div>
        )}

        {/* VRP (IV vs Realized ATR) & Auto-Computed Technicals Strip */}
        <div className="mt-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-xs font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                Auto Technicals &amp; Volatility Risk Premium (VRP) Filter
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono border ${
                vrp.vrp_status === 'SELLER_EDGE'
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : vrp.vrp_status === 'FAIR_VOL'
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
              }`}>
                {vrp.vrp_label}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-cyan-300 border border-slate-700">
                {vrp.trend_label}
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Lot Size: {lotSize} | Synced: {data.sync_timestamp}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <span className="text-[10px] uppercase text-slate-400 block">Nifty 20-DMA</span>
              <span className="font-mono font-bold text-sm">{vrp.dma20.toLocaleString('en-IN')}</span>
            </div>
            <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <span className="text-[10px] uppercase text-slate-400 block">Nifty 50-DMA</span>
              <span className="font-mono font-bold text-sm">{vrp.dma50.toLocaleString('en-IN')}</span>
            </div>
            <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <span className="text-[10px] uppercase text-slate-400 block">14-Day Wilder RSI</span>
              <span className="font-mono font-bold text-sm">{vrp.rsi14.toFixed(1)}</span>
            </div>
            <div className={`p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <span className="text-[10px] uppercase text-slate-400 block">14-Day Realized ATR</span>
              <span className="font-mono font-bold text-sm">{vrp.atr14.toFixed(1)} pts/day (IV: {vrp.implied_daily_move.toFixed(0)}p)</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`rounded-2xl border p-4 ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'}`}>
          <div className="text-xs font-medium text-slate-400">Nifty Spot &amp; Futures Basis</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`text-2xl font-bold font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {data.spot.toLocaleString('en-IN')}
            </span>
            {frontFut && (
              <span className={`text-xs font-semibold font-mono ${frontFut.basis_pts >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {frontFut.basis_pts >= 0 ? '+' : ''}{frontFut.basis_pts.toFixed(1)} pts
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            {frontFut ? `${frontFut.symbol}: ${frontFut.ltp.toLocaleString('en-IN')} (OI ${(frontFut.oi / 100000).toFixed(1)}L)` : 'Spot Index Reference'}
          </div>
        </div>

        <div className={`rounded-2xl border p-4 ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'}`}>
          <div className="text-xs font-medium text-slate-400">1-SD Expected Move Cone</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`text-2xl font-bold font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
              ±{activeExpiryMeta?.sd_move.toLocaleString('en-IN') || '—'} pts
            </span>
            <span className="text-xs font-semibold font-mono text-cyan-400">
              {activeExpiryMeta?.dte || 0} DTE
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            1-SD Band: {activeExpiryMeta?.sd_low.toLocaleString('en-IN')} – {activeExpiryMeta?.sd_high.toLocaleString('en-IN')}
          </div>
        </div>

        <div className={`rounded-2xl border p-4 ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'}`}>
          <div className="text-xs font-medium text-slate-400">Expiry OI PCR &amp; Max Pain</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className={`text-2xl font-bold font-mono ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {activeExpiryMeta?.pcr.toFixed(2) || '1.00'}
            </span>
            <span className="text-xs font-semibold font-mono text-indigo-400">
              Max Pain: {activeExpiryMeta?.max_pain.toLocaleString('en-IN') || '—'}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono">
            Walls: {activeExpiryMeta?.put_wall.toLocaleString('en-IN')} PE / {activeExpiryMeta?.call_wall.toLocaleString('en-IN')} CE
          </div>
        </div>

        <div className={`rounded-2xl border p-4 ${isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'}`}>
          <div className="text-xs font-medium text-slate-400">Positional Regime Gate</div>
          <div className="mt-1.5">
            <span className={`inline-block px-2.5 py-1 rounded-md text-xs font-bold border ${
              reg.veto_naked_calls
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            }`}>
              {reg.veto_naked_calls ? `${reg.quad_id} | Defined-Risk / Puts Only` : `${reg.quad_id} | Theta Harvest Approved`}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1.5 font-mono truncate" title={reg.fii_verdict}>
            FII L/S: {reg.fii_ls_pct.toFixed(1)}% • VIX {data.vix.toFixed(2)}%
          </div>
        </div>
      </div>

      {/* 3. TOP RECOMMENDED POSITIONAL SETUPS (MONTHLY vs FAR-DTE MAR/JUN/DEC '27) */}
      <div className={`rounded-2xl border p-5 shadow-md ${
        isDark ? 'bg-slate-900/90 border-emerald-500/30' : 'bg-white border-slate-200'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800/60">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider">
                Auto-Ranked Positional
              </span>
              <h2 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Best Positional Monthly vs. Far-DTE (Mar, Jun &amp; Dec 2027) Strategies
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Scored on Black-Scholes POP %, stacked Liquid ETF collateral yield, and FII Paradox / Quadrant regime safety. Click any card to simulate margin below.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4">
          {/* Left: Positional Monthly (20-85 DTE) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                Positional Monthly (20 – 85 DTE • Core Theta)
              </h3>
            </div>
            <div className="space-y-3">
              {data.recommended_monthly.map((s, idx) => renderSetupCard(s, idx))}
            </div>
          </div>

          {/* Right: Far-DTE Quarterly & LEAPS (90-400 DTE: Mar '27, Jun '27, Dec '27) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Far-DTE Positional (90 – 400 DTE • Mar, Jun &amp; Dec ’27)
              </h3>
            </div>
            <div className="space-y-3">
              {data.recommended_far_dte.map((s, idx) => renderSetupCard(s, idx))}
            </div>
          </div>
        </div>
      </div>

      {/* 4. OI Wall Bars + Smart-Money Cash/F&O Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Strike-wise OI Chart */}
        <div className={`rounded-2xl border p-5 lg:col-span-7 ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className={`text-sm font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                <BarChart2 className="h-4 w-4 text-emerald-400" />
                <span>Strike-Wise OI Walls ({activeExpiryMeta?.label})</span>
              </h3>
              <p className="text-xs text-slate-400">Put OI Support (Emerald) vs Call OI Resistance (Rose)</p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1 text-emerald-400"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500"></span> Put OI</span>
              <span className="flex items-center gap-1 text-rose-400"><span className="h-2.5 w-2.5 rounded-sm bg-rose-500"></span> Call OI</span>
            </div>
          </div>

          <div className="space-y-2">
            {oiBars.map((b) => {
              const pePct = Math.max(2, Math.round((b.pe_oi / maxOiBarVal) * 100));
              const cePct = Math.max(2, Math.round((b.ce_oi / maxOiBarVal) * 100));
              const isNearSpot = Math.abs(b.strike - data.spot) <= 500;
              return (
                <div key={b.strike} className="grid grid-cols-12 items-center gap-2 text-[11px] font-mono">
                  <div className={`col-span-2 font-bold ${isNearSpot ? 'text-amber-400' : 'text-slate-400'}`}>
                    {b.strike.toLocaleString('en-IN')} {isNearSpot ? '★' : ''}
                  </div>
                  <div className="col-span-10 space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="h-2 rounded-full bg-emerald-500/80 transition-all" style={{ width: `${pePct * 0.78}%` }}></div>
                      <span className="text-[10px] text-emerald-400">{(b.pe_oi / 1000).toFixed(0)}k</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="h-2 rounded-full bg-rose-500/80 transition-all" style={{ width: `${cePct * 0.78}%` }}></div>
                      <span className="text-[10px] text-rose-400">{(b.ce_oi / 1000).toFixed(0)}k</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Smart Money Flow & FII Paradox Matrix */}
        <div className={`rounded-2xl border p-5 lg:col-span-5 flex flex-col justify-between ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className={`text-sm font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  <Scale className="h-4 w-4 text-indigo-400" />
                  <span>Smart-Money Positioning Matrix</span>
                </h3>
                <p className="text-xs text-slate-400">NSE 7:00 PM EOD Derivatives + FII Paradox Readout</p>
              </div>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                reg.veto_naked_calls ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' : 'bg-emerald-500/20 text-emerald-300'
              }`}>
                FII L/S: {reg.fii_ls_pct.toFixed(1)}%
              </span>
            </div>

            {data.participant_oi && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                      <th className="py-2">Participant</th>
                      <th className="py-2 text-right">Net Idx Fut</th>
                      <th className="py-2 text-right">Net Calls</th>
                      <th className="py-2 text-right">Net Puts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {[
                      { name: 'FII', d: data.participant_oi.fii },
                      { name: 'PRO (MM)', d: data.participant_oi.pro },
                      { name: 'Client', d: data.participant_oi.client },
                      { name: 'DII', d: data.participant_oi.dii },
                    ].map((row) => (
                      <tr key={row.name}>
                        <td className="py-2 font-sans font-bold">{row.name}</td>
                        <td className={`py-2 text-right font-semibold ${row.d.net_futures_contracts >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {row.d.net_futures_contracts >= 0 ? '+' : ''}{row.d.net_futures_contracts.toLocaleString('en-IN')}
                        </td>
                        <td className={`py-2 text-right ${row.d.net_calls >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {row.d.net_calls >= 0 ? '+' : ''}{row.d.net_calls.toLocaleString('en-IN')}
                        </td>
                        <td className={`py-2 text-right ${row.d.net_puts >= 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {row.d.net_puts >= 0 ? '+' : ''}{row.d.net_puts.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className={`mt-4 p-3 rounded-xl border text-xs space-y-1.5 ${
            isDark ? 'bg-slate-950/70 border-indigo-500/30' : 'bg-indigo-50 border-indigo-200'
          }`}>
            <div className="flex items-center justify-between">
              <span className="font-bold text-indigo-300 flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-rose-400" />
                FII Paradox Diagnosis:
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                Portable Alpha + Active Hedges
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              FIIs hold <strong>{fii ? fii.stock_futures_ls_ratio || 1.33 : 1.33}x Long Stock Futures</strong> alongside{' '}
              <strong>{reg.fii_ls_pct.toFixed(1)}% Index Futures</strong> and net long index puts. These shorts are active beta hedges, NOT locked arbitrage — favor <strong>Defined-Risk Far-DTE Condors &amp; Bull Put Spreads</strong> over naked upside calls.
            </p>
          </div>
        </div>
      </div>

      {/* 5. Positional & Far-DTE Strike Liquidity Scanner */}
      <div className={`rounded-2xl border p-5 ${
        isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/60">
          <div>
            <h2 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Positional Deep-OTM &amp; LEAPS Liquidity Scanner
            </h2>
            <p className="text-xs text-slate-400">
              Live strike premiums, BS POP %, liquidity cutoffs, and Far-DTE Vega/Calendar execution guardrails
            </p>
          </div>
          <div className={`flex flex-wrap rounded-xl p-1 text-xs font-semibold gap-1 ${
            isDark ? 'bg-slate-950 border border-slate-800' : 'bg-slate-100'
          }`}>
            <button
              onClick={() => setActiveScannerTab('positional')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                activeScannerTab === 'positional' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Active Expiry Chain ({activeExpiryMeta?.label})
            </button>
            <button
              onClick={() => setActiveScannerTab('leaps')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                activeScannerTab === 'leaps' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Long-Dated LEAPS (Jun–Dec ’27+)
            </button>
            <button
              onClick={() => setActiveScannerTab('execution')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                activeScannerTab === 'execution' ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Broker OI-Block Checklist
            </button>
          </div>
        </div>

        {/* Scanner Tab 1: Active Selected Expiry */}
        {activeScannerTab === 'positional' && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Showing {activeChainRows.length} strikes for <strong className="text-slate-200">{activeExpiryMeta?.label}</strong>
              </span>
              <select
                value={liqFilter}
                onChange={(e) => setLiqFilter(e.target.value as any)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold border ${
                  isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-white border-slate-300 text-slate-800'
                }`}
              >
                <option value="ALL">All Strikes</option>
                <option value="TRADABLE">Tradable Liquidity Only</option>
                <option value="PE">Puts (PE) Only</option>
                <option value="CE">Calls (CE) Only</option>
              </select>
            </div>
            <div className="overflow-x-auto border border-slate-800 rounded-xl max-h-96">
              <table className="w-full text-xs text-left border-collapse">
                <thead className={`sticky top-0 text-[10px] uppercase ${isDark ? 'bg-slate-950 text-slate-400' : 'bg-slate-100 text-slate-600'}`}>
                  <tr>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Strike</th>
                    <th className="py-2.5 px-3 text-right">Dist. Spot</th>
                    <th className="py-2.5 px-3 text-right">LTP (₹)</th>
                    <th className="py-2.5 px-3 text-right">Credit / Lot</th>
                    <th className="py-2.5 px-3 text-right">Short POP</th>
                    <th className="py-2.5 px-3 text-right">Open Interest</th>
                    <th className="py-2.5 px-3 text-right">Volume</th>
                    <th className="py-2.5 px-3 text-center">Liquidity</th>
                    <th className="py-2.5 px-3 text-center">Chart</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {activeChainRows.map((o) => (
                    <tr key={o.symbol} className="hover:bg-slate-800/30">
                      <td className={`py-2 px-3 font-bold ${o.option_type === 'PE' ? 'text-emerald-400' : 'text-rose-400'}`}>{o.option_type}</td>
                      <td className="py-2 px-3 font-bold">{o.strike.toLocaleString('en-IN')}</td>
                      <td className="py-2 px-3 text-right text-slate-300">
                        {o.dist_pts >= 0 ? '+' : ''}{o.dist_pts} ({o.dist_pct.toFixed(1)}%)
                      </td>
                      <td className="py-2 px-3 text-right font-semibold">₹{o.ltp.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right text-emerald-400">₹{o.credit_per_lot.toLocaleString('en-IN')}</td>
                      <td className="py-2 px-3 text-right font-bold text-indigo-400">{o.leg_pop.toFixed(1)}%</td>
                      <td className="py-2 px-3 text-right">{o.oi.toLocaleString('en-IN')}</td>
                      <td className="py-2 px-3 text-right">{o.volume.toLocaleString('en-IN')}</td>
                      <td className="py-2 px-3 text-center font-sans">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          o.liquidity_status === 'Tradable'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}>
                          {o.liquidity_status}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-center">
                        <button
                          onClick={() => openLegChart({ symbol: o.symbol, token: o.token, strike: o.strike, expiry: o.expiry, type: o.option_type, ltp: o.ltp })}
                          className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Scanner Tab 2: Long-Dated LEAPS (Jun - Dec 2027) */}
        {activeScannerTab === 'leaps' && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                isDark ? 'bg-amber-950/20 border-amber-500/40 text-amber-100' : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}>
                <div className="font-bold flex items-center gap-1.5 text-amber-400">
                  <AlertTriangle className="h-4 w-4" />
                  The Vega Trap on 200–400 DTE Short Options (Jun &amp; Dec ’27):
                </div>
                <p className="leading-relaxed opacity-90">
                  At 200–400 DTE, daily <strong>Theta decay is negligible</strong> for the first 4–6 months, while <strong>Vega is 2.5x–3.5x higher</strong> than December contracts. A routine 4% market dip that pushes India VIX from 15.3 to 21+ will inflate <code>28-DEC-2027 18,000 PE</code> sharply on MTM even while Spot stays 6,000+ points away. Always pair long-dated shorts with protective wings or hold back 50% collateral to sell into VIX spikes.
                </p>
              </div>
              <div className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                isDark ? 'bg-indigo-950/20 border-indigo-500/40 text-indigo-100' : 'bg-indigo-50 border-indigo-200 text-indigo-950'
              }`}>
                <div className="font-bold flex items-center gap-1.5 text-indigo-400">
                  <Layers className="h-4 w-4" />
                  Liquidity Cutoff &amp; Diagonal Put Calendar Alternative:
                </div>
                <p className="leading-relaxed opacity-90">
                  NSE liquidity drops sharply beyond <strong>28-DEC-2027</strong> (2028+ chains show near-zero volume and wide bid-ask spreads). Instead of selling naked 2028+ options, use a <strong>Diagonal Put Calendar</strong>: <em>buy</em> <code>28-DEC-2027 18,000 PE</code> as multi-year crash protection and <em>sell</em> rolling monthly or <code>30-MAR-2027</code> puts against it.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-800 rounded-xl max-h-96">
              <table className="w-full text-xs text-left border-collapse">
                <thead className={`sticky top-0 text-[10px] uppercase ${isDark ? 'bg-slate-950 text-slate-400' : 'bg-slate-100 text-slate-600'}`}>
                  <tr>
                    <th className="py-2.5 px-3">Expiry (DTE)</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Strike</th>
                    <th className="py-2.5 px-3 text-right">Dist. Spot</th>
                    <th className="py-2.5 px-3 text-right">LTP (₹)</th>
                    <th className="py-2.5 px-3 text-right">Credit / Lot</th>
                    <th className="py-2.5 px-3 text-right">Short POP</th>
                    <th className="py-2.5 px-3 text-right">OI</th>
                    <th className="py-2.5 px-3 text-center">Liquidity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {leapsChainRows.map((o) => (
                    <tr key={o.symbol} className="hover:bg-slate-800/30">
                      <td className="py-2 px-3 font-semibold text-slate-300">{o.expiry_label} ({o.dte}d)</td>
                      <td className={`py-2 px-3 font-bold ${o.option_type === 'PE' ? 'text-emerald-400' : 'text-rose-400'}`}>{o.option_type}</td>
                      <td className="py-2 px-3 font-bold">{o.strike.toLocaleString('en-IN')}</td>
                      <td className="py-2 px-3 text-right">{o.dist_pts >= 0 ? '+' : ''}{o.dist_pts} ({o.dist_pct.toFixed(1)}%)</td>
                      <td className="py-2 px-3 text-right font-semibold">₹{o.ltp.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right text-emerald-400">₹{o.credit_per_lot.toLocaleString('en-IN')}</td>
                      <td className="py-2 px-3 text-right font-bold text-indigo-400">{o.leg_pop.toFixed(1)}%</td>
                      <td className="py-2 px-3 text-right">{o.oi.toLocaleString('en-IN')}</td>
                      <td className="py-2 px-3 text-center font-sans">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          o.liquidity_status === 'Tradable'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}>
                          {o.liquidity_status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Scanner Tab 3: Zerodha & Execution Checklist */}
        {activeScannerTab === 'execution' && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <h4 className="font-bold text-emerald-400 mb-2 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Zerodha / Discount Broker OI-Block Workaround
              </h4>
              <ul className="list-disc pl-4 space-y-1.5 text-slate-300">
                <li><strong>Execute Short Legs First:</strong> Brokers frequently block fresh far-OTM long option orders (e.g., <code>16,500 PE</code> or <code>33,000 CE</code>) due to exchange OI limits. Sell <code>19,500 PE</code> / <code>31,500 CE</code> first against Liquid ETF collateral, then immediately buy the outer protective wings (which releases ~60% margin).</li>
                <li><strong>Strictly Limit Orders:</strong> Mar/Jun/Dec ’27 order books have wide bid-ask spreads. Never place Market or SL-M orders on LEAPS.</li>
              </ul>
            </div>
            <div className={`p-4 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <h4 className="font-bold text-amber-400 mb-2 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                50:50 Cash-Collateral Rule &amp; Sizing Discipline
              </h4>
              <ul className="list-disc pl-4 space-y-1.5 text-slate-300">
                <li><strong>Keep ₹20k+/lot Unpledged Cash:</strong> Pledged ETF collateral covers SPAN/Exposure margin, but daily MTM debits during VIX spikes require liquid cash in your Kite ledger to avoid 0.05%/day delayed-payment charges.</li>
                <li><strong>Never Deploy 100% Upfront in Low VIX:</strong> Hold back at least 40–50% free collateral to scale into VIX expansions cleanly.</li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* 6. Liquid ETF Collateral, VIX-Shock Stress & 1-2-3 Averaging Pyramid Monitor */}
      <div
        id="collateral-stress-monitor"
        className={`rounded-2xl border p-5 scroll-mt-20 ${
          isDark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800/60">
          <div>
            <h2 className={`text-base font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
              <DollarSign className="h-4 w-4 text-emerald-400" />
              <span>Liquid ETF Collateral, VIX Stress &amp; 1-2-3 Averaging Pyramid Monitor</span>
            </h2>
            <p className="text-xs text-slate-400">
              Simulates pledged ETF utilization, VIX-spike margin stress, unpledged cash buffer, and hard spot-invalidation guardrails
            </p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
            stressedUtilPct > 85
              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
              : utilPct > 65
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
          }`}>
            {stressedUtilPct > 85
              ? `High Stress Risk: ${stressedUtilPct.toFixed(1)}% Under VIX Shock`
              : `Collateral Safe: ${utilPct.toFixed(1)}% Used`}
          </span>
        </div>

        {loadedSetupNote && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-xs text-indigo-300">
            {loadedSetupNote}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-4">
          {/* Interactive Controls */}
          <div className="lg:col-span-5 space-y-3">
            <div className={`p-4 rounded-xl border space-y-3 ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-cyan-400" />
                Collateral &amp; Deployment Parameters
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-[11px] text-slate-400 block">Usable Liquid ETF (₹)</label>
                  <input
                    type="number"
                    step={25000}
                    value={collateralInr}
                    onChange={(e) => setCollateralInr(Math.max(0, Number(e.target.value)))}
                    className={`mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono font-bold border ${
                      isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block">Unpledged Cash (₹)</label>
                  <input
                    type="number"
                    step={5000}
                    value={freeCashInr}
                    onChange={(e) => setFreeCashInr(Math.max(0, Number(e.target.value)))}
                    className={`mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono font-bold border ${
                      isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block">Monthly Condor Lots (~₹48k)</label>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    value={monthlyCondorLots}
                    onChange={(e) => setMonthlyCondorLots(Math.max(0, Number(e.target.value)))}
                    className={`mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono font-bold border ${
                      isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block">Mar ’27 Condor Lots (~₹45k)</label>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    value={marCondorLots}
                    onChange={(e) => setMarCondorLots(Math.max(0, Number(e.target.value)))}
                    className={`mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono font-bold border ${
                      isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block">Far Strangle Lots (~₹1.25L)</label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={farStrangleLots}
                    onChange={(e) => setFarStrangleLots(Math.max(0, Number(e.target.value)))}
                    className={`mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono font-bold border ${
                      isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300'
                    }`}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block">VIX Stress Shock (+pts)</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={vixShockPts}
                    onChange={(e) => setVixShockPts(Math.max(0, Number(e.target.value)))}
                    className={`mt-1 w-full rounded-lg px-2.5 py-1.5 font-mono font-bold border ${
                      isDark ? 'bg-slate-900 border-slate-700 text-white' : 'bg-white border-slate-300'
                    }`}
                  />
                </div>
              </div>
            </div>

            <div className={`p-3 rounded-xl border text-xs ${
              freeCashInr >= recommendedCash
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            }`}>
              {freeCashInr >= recommendedCash ? (
                <>
                  <strong>Unpledged Cash Buffer OK:</strong> ₹{freeCashInr.toLocaleString('en-IN')} available vs ₹{recommendedCash.toLocaleString('en-IN')} recommended (₹20k/lot) for daily MTM &amp; charges.
                </>
              ) : (
                <>
                  <strong>Low Unpledged Cash Warning:</strong> Keep at least ₹{recommendedCash.toLocaleString('en-IN')} free cash (currently ₹{freeCashInr.toLocaleString('en-IN')}) so intraday MTM debits do not incur broker interest.
                </>
              )}
            </div>
          </div>

          {/* Metrics & 1-2-3 Pyramid Guardrails */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                <div className="text-[11px] text-slate-400">Current Margin Blocked</div>
                <div className="text-lg font-bold font-mono mt-0.5">₹{blockedMargin.toLocaleString('en-IN')}</div>
                <div className="text-[11px] text-emerald-400 font-mono">{utilPct.toFixed(1)}% of Collateral</div>
              </div>
              <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                <div className="text-[11px] text-slate-400">Stressed Margin (+{vixShockPts} VIX)</div>
                <div className="text-lg font-bold font-mono mt-0.5">₹{stressedMargin.toLocaleString('en-IN')}</div>
                <div className="text-[11px] text-amber-400 font-mono">{stressedUtilPct.toFixed(1)}% under VIX Shock</div>
              </div>
              <div className={`p-3.5 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                <div className="text-[11px] text-slate-400">Estimated Cycle Credit</div>
                <div className="text-lg font-bold font-mono text-emerald-400 mt-0.5">₹{estTotalCredit.toLocaleString('en-IN')}</div>
                <div className="text-[11px] text-slate-400 font-mono">
                  ₹{Math.max(0, collateralInr - blockedMargin).toLocaleString('en-IN')} Buffer Free
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-800 rounded-xl">
              <table className="w-full text-xs text-left border-collapse">
                <thead className={`text-[10px] uppercase ${isDark ? 'bg-slate-950 text-slate-400' : 'bg-slate-100 text-slate-600'}`}>
                  <tr>
                    <th className="py-2.5 px-3">Pyramid Tier</th>
                    <th className="py-2.5 px-3">Trigger Condition</th>
                    <th className="py-2.5 px-3">Monthly Condor Rule</th>
                    <th className="py-2.5 px-3">Mar/Jun ’27 Far-DTE Rule</th>
                    <th className="py-2.5 px-3">Spot Invalidation Guardrail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-[11px]">
                  <tr>
                    <td className="py-2.5 px-3 font-bold text-slate-200 font-mono">Bullet 1 (Base)</td>
                    <td className="py-2.5 px-3 text-slate-400">Initial Entry</td>
                    <td className="py-2.5 px-3 font-mono">1.0x Entry Credit</td>
                    <td className="py-2.5 px-3 font-mono">50% Planned Far Size</td>
                    <td className="py-2.5 px-3 text-slate-300">Spot inside ±6% Monthly Cone</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-bold text-amber-400 font-mono">Bullet 2 (+1 Lot)</td>
                    <td className="py-2.5 px-3 text-slate-400">2.0x IV Expansion (Vega)</td>
                    <td className="py-2.5 px-3 font-mono text-rose-300">Hard Stop / Roll Out</td>
                    <td className="py-2.5 px-3 font-mono text-amber-300">Add Tranche @ 2.0x Wing</td>
                    <td className="py-2.5 px-3 text-amber-300">ONLY if Spot inside 23,000–28,000</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-bold text-rose-400 font-mono">Bullet 3 (Max Cap)</td>
                    <td className="py-2.5 px-3 text-slate-400">3.0x Macro Shock</td>
                    <td className="py-2.5 px-3 font-mono text-rose-400">100% Flat / Cash</td>
                    <td className="py-2.5 px-3 font-mono text-rose-400">Convert to Condor / Roll</td>
                    <td className="py-2.5 px-3 text-rose-400 font-bold">HARD STOP scaling if Spot &lt; 22,500</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
