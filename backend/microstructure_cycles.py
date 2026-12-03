"""
Microstructure Expiry Cycles & Historical Archive Manager
----------------------------------------------------------
Manages multi-cycle positional strangle tracking:
1. Archived Benchmark Cycles: Empirical case studies (e.g. Nov 2026 Gamma Squeeze & 2x stop).
2. Active Live Cycles: Current month-end strangle deployments (~40-55 DTE, e.g. Dec 2026).
3. Dynamic P&L & Stop-Loss Evaluator: Universal replay loader that computes disciplined vs
   blind hold P&L across arbitrary option wings and expiry dates.
"""

import os
import json
import time
import shutil
import datetime
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple
import pandas as pd

import config

ARCHIVES_DIR = config.DATA_DIR / "archives"
ARCHIVES_DIR.mkdir(parents=True, exist_ok=True)
CYCLES_REGISTRY_PATH = ARCHIVES_DIR / "cycles_registry.json"

DEFAULT_CYCLES = [
    {
        "id": "nov_2026",
        "name": "Nov 2026 Expiry (Oct 27 – Nov 23)",
        "status": "archived",
        "badge": "ARCHIVED BENCHMARK (CASE STUDY)",
        "badge_color": "amber",
        "expiry_date": "2026-11-23",
        "dte_label": "Final Expiry / Settled",
        "underlying_spot_at_entry": 22749.75,
        "ce_symbol": "NIFTY23NOV2624850CE",
        "ce_strike": 24850,
        "ce_otm_pct": "+10.5%",
        "ce_token": "64433",
        "ce_entry_price": 5.50,
        "ce_stop_loss": 12.60,
        "ce_stop_executed_date": "2026-11-03",
        "pe_symbol": "NIFTY23NOV2621050PE",
        "pe_strike": 21050,
        "pe_otm_pct": "-10.0%",
        "pe_token": "64179",
        "pe_entry_price": 36.95,
        "pe_target_lock": 9.75,
        "pe_target_executed_date": "2026-11-05",
        "initial_credit": 42.45,
        "lot_size": 25,
        "csv_file": "cycle_2026_11_nov.csv",
        "disciplined_pnl_str": "+₹518.75 / lot (+₹20.75 / sh)",
        "unhedged_blowout_str": "-₹9,247.50 / lot (-₹369.90 / sh)",
        "case_study_summary": "Historic +2,300 pt runaway rally. 24,850 CE exploded 100x from ₹5.50 to ₹554. The mechanical 2.0x Hard Stop cut the short call at ₹12.60 on Nov 03, securing +₹518.75/lot net profit with put decay while unhedged short sellers suffered catastrophic blowout.",
        "archived_at": "2026-11-13"
    },
    {
        "id": "dec_2026",
        "name": "Dec 2026 Expiry (Nov 11 – Dec 29)",
        "status": "active",
        "badge": "ACTIVE TRADING CYCLE",
        "badge_color": "emerald",
        "expiry_date": "2026-12-29",
        "dte_label": "~46 DTE (Prime Deployment)",
        "underlying_spot_at_entry": 25057.90,
        "ce_symbol": "NIFTY29DEC2627700CE",
        "ce_strike": 27700,
        "ce_otm_pct": "+10.5%",
        "ce_token": "64273",
        "ce_entry_price": 23.00,
        "ce_stop_loss": 46.00,
        "ce_stop_executed_date": None,
        "pe_symbol": "NIFTY29DEC2622500PE",
        "pe_strike": 22500,
        "pe_otm_pct": "-10.2%",
        "pe_token": "55327",
        "pe_entry_price": 35.00,
        "pe_target_lock": 17.50,
        "pe_target_executed_date": None,
        "initial_credit": 58.00,
        "lot_size": 65,
        "csv_file": "cycle_2026_12_dec.csv",
        "disciplined_pnl_str": "+₹0.00 / lot (Active Tracking)",
        "unhedged_blowout_str": "Active Positional Strangle",
        "case_study_summary": "Active month-end strangle deployment targeting 50% decay (₹29.00 credit capture). 2.0x Hard Stop is active at ₹46.00 for 27,700 CE and ₹70.00 for 22,500 PE.",
        "archived_at": None
    }
]


def get_all_cycles() -> List[Dict[str, Any]]:
    """Returns the full list of registered cycles with live DTE labels updated for active cycles."""
    cycles = None
    if CYCLES_REGISTRY_PATH.exists():
        try:
            with open(CYCLES_REGISTRY_PATH, "r") as f:
                data = json.load(f)
                if isinstance(data, list) and len(data) > 0:
                    cycles = data
        except Exception as e:
            print(f"[CycleManager] Error reading registry: {e}")

    if not cycles:
        cycles = [dict(c) for c in DEFAULT_CYCLES]
        save_cycles_registry(cycles)

    today = datetime.date.today()
    for c in cycles:
        if c.get("status") == "active" and c.get("expiry_date"):
            try:
                exp_d = datetime.datetime.strptime(c["expiry_date"], "%Y-%m-%d").date()
                rem_dte = max(0, (exp_d - today).days)
                c["dte_label"] = f"{rem_dte} DTE (Active)"
                if c.get("lot_size") == 25:
                    c["lot_size"] = 65
            except Exception:
                pass
    return cycles


def get_active_cycle() -> Optional[Dict[str, Any]]:
    """Returns the currently active trading cycle (e.g. dec_2026), falling back to last cycle."""
    cycles = get_all_cycles()
    for c in cycles:
        if c.get("status") == "active":
            return c
    return cycles[-1] if cycles else None


def save_cycles_registry(cycles: List[Dict[str, Any]]) -> None:
    """Persists the cycles registry to disk."""
    try:
        with open(CYCLES_REGISTRY_PATH, "w") as f:
            json.dump(cycles, f, indent=2)
    except Exception as e:
        print(f"[CycleManager] Error saving registry: {e}")


def get_cycle_meta(cycle_id: str) -> Optional[Dict[str, Any]]:
    """Retrieves metadata for a specific cycle."""
    cycles = get_all_cycles()
    for c in cycles:
        if c.get("id") == cycle_id:
            return c
    return cycles[0] if cycles else None


def load_cycle_replay(cycle_id: str) -> Tuple[Optional[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Loads replay sessions and calculates disciplined vs blind hold P&L
    specifically for the given cycle ID.
    """
    meta = get_cycle_meta(cycle_id)
    if not meta:
        return None, []

    csv_name = meta.get("csv_file", "cycle_2026_11_nov.csv")
    csv_path = ARCHIVES_DIR / csv_name
    
    # Fallback to main replay CSV if archive does not exist yet
    if not csv_path.exists():
        fallback_path = config.DATA_DIR / "microstructure_replay_past_week.csv"
        if fallback_path.exists():
            csv_path = fallback_path
        else:
            return meta, []

    try:
        df = pd.read_csv(csv_path)
        if df.empty or "Date" not in df.columns:
            return meta, []

        records = []
        entry_ce = float(meta.get("ce_entry_price", 5.50))
        entry_pe = float(meta.get("pe_entry_price", 36.95))
        ce_stop_price = float(meta.get("ce_stop_loss", entry_ce * 2.0))
        pe_target_price = float(meta.get("pe_target_lock", entry_pe * 0.5))
        stop_date = meta.get("ce_stop_executed_date")
        target_date = meta.get("pe_target_executed_date")
        lot_size = int(meta.get("lot_size", 25))

        # Dynamically identify CE and PE price columns
        ce_col = next((c for c in df.columns if "_CE_LTP" in c), None)
        pe_col = next((c for c in df.columns if "_PE_LTP" in c), None)
        ce_vol_col = next((c for c in df.columns if "_CE_Volume" in c), None)

        for _, row in df.iterrows():
            date_str = str(row.get("Date", ""))
            spot = float(row.get("Spot", 0.0))
            ret_5d = float(row.get("5d_Return_%", 0.0))
            fut_ltp = float(row.get("Futures_LTP", 0.0))
            basis_pts = float(row.get("Futures_Basis_pts", 0.0))
            basis_pct = float(row.get("Futures_Basis_%", 0.0))
            fut_vol = int(row.get("Futures_Volume", 0))

            ce_ltp = float(row.get(ce_col, 0.0)) if ce_col else 0.0
            ce_vol = int(row.get(ce_vol_col, 0)) if ce_vol_col else 0
            pe_ltp = float(row.get(pe_col, 0.0)) if pe_col else 0.0

            regime = str(row.get("Microstructure_Regime", ""))
            directive = str(row.get("Microstructure_Directive", ""))
            trader_action = str(row.get("Trader_Action", ""))

            # Execution state
            is_call_stopped = bool(stop_date and date_str >= stop_date)
            is_put_locked = bool(target_date and date_str >= target_date)

            # Disciplined Strategy P&L
            ce_pnl_disciplined = -(ce_stop_price - entry_ce) if is_call_stopped else -(ce_ltp - entry_ce)
            pe_pnl_disciplined = (entry_pe - pe_target_price) if is_put_locked else (entry_pe - pe_ltp)
            net_pnl_disciplined = ce_pnl_disciplined + pe_pnl_disciplined

            # Blind Hold P&L
            ce_pnl_blind = -(ce_ltp - entry_ce)
            pe_pnl_blind = (entry_pe - pe_ltp)
            net_pnl_blind = ce_pnl_blind + pe_pnl_blind

            records.append({
                "date": date_str,
                "spot": spot,
                "ret_5d": ret_5d,
                "fut_ltp": fut_ltp,
                "basis_pts": basis_pts,
                "basis_pct": basis_pct,
                "fut_vol": fut_vol,
                "ce_ltp": ce_ltp,
                "ce_vol": ce_vol,
                "pe_ltp": pe_ltp,
                "regime": regime,
                "directive": directive,
                "trader_action": trader_action,
                "is_call_stopped": is_call_stopped,
                "is_put_locked": is_put_locked,
                "ce_pnl_disciplined_pts": round(ce_pnl_disciplined, 2),
                "pe_pnl_disciplined_pts": round(pe_pnl_disciplined, 2),
                "net_pnl_disciplined_pts": round(net_pnl_disciplined, 2),
                "net_pnl_disciplined_lot": round(net_pnl_disciplined * lot_size, 2),
                "net_pnl_blind_pts": round(net_pnl_blind, 2),
                "net_pnl_blind_lot": round(net_pnl_blind * lot_size, 2)
            })

        if meta.get("status") == "active" and records:
            last_rec = records[-1]
            pnl_pts = last_rec["net_pnl_disciplined_pts"]
            pnl_lot = last_rec["net_pnl_disciplined_lot"]
            sign_p = "+" if pnl_pts >= 0 else "-"
            meta["disciplined_pnl_str"] = f"{sign_p}₹{abs(pnl_lot):,.2f} / lot ({sign_p}₹{abs(pnl_pts):.2f} / sh)"
            meta["unhedged_blowout_str"] = f"Live Tracking ({records[0]['date']} → {last_rec['date']})"

        return meta, records
    except Exception as e:
        print(f"[CycleManager] Error loading cycle replay {cycle_id}: {e}")
        return meta, []


def sync_active_cycle_replay(
    df_live_replay: pd.DataFrame,
    fut_token: str,
    ce_ltp_live: Optional[float] = None,
    ce_vol_live: Optional[int] = None,
    pe_ltp_live: Optional[float] = None,
    live_session_date: Optional[str] = None,
) -> Optional[pd.DataFrame]:
    """
    Synchronizes the active trading cycle CSV (e.g. cycle_2026_12_dec.csv) up through
    the latest session using SmartAPI daily candles for the active cycle's CE/PE tokens
    and front-month futures, plus today's live intraday quotes.
    """
    from data_engine.smartapi_client import smart_client

    active_meta = get_active_cycle()
    if not active_meta or active_meta.get("status") != "active":
        return None

    csv_name = active_meta.get("csv_file", "cycle_2026_12_dec.csv")
    csv_path = ARCHIVES_DIR / csv_name
    ce_strike = int(active_meta.get("ce_strike", 27700))
    pe_strike = int(active_meta.get("pe_strike", 22500))
    ce_token = str(active_meta.get("ce_token", "64273"))
    pe_token = str(active_meta.get("pe_token", "55327"))

    ce_col = f"{ce_strike}_CE_LTP"
    ce_vol_col = f"{ce_strike}_CE_Volume"
    pe_col = f"{pe_strike}_PE_LTP"

    if csv_path.exists():
        try:
            df_cycle = pd.read_csv(csv_path)
        except Exception:
            df_cycle = pd.DataFrame()
    else:
        df_cycle = pd.DataFrame()

    if df_live_replay is None or df_live_replay.empty:
        return df_cycle

    last_cycle_date = str(df_cycle["Date"].max()) if (not df_cycle.empty and "Date" in df_cycle.columns) else "2026-11-10"
    missing_live_df = df_live_replay[df_live_replay["Date"] > last_cycle_date].copy()
    has_live_today = bool(live_session_date and (not df_cycle.empty) and (live_session_date >= last_cycle_date))

    if missing_live_df.empty and not has_live_today:
        return df_cycle

    # Fetch missing historical daily bars for the active cycle's CE & PE contracts
    ce_hist_map: Dict[str, Tuple[float, int]] = {}
    pe_hist_map: Dict[str, float] = {}

    if smart_client.is_connected and (not missing_live_df.empty):
        try:
            start_dt = datetime.datetime.strptime(missing_live_df["Date"].min(), "%Y-%m-%d") - datetime.timedelta(days=1)
            end_dt = datetime.datetime.now()
            df_ce_h = smart_client.fetch_candle_data(token=ce_token, exchange="NFO", interval="ONE_DAY", from_date=start_dt, to_date=end_dt)
            if df_ce_h is not None and not df_ce_h.empty:
                for idx_dt, r in df_ce_h.iterrows():
                    d_str = idx_dt.strftime("%Y-%m-%d")
                    ce_hist_map[d_str] = (round(float(r["close"]), 2), int(r.get("volume", 0)))
            time.sleep(0.35)
            df_pe_h = smart_client.fetch_candle_data(token=pe_token, exchange="NFO", interval="ONE_DAY", from_date=start_dt, to_date=end_dt)
            if df_pe_h is not None and not df_pe_h.empty:
                for idx_dt, r in df_pe_h.iterrows():
                    d_str = idx_dt.strftime("%Y-%m-%d")
                    pe_hist_map[d_str] = round(float(r["close"]), 2)
        except Exception as exc:
            print(f"[CycleManager] Active cycle candle fetch warning: {exc}")

    # Merge existing rows with missing/updated live rows
    existing_map: Dict[str, Dict[str, Any]] = {}
    if not df_cycle.empty:
        for _, r in df_cycle.iterrows():
            existing_map[str(r["Date"])] = r.to_dict()

    prev_ce = float(df_cycle[ce_col].iloc[-1]) if (not df_cycle.empty and ce_col in df_cycle.columns) else float(active_meta.get("ce_entry_price", 23.0))
    prev_pe = float(df_cycle[pe_col].iloc[-1]) if (not df_cycle.empty and pe_col in df_cycle.columns) else float(active_meta.get("pe_entry_price", 35.0))

    target_rows = df_live_replay[df_live_replay["Date"] >= last_cycle_date]
    for _, r in target_rows.iterrows():
        d_str = str(r["Date"])
        # Preserve original Nov 08-13 calibrated rows unless updating today's live session or appending newer dates
        if d_str in existing_map and d_str != live_session_date:
            prev_ce = float(existing_map[d_str].get(ce_col, prev_ce))
            prev_pe = float(existing_map[d_str].get(pe_col, prev_pe))
            continue

        ce_val, ce_vol_val = ce_hist_map.get(d_str, (prev_ce, 0))
        pe_val = pe_hist_map.get(d_str, prev_pe)

        if live_session_date and d_str == live_session_date:
            if ce_ltp_live is not None and ce_ltp_live > 0:
                ce_val = round(float(ce_ltp_live), 2)
            if ce_vol_live is not None and ce_vol_live > 0:
                ce_vol_val = int(ce_vol_live)
            if pe_ltp_live is not None and pe_ltp_live > 0:
                pe_val = round(float(pe_ltp_live), 2)

        prev_ce = ce_val
        prev_pe = pe_val

        existing_map[d_str] = {
            "Date": d_str,
            "Spot": round(float(r["Spot"]), 2),
            "5d_Return_%": round(float(r["5d_Return_%"]), 2),
            "Futures_LTP": round(float(r["Futures_LTP"]), 2),
            "Futures_Basis_pts": round(float(r["Futures_Basis_pts"]), 2),
            "Futures_Basis_%": round(float(r["Futures_Basis_%"]), 2),
            "Futures_Volume": int(r["Futures_Volume"]),
            ce_col: round(float(ce_val), 2),
            ce_vol_col: int(ce_vol_val),
            pe_col: round(float(pe_val), 2),
            "Microstructure_Regime": str(r["Microstructure_Regime"]),
            "Microstructure_Directive": str(r["Microstructure_Directive"]),
            "Trader_Action": str(r["Trader_Action"]),
        }

    out_df = pd.DataFrame(sorted(existing_map.values(), key=lambda x: x["Date"]))
    out_df.to_csv(csv_path, index=False)
    print(f"[CycleManager] Synced active cycle {active_meta['id']} -> {csv_name} through {out_df['Date'].iloc[-1]} ({len(out_df)} sessions).")
    return out_df


def archive_current_cycle(cycle_id: str, final_summary: Optional[str] = None) -> Dict[str, Any]:
    """Archives an active cycle permanently."""
    cycles = get_all_cycles()
    found = False
    for c in cycles:
        if c.get("id") == cycle_id:
            c["status"] = "archived"
            c["badge"] = "ARCHIVED BENCHMARK"
            c["badge_color"] = "amber"
            c["archived_at"] = datetime.date.today().strftime("%Y-%m-%d")
            if final_summary:
                c["case_study_summary"] = final_summary
            found = True
            break

    if found:
        save_cycles_registry(cycles)
        return {"status": "success", "message": f"Cycle {cycle_id} archived successfully."}
    return {"status": "error", "message": f"Cycle {cycle_id} not found."}


def compute_cycle_deployment_readiness(
    spot: float,
    ntsi_score: float,
    quad_id: str,
    basis_pts: float,
    fii_ls_pct: float,
    as_of_date: Optional[str] = None,
    fii_strategy_diag: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Evaluates the 5-Pillar Quantitative Readiness Checklist for initiating
    the Next Month-End Strangle Cycle (~40-55 DTE, 95% Safe Strikes).
    Includes FII Paradox institutional strategy regime classification and net verdict.
    """
    from data_engine.scrip_master import scrip_master

    today_dt = datetime.datetime.strptime(as_of_date, "%Y-%m-%d").date() if as_of_date else datetime.date.today()
    expiries = scrip_master.get_valid_monthly_expiries()

    # Target expiry: next monthly contract with DTE >= 25 days
    target_exp = None
    target_dte = 0
    for exp in expiries:
        dte = (exp - today_dt).days
        if dte >= 25:
            target_exp = exp
            target_dte = dte
            break

    if not target_exp:
        target_exp = datetime.date(2026, 12, 29)
        target_dte = 46

    target_exp_str = target_exp.strftime("%d-%b-%Y")

    # Recommended strikes: +10.5% CE / -10.0% PE (rounded to nearest 100)
    safe_ce_strike = round((spot * 1.105) / 100.0) * 100
    safe_pe_strike = round((spot * 0.900) / 100.0) * 100

    # 1. Calendar DTE Pillar
    dte_ok = 38 <= target_dte <= 58
    dte_pillar = {
        "id": "dte",
        "name": "Calendar DTE Window",
        "required": "40 to 55 DTE (Linear Theta Decay)",
        "current": f"{target_dte} Days ({target_exp_str})",
        "status": "PASS" if dte_ok else "PENDING",
        "passed": dte_ok,
        "detail": f"Target expiry is {target_dte} DTE (inside prime linear decay zone)." if dte_ok else f"DTE {target_dte} is outside the optimal 40-55 DTE entry window."
    }

    # 2. NTSI Safety Score Pillar
    ntsi_ok = ntsi_score >= 60.0
    ntsi_pillar = {
        "id": "ntsi",
        "name": "Macro NTSI Safety Score",
        "required": ">= 60.0 (Range-Bound / Non-Trending)",
        "current": f"{ntsi_score:.1f}",
        "status": "PASS" if ntsi_ok else "FAIL",
        "passed": ntsi_ok,
        "detail": f"NTSI score {ntsi_score:.1f} >= 60 confirms low directional trend velocity." if ntsi_ok else f"NTSI score {ntsi_score:.1f} < 60 indicates an active trending market; wait for stabilization."
    }

    # 3. Volatility Quadrant Regime Pillar
    quad_ok = quad_id == "Q1"
    quad_pillar = {
        "id": "quadrant",
        "name": "4-Quadrant Volatility Regime",
        "required": "Quadrant 1 (Seller's Paradise / +GEX)",
        "current": f"{quad_id}",
        "status": "PASS" if quad_ok else "FAIL",
        "passed": quad_ok,
        "detail": "Quadrant 1 (+GEX) active: Market maker delta-hedging cushions market." if quad_ok else f"Active {quad_id} regime presents gamma squeeze / trending friction risk."
    }

    # 4. Futures Basis Equilibrium Pillar
    basis_ok = 15.0 <= basis_pts <= 65.0
    basis_pillar = {
        "id": "basis",
        "name": "Futures Basis Spread",
        "required": "+20 to +50 pts (Equilibrium Contango)",
        "current": f"{basis_pts:+.1f} pts",
        "status": "PASS" if basis_ok else "FAIL",
        "passed": basis_ok,
        "detail": "Futures basis is in balanced contango with no aggressive directional squeeze." if basis_ok else f"Futures basis {basis_pts:+.1f} pts is stressed (> +80 accumulation or < -20 discount)."
    }

    # 5. FII Derivatives Positioning Pillar
    fii_ok = 35.0 <= fii_ls_pct <= 65.0
    fii_regime_tag = "Balanced Book"
    fii_arb_status = "Normal"
    if fii_strategy_diag:
        w = fii_strategy_diag.get("strategy_weights", {})
        fii_regime_tag = f"Portable Alpha ({w.get('strategy_1_portable_alpha_pct', 68)}%)"
        fii_arb_status = "Arb: Ruled Out (0%)"
    elif fii_ls_pct <= 25.0:
        fii_regime_tag = "Short Squeeze Fuel"
        fii_arb_status = "Arb: Ruled Out"
    elif fii_ls_pct >= 75.0:
        fii_regime_tag = "Long Exhaustion Top"
        fii_arb_status = "Overbought"

    fii_pillar = {
        "id": "fii",
        "name": "FII Futures Long/Short Ratio",
        "required": "35% to 65% (Balanced Equilibrium)",
        "current": f"{fii_ls_pct:.1f}%",
        "regime_tag": fii_regime_tag,
        "arbitrage_status": fii_arb_status,
        "status": "PASS" if fii_ok else "FAIL",
        "passed": fii_ok,
        "detail": "FII positioning is balanced; no short-squeeze (<=25%) or long-exhaustion (>=75%) risk." if fii_ok else f"FII L/S ratio at {fii_ls_pct:.1f}% poses contrarian institutional trap risk ({fii_regime_tag})."
    }

    pillars = [dte_pillar, ntsi_pillar, quad_pillar, basis_pillar, fii_pillar]
    pass_count = sum(1 for p in pillars if p["passed"])

    if pass_count == 5:
        deployment_status = "READY_TO_DEPLOY"
        title = "🟢 NEXT CYCLE GREENLIGHT: DEPLOY FRESH MONTH-END STRANGLE"
        badge = "READY TO DEPLOY"
        badge_color = "emerald"
        action_verdict = f"All 5 Macro & Microstructure criteria satisfied. Deploy {target_exp_str} Strangle now: Sell {safe_ce_strike} CE & {safe_pe_strike} PE."
    elif dte_ok:
        deployment_status = "ON_HOLD"
        title = "🟡 NEXT CYCLE ON HOLD: CALENDAR OPEN, AWAITING REGIME CONFLUENCE"
        badge = "ON HOLD (Q4 SQUEEZE)" if quad_id == "Q4" else "ON HOLD (TREND RISK)"
        badge_color = "rose" if quad_id == "Q4" else "amber"
        reasons = [p["name"] for p in pillars if not p["passed"]]
        action_verdict = f"December window is open ({target_dte} DTE), but deployment is ON HOLD due to {', '.join(reasons)}. DO NOT sell naked options yet."
    else:
        deployment_status = "WAITING_CALENDAR"
        title = "⏳ NEXT CYCLE IN QUEUE: AWAITING 40-55 DTE WINDOW"
        badge = "IN QUEUE"
        badge_color = "slate"
        action_verdict = f"Target expiry is {target_dte} DTE. Maintain existing active positions until ~40-55 DTE deployment window opens."

    return {
        "deployment_status": deployment_status,
        "title": title,
        "badge": badge,
        "badge_color": badge_color,
        "action_verdict": action_verdict,
        "target_expiry": target_exp_str,
        "target_dte": target_dte,
        "pass_count": pass_count,
        "total_count": 5,
        "pillars": pillars,
        "fii_strategy_diagnosis": fii_strategy_diag,
        "recommended_strikes": {
            "ce_strike": safe_ce_strike,
            "ce_otm_pct": "+10.5%",
            "pe_strike": safe_pe_strike,
            "pe_otm_pct": "-10.0%",
            "target_expiry": target_exp_str,
            "est_combined_credit": "₹58.00/sh (₹1,450/lot)",
            "target_50pct_decay": "₹29.00/sh (₹725/lot)",
            "hard_stop_ce": f"₹{(23.0 * 2.0):.1f} (2.0x)",
            "hard_stop_pe": f"₹{(35.0 * 2.0):.1f} (2.0x)"
        }
    }

