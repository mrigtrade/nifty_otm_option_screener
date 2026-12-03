"""
Positional Strategy & Far-DTE Option-Selling Terminal Service
-------------------------------------------------------------
Self-contained engine inside `otm_option_screener` that powers:
1. Live SmartAPI batch chain quotes across Positional Monthly (Dec '26 - Feb '27)
   and Far-DTE Quarterly/LEAPS (Mar '27, Jun '27, Sep '27, Dec '27) expiries.
2. Automatic VRP (India VIX Implied Daily Move vs 14-Day Realized ATR) & Technicals
   (20-DMA, 50-DMA, 14-RSI, 14-ATR) computed from `nifty_daily_data.csv`.
3. Black-Scholes log-normal Probability of Profit (POP), Breakeven & Composite Edge
   scoring stacked on Liquid ETF collateral (~6.2% baseline yield).
4. Positional Trade Builder & Ranker:
   - Best 4 Positional Monthly Setups (20 - 85 DTE)
   - Best 4 Far-DTE Quarterly & LEAPS Setups (90 - 400 DTE: Mar '27, Jun '27, Dec '27),
     including Mar '27 Wide Iron Condors, Jun '27 Half-Yearly Strangles, Dec '27 LEAPS
     Condors & Diagonal Put Calendars, coupled with our FII Paradox & 4-Quadrant Gate.
5. Per-Expiry OI Walls, PCR, Max Pain, 1-SD Cone & Deep-OTM Liquidity Scanner.
"""

import json
import math
import time
import datetime
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

import config
from data_engine.scrip_master import scrip_master
from data_engine.smartapi_client import smart_client

CACHE_FILE = config.DATA_DIR / "strategy_terminal_cache.json"
DAILY_CSV_PATH = config.DATA_DIR / "nifty_daily_data.csv"
LATEST_MATCHES_FILE = config.DATA_DIR / "latest_matches.json"
RADAR_JSON_PATH = config.DATA_DIR / "latest_radar_telemetry.json"

_sync_lock = threading.Lock()
CACHE_TTL_SECONDS = 900  # 15 minutes


def norm_cdf(x: float) -> float:
    """Exact standard normal cumulative distribution function."""
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def calc_strategy_pop(
    spot: float,
    lower_be: Optional[float],
    upper_be: Optional[float],
    dte: int,
    vix: float,
    risk_free_rate: float = 0.065,
) -> float:
    """Black-Scholes log-normal Probability of Profit (POP %) at expiry."""
    if spot <= 0:
        return 50.0
    t = max(1, int(dte)) / 365.0
    sigma = max(5.0, float(vix or 16.0)) / 100.0
    vol_sqrt_t = sigma * math.sqrt(t)
    drift = (risk_free_rate - 0.5 * sigma * sigma) * t

    def prob_above(level: Optional[float]) -> float:
        if not level or level <= 0:
            return 1.0
        d2 = (math.log(spot / level) + drift) / max(1e-6, vol_sqrt_t)
        return norm_cdf(d2)

    p_above_lower = prob_above(lower_be) if lower_be else 1.0
    p_above_upper = prob_above(upper_be) if upper_be else 0.0
    pop = max(0.0, min(99.9, (p_above_lower - p_above_upper) * 100.0))
    return round(pop, 1)


def compute_vrp_and_technicals(spot: float, vix: float) -> Dict[str, Any]:
    """Computes 20-DMA, 50-DMA, 14-RSI, 14-ATR and IV-vs-Realized VRP filter."""
    dma20 = round(spot * 0.99, 1)
    dma50 = round(spot * 0.98, 1)
    rsi14 = 50.0
    atr14 = 225.0
    as_of_date = datetime.date.today().isoformat()

    if DAILY_CSV_PATH.exists():
        try:
            df = pd.read_csv(DAILY_CSV_PATH)
            for col in ("Close", "High", "Low"):
                df[col] = pd.to_numeric(df[col], errors="coerce")
            df = df.dropna(subset=["Close", "High", "Low"]).reset_index(drop=True)
            if len(df) >= 20:
                dma20 = round(float(df["Close"].tail(20).mean()), 1)
            if len(df) >= 50:
                dma50 = round(float(df["Close"].tail(50).mean()), 1)
            if len(df) >= 15:
                closes = df["Close"].values
                highs = df["High"].values
                lows = df["Low"].values

                deltas = np.diff(closes[-15:])
                gains = np.where(deltas > 0, deltas, 0.0)
                losses = np.where(deltas < 0, -deltas, 0.0)
                avg_gain = float(np.mean(gains))
                avg_loss = float(np.mean(losses))
                if avg_loss == 0:
                    rsi14 = 100.0
                else:
                    rs = avg_gain / avg_loss
                    rsi14 = round(100.0 - (100.0 / (1.0 + rs)), 1)

                tr_vals = []
                for idx in range(len(closes) - 14, len(closes)):
                    prev_c = closes[idx - 1]
                    tr = max(
                        float(highs[idx] - lows[idx]),
                        abs(float(highs[idx] - prev_c)),
                        abs(float(lows[idx] - prev_c)),
                    )
                    tr_vals.append(tr)
                atr14 = round(float(np.mean(tr_vals)), 1)
            if "Date" in df.columns and not df.empty:
                as_of_date = str(df["Date"].iloc[-1])[:10]
        except Exception as exc:
            print(f"[StrategyTerminal] Technicals read note: {exc}")

    implied_daily_move = round(spot * ((max(5.0, vix) / 100.0) / math.sqrt(252.0)), 1)
    vrp_ratio = round(implied_daily_move / max(1.0, atr14), 2)

    if vrp_ratio >= 1.08:
        vrp_status = "SELLER_EDGE"
        vrp_label = f"IV ({implied_daily_move:.0f}p) > ATR ({atr14:.0f}p) • Seller Edge"
    elif vrp_ratio >= 0.90:
        vrp_status = "FAIR_VOL"
        vrp_label = f"IV ({implied_daily_move:.0f}p) ≈ ATR ({atr14:.0f}p) • Fair Vol"
    else:
        vrp_status = "HIGH_REALIZED"
        vrp_label = f"ATR ({atr14:.0f}p) > IV ({implied_daily_move:.0f}p) • High Realized Swing"

    if rsi14 >= 70.0:
        trend_label = f"RSI {rsi14:.1f} Overbought • Call-Sell Zone"
        trend_tone = "amber"
    elif rsi14 <= 32.0:
        trend_label = f"RSI {rsi14:.1f} Oversold • Put-Sell Zone"
        trend_tone = "emerald"
    elif spot > dma20 > dma50:
        trend_label = f"Uptrend (Spot > 20 > 50 DMA • RSI {rsi14:.0f})"
        trend_tone = "emerald"
    elif spot < dma20 < dma50:
        trend_label = f"Downtrend (Spot < 20 < 50 DMA • RSI {rsi14:.0f})"
        trend_tone = "rose"
    else:
        trend_label = f"Range / Chop (20-DMA {dma20:,.0f} • RSI {rsi14:.0f})"
        trend_tone = "slate"

    return {
        "as_of_date": as_of_date,
        "dma20": dma20,
        "dma50": dma50,
        "rsi14": rsi14,
        "atr14": atr14,
        "implied_daily_move": implied_daily_move,
        "vrp_ratio": vrp_ratio,
        "vrp_status": vrp_status,
        "vrp_label": vrp_label,
        "trend_label": trend_label,
        "trend_tone": trend_tone,
    }


def _collect_positional_contracts(spot: float) -> Tuple[List[str], List[Dict[str, Any]], int]:
    """
    Collects liquid round-strike OTM + near-ATM contracts for all positional monthly
    & far-dated expiries (current month through Dec next year) using master_scrip.
    """
    expiries = scrip_master.get_valid_monthly_expiries()
    expiry_strs = [d.strftime("%Y-%m-%d") for d in expiries]
    if not expiry_strs:
        return [], [], 65

    today = datetime.date.today()
    atm_round = round(spot / 500.0) * 500
    selected: List[Dict[str, Any]] = []
    lot_size = 65

    for exp_d in expiries:
        dte = (exp_d - today).days
        if dte < 1:
            continue
        exp_iso = exp_d.strftime("%Y-%m-%d")
        exp_code = exp_d.strftime("%d%b%Y").upper()

        for sym, info in scrip_master.scrip_master.items():
            if str(info.get("expiry", "")).upper() != exp_code:
                continue
            try:
                raw_k = float(info.get("strike", 0))
                strike = int(raw_k / 100) if raw_k >= 10000 else int(raw_k)
            except Exception:
                continue

            op_type = "CE" if sym.endswith("CE") else ("PE" if sym.endswith("PE") else "")
            if not op_type:
                continue

            # Focus on 500-pt round strikes (plus 200/300-pt near-ATM for front month OI wall accuracy)
            is_near_month = dte <= 45
            if is_near_month:
                if strike % 500 != 0 and abs(strike - atm_round) > 1500:
                    continue
                if abs(strike - spot) > 9500:
                    continue
            else:
                if strike % 500 != 0:
                    continue
                if strike < 15000 or strike > 33500:
                    continue

            ls_raw = info.get("lotsize")
            if ls_raw and str(ls_raw).isdigit():
                lot_size = int(ls_raw)

            selected.append({
                "symbol": sym,
                "token": str(info.get("token", "")),
                "expiry": exp_iso,
                "expiry_label": exp_d.strftime("%d-%b-%Y").upper(),
                "dte": dte,
                "option_type": op_type,
                "strike": strike,
                "lot_size": lot_size,
            })

    selected.sort(key=lambda x: (x["dte"], x["option_type"], x["strike"]))
    return expiry_strs, selected, lot_size


def _fetch_futures_snapshot(api: Any, spot: float) -> List[Dict[str, Any]]:
    """Fetches near & next month NIFTY futures quotes via SmartAPI (strictly sorted by expiry ascending)."""
    import re
    futures_out: List[Dict[str, Any]] = []
    if not api:
        return futures_out
    try:
        today = datetime.date.today()
        res_scrip = api.searchScrip(exchange="NFO", searchscrip="NIFTY")
        futs = []
        if res_scrip.get("status") and res_scrip.get("data"):
            for x in res_scrip["data"]:
                tsym = x.get("tradingsymbol", "")
                tok = str(x.get("symboltoken", ""))
                if not tok or " " in tok:
                    continue
                m = re.match(r"^NIFTY(\d{2}[A-Z]{3}\d{2})FUT$", tsym)
                if m:
                    try:
                        exp_d = datetime.datetime.strptime(m.group(1), "%d%b%y").date()
                        if exp_d >= today:
                            futs.append({"symbol": tsym, "token": tok, "exp_d": exp_d})
                    except Exception:
                        pass
        futs.sort(key=lambda item: item["exp_d"])
        futs = futs[:3]
        if futs:
            tok_order = {f["token"]: idx for idx, f in enumerate(futs)}
            mkt = api.getMarketData("FULL", {"NFO": [f["token"] for f in futs]})
            if mkt.get("status") and mkt.get("data", {}).get("fetched"):
                for it in mkt["data"]["fetched"]:
                    ltp = float(it.get("ltp") or 0.0)
                    close_prev = float(it.get("close") or ltp)
                    oi = int(it.get("opnInterest") or 0)
                    vol = int(it.get("tradeVolume") or 0)
                    tok = str(it.get("symbolToken", ""))
                    futures_out.append({
                        "symbol": it.get("tradingSymbol", ""),
                        "token": tok,
                        "_order": tok_order.get(tok, 99),
                        "ltp": round(ltp, 2),
                        "prev_close": round(close_prev, 2),
                        "change_pts": round(ltp - close_prev, 2),
                        "basis_pts": round(ltp - spot, 2),
                        "oi": oi,
                        "volume": vol,
                    })
                futures_out.sort(key=lambda item: item.get("_order", 99))
    except Exception as exc:
        print(f"[StrategyTerminal] Futures fetch warning: {exc}")
    return futures_out


def _fallback_options_from_matches(contracts: List[Dict[str, Any]]) -> Dict[str, Dict[str, Any]]:
    """Provides offline LTP fallback from latest_matches.json when market/broker is offline."""
    fallback_ltps: Dict[str, float] = {}
    if LATEST_MATCHES_FILE.exists():
        try:
            with open(LATEST_MATCHES_FILE, "r") as f:
                data = json.load(f)
                for m in data.get("matches", []):
                    sym = m.get("symbol")
                    if sym and m.get("ltp"):
                        fallback_ltps[sym] = float(m["ltp"])
        except Exception:
            pass
    quotes: Dict[str, Dict[str, Any]] = {}
    for c in contracts:
        sym = c["symbol"]
        if sym in fallback_ltps:
            quotes[sym] = {"ltp": fallback_ltps[sym], "oi": 0, "volume": 0}
    return quotes


def _fetch_live_chain_quotes(contracts: List[Dict[str, Any]]) -> Tuple[Dict[str, Dict[str, Any]], str]:
    """Fetches live LTP, OI, and Volume across positional & far-dated tokens in 50-token batches."""
    quotes: Dict[str, Dict[str, Any]] = {}
    api = smart_client.smart_api if smart_client.is_connected else None
    if not api or not contracts:
        return _fallback_options_from_matches(contracts), "Cached / Pattern Fallback"

    tokens = [c["token"] for c in contracts if c.get("token")]
    tok_to_sym = {c["token"]: c["symbol"] for c in contracts if c.get("token")}

    chunk_size = 50
    for idx in range(0, len(tokens), chunk_size):
        chunk = tokens[idx: idx + chunk_size]
        try:
            res = api.getMarketData("FULL", {"NFO": chunk})
            if res.get("status") and res.get("data", {}).get("fetched"):
                for it in res["data"]["fetched"]:
                    tok = str(it.get("symbolToken", ""))
                    sym = tok_to_sym.get(tok) or it.get("tradingSymbol", "")
                    ltp = float(it.get("ltp") or 0.0)
                    if ltp <= 0:
                        ltp = float(it.get("close") or 0.0)
                    quotes[sym] = {
                        "ltp": round(ltp, 2),
                        "oi": int(it.get("opnInterest") or 0),
                        "volume": int(it.get("tradeVolume") or 0),
                    }
        except Exception as exc:
            print(f"[StrategyTerminal] Batch quote chunk error: {exc}")
        if idx + chunk_size < len(tokens):
            time.sleep(0.32)

    if not quotes:
        return _fallback_options_from_matches(contracts), "Cached Fallback"
    return quotes, "Live SmartAPI Batch Chain"


def _estimate_theoretical_ltp(spot: float, strike: int, op_type: str, dte: int, vix: float) -> float:
    """Black-Scholes theoretical OTM price fallback ONLY when an exchange quote is unavailable offline."""
    if spot <= 0 or strike <= 0:
        return 0.0
    t = max(1, dte) / 365.0
    sigma = max(10.0, vix) / 100.0
    r = 0.065
    try:
        d1 = (math.log(spot / strike) + (r + 0.5 * sigma * sigma) * t) / (sigma * math.sqrt(t))
        d2 = d1 - sigma * math.sqrt(t)
        if op_type == "CE":
            val = spot * norm_cdf(d1) - strike * math.exp(-r * t) * norm_cdf(d2)
        else:
            val = strike * math.exp(-r * t) * norm_cdf(-d2) - spot * norm_cdf(-d1)
        return round(max(1.0, val), 2)
    except Exception:
        return 5.0


def _calculate_max_pain(chain: List[Dict[str, Any]], spot: float) -> int:
    strikes = sorted({row["strike"] for row in chain})
    if not strikes:
        return int(round(spot / 100.0) * 100)
    min_pain = float("inf")
    mp_strike = strikes[0]
    for test_k in strikes:
        pain = 0
        for o in chain:
            if o["option_type"] == "CE" and test_k > o["strike"]:
                pain += (test_k - o["strike"]) * o["oi"]
            elif o["option_type"] == "PE" and test_k < o["strike"]:
                pain += (o["strike"] - test_k) * o["oi"]
        if pain < min_pain:
            min_pain = pain
            mp_strike = test_k
    return int(mp_strike)


def _find_closest_strike(
    chain: List[Dict[str, Any]],
    op_type: str,
    target_k: float,
    min_ltp: float = 1.0,
) -> Optional[Dict[str, Any]]:
    candidates = [o for o in chain if o["option_type"] == op_type and o["ltp"] >= min_ltp]
    if not candidates:
        candidates = [o for o in chain if o["option_type"] == op_type and o["ltp"] > 0]
    if not candidates:
        return None
    return min(candidates, key=lambda o: abs(o["strike"] - target_k))


def _score_setup(
    setup: Dict[str, Any],
    spot: float,
    vix: float,
    lot_size: int,
    regime_ctx: Dict[str, Any],
) -> Dict[str, Any]:
    """Computes BS POP %, Annualized & Stacked Yield, Composite Edge Score, and Regime tag."""
    dte = max(1, int(setup["dte"]))
    net_pts = float(setup["net_pts"])
    est_margin = max(1000.0, float(setup["est_margin"]))
    lower_be = setup.get("lower_be")
    upper_be = setup.get("upper_be")

    pop = calc_strategy_pop(spot, lower_be, upper_be, dte, vix)
    credit_inr = round(net_pts * lot_size, 2)
    ann_yield = round((credit_inr / est_margin) * (365.0 / dte) * 100.0, 1)
    stacked_yield = round(ann_yield + 6.2, 1)

    is_defined_risk = bool(setup.get("defined_risk"))
    has_unhedged_calls = bool(setup.get("has_unhedged_calls"))
    call_veto_active = bool(regime_ctx.get("veto_naked_calls"))
    quad_id = regime_ctx.get("quad_id", "Q1")

    raw_score = (pop * 0.62) + min(25.0, ann_yield * 1.4) + (10.0 if is_defined_risk else 3.0)

    regime_status = "REGIME_ALIGNED"
    regime_note = "Aligned with Microstructure & FII Flow"

    if call_veto_active and has_unhedged_calls:
        raw_score -= 10.0
        regime_status = "SQUEEZE_CAUTION"
        regime_note = "FII Short Squeeze Fuel Active: Convert to Iron Condor or Widen Calls >= +14.5% OTM"
    elif is_defined_risk and (call_veto_active or quad_id in ("Q2", "Q4")):
        raw_score += 4.0
        regime_status = "DEFINED_RISK_FAVORED"
        regime_note = "Defined-Risk Wing Protected Against FII Short-Covering / GEX Friction"
    elif quad_id in ("Q1", "Q3"):
        raw_score += 2.0

    edge_score = int(min(99, max(45, round(raw_score))))
    tier = "S-Tier" if edge_score >= 82 else ("A-Tier" if edge_score >= 68 else "B-Tier")

    return {
        **setup,
        "pop_pct": pop,
        "credit_inr": credit_inr,
        "ann_yield_pct": ann_yield,
        "stacked_yield_pct": stacked_yield,
        "edge_score": edge_score,
        "tier": tier,
        "regime_status": regime_status,
        "regime_note": regime_note,
    }


def _build_positional_strategies(
    chains_by_expiry: Dict[str, List[Dict[str, Any]]],
    expiries_meta: List[Dict[str, Any]],
    spot: float,
    vix: float,
    lot_size: int,
    regime_ctx: Dict[str, Any],
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Generates ranked Positional Monthly (20-85 DTE) and Far-DTE Quarterly/LEAPS
    (90-400 DTE: Mar '27, Jun '27, Dec '27) option-selling structures.
    """
    monthly_raw: List[Dict[str, Any]] = []
    far_raw: List[Dict[str, Any]] = []

    monthly_exps = [e for e in expiries_meta if 15 <= e["dte"] <= 88]
    far_exps = [e for e in expiries_meta if e["dte"] > 88]

    # 1. POSITIONAL MONTHLY SETUPS (20 - 85 DTE)
    front_mo = monthly_exps[0] if monthly_exps else (expiries_meta[0] if expiries_meta else None)
    next_mo = monthly_exps[1] if len(monthly_exps) > 1 else front_mo

    if front_mo:
        exp = front_mo["expiry"]
        dte = front_mo["dte"]
        lbl = front_mo["label"]
        chain = chains_by_expiry.get(exp, [])

        # Monthly #1: OI-Anchored Wide Iron Condor
        p_sell = _find_closest_strike(chain, "PE", spot * 0.90)
        p_buy = _find_closest_strike(chain, "PE", spot * 0.85)
        c_sell = _find_closest_strike(chain, "CE", spot * 1.105)
        c_buy = _find_closest_strike(chain, "CE", spot * 1.155)
        if p_sell and p_buy and c_sell and c_buy and p_sell["strike"] > p_buy["strike"] and c_buy["strike"] > c_sell["strike"]:
            pts = (p_sell["ltp"] - p_buy["ltp"]) + (c_sell["ltp"] - c_buy["ltp"])
            if pts > 1.0:
                monthly_raw.append({
                    "id": f"mo_ic_{exp}",
                    "bucket": "MONTHLY",
                    "expiry": exp,
                    "expiry_label": lbl,
                    "dte": dte,
                    "title": f"{lbl} ({dte}d) Positional Wide Iron Condor",
                    "why": "Primary positional setup: caps FII short-squeeze call blowup while cutting margin ~60%",
                    "legs_text": f"Sell {p_sell['strike']:,} PE / Buy {p_buy['strike']:,} PE + Sell {c_sell['strike']:,} CE / Buy {c_buy['strike']:,} CE",
                    "legs": [
                        {"action": "SELL", "type": "PE", "strike": p_sell["strike"], "ltp": p_sell["ltp"], "symbol": p_sell["symbol"], "token": p_sell["token"], "expiry": exp},
                        {"action": "BUY", "type": "PE", "strike": p_buy["strike"], "ltp": p_buy["ltp"], "symbol": p_buy["symbol"], "token": p_buy["token"], "expiry": exp},
                        {"action": "SELL", "type": "CE", "strike": c_sell["strike"], "ltp": c_sell["ltp"], "symbol": c_sell["symbol"], "token": c_sell["token"], "expiry": exp},
                        {"action": "BUY", "type": "CE", "strike": c_buy["strike"], "ltp": c_buy["ltp"], "symbol": c_buy["symbol"], "token": c_buy["token"], "expiry": exp},
                    ],
                    "net_pts": round(pts, 2),
                    "est_margin": 48000,
                    "lower_be": round(p_sell["strike"] - pts, 0),
                    "upper_be": round(c_sell["strike"] + pts, 0),
                    "defined_risk": True,
                    "has_unhedged_calls": False,
                    "rule": "Exit @ 50% decay • Execute short legs first on Kite",
                })

        # Monthly #2: Deep-OTM Positional Strangle (~±10% to 14%)
        s_pe = _find_closest_strike(chain, "PE", spot * 0.90)
        s_ce = _find_closest_strike(chain, "CE", spot * 1.145 if regime_ctx.get("veto_naked_calls") else spot * 1.105)
        if s_pe and s_ce:
            pts = s_pe["ltp"] + s_ce["ltp"]
            monthly_raw.append({
                "id": f"mo_str_{exp}",
                "bucket": "MONTHLY",
                "expiry": exp,
                "expiry_label": lbl,
                "dte": dte,
                "title": f"{lbl} ({dte}d) Positional Deep-OTM Strangle",
                "why": "95%+ POP theta harvest on Liquid ETF collateral (calls shifted to +14.5% when FII short trap active)",
                "legs_text": f"Sell {s_pe['strike']:,} PE (₹{s_pe['ltp']:.2f}) + Sell {s_ce['strike']:,} CE (₹{s_ce['ltp']:.2f})",
                "legs": [
                    {"action": "SELL", "type": "PE", "strike": s_pe["strike"], "ltp": s_pe["ltp"], "symbol": s_pe["symbol"], "token": s_pe["token"], "expiry": exp},
                    {"action": "SELL", "type": "CE", "strike": s_ce["strike"], "ltp": s_ce["ltp"], "symbol": s_ce["symbol"], "token": s_ce["token"], "expiry": exp},
                ],
                "net_pts": round(pts, 2),
                "est_margin": 120000,
                "lower_be": round(s_pe["strike"] - pts, 0),
                "upper_be": round(s_ce["strike"] + pts, 0),
                "defined_risk": False,
                "has_unhedged_calls": True,
                "rule": "Mandatory 2.0x leg stop-loss • Book @ 50% total decay",
            })

        # Monthly #3: Positional Put Floor Credit Spread (Bull Put)
        bp_sell = _find_closest_strike(chain, "PE", spot * 0.94)
        bp_buy = _find_closest_strike(chain, "PE", spot * 0.90)
        if bp_sell and bp_buy and bp_sell["strike"] > bp_buy["strike"] and bp_sell["ltp"] > bp_buy["ltp"]:
            pts = bp_sell["ltp"] - bp_buy["ltp"]
            monthly_raw.append({
                "id": f"mo_bp_{exp}",
                "bucket": "MONTHLY",
                "expiry": exp,
                "expiry_label": lbl,
                "dte": dte,
                "title": f"{lbl} ({dte}d) Put Wall Support Credit Spread",
                "why": "Directional theta income aligned with FII Cash accumulation (+₹1.30L Cr) and zero upside squeeze risk",
                "legs_text": f"Sell {bp_sell['strike']:,} PE (₹{bp_sell['ltp']:.2f}) / Buy {bp_buy['strike']:,} PE (₹{bp_buy['ltp']:.2f})",
                "legs": [
                    {"action": "SELL", "type": "PE", "strike": bp_sell["strike"], "ltp": bp_sell["ltp"], "symbol": bp_sell["symbol"], "token": bp_sell["token"], "expiry": exp},
                    {"action": "BUY", "type": "PE", "strike": bp_buy["strike"], "ltp": bp_buy["ltp"], "symbol": bp_buy["symbol"], "token": bp_buy["token"], "expiry": exp},
                ],
                "net_pts": round(pts, 2),
                "est_margin": 38000,
                "lower_be": round(bp_sell["strike"] - pts, 0),
                "upper_be": None,
                "defined_risk": True,
                "has_unhedged_calls": False,
                "rule": "Defined risk • Best vehicle when Naked Calls are vetoed",
            })

    if next_mo and next_mo != front_mo:
        exp = next_mo["expiry"]
        dte = next_mo["dte"]
        lbl = next_mo["label"]
        chain = chains_by_expiry.get(exp, [])
        p_s = _find_closest_strike(chain, "PE", spot * 0.90)
        p_b = _find_closest_strike(chain, "PE", spot * 0.84)
        c_s = _find_closest_strike(chain, "CE", spot * 1.085)
        c_b = _find_closest_strike(chain, "CE", spot * 1.125)
        if p_s and p_b and c_s and c_b and p_s["strike"] > p_b["strike"] and c_b["strike"] > c_s["strike"]:
            pts = (p_s["ltp"] - p_b["ltp"]) + (c_s["ltp"] - c_b["ltp"])
            if pts > 1.0:
                monthly_raw.append({
                    "id": f"mo_next_ic_{exp}",
                    "bucket": "MONTHLY",
                    "expiry": exp,
                    "expiry_label": lbl,
                    "dte": dte,
                    "title": f"{lbl} ({dte}d) Next-Month Cycle Iron Condor",
                    "why": "Prime 45–60 DTE linear theta cycle with defined-risk wings outside ±9%–12% boundaries",
                    "legs_text": f"Sell {p_s['strike']:,}/{c_s['strike']:,} • Buy {p_b['strike']:,}/{c_b['strike']:,} Wings",
                    "legs": [
                        {"action": "SELL", "type": "PE", "strike": p_s["strike"], "ltp": p_s["ltp"], "symbol": p_s["symbol"], "token": p_s["token"], "expiry": exp},
                        {"action": "BUY", "type": "PE", "strike": p_b["strike"], "ltp": p_b["ltp"], "symbol": p_b["symbol"], "token": p_b["token"], "expiry": exp},
                        {"action": "SELL", "type": "CE", "strike": c_s["strike"], "ltp": c_s["ltp"], "symbol": c_s["symbol"], "token": c_s["token"], "expiry": exp},
                        {"action": "BUY", "type": "CE", "strike": c_b["strike"], "ltp": c_b["ltp"], "symbol": c_b["symbol"], "token": c_b["token"], "expiry": exp},
                    ],
                    "net_pts": round(pts, 2),
                    "est_margin": 45000,
                    "lower_be": round(p_s["strike"] - pts, 0),
                    "upper_be": round(c_s["strike"] + pts, 0),
                    "defined_risk": True,
                    "has_unhedged_calls": False,
                    "rule": "Enter in linear 40–55 DTE decay sweet spot",
                })

    # 2. FAR-DTE QUARTERLY & LEAPS SETUPS (Mar 2027, Jun 2027, Dec 2027)
    mar_exp = next((e for e in far_exps if "MAR" in e["label"]), far_exps[0] if far_exps else None)
    jun_exp = next((e for e in far_exps if "JUN" in e["label"]), far_exps[1] if len(far_exps) > 1 else None)
    dec_far_exp = next((e for e in far_exps if "DEC" in e["label"]), far_exps[-1] if far_exps else None)

    if mar_exp:
        exp = mar_exp["expiry"]
        dte = mar_exp["dte"]
        lbl = mar_exp["label"]
        chain = chains_by_expiry.get(exp, [])

        # Far #1: Mar 2027 Quarterly Budget-Protected Wide Iron Condor
        p_s = _find_closest_strike(chain, "PE", max(16500, spot - 6500))
        p_b = _find_closest_strike(chain, "PE", max(15000, spot - 8500))
        c_s = _find_closest_strike(chain, "CE", min(32000, spot + 5800))
        c_b = _find_closest_strike(chain, "CE", min(33000, spot + 7500))
        if p_s and p_b and c_s and c_b and p_s["strike"] > p_b["strike"] and c_b["strike"] > c_s["strike"]:
            pts = (p_s["ltp"] - p_b["ltp"]) + (c_s["ltp"] - c_b["ltp"])
            if pts > 1.0:
                far_raw.append({
                    "id": f"far_mar_ic_{exp}",
                    "bucket": "FAR_DTE",
                    "expiry": exp,
                    "expiry_label": lbl,
                    "dte": dte,
                    "title": f"{lbl} ({dte}d) Quarterly Budget-Protected Condor",
                    "why": "#1 Risk-Adjusted Quarterly Setup: caps Union Budget (Feb 1) tail risk & cuts margin ~60%",
                    "legs_text": f"Sell {p_s['strike']:,}/{c_s['strike']:,} • Buy {p_b['strike']:,}/{c_b['strike']:,} Wings",
                    "legs": [
                        {"action": "SELL", "type": "PE", "strike": p_s["strike"], "ltp": p_s["ltp"], "symbol": p_s["symbol"], "token": p_s["token"], "expiry": exp},
                        {"action": "BUY", "type": "PE", "strike": p_b["strike"], "ltp": p_b["ltp"], "symbol": p_b["symbol"], "token": p_b["token"], "expiry": exp},
                        {"action": "SELL", "type": "CE", "strike": c_s["strike"], "ltp": c_s["ltp"], "symbol": c_s["symbol"], "token": c_s["token"], "expiry": exp},
                        {"action": "BUY", "type": "CE", "strike": c_b["strike"], "ltp": c_b["ltp"], "symbol": c_b["symbol"], "token": c_b["token"], "expiry": exp},
                    ],
                    "net_pts": round(pts, 2),
                    "est_margin": 45000,
                    "lower_be": round(p_s["strike"] - pts, 0),
                    "upper_be": round(c_s["strike"] + pts, 0),
                    "defined_risk": True,
                    "has_unhedged_calls": False,
                    "rule": "Sell short legs first on Kite, then wings • Hold through Budget vol",
                })

        # Far #2: Mar 2027 Deep-OTM ±7k Short Strangle
        s_pe = _find_closest_strike(chain, "PE", max(16500, spot - 7000))
        s_ce = _find_closest_strike(chain, "CE", min(33000, spot + 6500))
        if s_pe and s_ce:
            pts = s_pe["ltp"] + s_ce["ltp"]
            far_raw.append({
                "id": f"far_mar_str_{exp}",
                "bucket": "FAR_DTE",
                "expiry": exp,
                "expiry_label": lbl,
                "dte": dte,
                "title": f"{lbl} ({dte}d) Quarterly ±7k Deep Strangle",
                "why": "High absolute rupee credit across ±26% boundaries; pairs with 1-2-3 VIX-spike pyramid",
                "legs_text": f"Sell {s_pe['strike']:,} PE (₹{s_pe['ltp']:.2f}) + Sell {s_ce['strike']:,} CE (₹{s_ce['ltp']:.2f})",
                "legs": [
                    {"action": "SELL", "type": "PE", "strike": s_pe["strike"], "ltp": s_pe["ltp"], "symbol": s_pe["symbol"], "token": s_pe["token"], "expiry": exp},
                    {"action": "SELL", "type": "CE", "strike": s_ce["strike"], "ltp": s_ce["ltp"], "symbol": s_ce["symbol"], "token": s_ce["token"], "expiry": exp},
                ],
                "net_pts": round(pts, 2),
                "est_margin": 125000,
                "lower_be": round(s_pe["strike"] - pts, 0),
                "upper_be": round(s_ce["strike"] + pts, 0),
                "defined_risk": False,
                "has_unhedged_calls": True,
                "rule": "Add Bullet 2 only if leg doubles on VIX spike & Spot inside 23k–28k",
            })

    if jun_exp and jun_exp != mar_exp:
        exp = jun_exp["expiry"]
        dte = jun_exp["dte"]
        lbl = jun_exp["label"]
        chain = chains_by_expiry.get(exp, [])

        # Far #3: Jun 2027 Half-Yearly Deep Condor / Strangle
        p_s = _find_closest_strike(chain, "PE", max(17500, spot - 6500))
        p_b = _find_closest_strike(chain, "PE", max(15500, spot - 8500))
        c_s = _find_closest_strike(chain, "CE", min(32000, spot + 6000))
        c_b = _find_closest_strike(chain, "CE", min(33000, spot + 7500))
        if p_s and p_b and c_s and c_b and p_s["strike"] > p_b["strike"] and c_b["strike"] > c_s["strike"]:
            pts = (p_s["ltp"] - p_b["ltp"]) + (c_s["ltp"] - c_b["ltp"])
            if pts > 1.0:
                far_raw.append({
                    "id": f"far_jun_ic_{exp}",
                    "bucket": "FAR_DTE",
                    "expiry": exp,
                    "expiry_label": lbl,
                    "dte": dte,
                    "title": f"{lbl} ({dte}d) Half-Yearly Vega Iron Condor",
                    "why": "Captures 200-day Vega premium with strict wing caps against 'The Vega Trap' spikes",
                    "legs_text": f"Sell {p_s['strike']:,}/{c_s['strike']:,} • Buy {p_b['strike']:,}/{c_b['strike']:,} Wings",
                    "legs": [
                        {"action": "SELL", "type": "PE", "strike": p_s["strike"], "ltp": p_s["ltp"], "symbol": p_s["symbol"], "token": p_s["token"], "expiry": exp},
                        {"action": "BUY", "type": "PE", "strike": p_b["strike"], "ltp": p_b["ltp"], "symbol": p_b["symbol"], "token": p_b["token"], "expiry": exp},
                        {"action": "SELL", "type": "CE", "strike": c_s["strike"], "ltp": c_s["ltp"], "symbol": c_s["symbol"], "token": c_s["token"], "expiry": exp},
                        {"action": "BUY", "type": "CE", "strike": c_b["strike"], "ltp": c_b["ltp"], "symbol": c_b["symbol"], "token": c_b["token"], "expiry": exp},
                    ],
                    "net_pts": round(pts, 2),
                    "est_margin": 50000,
                    "lower_be": round(p_s["strike"] - pts, 0),
                    "upper_be": round(c_s["strike"] + pts, 0),
                    "defined_risk": True,
                    "has_unhedged_calls": False,
                    "rule": "Deploy in tranches (keep 50% collateral free for VIX > 19 spikes)",
                })

        # Far #4: Jun 2027 Deep Strangle
        j_pe = _find_closest_strike(chain, "PE", max(18000, spot - 7000))
        j_ce = _find_closest_strike(chain, "CE", min(33000, spot + 7000))
        if j_pe and j_ce:
            pts = j_pe["ltp"] + j_ce["ltp"]
            far_raw.append({
                "id": f"far_jun_str_{exp}",
                "bucket": "FAR_DTE",
                "expiry": exp,
                "expiry_label": lbl,
                "dte": dte,
                "title": f"{lbl} ({dte}d) Half-Yearly Deep Strangle",
                "why": "200+ DTE positional Vega harvest across deep boundaries; limit orders mandatory",
                "legs_text": f"Sell {j_pe['strike']:,} PE (₹{j_pe['ltp']:.2f}) + Sell {j_ce['strike']:,} CE (₹{j_ce['ltp']:.2f})",
                "legs": [
                    {"action": "SELL", "type": "PE", "strike": j_pe["strike"], "ltp": j_pe["ltp"], "symbol": j_pe["symbol"], "token": j_pe["token"], "expiry": exp},
                    {"action": "SELL", "type": "CE", "strike": j_ce["strike"], "ltp": j_ce['ltp'], "symbol": j_ce["symbol"], "token": j_ce["token"], "expiry": exp},
                ],
                "net_pts": round(pts, 2),
                "est_margin": 125000,
                "lower_be": round(j_pe["strike"] - pts, 0),
                "upper_be": round(j_ce["strike"] + pts, 0),
                "defined_risk": False,
                "has_unhedged_calls": True,
                "rule": "Vega Trap Guard: Deploy only 50% size now, scale if VIX spikes +4 pts",
            })

    if dec_far_exp and dec_far_exp != jun_exp:
        exp = dec_far_exp["expiry"]
        dte = dec_far_exp["dte"]
        lbl = dec_far_exp["label"]
        chain = chains_by_expiry.get(exp, [])

        # Far #5: Dec 2027 Annual LEAPS Iron Condor
        p_s = _find_closest_strike(chain, "PE", max(19000, spot - 5500))
        p_b = _find_closest_strike(chain, "PE", max(17000, spot - 7500))
        c_s = _find_closest_strike(chain, "CE", min(31500, spot + 6000))
        c_b = _find_closest_strike(chain, "CE", min(33000, spot + 7500))
        if p_s and p_b and c_s and c_b and p_s["strike"] > p_b["strike"] and c_b["strike"] > c_s["strike"]:
            pts = (p_s["ltp"] - p_b["ltp"]) + (c_s["ltp"] - c_b["ltp"])
            if pts > 1.0:
                far_raw.append({
                    "id": f"far_dec_ic_{exp}",
                    "bucket": "FAR_DTE",
                    "expiry": exp,
                    "expiry_label": lbl,
                    "dte": dte,
                    "title": f"{lbl} ({dte}d) Annual LEAPS Condor",
                    "why": "High annualized yield on defined margin without 390-day naked Vega blowup risk",
                    "legs_text": f"Sell {p_s['strike']:,}/{c_s['strike']:,} • Buy {p_b['strike']:,}/{c_b['strike']:,} Wings",
                    "legs": [
                        {"action": "SELL", "type": "PE", "strike": p_s["strike"], "ltp": p_s["ltp"], "symbol": p_s["symbol"], "token": p_s["token"], "expiry": exp},
                        {"action": "BUY", "type": "PE", "strike": p_b["strike"], "ltp": p_b["ltp"], "symbol": p_b["symbol"], "token": p_b["token"], "expiry": exp},
                        {"action": "SELL", "type": "CE", "strike": c_s["strike"], "ltp": c_s["ltp"], "symbol": c_s["symbol"], "token": c_s["token"], "expiry": exp},
                        {"action": "BUY", "type": "CE", "strike": c_b["strike"], "ltp": c_b["ltp"], "symbol": c_b["symbol"], "token": c_b["token"], "expiry": exp},
                    ],
                    "net_pts": round(pts, 2),
                    "est_margin": 55000,
                    "lower_be": round(p_s["strike"] - pts, 0),
                    "upper_be": round(c_s["strike"] + pts, 0),
                    "defined_risk": True,
                    "has_unhedged_calls": False,
                    "rule": "Exit @ 50% max profit once DTE < 150 • Limit orders only",
                })

        # Far #6: Diagonal Put Calendar (Buy Dec '27 18k PE tail shield vs Sell Mar '27 21k PE)
        if mar_exp:
            mar_chain = chains_by_expiry.get(mar_exp["expiry"], [])
            long_shield = _find_closest_strike(chain, "PE", 18000)
            short_mar_pe = _find_closest_strike(mar_chain, "PE", 21000)
            if long_shield and short_mar_pe:
                net_debit = round(long_shield["ltp"] - short_mar_pe["ltp"], 2)
                far_raw.append({
                    "id": f"far_diag_cal_{mar_exp['expiry']}",
                    "bucket": "FAR_DTE",
                    "expiry": mar_exp["expiry"],
                    "expiry_label": f"{mar_exp['label']} / {lbl}",
                    "dte": mar_exp["dte"],
                    "title": f"Diagonal Put Calendar (Mar '27 vs Dec '27)",
                    "why": "Own Dec '27 crash insurance funded by rolling quarterly Mar '27 short puts (tail-risk hedged)",
                    "legs_text": f"Buy {lbl} {long_shield['strike']:,} PE (₹{long_shield['ltp']:.2f}) • Sell {mar_exp['label']} {short_mar_pe['strike']:,} PE (₹{short_mar_pe['ltp']:.2f})",
                    "legs": [
                        {"action": "BUY", "type": "PE", "strike": long_shield["strike"], "ltp": long_shield["ltp"], "symbol": long_shield["symbol"], "token": long_shield["token"], "expiry": exp},
                        {"action": "SELL", "type": "PE", "strike": short_mar_pe["strike"], "ltp": short_mar_pe["ltp"], "symbol": short_mar_pe["symbol"], "token": short_mar_pe["token"], "expiry": mar_exp["expiry"]},
                    ],
                    "net_pts": round(short_mar_pe["ltp"], 2),
                    "est_margin": 42000,
                    "lower_be": round(short_mar_pe["strike"] - short_mar_pe["ltp"], 0),
                    "upper_be": None,
                    "defined_risk": True,
                    "has_unhedged_calls": False,
                    "rule": f"Net setup debit ₹{abs(net_debit) * lot_size:,.0f}/lot (roll short put 2-3x against Dec '27 tail shield)" if net_debit > 0 else f"Net setup credit +₹{abs(net_debit) * lot_size:,.0f}/lot",
                })

    scored_monthly = [_score_setup(s, spot, vix, lot_size, regime_ctx) for s in monthly_raw]
    scored_far = [_score_setup(s, spot, vix, lot_size, regime_ctx) for s in far_raw]

    scored_monthly.sort(key=lambda x: x["edge_score"], reverse=True)
    scored_far.sort(key=lambda x: x["edge_score"], reverse=True)

    return scored_monthly[:4], scored_far[:6]


def get_strategy_terminal_data(force_sync: bool = False) -> Dict[str, Any]:
    """Builds or returns the full Positional Strategy & Far-DTE Terminal payload."""
    if not force_sync and CACHE_FILE.exists():
        try:
            age = time.time() - CACHE_FILE.stat().st_mtime
            if age < CACHE_TTL_SECONDS:
                with open(CACHE_FILE, "r", encoding="utf-8") as f:
                    return json.load(f)
        except Exception:
            pass

    with _sync_lock:
        # 1. Spot & VIX
        spot = smart_client.get_spot_price()
        vix = smart_client.get_vix_price()
        if spot <= 0 and RADAR_JSON_PATH.exists():
            try:
                with open(RADAR_JSON_PATH, "r") as f:
                    rj = json.load(f)
                    spot = float(rj.get("Spot", 0.0))
                    vix = float(rj.get("India VIX", 0.0))
            except Exception:
                pass
        if spot <= 0:
            spot = 25670.0
        if vix <= 0:
            vix = 15.3

        # 2. Microstructure & Participant Context (soft import, no circularity)
        import participant_service
        import microstructure_service

        participant_oi = participant_service.get_latest_participant_record()
        fii_data = participant_oi.get("fii", {})
        fii_ls = float(fii_data.get("ls_ratio_pct", 24.58))
        fii_diag = participant_oi.get("fii_strategy_diagnosis", {})

        radar_latest = microstructure_service.get_latest_radar_record()
        replay = microstructure_service.load_replay_data()
        quad_analysis = microstructure_service.compute_quadrant_analysis(radar_latest, replay, participant_oi=participant_oi)
        quad_id = quad_analysis.get("prevailing_quadrant_id", "Q2")

        regime_ctx = {
            "quad_id": quad_id,
            "quad_label": quad_analysis.get("prevailing_quadrant", {}).get("name", quad_id),
            "ntsi_score": quad_analysis.get("ntsi_score", 55.0),
            "net_gex_cr": quad_analysis.get("net_gex_crores", 0.0),
            "fii_ls_pct": fii_ls,
            "veto_naked_calls": fii_ls <= 25.0 or "VETO NAKED CALL" in str(radar_latest.get("Master Executive Directive", "")).upper(),
            "fii_verdict": fii_diag.get("verdict_badge", "PORTABLE ALPHA + STRATEGIC HEDGE"),
        }

        # 3. Collect contracts & fetch live quotes + futures
        expiry_strs, contracts, lot_size = _collect_positional_contracts(spot)
        quotes_map, data_source = _fetch_live_chain_quotes(contracts)
        api = smart_client.smart_api if smart_client.is_connected else None
        futures = _fetch_futures_snapshot(api, spot)

        if not futures and radar_latest:
            try:
                fut_ltp = float(radar_latest.get("Futures", spot + 45.0))
                basis = float(str(radar_latest.get("Futures Basis (pts)", "45.0")).replace("+", ""))
                futures = [{
                    "symbol": str(radar_latest.get("Futures Contract", "NIFTY_FUT")),
                    "token": "",
                    "ltp": round(fut_ltp, 2),
                    "prev_close": round(fut_ltp, 2),
                    "change_pts": 0.0,
                    "basis_pts": round(basis, 2),
                    "oi": int(radar_latest.get("Futures OI", 0)),
                    "volume": 0,
                }]
            except Exception:
                pass

        # 4. Assemble per-expiry option chains
        chains_by_expiry: Dict[str, List[Dict[str, Any]]] = {}
        expiries_meta: List[Dict[str, Any]] = []
        seen_exps: Dict[str, Dict[str, Any]] = {}

        for c in contracts:
            exp = c["expiry"]
            sym = c["symbol"]
            q = quotes_map.get(sym, {})
            ltp = float(q.get("ltp") or 0.0)
            oi = int(q.get("oi") or 0)
            vol = int(q.get("volume") or 0)
            is_theoretical = False

            if ltp <= 0:
                ltp = _estimate_theoretical_ltp(spot, c["strike"], c["option_type"], c["dte"], vix)
                is_theoretical = True

            dist_pts = int(c["strike"] - round(spot))
            dist_pct = round(((c["strike"] - spot) / spot) * 100.0, 2)
            leg_pop = (
                calc_strategy_pop(spot, c["strike"] - ltp, None, c["dte"], vix)
                if c["option_type"] == "PE"
                else calc_strategy_pop(spot, None, c["strike"] + ltp, c["dte"], vix)
            )
            min_oi = 500 if c["dte"] > 150 else 1500
            min_vol = 100 if c["dte"] > 150 else 200
            liq_ok = (oi >= min_oi and vol >= min_vol)

            row = {
                **c,
                "ltp": round(ltp, 2),
                "oi": oi,
                "volume": vol,
                "traded_lots": int(round(vol / max(1, lot_size))) if vol >= lot_size else vol,
                "dist_pts": dist_pts,
                "dist_pct": dist_pct,
                "credit_per_lot": round(ltp * lot_size, 2),
                "leg_pop": leg_pop,
                "liquidity_status": "Tradable" if liq_ok else ("Theoretical" if is_theoretical else "Thin / Limit Only"),
                "is_theoretical": is_theoretical,
            }
            chains_by_expiry.setdefault(exp, []).append(row)
            if exp not in seen_exps:
                seen_exps[exp] = {
                    "expiry": exp,
                    "label": c["expiry_label"],
                    "dte": c["dte"],
                    "horizon": "MONTHLY_POS" if c["dte"] <= 88 else ("QUARTERLY_FAR" if c["dte"] <= 230 else "LEAPS_FAR"),
                }

        # Compute expiry summary analytics (PCR, Max Pain, 1-SD cone, OI walls)
        for exp, meta in seen_exps.items():
            ch = chains_by_expiry.get(exp, [])
            calls = [o for o in ch if o["option_type"] == "CE"]
            puts = [o for o in ch if o["option_type"] == "PE"]
            ce_oi = sum(o["oi"] for o in calls)
            pe_oi = sum(o["oi"] for o in puts)
            pcr = round(pe_oi / max(1, ce_oi), 2) if ce_oi > 0 else 1.0
            max_pain = _calculate_max_pain(ch, spot)
            top_ce = max(calls, key=lambda o: o["oi"], default=None)
            top_pe = max(puts, key=lambda o: o["oi"], default=None)
            sd_move = round(spot * (vix / 100.0) * math.sqrt(max(1, meta["dte"]) / 365.0), 0)

            expiries_meta.append({
                **meta,
                "pcr": pcr,
                "max_pain": max_pain,
                "call_wall": top_ce["strike"] if top_ce else int(round(spot * 1.05 / 500) * 500),
                "put_wall": top_pe["strike"] if top_pe else int(round(spot * 0.95 / 500) * 500),
                "sd_move": int(sd_move),
                "sd_low": int(spot - sd_move),
                "sd_high": int(spot + sd_move),
                "contract_count": len(ch),
            })

        expiries_meta.sort(key=lambda x: x["dte"])

        # 5. VRP & Technicals + Strategy Recommendations
        technicals = compute_vrp_and_technicals(spot, vix)
        monthly_setups, far_dte_setups = _build_positional_strategies(
            chains_by_expiry, expiries_meta, spot, vix, lot_size, regime_ctx
        )

        # Build sample OI wall bars per expiry for the chart (12 strikes around spot)
        oi_charts_by_expiry: Dict[str, List[Dict[str, Any]]] = {}
        for exp, ch in chains_by_expiry.items():
            strike_map: Dict[int, Dict[str, int]] = {}
            for o in ch:
                if abs(o["strike"] - spot) <= 4500:
                    entry = strike_map.setdefault(o["strike"], {"strike": o["strike"], "ce_oi": 0, "pe_oi": 0})
                    if o["option_type"] == "CE":
                        entry["ce_oi"] = o["oi"]
                    else:
                        entry["pe_oi"] = o["oi"]
            bars = sorted(strike_map.values(), key=lambda x: x["ce_oi"] + x["pe_oi"], reverse=True)[:12]
            bars.sort(key=lambda x: x["strike"])
            oi_charts_by_expiry[exp] = bars

        payload = {
            "sync_timestamp": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S IST"),
            "data_source": data_source,
            "spot": round(spot, 2),
            "vix": round(vix, 2),
            "lot_size": lot_size,
            "futures": futures,
            "technicals_vrp": technicals,
            "regime_context": regime_ctx,
            "participant_oi": participant_oi,
            "expiries": expiries_meta,
            "recommended_monthly": monthly_setups,
            "recommended_far_dte": far_dte_setups,
            "chains_by_expiry": chains_by_expiry,
            "oi_charts_by_expiry": oi_charts_by_expiry,
        }

        try:
            with open(CACHE_FILE, "w", encoding="utf-8") as f:
                json.dump(payload, f, indent=2)
        except Exception as exc:
            print(f"[StrategyTerminal] Cache save warning: {exc}")

        return payload
