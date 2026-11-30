import React, { useState } from 'react';
import {
  BookOpen,
  HelpCircle,
  ShieldCheck,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Users,
  CheckCircle2,
  Activity,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Zap,
  Info,
  DollarSign,
  Scale,
  Layers,
  Flame,
  History,
  BarChart2,
  Target
} from 'lucide-react';

interface ParticipantEducationalGuideProps {
  theme: 'dark' | 'light';
  defaultExpandedSection?: string | null;
  participantData?: any;
}

export const ParticipantEducationalGuide: React.FC<ParticipantEducationalGuideProps> = ({
  theme,
  defaultExpandedSection = null,
  participantData = null
}) => {
  const isDark = theme === 'dark';
  const [openSection, setOpenSection] = useState<string | null>(defaultExpandedSection);

  const toggleSection = (id: string) => {
    setOpenSection(openSection === id ? null : id);
  };

  return (
    <div className={`rounded-2xl border transition-all ${
      isDark ? 'bg-slate-900/90 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
    }`}>
      {/* Guide Header */}
      <div className="p-5 border-b border-slate-800/60">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-cyan-600 via-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20 shrink-0">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold tracking-tight">Institutional Participant Telemetry Field Guide</h3>
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                Beginner to Pro Manual
              </span>
            </div>
            <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              How to decode the daily 7:00 PM NSE Derivatives report (FII, PRO, Client, DII) into concrete, non-negotiable option selling directives until it becomes second nature.
            </p>
          </div>
        </div>

        {/* Core Mental Model Card */}
        <div className={`mt-4 p-3.5 rounded-xl border flex items-start gap-3 ${
          isDark ? 'bg-indigo-950/20 border-indigo-800/40 text-indigo-200' : 'bg-indigo-50/80 border-indigo-200 text-indigo-900'
        }`}>
          <Info className="h-5 w-5 text-indigo-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-bold">The Core Option Seller Axiom:</div>
            <div className="opacity-90 leading-relaxed">
              Standard strike Open Interest shows <em>where</em> contracts are placed, but it hides <em>who is trapped</em>. Option buyers operate on emotion; institutional option sellers operate on inventory hedging. The daily 7:00 PM NSE report exposes who holds the risk, revealing whether an overnight gap will fizzle out or explode into an uncontrollable short-squeeze.
            </div>
          </div>
        </div>
      </div>

      <div className="p-5 space-y-6">
        {/* ============================================================= */}
        {/* 1. MASTER QUICK-REFERENCE DECISION MATRIX                     */}
        {/* ============================================================= */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-400" />
              <h4 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                1. Master Quick-Reference Matrix (The Cheat Sheet)
              </h4>
            </div>
            <span className="text-[11px] text-slate-500">Scan this table every evening at 19:00 IST</span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-800/80">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className={isDark ? 'bg-slate-950/60 text-slate-400 border-b border-slate-800' : 'bg-slate-100 text-slate-600 border-b border-slate-200'}>
                  <th className="py-2.5 px-3 font-semibold uppercase tracking-wider">Participant Metric</th>
                  <th className="py-2.5 px-3 font-semibold uppercase tracking-wider">What It Measures</th>
                  <th className="py-2.5 px-3 font-semibold uppercase tracking-wider">Behavioral Trap / Mechanism</th>
                  <th className="py-2.5 px-3 font-semibold uppercase tracking-wider">Concrete Option Seller Rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {/* Row 1: FII L/S <= 25% */}
                <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'}>
                  <td className="py-3 px-3 font-mono font-bold text-rose-400 whitespace-nowrap">
                    FII Futures L/S &le; 25%
                    <div className="text-[10px] text-rose-400/80 font-normal">(-100k+ Short Futures)</div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-semibold text-rose-300">Extreme Short Saturation</span>
                    <div className="text-[11px] text-slate-400">Institutional funds holding heavy short leverage</div>
                  </td>
                  <td className="py-3 px-3 text-slate-300">
                    <strong>Short-Squeeze Fuel:</strong> Minor gap-up triggers algorithmic stop-losses. FIIs forced to buy futures at market, blasting through resistance.
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 inline-block mb-1">
                      VETO NAKED CALLS
                    </span>
                    <div className="text-[11px] text-slate-400">Never sell naked Calls into an FII short trap. Shift calls to &ge; +14.5% OTM or sell Puts only.</div>
                  </td>
                </tr>

                {/* Row 2: FII L/S >= 75% */}
                <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'}>
                  <td className="py-3 px-3 font-mono font-bold text-amber-400 whitespace-nowrap">
                    FII Futures L/S &ge; 75%
                    <div className="text-[10px] text-amber-400/80 font-normal">(Extreme Long Inventory)</div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-semibold text-amber-300">Exhaustion Top</span>
                    <div className="text-[11px] text-slate-400">FII long capacity exhausted; no marginal buyers left</div>
                  </td>
                  <td className="py-3 px-3 text-slate-300">
                    <strong>Long Liquidation Cascade:</strong> FIIs book profits or hedge equity; selling cascades trigger sharp, sudden drops.
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 inline-block mb-1">
                      VETO NAKED PUTS
                    </span>
                    <div className="text-[11px] text-slate-400">Naked Puts are highly vulnerable. Call selling is safe; widen put wings to &ge; -14.5% OTM.</div>
                  </td>
                </tr>

                {/* Row 3: FII L/S 40% - 60% */}
                <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'}>
                  <td className="py-3 px-3 font-mono font-bold text-emerald-400 whitespace-nowrap">
                    FII Futures L/S 40% – 60%
                    <div className="text-[10px] text-emerald-400/80 font-normal">(Balanced Symmetrical Book)</div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-semibold text-emerald-300">Balanced Equilibrium</span>
                    <div className="text-[11px] text-slate-400">No institutional inventory overhang or squeeze bias</div>
                  </td>
                  <td className="py-3 px-3 text-slate-300">
                    <strong>Mean Reverting Pin:</strong> Market oscillates between dominant Call and Put walls without runaway institutional momentum.
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 inline-block mb-1">
                      APPROVE FULL STRANGLES
                    </span>
                    <div className="text-[11px] text-slate-400">Deploy symmetrical 40–55 DTE month-end strangles (+10.5% CE / -10.0% PE) with 2x stops.</div>
                  </td>
                </tr>

                {/* Row 4: PRO Net Calls > 0 & Net Puts < 0 */}
                <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'}>
                  <td className="py-3 px-3 font-mono font-bold text-cyan-400 whitespace-nowrap">
                    PRO Net Calls &gt; 0<br/>&amp; Net Puts &lt; 0
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-semibold text-cyan-300">Market Maker Floor Defense</span>
                    <div className="text-[11px] text-slate-400">PROs long calls &amp; short puts to retail</div>
                  </td>
                  <td className="py-3 px-3 text-slate-300">
                    <strong>Delta-Neutral Dip Buying:</strong> Market makers must buy underlying futures on declines to re-hedge delta, providing an invisible floor.
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 inline-block mb-1">
                      BULL PUT SPREADS SAFE
                    </span>
                    <div className="text-[11px] text-slate-400">Dips are absorbed; put strikes below PRO defended strikes enjoy institutional shielding.</div>
                  </td>
                </tr>

                {/* Row 5: PRO Net Calls < 0 & Net Puts > 0 */}
                <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'}>
                  <td className="py-3 px-3 font-mono font-bold text-rose-400 whitespace-nowrap">
                    PRO Net Calls &lt; 0<br/>&amp; Net Puts &gt; 0
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-semibold text-rose-300">Dealer Negative Gamma Flow</span>
                    <div className="text-[11px] text-slate-400">Market makers short calls &amp; long puts</div>
                  </td>
                  <td className="py-3 px-3 text-slate-300">
                    <strong>Volatility Accelerator:</strong> PROs forced to sell futures as spot drops and buy futures as spot rises. Amplifies market swings.
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 inline-block mb-1">
                      WIDEN ALL WINGS
                    </span>
                    <div className="text-[11px] text-slate-400">Widen strikes to &ge; &plusmn;14.5% OTM or switch to defined-risk Credit Spreads. Avoid naked short strangles.</div>
                  </td>
                </tr>

                {/* Row 6: CLIENT Net Puts << 0 */}
                <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'}>
                  <td className="py-3 px-3 font-mono font-bold text-amber-400 whitespace-nowrap">
                    CLIENT Net Puts &lt;&lt; 0
                    <div className="text-[10px] text-amber-400/80 font-normal">(-300k+ Short Puts)</div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-semibold text-amber-300">Retail Put Writing Trap</span>
                    <div className="text-[11px] text-slate-400">Retail writing huge naked put volume to capture small premium</div>
                  </td>
                  <td className="py-3 px-3 text-slate-300">
                    <strong>Forced Margin Liquidation:</strong> On sharp gap-downs, retail broker RMS systems auto-square off puts, triggering a massive market drop.
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 inline-block mb-1">
                      DO NOT CATCH FALLING KNIVES
                    </span>
                    <div className="text-[11px] text-slate-400">When retail is heavily short puts, wait for the cascade to finish before selling OTM puts.</div>
                  </td>
                </tr>

                {/* Row 7: DII Net Puts > 0 */}
                <tr className={isDark ? 'hover:bg-slate-800/30' : 'hover:bg-slate-50'}>
                  <td className="py-3 px-3 font-mono font-bold text-purple-400 whitespace-nowrap">
                    DII Net Puts &gt; 0
                    <div className="text-[10px] text-purple-400/80 font-normal">(Systematic Put Buying)</div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-semibold text-purple-300">Structural Equity Portfolio Insurance</span>
                    <div className="text-[11px] text-slate-400">Mutual funds hedging physical stock holdings</div>
                  </td>
                  <td className="py-3 px-3 text-slate-300">
                    <strong>Permanent Baseline Noise:</strong> Mutual funds buy puts continuously as mandate insurance. It is NOT a directional bearish bet.
                  </td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30 inline-block mb-1">
                      FILTER OUT AS NOISE
                    </span>
                    <div className="text-[11px] text-slate-400">Do not panic when DII long puts increase. Focus exclusively on FII futures and PRO options.</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* ============================================================= */}
        {/* 2. THE 4 DETAILED DEEP-DIVE MODULES (ACCORDION)               */}
        {/* ============================================================= */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <Activity className="h-4 w-4 text-cyan-400" />
            <h4 className="text-sm font-bold uppercase tracking-wider text-slate-300">
              2. In-Depth Operational Mechanics (Click Any Topic to Expand)
            </h4>
          </div>

          {/* Deep Dive 1: FII Futures L/S Ratio */}
          <div className={`rounded-xl border transition ${
            isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <button
              onClick={() => toggleSection('fii_ls')}
              className="w-full p-4 flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-200">
                    Deep Dive 1: FII Futures Long/Short Ratio — Squeeze Fuel &amp; Exhaustion Top
                  </div>
                  <div className="text-[11px] text-slate-400">
                    How institutional basket trading turns a quiet market into a violent Call wing blowout
                  </div>
                </div>
              </div>
              {openSection === 'fii_ls' ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
            </button>

            {openSection === 'fii_ls' && (
              <div className={`p-4 pt-0 text-xs border-t space-y-3 ${isDark ? 'border-slate-800/80 text-slate-300' : 'border-slate-200 text-slate-700'}`}>
                <div className="space-y-2 mt-3">
                  <p>
                    <strong>The Math:</strong> The FII Long/Short ratio is calculated as:
                  </p>
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-[11px] text-cyan-300">
                    FII L/S Ratio (%) = [ FII Index Futures Long / (FII Index Futures Long + FII Index Futures Short) ] &times; 100
                  </div>
                  <p>
                    <strong>The Institutional Reality:</strong> Unlike retail traders who trade 1 or 2 lots, Foreign Portfolio Investors (FIIs) trade tens of thousands of contracts across global macro desks. They cannot enter or exit positions in a few seconds. When FIIs hold over 100,000 net short futures contracts (L/S ratio &lt; 25%), their positions become <em>short saturated</em>.
                  </p>
                  <div className="p-3 rounded-lg bg-rose-950/20 border border-rose-800/40 text-rose-200 space-y-1">
                    <div className="font-bold">The Short-Squeeze Hazard (The 24,850 CE Case Study):</div>
                    <p className="text-[11px] leading-relaxed">
                      In late October 2026, FIIs built up an extreme short futures position. When global sentiment turned slightly positive overnight, FII execution algorithms automatically triggered stop-loss buy programs at 9:15 AM. FIIs had to buy thousands of futures contracts at market price, creating a vertical +400 pt gap-up. Retail call sellers who held naked 24,850 CE watched their premium explode from <strong>₹6.30 to ₹52.40</strong> in days, suffering an 8.3x blowout.
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-800/40 text-emerald-300 font-medium">
                    <strong>Rule of Thumb:</strong> When FII L/S &le; 25%, never sell naked calls. If you must trade, sell put credit spreads only, or widen call wings to at least +14.5% OTM.
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Deep Dive 2: PRO Net Option Inventory */}
          <div className={`rounded-xl border transition ${
            isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <button
              onClick={() => toggleSection('pro_inv')}
              className="w-full p-4 flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                  <Activity className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-200">
                    Deep Dive 2: PRO (Market Maker) Net Option Inventory — Verifying the True GEX Sign
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Why market makers are forced to buy dips or accelerate selloffs to stay delta neutral
                  </div>
                </div>
              </div>
              {openSection === 'pro_inv' ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
            </button>

            {openSection === 'pro_inv' && (
              <div className={`p-4 pt-0 text-xs border-t space-y-3 ${isDark ? 'border-slate-800/80 text-slate-300' : 'border-slate-200 text-slate-700'}`}>
                <div className="space-y-2 mt-3">
                  <p>
                    <strong>Who are PROs?</strong> Proprietary trading desks (PRO) and algorithmic market makers are professional arbitrageurs. They do not hold directional opinions. Their mandate is to capture the bid-ask spread and collect the Volatility Risk Premium (VRP).
                  </p>
                  <p>
                    <strong>The Delta-Hedging Imperative:</strong> Because PROs are delta-neutral, every option contract they hold requires an opposite position in underlying futures:
                  </p>
                  <ul className="list-disc pl-5 space-y-1.5 text-slate-300">
                    <li>
                      <strong>PRO Net Calls &gt; 0 &amp; Net Puts &lt; 0 (Floor Defense):</strong> PROs are net long calls and net short puts (bought calls and sold puts to clients). When Nifty drops, their delta becomes too short, forcing PRO algorithms to <strong>buy futures on dips</strong>. This creates an invisible floor that cushions the market. This verifies <strong>Positive Dealer Gamma (+GEX)</strong>.
                    </li>
                    <li>
                      <strong>PRO Net Calls &lt; 0 &amp; Net Puts &gt; 0 (Runaway Cascade):</strong> PROs are net short calls and long puts. When Nifty drops, their delta becomes longer, forcing PRO algorithms to <strong>sell futures as prices fall</strong>. This accelerates drops and triggers flash crashes. This verifies <strong>Negative Dealer Gamma (-GEX)</strong>.
                    </li>
                  </ul>
                  <div className="p-2.5 rounded-lg bg-cyan-950/20 border border-cyan-800/40 text-cyan-300">
                    <strong>Option Seller Application:</strong> Before deploying an OTM strangle, check PRO Net Options. If PRO Net Puts are negative and Net Calls are positive, put boundary walls will hold with high statistical probability.
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Deep Dive 3: Client / Retail Positioning */}
          <div className={`rounded-xl border transition ${
            isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <button
              onClick={() => toggleSection('client_trap')}
              className="w-full p-4 flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-200">
                    Deep Dive 3: CLIENT (Retail) Positioning — Spotting the Liquidation Traps
                  </div>
                  <div className="text-[11px] text-slate-400">
                    How retail traders writing naked puts create powder kegs for morning cascades
                  </div>
                </div>
              </div>
              {openSection === 'client_trap' ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
            </button>

            {openSection === 'client_trap' && (
              <div className={`p-4 pt-0 text-xs border-t space-y-3 ${isDark ? 'border-slate-800/80 text-slate-300' : 'border-slate-200 text-slate-700'}`}>
                <div className="space-y-2 mt-3">
                  <p>
                    <strong>The Retail Mindset:</strong> In Indian equity options, retail clients ("CLIENT" category in NSE reports) have a strong psychological bias toward writing out-of-the-money puts during slow grinds to collect small premiums.
                  </p>
                  <p>
                    <strong>The Powder Keg Effect:</strong> When Client Net Put inventory balloons to <strong>-300,000 to -500,000 contracts short</strong>, retail is completely over-leveraged. If the market opens down by -0.8% or -1.2%:
                  </p>
                  <ol className="list-decimal pl-5 space-y-1 text-slate-300">
                    <li>Retail option writers receive immediate margin shortfall notices from their brokers.</li>
                    <li>When funds are not added by 10:00 AM, broker Risk Management Systems (RMS) forcefully square off retail short puts by buying back puts at market price.</li>
                    <li>This massive buying spike in puts drives implied volatility higher and forces market makers to dump futures to re-hedge delta, causing a secondary waterfall drop.</li>
                  </ol>
                  <div className="p-2.5 rounded-lg bg-amber-950/20 border border-amber-800/40 text-amber-300">
                    <strong>Rule:</strong> When Client Net Puts are heavily negative (-300k+), never attempt to catch a falling knife by selling fresh puts on Day 1 of a gap down. Wait for RMS forced selling to exhaust (usually after 10:30 AM).
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Deep Dive 4: DII Positioning */}
          <div className={`rounded-xl border transition ${
            isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <button
              onClick={() => toggleSection('dii_hedge')}
              className="w-full p-4 flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/20">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-200">
                    Deep Dive 4: DII Positioning — Filtering Out Structural Equity Portfolio Hedges
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Why domestic mutual fund put holdings are portfolio insurance, not a bearish directional call
                  </div>
                </div>
              </div>
              {openSection === 'dii_hedge' ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
            </button>

            {openSection === 'dii_hedge' && (
              <div className={`p-4 pt-0 text-xs border-t space-y-3 ${isDark ? 'border-slate-800/80 text-slate-300' : 'border-slate-200 text-slate-700'}`}>
                <div className="space-y-2 mt-3">
                  <p>
                    <strong>Who are DIIs?</strong> Domestic Institutional Investors consist of mutual funds (SBI, HDFC, ICICI Prudential), insurance companies (LIC), and pension funds. Under SEBI regulations, Indian mutual funds are strictly prohibited from taking speculative short directional bets on index futures or options.
                  </p>
                  <p>
                    <strong>Mandated Tail-Risk Protection:</strong> Because mutual funds manage over ₹50 lakh crore in long equities, fund managers buy out-of-the-money Index Puts as systematic catastrophe insurance.
                  </p>
                  <p>
                    <strong>The Common Beginner Mistake:</strong> An uninitiated trader checks the NSE 7:00 PM report, notices that DIIs hold +100,000 net puts, and panics thinking domestic institutions are bearish. In reality, this is permanent baseline portfolio hedging.
                  </p>
                  <div className="p-2.5 rounded-lg bg-purple-950/20 border border-purple-800/40 text-purple-300">
                    <strong>Rule:</strong> Treat DII Net Options as neutral background noise. Base 100% of your tactical decisions on FII Futures (macro liquidity) and PRO Options (dealer delta hedging).
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Deep Dive 5: 4-Quadrant Matrix Integration */}
          <div className={`rounded-xl border transition ${
            isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <button
              onClick={() => toggleSection('matrix_syn')}
              className="w-full p-4 flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Zap className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-200">
                    Deep Dive 5: Cross-Validating Participant Telemetry with the 4-Quadrant Volatility Matrix
                  </div>
                  <div className="text-[11px] text-slate-400">
                    How participant inventory provides the final confirmation or veto for tomorrow's quadrant setup
                  </div>
                </div>
              </div>
              {openSection === 'matrix_syn' ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
            </button>

            {openSection === 'matrix_syn' && (
              <div className={`p-4 pt-0 text-xs border-t space-y-3 ${isDark ? 'border-slate-800/80 text-slate-300' : 'border-slate-200 text-slate-700'}`}>
                <div className="space-y-2.5 mt-3">
                  <p>
                    The 4-Quadrant Volatility Decision Matrix charts Nifty's macro position using Dealer Gamma (X-axis) and the Macro NTSI Score (Y-axis). The 7:00 PM NSE participant report is the <strong>sanity filter</strong>:
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-800/40">
                      <div className="font-bold text-emerald-400">Quadrant 1 (Prime Setup) + FII L/S 40%–60%</div>
                      <p className="text-[11px] text-slate-300 mt-1">
                        <strong>Perfect Confluence (Green Light):</strong> Positive gamma cushions intraday moves, NTSI &ge; 60 confirms low macro trendiness, and FIIs have no inventory overhang. Deploy full symmetrical strangles with maximum statistical edge.
                      </p>
                    </div>

                    <div className="p-3 rounded-lg bg-rose-950/20 border border-rose-800/40">
                      <div className="font-bold text-rose-400">Quadrant 1 (Prime Setup) + FII L/S &le; 25%</div>
                      <p className="text-[11px] text-slate-300 mt-1">
                        <strong>The Squeeze Trap (Asymmetric Override):</strong> Even though Dealer GEX is positive, FII short saturation can override dealer gamma on a global gap-up. <strong>Veto the Call wing</strong>; sell Put credit spreads only.
                      </p>
                    </div>

                    <div className="p-3 rounded-lg bg-cyan-950/20 border border-cyan-800/40">
                      <div className="font-bold text-cyan-400">Quadrant 3 (Mean Reversion Dip) + PRO Long Calls</div>
                      <p className="text-[11px] text-slate-300 mt-1">
                        <strong>Institutional Dip Absorption:</strong> NTSI is low (trend active) but GEX is positive and PROs are net long calls. Market makers will defend the put wall. Sell Bull Put Spreads with high win rates (&gt;85%).
                      </p>
                    </div>

                    <div className="p-3 rounded-lg bg-rose-950/20 border border-rose-800/40">
                      <div className="font-bold text-rose-400">Quadrant 4 (Danger Zone) + Client Short Puts</div>
                      <p className="text-[11px] text-slate-300 mt-1">
                        <strong>Double Powder Keg (Full Stop):</strong> Negative GEX accelerates momentum, and retail is trapped short puts. Expect violent cascading liquidation. <strong>100% Cash / Veto all option sales.</strong>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ============================================================= */}
        {/* 3. THE FII PARADOX: CASH BUYING VS. FUTURES SHORTING MATRIX   */}
        {/* ============================================================= */}
        <div className={`rounded-xl border transition-all ${
          isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-tr from-amber-500 to-rose-600 flex items-center justify-center text-white shrink-0 mt-0.5">
                  <Scale className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-bold tracking-tight">
                      3. The "FII Paradox": Cash Accumulation vs. Futures Shorting Diagnostic Matrix
                    </h4>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                      Institutional Macro Playbook
                    </span>
                  </div>
                  <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Why FIIs buy +₹1.30 Lakh Cr in Cash while holding heavy Short Index Futures (~22% L/S), and how to identify which of the 4 institutional strategies is predominantly in play.
                  </p>
                </div>
              </div>
              <button
                onClick={() => toggleSection('fii_paradox')}
                className={`p-1.5 rounded-lg border transition-all shrink-0 ${
                  isDark ? 'bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-300' : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              >
                {openSection === 'fii_paradox' ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>

            {/* Verdict Highlight Strip */}
            <div className="mt-3 p-3 rounded-lg bg-gradient-to-r from-amber-950/40 via-purple-950/30 to-rose-950/40 border border-amber-700/50 flex flex-col md:flex-row items-start md:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <Flame className="h-4 w-4 text-rose-400 animate-pulse" />
                <span className="font-bold text-amber-300">CURRENT REGIME VERDICT:</span>
                <span className="px-2 py-0.5 rounded font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  PORTABLE ALPHA (68%) + STRATEGIC HEDGING (23%)
                </span>
                <span className="px-2 py-0.5 rounded font-mono font-bold bg-slate-800 text-emerald-400 border border-emerald-500/30">
                  ARBITRAGE RULED OUT (0%)
                </span>
              </div>
              <div className="text-[11px] text-slate-300 font-medium">
                Shorts are active beta hedges with stop-losses, NOT locked arbitrage &rarr; <span className="text-rose-400 font-bold">VETO NAKED CALLS above 26,000</span>
              </div>
            </div>

            {openSection === 'fii_paradox' && (
              <div className="mt-4 pt-4 border-t border-slate-800/60 space-y-5 text-xs">
                {/* 1. Executive Summary */}
                <div className="p-3.5 rounded-lg bg-slate-900/80 border border-slate-800 space-y-2">
                  <div className="font-bold text-slate-200 flex items-center gap-1.5">
                    <Info className="h-4 w-4 text-cyan-400" />
                    The Institutional Mechanics of the Paradox
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    When FIIs buy steadily in the cash market (+₹1.30 Lakh Cr across 19 sessions) while simultaneously holding heavily short index futures (~22%–24.6% Long/Short ratio), it appears contradictory. However, the NSE "FII" category aggregates long-only pension/sovereign funds, passive ETFs, multi-manager pod shops, and statistical arbitrage desks. This divergence stems from four distinct institutional playbooks.
                  </p>
                </div>

                {/* 2. The 4 Institutional Strategies Cards */}
                <div>
                  <h5 className="font-bold uppercase tracking-wider text-slate-300 mb-2.5 flex items-center gap-1.5">
                    <Layers className="h-4 w-4 text-indigo-400" />
                    The 4 Institutional Strategies Explained
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Strategy 1 */}
                    <div className="p-3.5 rounded-lg bg-slate-900/90 border border-indigo-500/40 hover:border-indigo-500 transition-all">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-indigo-300">1. Alpha-Extraction / Portable Alpha</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                          PREDOMINANT (~68%)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed mb-2">
                        <strong>How it works:</strong> Multi-manager hedge funds believe specific Indian sectors (IT, Defence, Capital Goods, select Banks) will outperform, but want zero directional macro market beta ahead of global rate/currency volatility.
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        <strong>Execution:</strong> They buy their high-conviction alpha basket in cash and stock futures (holding &gt;10.7 Lakh net long contracts, 1.33x L/S) while shorting Nifty index futures (-1.01 Lakh contracts, 22% L/S) to neutralize market beta.
                      </p>
                    </div>

                    {/* Strategy 2 */}
                    <div className="p-3.5 rounded-lg bg-slate-900/90 border border-rose-500/40 hover:border-rose-500 transition-all">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-rose-300">2. Hedging Legacy Portfolios Ahead of Resistance</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                          ACTIVE HEDGE (~23%)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed mb-2">
                        <strong>How it works:</strong> Large sovereign wealth and pension funds holding billions in Indian equities want temporary downside protection ahead of the 26,000 ceiling or binary geopolitical/Fed catalysts.
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        <strong>Execution:</strong> Selling physical shares triggers capital gains tax and massive market impact cost. Instead, they keep buying cash and layer short index futures &amp; long index puts (Put L/S 1.48x–1.60x) to dial down portfolio beta.
                      </p>
                    </div>

                    {/* Strategy 3 */}
                    <div className="p-3.5 rounded-lg bg-slate-900/90 border border-cyan-500/40 hover:border-cyan-500 transition-all">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-cyan-300">3. Passive Inflows vs. Active Macro Desks</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/20">
                          COHORT MISMATCH (~9%)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed mb-2">
                        <strong>How it works:</strong> Two completely separate foreign entities are lumped together in NSE EOD data.
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        <strong>Execution:</strong> Passive Emerging Market ETFs and MSCI/FTSE index rebalance funds buy cash equities mechanically (such as Nov 30 rebalance), while discretionary global macro desks short index futures as an Asian hedge.
                      </p>
                    </div>

                    {/* Strategy 4 */}
                    <div className="p-3.5 rounded-lg bg-slate-900/90 border border-slate-700/60 opacity-80 hover:opacity-100 transition-all">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-slate-400">4. Cash-and-Carry / Basis Arbitrage</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
                          RULED OUT (0%)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed mb-2">
                        <strong>How it works:</strong> Quant desks buy cash stocks and sell overpriced futures when retail is over-leveraged, locking in risk-free cost-of-carry.
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        <strong>Why Ruled Out:</strong> Arbitrage requires 1:1 rupee matching. Cash inflows (+₹1.30L Cr) exceed futures short value (~₹19k Cr) by 7:1. Furthermore, pure arbitrageurs never buy decaying index puts or long single-stock futures.
                      </p>
                    </div>
                  </div>
                </div>

                {/* 3. The Four-Signal Diagnostic Matrix Table */}
                <div>
                  <h5 className="font-bold uppercase tracking-wider text-slate-300 mb-2.5 flex items-center gap-1.5">
                    <BarChart2 className="h-4 w-4 text-emerald-400" />
                    The Four-Signal Diagnostic Matrix
                  </h5>
                  <div className="overflow-x-auto rounded-lg border border-slate-800">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className={isDark ? 'bg-slate-900/90 text-slate-400' : 'bg-slate-100 text-slate-600'}>
                          <th className="py-2.5 px-3 font-semibold">Strategy</th>
                          <th className="py-2.5 px-3 font-semibold">Cash vs. Index Futures Pattern</th>
                          <th className="py-2.5 px-3 font-semibold">Stock Futures &amp; Options Clue</th>
                          <th className="py-2.5 px-3 font-semibold">Basis &amp; Turnover Clue</th>
                          <th className="py-2.5 px-3 font-semibold">Status / Match</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 text-[11px]">
                        <tr className="hover:bg-slate-800/30 bg-indigo-950/10">
                          <td className="py-2.5 px-3 font-bold text-indigo-300 whitespace-nowrap">
                            1. Portable Alpha (Long Alpha, Short Beta)
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            Cash buying +₹1.30L Cr paired with heavy net short Index Futures (22%–25% L/S)
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            Stock Futures heavily net long (L/S 1.33x, &gt;10.7 Lakh contracts). Net long stock picks, net short index beta.
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            Active sector rotation into IT/Defence while broad Nifty consolidates under 26,000 ceiling.
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                              MATCH: 68% DOMINANT
                            </span>
                          </td>
                        </tr>

                        <tr className="hover:bg-slate-800/30 bg-rose-950/10">
                          <td className="py-2.5 px-3 font-bold text-rose-300 whitespace-nowrap">
                            2. Hedging Legacy Portfolios
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            Cash accumulation continues while Index Futures shorts expand ahead of resistance ceiling
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            FII Net Index Puts surge (Put L/S 1.48x–1.60x) and Call L/S turns negative (0.82x–0.87x)
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            Occurs directly below 26,000 ceiling and binary macro events; dials down beta without tax triggers.
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                              MATCH: 23% ACTIVE
                            </span>
                          </td>
                        </tr>

                        <tr className="hover:bg-slate-800/30 bg-cyan-950/10">
                          <td className="py-2.5 px-3 font-bold text-cyan-300 whitespace-nowrap">
                            3. Passive Rebalance vs. Active Shorting
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            Massive single-day cash spikes (+₹5,000 to +₹15,000 Cr) with little matching change in futures OI
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            Closing-auction volume spikes in MSCI/FTSE basket names; derivatives book stays decoupled.
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            Strictly on MSCI/FTSE effective dates (Nov 30) or index quarter-ends; mechanical passive inflows.
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/20">
                              MATCH: 9% PASSIVE
                            </span>
                          </td>
                        </tr>

                        <tr className="hover:bg-slate-800/30 opacity-70">
                          <td className="py-2.5 px-3 font-bold text-slate-400 whitespace-nowrap">
                            4. Cash-and-Carry Arbitrage
                          </td>
                          <td className="py-2.5 px-3 text-slate-400">
                            FII Cash buying matches FII Index Futures selling in similar rupee value (~1:1 ratio)
                          </td>
                          <td className="py-2.5 px-3 text-slate-400">
                            Stock futures relatively neutral; options changes subdued (zero appetite for theta burn)
                          </td>
                          <td className="py-2.5 px-3 text-slate-400">
                            Nifty futures trade at steep premium (+60 to +120 pts); spikes sharply during rollover week.
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 rounded font-bold bg-slate-800 text-slate-400 border border-slate-700">
                              RULED OUT (0%)
                            </span>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 4. Three Quick Ratios Every Evening */}
                <div>
                  <h5 className="font-bold uppercase tracking-wider text-slate-300 mb-2.5 flex items-center gap-1.5">
                    <Target className="h-4 w-4 text-cyan-400" />
                    Three Quick Ratios to Check Every Evening (7:00 PM IST NSE File)
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                      <div className="font-bold text-cyan-300 mb-1">1. Stock Fut L/S vs Index Fut L/S Divergence</div>
                      <div className="text-base font-mono font-bold text-emerald-400 mb-1">1.33x vs 24.6%</div>
                      <p className="text-[11px] text-slate-300">
                        Pure arbitrageurs never buy long single-stock futures while shorting index futures. This combination is the unmistakable signature of <strong>Portable Alpha</strong>.
                      </p>
                    </div>

                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                      <div className="font-bold text-rose-300 mb-1">2. Index Put Buying vs Futures Shorting</div>
                      <div className="text-base font-mono font-bold text-rose-400 mb-1">Put L/S 1.48x | Call L/S 0.87x</div>
                      <p className="text-[11px] text-slate-300">
                        Arbitrageurs avoid paying theta decay. Holding heavy net long puts and net short calls proves <strong>macro tail-risk protection</strong> ahead of the 26,000 ceiling.
                      </p>
                    </div>

                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                      <div className="font-bold text-amber-300 mb-1">3. Cash vs Futures Turnover Multiple</div>
                      <div className="text-base font-mono font-bold text-amber-400 mb-1">7.0x Multiple (+₹1.30L Cr vs ₹19k Cr)</div>
                      <p className="text-[11px] text-slate-300">
                        Cash inflows dwarf total index futures short notional by 7:1. Arbitrage cannot explain more than ~14% of flow; &gt;85% is genuine directional equity accumulation.
                      </p>
                    </div>
                  </div>
                </div>

                {/* 5. What This Means for Positional Options Traders */}
                <div className="p-3.5 rounded-lg bg-rose-950/20 border border-rose-500/40">
                  <div className="font-bold text-rose-400 flex items-center gap-1.5 mb-1.5">
                    <AlertTriangle className="h-4 w-4" />
                    Critical Positional Options Trader Takeaway: Gamma Squeeze Danger
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed mb-2">
                    Understanding why FIIs are short futures completely changes how you manage squeeze risk:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-300">
                    <li>
                      <strong>If it were Arbitrage (Strategy 4):</strong> Those shorts would be locked against physical shares and would never panic-cover on a rally; they would simply roll at expiry.
                    </li>
                    <li>
                      <strong>Because it is Active Beta Hedging (Strategies 1 &amp; 2):</strong> Institutional desks have strict stop-loss and delta-neutral risk limits. If cash buying forces Nifty decisively above <strong>26,000</strong>, hedgers will be forced to panic-cover their 1,00,000+ futures shorts to stop hedge bleed.
                    </li>
                    <li>
                      <strong>The Option Seller Risk:</strong> Forced short-covering creates violent, vertical gap-ups that blow out tight Call sellers. <strong>VETO naked calls into 26,000; require 2x hard stops or trade defined-risk Put credit spreads only.</strong>
                    </li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ============================================================= */}
        {/* 4. HISTORICAL INSTITUTIONAL BENCHMARK CYCLES (4 MILESTONES)   */}
        {/* ============================================================= */}
        <div className={`rounded-xl border transition-all ${
          isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shrink-0 mt-0.5">
                  <History className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-bold tracking-tight">
                      4. Historical Benchmark Cycles: The 4 Milestone Market Inflection Points
                    </h4>
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20">
                      Historical Empirical Ground Truth
                    </span>
                  </div>
                  <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Comparing current telemetry against historical market extremes: Sept 2024 Top (26,277), Jan 2026 Top (26,373), Oct 2026 Bottom (22,231.80), and Late Nov 2026.
                  </p>
                </div>
              </div>
              <button
                onClick={() => toggleSection('milestone_cycles')}
                className={`p-1.5 rounded-lg border transition-all shrink-0 ${
                  isDark ? 'bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-300' : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              >
                {openSection === 'milestone_cycles' ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>

            {openSection === 'milestone_cycles' && (
              <div className="mt-4 pt-4 border-t border-slate-800/60 space-y-4 text-xs">
                <p className="text-[11px] text-slate-300">
                  Every major inflection point in Nifty over the past 24 months has left an unmistakable footprint in the 7:00 PM NSE Participant Derivatives and Cash reports. Use these benchmarks to validate today's positioning:
                </p>

                <div className="overflow-x-auto rounded-lg border border-slate-800">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className={isDark ? 'bg-slate-900/90 text-slate-400' : 'bg-slate-100 text-slate-600'}>
                        <th className="py-2.5 px-3 font-semibold">Milestone Event</th>
                        <th className="py-2.5 px-3 font-semibold">Nifty Level</th>
                        <th className="py-2.5 px-3 font-semibold">Index Fut L/S</th>
                        <th className="py-2.5 px-3 font-semibold">Stock Fut L/S</th>
                        <th className="py-2.5 px-3 font-semibold">Options Skew</th>
                        <th className="py-2.5 px-3 font-semibold">Cash Flow Pattern</th>
                        <th className="py-2.5 px-3 font-semibold">Institutional Regime &amp; Next Move</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-[11px]">
                      {/* Milestone 1 */}
                      <tr className="hover:bg-slate-800/30">
                        <td className="py-3 px-3 font-bold text-amber-400 whitespace-nowrap">
                          Sept 27, 2024 Top
                          <div className="text-[10px] text-slate-400 font-normal">All-Time High Exhaustion</div>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-slate-200">26,277</td>
                        <td className="py-3 px-3 font-mono font-bold text-amber-400">78.5% L/S</td>
                        <td className="py-3 px-3 font-mono text-slate-300">1.45x Long</td>
                        <td className="py-3 px-3 text-slate-300">
                          Heavy Call Longs (Call L/S &gt; 1.6x), Net Short Puts
                        </td>
                        <td className="py-3 px-3 text-slate-300">
                          Peak retail &amp; FII euphoric cash buying; daily turnover record
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 inline-block mb-1">
                            EXHAUSTION TOP
                          </span>
                          <div className="text-[10px] text-slate-400">Followed by a brutal -4,000 pt waterfall selloff to 22,231. Naked puts wiped out.</div>
                        </td>
                      </tr>

                      {/* Milestone 2 */}
                      <tr className="hover:bg-slate-800/30">
                        <td className="py-3 px-3 font-bold text-amber-400 whitespace-nowrap">
                          Jan 5, 2026 Top
                          <div className="text-[10px] text-slate-400 font-normal">Secondary Cycle Ceiling</div>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-slate-200">26,373</td>
                        <td className="py-3 px-3 font-mono font-bold text-amber-400">75.2% L/S</td>
                        <td className="py-3 px-3 font-mono text-slate-300">1.40x Long</td>
                        <td className="py-3 px-3 text-slate-300">
                          Saturated Call Longs, minimal Put hedges
                        </td>
                        <td className="py-3 px-3 text-slate-300">
                          FII cash buying tapered; DIIs absorbing supply
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 inline-block mb-1">
                            DISTRIBUTION TOP
                          </span>
                          <div className="text-[10px] text-slate-400">Massive bull trap; failed breakout followed by multi-month distribution down.</div>
                        </td>
                      </tr>

                      {/* Milestone 3 */}
                      <tr className="hover:bg-slate-800/30">
                        <td className="py-3 px-3 font-bold text-emerald-400 whitespace-nowrap">
                          Oct 8, 2026 Bottom
                          <div className="text-[10px] text-slate-400 font-normal">Capitulation Low</div>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-slate-200">22,231.80</td>
                        <td className="py-3 px-3 font-mono font-bold text-rose-400">12.8% L/S</td>
                        <td className="py-3 px-3 font-mono text-slate-300">0.85x Long</td>
                        <td className="py-3 px-3 text-slate-300">
                          Panic Put Buying (Put L/S &gt; 2.2x), Calls liquidated
                        </td>
                        <td className="py-3 px-3 text-slate-300">
                          Relentless FII cash dumping (-₹3k to -₹5k Cr/day)
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 inline-block mb-1">
                            CAPITULATION BOTTOM
                          </span>
                          <div className="text-[10px] text-slate-400">Textbook institutional short trap. Squeeze fueled a 3,500+ pt rally back to 25,800.</div>
                        </td>
                      </tr>

                      {/* Milestone 4: Current */}
                      <tr className="hover:bg-slate-800/30 bg-purple-950/20 border-t-2 border-purple-500/40">
                        <td className="py-3 px-3 font-bold text-purple-300 whitespace-nowrap">
                          Late Nov 2026 (Current)
                          <div className="text-[10px] text-cyan-400 font-normal">The FII Paradox</div>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-purple-200">~25,600 – 26,000</td>
                        <td className="py-3 px-3 font-mono font-bold text-rose-400">24.58% L/S</td>
                        <td className="py-3 px-3 font-mono font-bold text-emerald-400">1.33x Long</td>
                        <td className="py-3 px-3 text-slate-300">
                          Put L/S 1.48x (Hedged), Call L/S 0.87x (Net Short)
                        </td>
                        <td className="py-3 px-3 text-slate-300">
                          Aggressive Cash Buying (+₹1,30,000 Cr over 19 sessions)
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 inline-block mb-1">
                            SQUEEZE FUEL (HEDGES)
                          </span>
                          <div className="text-[10px] text-slate-300">
                            <strong>Portable Alpha + Strategic Hedging.</strong> Squeeze trigger above 26,000. VETO naked calls.
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ============================================================= */}
        {/* 5. THE OPTION SELLER'S 5-STEP EOD 7:00 PM CHECKLIST           */}
        {/* ============================================================= */}
        <div className={`p-4 rounded-xl border ${
          isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
        }`}>
          <div className="flex items-center gap-2 mb-3">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              5. The Option Seller's 5-Step EOD 7:00 PM Sanity Checklist
            </h4>
          </div>

          <p className={`text-xs mb-3 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            Run through these 5 questions every evening at 19:00 IST before leaving overnight short options:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5 text-xs">
            <div className={`p-3 rounded-lg border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <div className="font-bold text-cyan-400 mb-1">Step 1: FII L/S</div>
              <p className="text-[11px] text-slate-400">Is FII L/S &le; 25%? If yes, close/hedge naked calls. Is it &ge; 75%? If yes, close/hedge naked puts.</p>
            </div>

            <div className={`p-3 rounded-lg border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <div className="font-bold text-cyan-400 mb-1">Step 2: PRO Book</div>
              <p className="text-[11px] text-slate-400">Are PROs net long calls and short puts? If yes, dealers will buy dips to defend the market floor.</p>
            </div>

            <div className={`p-3 rounded-lg border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <div className="font-bold text-cyan-400 mb-1">Step 3: Client Trap</div>
              <p className="text-[11px] text-slate-400">Are retail clients short &gt; 300k puts? If yes, prepare for RMS forced margin liquidation on any gap-down.</p>
            </div>

            <div className={`p-3 rounded-lg border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <div className="font-bold text-cyan-400 mb-1">Step 4: Prevailing Q</div>
              <p className="text-[11px] text-slate-400">Check today's quadrant. Are we in Quadrant 1 (Green) or Quadrant 4 (Red)? Trade only when Q1 or Q3 prevails.</p>
            </div>

            <div className={`p-3 rounded-lg border ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
              <div className="font-bold text-cyan-400 mb-1">Step 5: 2x Hard Stop</div>
              <p className="text-[11px] text-slate-400">Never hold naked options overnight without an automated GTT stop order placed at exactly 2.0x entry premium.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

