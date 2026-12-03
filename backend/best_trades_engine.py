"""
Engine Top Picks: Positional Best Trades Ranker
----------------------------------------------
Modeled on `pattern_recognition`'s BestTradesView 100-point scoring framework,
specifically engineered for Positional OTM Option Selling across Monthly
(20-85 DTE), Quarterly (Mar/Jun 2027), and LEAPS (Sep/Dec 2027) contracts.

Scores every active scanned OTM contract across 4 institutional pillars (/100):
  1. Multi-Pattern & Timeframe Confluence (up to 32 pts)
  2. Positional Horizon, OTM Cushion & Black-Scholes POP (up to 24 pts)
  3. Proximity & Signal Freshness (up to 24 pts)
  4. Microstructure Regime & FII Paradox Alignment (up to 20 pts)
"""

import json
import datetime
from typing import Any, Dict, List, Optional

import pandas as pd

import config
from strategy_terminal_service import calc_strategy_pop, compute_vrp_and_technicals

LATEST_MATCHES_FILE = config.DATA_DIR / "latest_matches.json"

_PATTERN_SHORT_LABELS = {
    "Dhurandar": "Dhurandar Support",
    "Bollinger Band Reversal": "BB(20,2) Reversal",
    "RSI-Ichimoku Reversal": "RSI-Ichimoku",
    "Tenkan Crossover": "Tenkan Cross",
}


def _parse_iso_date(date_str: str) -> Optional[datetime.date]:
    if not date_str:
        return None
    s = str(date_str).strip()[:10]
    try:
        return datetime.date.fromisoformat(s)
    except Exception:
        return None


def _get_horizon_bucket(dte: int) -> str:
    if dte < 20:
        return "SHORT_TERM"
    if dte <= 88:
        return "MONTHLY_POS"
    if dte <= 230:
        return "QUARTERLY_FAR"
    return "LEAPS_FAR"


def _extract_trigger_level(sig: Dict[str, Any]) -> float:
    for key in ("l1", "disc1", "disc_level", "tenkan", "band_level"):
        val = sig.get(key)
        if val is not None:
            try:
                f = float(val)
                if f > 0:
                    return round(f, 2)
            except (TypeError, ValueError):
                pass
    return 0.0


def evaluate_best_option_trades(
    horizon_filter: str = "ALL",
) -> Dict[str, Any]:
    """
    Scores and shortlists the highest-conviction positional OTM option-selling
    opportunities detected by the pattern engines, anchored by live Spot, VIX,
    VRP, 4-Quadrant Matrix, and FII Paradox telemetry.
    """
    today = datetime.date.today()
    spot = 25670.0
    vix = 15.3
    scan_time = ""
    raw_matches: List[Dict[str, Any]] = []

    if LATEST_MATCHES_FILE.exists():
        try:
            with open(LATEST_MATCHES_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
                spot = float(data.get("spot_price") or spot)
                vix = float(data.get("vix_price") or vix)
                scan_time = str(data.get("scan_time") or "")
                raw_matches = data.get("matches") or []
        except Exception as exc:
            print(f"[BestTrades] Match load error: {exc}")

    # Incorporate Microstructure, VRP & FII Paradox context
    import participant_service
    import microstructure_service

    participant_oi = participant_service.get_latest_participant_record()
    fii_ls = float((participant_oi.get("fii") or {}).get("ls_ratio_pct", 24.58))
    radar_latest = microstructure_service.get_latest_radar_record()
    replay = microstructure_service.load_replay_data()
    quad_analysis = microstructure_service.compute_quadrant_analysis(radar_latest, replay, participant_oi=participant_oi)
    quad_id = quad_analysis.get("prevailing_quadrant_id", "Q2")

    if spot <= 0 and radar_latest.get("Spot"):
        spot = float(radar_latest.get("Spot", 25670.0))
    if vix <= 0 and radar_latest.get("India VIX"):
        vix = float(radar_latest.get("India VIX", 15.3))

    veto_naked_calls = fii_ls <= 25.0 or "VETO NAKED CALL" in str(radar_latest.get("Master Executive Directive", "")).upper()
    vrp_info = compute_vrp_and_technicals(spot, vix)
    vrp_edge = vrp_info.get("vrp_status") == "SELLER_EDGE"

    # Group raw matches by option symbol
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    for m in raw_matches:
        opt_type = m.get("option_type")
        if opt_type not in ("CE", "PE"):
            continue
        sym = m.get("symbol", "")
        if not sym:
            continue
        grouped.setdefault(sym, []).append(m)

    top_trades: List[Dict[str, Any]] = []

    for sym, sigs in grouped.items():
        sample = sigs[0]
        opt_type = sample.get("option_type", "")
        strike = int(sample.get("strike") or 0)
        exp_str = str(sample.get("expiry") or "")
        exp_dt = _parse_iso_date(exp_str)
        if not exp_dt or strike <= 0:
            continue

        dte = (exp_dt - today).days
        if dte < 1:
            continue

        horizon_bucket = _get_horizon_bucket(dte)
        if horizon_filter == "POSITIONAL" and dte < 20:
            continue
        if horizon_filter in ("MONTHLY_POS", "QUARTERLY_FAR", "LEAPS_FAR", "SHORT_TERM") and horizon_bucket != horizon_filter:
            continue

        # Strict OTM check against latest Spot
        if opt_type == "CE":
            otm_pct = round(((strike - spot) / spot) * 100.0, 2)
        else:
            otm_pct = round(((spot - strike) / spot) * 100.0, 2)
        if otm_pct <= 0.5:
            continue

        # Freshness / recency filter
        sig_dates = [_parse_iso_date(str(s.get("date") or s.get("trigger_date") or s.get("c3_date") or "")) for s in sigs]
        valid_dates = [d for d in sig_dates if d is not None]
        newest_dt = max(valid_dates) if valid_dates else today
        age_days = max(0, (today - newest_dt).days)

        # Anchor rule (avoid stale floating noise > 25 days old unless positional monthly/weekly active base)
        timeframes = sorted({str(s.get("timeframe", "")) for s in sigs if s.get("timeframe")})
        aligned_patterns = []
        for s in sigs:
            p = str(s.get("pattern", ""))
            if p and p not in aligned_patterns:
                aligned_patterns.append(p)

        has_positional_tf = any(tf in ("1d", "weekly", "monthly") for tf in timeframes)
        any_near_zone = any(s.get("proximity") in ("Near L1", "Near Disc1") for s in sigs)

        if len(aligned_patterns) == 1 and not any_near_zone and not has_positional_tf and age_days > 4:
            continue

        ltp = max((float(s.get("ltp") or 0.0) for s in sigs), default=0.0)
        if ltp < 1.5:
            continue

        # Black-Scholes POP %
        pop_pct = (
            calc_strategy_pop(spot, strike - ltp, None, dte, vix)
            if opt_type == "PE"
            else calc_strategy_pop(spot, None, strike + ltp, dte, vix)
        )

        # -----------------------------------------------------------------
        # PILLAR 1: Multi-Pattern & Timeframe Confluence (0 - 32 pts)
        # -----------------------------------------------------------------
        n_pat = len(aligned_patterns)
        conf_pts = 11 if n_pat == 1 else (21 if n_pat == 2 else (28 if n_pat == 3 else 32))
        if len(timeframes) >= 2:
            conf_pts = min(32, conf_pts + 4)
        if any(tf in ("weekly", "monthly") for tf in timeframes):
            conf_pts = min(32, conf_pts + 4)
        elif "1d" in timeframes:
            conf_pts = min(32, conf_pts + 2)
        if "Dhurandar" in aligned_patterns and "Bollinger Band Reversal" in aligned_patterns:
            conf_pts = min(32, conf_pts + 4)

        # -----------------------------------------------------------------
        # PILLAR 2: Positional Horizon, OTM Cushion & POP % (0 - 24 pts)
        # -----------------------------------------------------------------
        if dte >= 85:
            dte_pts = 10  # Quarterly Mar '27 / Jun '27 / LEAPS Dec '27
        elif dte >= 25:
            dte_pts = 9   # Core Positional Monthly (Dec '26 - Feb '27)
        elif dte >= 15:
            dte_pts = 6
        else:
            dte_pts = 2   # Penalize sub-15 DTE gamma trades in positional engine

        if otm_pct >= 14.5:
            cushion_pts = 10
        elif otm_pct >= 9.5:
            cushion_pts = 8
        elif otm_pct >= 5.0:
            cushion_pts = 5
        else:
            cushion_pts = 2

        pop_bonus = 4 if pop_pct >= 92.0 else (2 if pop_pct >= 80.0 else 0)
        otm_pop_pts = min(24, dte_pts + cushion_pts + pop_bonus)

        # -----------------------------------------------------------------
        # PILLAR 3: Proximity & Signal Freshness (0 - 24 pts)
        # -----------------------------------------------------------------
        best_prox = "Normal"
        best_dist_pct: Optional[float] = None
        for s in sigs:
            px = s.get("proximity")
            if px == "Near L1":
                best_prox = "Near L1"
            elif px == "Near Disc1" and best_prox != "Near L1":
                best_prox = "Near Disc1"
            for dk in ("dist_l1_pct", "dist_disc1_pct", "distance_to_disc_pct"):
                dv = s.get(dk)
                if dv is not None:
                    try:
                        adf = abs(float(dv))
                        if best_dist_pct is None or adf < best_dist_pct:
                            best_dist_pct = round(adf, 2)
                    except (TypeError, ValueError):
                        pass

        prox_pts = 13 if best_prox == "Near L1" else (11 if best_prox == "Near Disc1" else (8 if (best_dist_pct is not None and best_dist_pct <= 5.0) else 4))
        fresh_pts = 11 if age_days <= 1 else (8 if age_days <= 3 else (5 if age_days <= 7 else 2))
        timing_pts = min(24, prox_pts + fresh_pts)

        # -----------------------------------------------------------------
        # PILLAR 4: Microstructure Regime & Seller Edge (0 - 20 pts)
        # -----------------------------------------------------------------
        regime_alignment = "NEUTRAL"
        regime_pts = 10

        has_bearish_reversal = any(s.get("direction") == "BEARISH" for s in sigs)
        has_dhurandar_base = any(s.get("pattern") == "Dhurandar" for s in sigs)

        if opt_type == "PE":
            if veto_naked_calls:
                regime_alignment = "ALIGNED"
                regime_pts = 17
            elif quad_id in ("Q1", "Q3"):
                regime_alignment = "ALIGNED"
                regime_pts = 15
            if has_bearish_reversal or has_dhurandar_base:
                regime_pts += 2
        else:  # CE
            if veto_naked_calls:
                if otm_pct >= 14.5:
                    regime_alignment = "SHIFTED_SAFE_WING"
                    regime_pts = 11
                else:
                    regime_alignment = "SQUEEZE_CAUTION"
                    regime_pts = 3
            elif quad_id in ("Q1", "Q3"):
                regime_alignment = "ALIGNED"
                regime_pts = 15

        if vrp_edge:
            regime_pts = min(20, regime_pts + 2)
        regime_pts = min(20, max(2, regime_pts))

        score = min(100, conf_pts + otm_pop_pts + timing_pts + regime_pts)
        if score < 45:
            continue

        tier = "S-Tier" if score >= 75 else ("A-Tier" if score >= 58 else "B-Tier")

        # Anchor primary signal for display fields
        prio = {"Dhurandar": 0, "Bollinger Band Reversal": 1, "RSI-Ichimoku Reversal": 2, "Tenkan Crossover": 3}
        primary_sig = sorted(
            sigs,
            key=lambda s: (0 if s.get("proximity") in ("Near L1", "Near Disc1") else 1, prio.get(str(s.get("pattern")), 9)),
        )[0]
        trigger_level = _extract_trigger_level(primary_sig)

        # Build "Why Selected" bullets (just like pattern_recognition)
        reasons: List[str] = []
        pat_names = [_PATTERN_SHORT_LABELS.get(p, p) for p in aligned_patterns]
        if n_pat >= 2:
            reasons.append(f"{n_pat} aligned patterns ({' + '.join(pat_names[:3])}) across {', '.join(tf.upper() for tf in timeframes)}")
        else:
            reasons.append(f"Primary setup: {pat_names[0]} on {', '.join(tf.upper() for tf in timeframes)}")

        if dte >= 85:
            reasons.append(f"Far-DTE positional cushion: {dte} DTE ({exp_dt.strftime('%d-%b-%Y')}) at {otm_pct:+.1f}% OTM (POP {pop_pct:.1f}%)")
        else:
            reasons.append(f"Positional monthly horizon: {dte} DTE at {otm_pct:+.1f}% OTM (BS POP {pop_pct:.1f}%)")

        if any_near_zone:
            reasons.append(f"Waterline proximity alert: {best_prox} (₹{trigger_level:.2f} vs LTP ₹{ltp:.2f})")
        elif best_dist_pct is not None:
            reasons.append(f"Trigger proximity: {best_dist_pct:.2f}% from structural level (₹{trigger_level:.2f})")

        if opt_type == "PE" and veto_naked_calls:
            reasons.append(f"FII Squeeze Fuel Aligned (FII Fut L/S {fii_ls:.1f}%): Put floor / Bull Put Spread favored")
        elif opt_type == "CE" and veto_naked_calls:
            if otm_pct >= 14.5:
                reasons.append(f"Call Wing Shifted Safely ≥+14.5% OTM ({otm_pct:.1f}%) under FII Squeeze Caution; use Condor wing")
            else:
                reasons.append(f"Caution: FII L/S at {fii_ls:.1f}% (Squeeze Fuel) — use Bear Call Spread only, avoid naked sell")
        else:
            reasons.append(f"Microstructure {quad_id} compatible • Triggered {age_days}d ago ({newest_dt.isoformat()})")

        headline = (
            f"Sell {strike:,} {opt_type} ({exp_dt.strftime('%b %y')}) @ ₹{ltp:.2f} — "
            f"{otm_pct:.1f}% OTM cushion, {pop_pct:.1f}% POP"
            + (" [Use Defined Spread]" if regime_alignment == "SQUEEZE_CAUTION" else "")
        )

        top_trades.append({
            "symbol": sym,
            "token": str(sample.get("token") or ""),
            "strike": strike,
            "expiry": exp_str,
            "expiry_label": exp_dt.strftime("%d-%b-%Y").upper(),
            "dte": dte,
            "horizon_bucket": horizon_bucket,
            "option_type": opt_type,
            "direction": str(primary_sig.get("direction") or "BULLISH"),
            "score": score,
            "tier": tier,
            "ltp": round(ltp, 2),
            "otm_pct": otm_pct,
            "pop_pct": pop_pct,
            "trigger_level": trigger_level,
            "proximity": best_prox,
            "dist_trigger_pct": best_dist_pct,
            "latest_date": newest_dt.isoformat(),
            "age_days": age_days,
            "timeframes": timeframes,
            "aligned_patterns": aligned_patterns,
            "aligned_pattern_labels": pat_names,
            "signal_count": len(sigs),
            "regime_alignment": regime_alignment,
            "score_breakdown": {
                "confluence_pts": conf_pts,
                "otm_pop_pts": otm_pop_pts,
                "timing_pts": timing_pts,
                "regime_pts": regime_pts,
            },
            "reasons": reasons,
            "headline_commentary": headline,
        })

    # Rank strictly by Score descending, then DTE >= 20 positional priority, then POP
    top_trades.sort(
        key=lambda x: (
            x["score"],
            1 if x["dte"] >= 20 else 0,
            x["pop_pct"],
            -x["age_days"],
        ),
        reverse=True,
    )

    summary = {
        "total": len(top_trades),
        "s_tier_count": sum(1 for t in top_trades if t["tier"] == "S-Tier"),
        "a_tier_count": sum(1 for t in top_trades if t["tier"] == "A-Tier"),
        "pe_count": sum(1 for t in top_trades if t["option_type"] == "PE"),
        "ce_count": sum(1 for t in top_trades if t["option_type"] == "CE"),
        "positional_count": sum(1 for t in top_trades if t["dte"] >= 20),
        "far_dte_count": sum(1 for t in top_trades if t["dte"] > 88),
        "regime_aligned_count": sum(1 for t in top_trades if t["regime_alignment"] == "ALIGNED"),
    }

    return {
        "generated_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S IST"),
        "scan_time": scan_time,
        "spot": round(spot, 2),
        "vix": round(vix, 2),
        "vrp": vrp_info,
        "regime": {
            "quad_id": quad_id,
            "fii_ls_pct": fii_ls,
            "veto_naked_calls": veto_naked_calls,
            "directive": str(radar_latest.get("Master Executive Directive", "Check Microstructure")),
        },
        "summary": summary,
        "top_trades": top_trades,
    }
