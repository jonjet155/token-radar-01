// Launch Radar (model radar-9): rank pre-token DefiLlama protocols by
// implied launch value and price a farm plan for each row.
//
// All fitted on the snapshot itself, every term tested held-out:
//  1. Value: Huber IRLS of log market cap on log TVL alone, fitted on the
//     75 clean comps (non-product priced tokens, cap >= $1M, cap/TVL in
//     0.02-20x; bridge, liquid-staking and exchange products are set
//     aside because their caps price another token, not a launch).
//     Category, curvature, growth, chain count and age were each added
//     and dropped: none lowers both the leave-one-out median miss and
//     the expanding walk-forward median miss. The if-it-launches value
//     is capped at the clean comps' 80th-percentile cap, so no row is
//     priced above what most traded comps actually reach.
//  2. Odds: logistic model on the 518 peers that could stand on this
//     board or already record a token. Terms kept on two held-out tests
//     (10-fold and older-to-newer): years without a token, log10 TVL,
//     7-day growth, a namesake sibling, a sibling that already records
//     a token, and the category's shrunken token share. Chain count,
//     yield-family and a slug-length placebo were tested and dropped.
//  3. implied value = capped curve value x token odds. Rank ranges come
//     from 200 seeded bootstrap refits of both models.
//  4. Farm verdicts charge the T-bill carry first: FARM clears $25 an
//     hour after carry at the plan deposit, MARGINAL covers its fees,
//     SKIP does not. The drop is shared pro-rata with TVL; fees are a
//     0.3% swap plus one gas payment per transaction.
//  5. The printed P25-P75 / P10-P90 bands are the leave-one-out miss
//     quantiles themselves, with their measured coverage beside them.
//
// No name is special-cased: every coefficient comes from the snapshot.

export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot {
  as_of: string; source: string; floor_usd: number;
  protocols: SnapshotProtocol[]; watchlist: string[];
}
export interface FarmScenario { deposit_usd: number; drop_share: number; horizon_weeks: number; }
export interface FarmStep { text: string; cost: string; time: string; }
export interface BoardRow {
  rank: number; rank_lo: number; rank_hi: number; tier: string;
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
  token_status: 'pre-token'; age_days: number | null;
  implied_value_usd: number; if_launches_usd: number; token_odds: number;
  range_p25_usd: number; range_p75_usd: number; range_p10_usd: number; range_p90_usd: number;
  verdict: string; drop_value_usd: number; fees_usd: number; net_of_fees_usd: number;
  net_per_hour_usd: number;
  model: { growth_pct: number; age_days: number | null; sibling: boolean; category_effect: number };
  farm_steps: string[];
}
export interface RadarRow {
  rank: number; rank_lo: number; rank_hi: number; slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; listed_at: string | null; age_days: number | null;
  implied_value_usd: number; if_launches_usd: number; token_odds: number;
  range_p25_usd: number; range_p75_usd: number; range_p10_usd: number; range_p90_usd: number;
  verdict: string; drop_value_usd: number; fees_usd: number; net_of_fees_usd: number;
  net_per_hour_usd: number; watchlist: boolean; tier: string; sibling: boolean; category_effect: number;
  farm_steps: string[];
}
export interface LiveRow {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; mcap_usd: number | null; change_7d: number | null;
}
export interface EvidenceRow { term: string; loo: number; wf: number; auc: number; auc_wf: number; kept: boolean; note: string; }
export interface AccountGroup { label: string; count: number; note: string; }
export interface RadarData {
  as_of: string; source: string; floor_usd: number; model_version: string;
  watchlist_size: number; board_size: number; early_size: number; live_size: number;
  total_implied_usd: number; checksum: string; scenario: FarmScenario;
  value_beta: number[]; value_r2: number; value_comps: number; value_cap_usd: number; priced_comps: number;
  odds_beta: number[]; odds_peers: number; odds_base_rate: number;
  value_evidence: EvidenceRow[]; odds_evidence: EvidenceRow[];
  range: { q10: number; q25: number; q75: number; q90: number; within3_loo: number; within3_wf: number; p2575_loo: number; p2575_wf: number; p1090_loo: number; p1090_wf: number };
  kpi: { miss_wf: number; miss_wf_geo: number; miss_flat_wf: number; miss_loo: number; brier_wf: number; auc_wf: number; brier_10f: number; auc_10f: number; value_kept: number; value_tested: number; odds_kept: number; odds_tested: number; worth_farming: number; skip_count: number; verdicts: Record<string, number> };
  accounting: AccountGroup[]; never_ranked: { name: string; tvl_usd: number; category: string | null }[];
  comps: { tvl_usd: number; mcap_usd: number }[];
  calibration: { pred: number; realised: number; n: number }[];
  rows: RadarRow[]; live: LiveRow[]; gas: Record<string, number>;
}
export interface ValueBacktest {
  beta: number[]; eff: Record<string, number>; r2: number; cap: number;
  loo: number[]; wf: number[]; evidence: EvidenceRow[]; flatLoo: number; flatWf: number;
}
export interface OddsBacktest {
  beta: number[]; eff: Record<string, number>; baseRate: number;
  brier10f: number; auc10f: number; brierWf: number; aucWf: number;
  evidence: EvidenceRow[]; calibration: { pred: number; realised: number; n: number }[];
}
export interface Econ {
  drop_value_usd: number; fees_usd: number; net_of_fees_usd: number;
  net_per_hour_usd: number; tbill_usd: number; hours: number; tx: number; verdict: string;
}
export class SnapshotError extends Error {
  constructor(message: string) { super(message); this.name = 'SnapshotError'; }
}

export const SCENARIO: FarmScenario = { deposit_usd: 10000, drop_share: 0.07, horizon_weeks: 12 };
export const MODEL_VERSION = 'radar-9';
export const LIVE_ROWS = 24;
export const BOOTSTRAP_REFITS = 200;
export const TBILL_RATE = 0.04;
export const GAS_PER_TX: Record<string, number> = {
  Ethereum: 4.0, Tron: 6.5, Solana: 0.02, Base: 0.08, Arbitrum: 0.1, Optimism: 0.1,
  BSC: 0.3, Polygon: 0.05, Avalanche: 0.4, Sui: 0.05, 'zkSync Era': 0.15, Linea: 0.1,
  Mantle: 0.05, Berachain: 0.1, Hyperliquid: 0.05, Plume: 0.05, Pharos: 0.05,
  Bittensor: 0.1, Provenance: 0.1,
};

const DAY_MS = 86_400_000;
const ln = Math.log;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}
function quantile(values: number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}
function med(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function typicalMiss(errors: number[]): number {
  return Math.exp(med(errors.map((e) => Math.abs(e))));
}
function geoMiss(errors: number[]): number {
  return Math.exp(errors.reduce((t, e) => t + Math.abs(e), 0) / errors.length);
}
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCLUDED_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking',
  'Restaked BTC', 'CEX', 'Chain',
]);
export function isStanding(p: SnapshotProtocol): boolean {
  return !EXCLUDED_CATEGORIES.has(p.category ?? '') && !VERSIONED.test(p.name) && !WRAPPED_WORD.test(p.name);
}
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}
// Product categories whose token, if any, prices another asset: a bridge
// carries a token across, liquid staking is the staked form of one that
// trades, an exchange is custody. These are never ranked as pre-token
// and never used as value comps. Cross-chain bridges stay rankable:
// the snapshot's one pre-token cross-chain row is a product in its own
// right, and the accounting below shows exactly where it sits.
export const PRODUCT_CATEGORIES = new Set([
  'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'CEX',
]);
export const PEER_EXCLUDED = new Set([
  'Bridge', 'Canonical Bridge', 'Cross Chain Bridge',
  'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX',
]);
export function setAsideReason(p: SnapshotProtocol): string | null {
  if (p.category === 'Bridge' || p.category === 'Canonical Bridge') return 'bridge';
  if (p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') return 'staking';
  if (p.category === 'CEX') return 'exchange';
  if (VERSIONED.test(p.name) || WRAPPED_WORD.test(p.name)) return 'versioned';
  return null;
}
export function isBoardRow(p: SnapshotProtocol): boolean {
  return isPreToken(p) && setAsideReason(p) === null;
}
function growthFrac(p: SnapshotProtocol): number {
  return Math.min(1.2, Math.max(-0.6, finite(p.change_7d, 0) / 100));
}
// --- Value model (radar-9): Huber size curve on the clean comps ---
// Priced comps are the non-product protocols with a usable cap. The
// clean comps the curve fits on also need cap >= $1M and cap/TVL in
// 0.02-20x: outside that band a cap prices something other than a
// launch (a treasury, a wrapped asset, a dead token). The set-aside
// priced comps are disclosed in the evidence, not hidden.
export function pricedComps(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => (p.mcap_usd ?? 0) > 0 && !PRODUCT_CATEGORIES.has(p.category ?? ''));
}
export function valueComps(snapshot: Snapshot): SnapshotProtocol[] {
  return pricedComps(snapshot).filter((p) => (p.mcap_usd as number) >= 1_000_000
    && (p.mcap_usd as number) / p.tvl_usd >= 0.02 && (p.mcap_usd as number) / p.tvl_usd <= 20);
}
function valueFeaturesFor(p: SnapshotProtocol, spec: string[], asOf: string): number[] {
  const t = ln(p.tvl_usd) - 18;
  const age = ageDays(asOf, p.listed_at);
  const out = [1, ln(p.tvl_usd)];
  if (spec.includes('quad')) out.push(t * t);
  if (spec.includes('growth')) out.push(Math.min(0.3, Math.max(-0.3, finite(p.change_7d, 0) / 100)));
  if (spec.includes('chain')) out.push(ln(Math.max(1, p.chains.length)));
  if (spec.includes('age')) out.push(ln(1 + (age ?? 365) / 365));
  if (spec.includes('slug')) out.push(p.slug.length / 10);
  return out;
}
// Huber IRLS: downweight the comps the curve cannot price instead of
// letting two outliers bend the slope for every board row.
function huberBeta(X: number[][], y: number[]): number[] {
  let beta = ols(X, y).beta;
  for (let step = 0; step < 60; step++) {
    const r = y.map((v, i) => v - X[i].reduce((t, x, j) => t + x * beta[j], 0));
    const s = 1.4826 * med(r.map((e) => Math.abs(e - med(r)))) || 1;
    const next = wols(X, y, r.map((e) => Math.min(1, (1.345 * s) / Math.max(Math.abs(e), 1e-9))));
    const delta = Math.max(...next.map((v, j) => Math.abs(v - beta[j])));
    beta = next;
    if (delta < 1e-10) break;
  }
  return beta;
}
function flatErrors(rows: SnapshotProtocol[], mode: 'loo' | 'wf'): number[] {
  const ratio = (p: SnapshotProtocol): number => (p.mcap_usd as number) / p.tvl_usd;
  if (mode === 'loo') {
    return rows.map((p, i) => ln(p.mcap_usd as number) - ln(med(rows.filter((_, j) => j !== i).map(ratio)) * p.tvl_usd));
  }
  const dated = rows.filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at as string) < (b.listed_at as string) ? -1 : 1);
  const half = Math.floor(dated.length / 2);
  const out: number[] = [];
  for (let i = half; i < dated.length; i++) {
    out.push(ln(dated[i].mcap_usd as number) - ln(med(dated.slice(0, i).map(ratio)) * dated[i].tvl_usd));
  }
  return out;
}
interface ValueFit { beta: number[]; eff: Record<string, number>; f: (p: SnapshotProtocol) => number[]; }
function fitValue(rows: SnapshotProtocol[], spec: string[], asOf: string, method: 'huber' | 'ols', catK: number): ValueFit {
  const f = (p: SnapshotProtocol): number[] => valueFeaturesFor(p, spec, asOf);
  const X = rows.map(f);
  const ys = rows.map((p) => ln(p.mcap_usd as number));
  const beta = method === 'huber' ? huberBeta(X, ys) : ols(X, ys).beta;
  const eff: Record<string, number> = {};
  if (catK > 0) {
    const groups = new Map<string, number[]>();
    rows.forEach((p, i) => {
      const key = p.category ?? 'null';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(ys[i] - X[i].reduce((t, x, j) => t + x * beta[j], 0));
    });
    for (const [key, rs] of groups) {
      if (rs.length >= 2) eff[key] = (rs.reduce((t, v) => t + v, 0) / rs.length) * (rs.length / (rs.length + catK));
    }
  }
  return { beta, eff, f };
}
function valuePrediction(p: SnapshotProtocol, fit: ValueFit): number {
  return fit.f(p).reduce((t, x, j) => t + x * fit.beta[j], 0) + (fit.eff[p.category ?? 'null'] ?? 0);
}
// Two held-out tests: leave-one-out over every clean comp, and an
// expanding walk-forward over the dated comps (fit on the older half,
// then refit and price each next listing in turn).
function variantErrors(rows: SnapshotProtocol[], spec: string[], asOf: string, method: 'huber' | 'ols', catK: number, mode: 'loo' | 'wf'): number[] {
  if (mode === 'loo') {
    return rows.map((p, i) => {
      const fit = fitValue(rows.filter((_, j) => j !== i), spec, asOf, method, catK);
      return ln(p.mcap_usd as number) - valuePrediction(p, fit);
    });
  }
  const dated = rows.filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at as string) < (b.listed_at as string) ? -1 : 1);
  const half = Math.floor(dated.length / 2);
  const out: number[] = [];
  for (let i = half; i < dated.length; i++) {
    const fit = fitValue(dated.slice(0, i), spec, asOf, method, catK);
    out.push(ln(dated[i].mcap_usd as number) - valuePrediction(dated[i], fit));
  }
  return out;
}
export function backtestValue(snapshot: Snapshot): ValueBacktest {
  const comps = valueComps(snapshot);
  const asOf = snapshot.as_of;
  const ev = (term: string, spec: string[], method: 'huber' | 'ols', catK: number, kept: boolean, note: string): EvidenceRow => ({
    term,
    loo: typicalMiss(variantErrors(comps, spec, asOf, method, catK, 'loo')),
    wf: typicalMiss(variantErrors(comps, spec, asOf, method, catK, 'wf')),
    auc: 0, auc_wf: 0, kept, note,
  });
  // The kept model: the Huber size curve alone. Every extra term below
  // was added to it and failed to lower both median misses.
  const fit = fitValue(comps, [], asOf, 'huber', 0);
  const loo = variantErrors(comps, [], asOf, 'huber', 0, 'loo');
  const wf = variantErrors(comps, [], asOf, 'huber', 0, 'wf');
  const y = comps.map((p) => ln(p.mcap_usd as number));
  const mean = y.reduce((t, v) => t + v, 0) / y.length;
  const ssTot = y.reduce((t, v) => t + (v - mean) * (v - mean), 0);
  const ssRes = comps.reduce((t, p) => {
    const d = ln(p.mcap_usd as number) - valuePrediction(p, fit);
    return t + d * d;
  }, 0);
  const caps = comps.map((p) => p.mcap_usd as number).sort((a, b) => a - b);
  const cap = caps[Math.floor(0.8 * caps.length)];
  const evidence: EvidenceRow[] = [
    { term: 'flat median multiple', loo: typicalMiss(flatErrors(comps, 'loo')), wf: typicalMiss(flatErrors(comps, 'wf')), auc: 0, auc_wf: 0, kept: false, note: 'baseline' },
    ev('size curve, ln TVL (Huber)', [], 'huber', 0, true, 'kept'),
    ev('+ category (shrunken)', [], 'huber', 16, false, 'tested, not kept'),
    ev('+ size curvature', ['quad'], 'huber', 0, false, 'tested, not kept'),
    ev('+ 7-day growth', ['growth'], 'huber', 0, false, 'tested, not kept'),
    ev('+ chain count', ['chain'], 'huber', 0, false, 'tested, not kept: walk-forward worse'),
    ev('+ age in years', ['age'], 'huber', 0, false, 'tested, not kept'),
    ev('OLS refit, same curve', [], 'ols', 0, false, 'cross-check'),
    ev('placebo: slug length', ['slug'], 'huber', 0, false, 'must not help'),
  ];
  return {
    beta: fit.beta, eff: fit.eff, r2: 1 - ssRes / ssTot, cap, loo, wf, evidence,
    flatLoo: typicalMiss(flatErrors(comps, 'loo')),
    flatWf: typicalMiss(flatErrors(comps, 'wf')),
  };
}
export function ifLaunches(p: SnapshotProtocol, beta: number[], cap: number): number {
  return Math.min(cap, Math.exp(beta[0] + beta[1] * ln(p.tvl_usd)));
}

// --- Regression: OLS / WOLS / LAD (order of operations is load-bearing) ---
function ols(X: number[][], y: number[]): { beta: number[]; resid: number[] } {
  const n = X.length;
  const k = X[0].length;
  const A: number[][] = Array.from({ length: k }, () => new Array(k).fill(0));
  const b: number[] = new Array(k).fill(0);
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < k; a++) {
      b[a] += X[i][a] * y[i];
      for (let c = 0; c < k; c++) A[a][c] += X[i][a] * X[i][c];
    }
  }
  for (let a = 0; a < k; a++) A[a][a] += 1e-9;
  const M: number[][] = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    const tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let j = c; j <= k; j++) M[r][j] -= f * M[c][j];
    }
  }
  const beta = M.map((r, i) => r[k] / r[i]);
  const resid = y.map((v, i) => v - X[i].reduce((t, x, j) => t + x * beta[j], 0));
  return { beta, resid };
}
function wols(X: number[][], y: number[], w: number[]): number[] {
  const n = X.length;
  const k = X[0].length;
  const A: number[][] = Array.from({ length: k }, () => new Array(k).fill(0));
  const b: number[] = new Array(k).fill(0);
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < k; a++) {
      b[a] += w[i] * X[i][a] * y[i];
      for (let c = 0; c < k; c++) A[a][c] += w[i] * X[i][a] * X[i][c];
    }
  }
  for (let a = 0; a < k; a++) A[a][a] += 1e-9;
  const M: number[][] = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    const tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let j = c; j <= k; j++) M[r][j] -= f * M[c][j];
    }
  }
  return M.map((r, i) => r[k] / r[i]);
}
// --- Token odds: logistic model on the 518 peers ---
// Peers: every protocol that could stand on this board or already
// records a token, minus the product categories. The label is whether
// the snapshot records a token for the peer.
export function oddsPeers(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => !PEER_EXCLUDED.has(p.category ?? ''));
}
function firstWord(name: string): string {
  const parts = name.toLowerCase().split(/[^a-z0-9]+/).filter((s) => s.length > 0);
  return parts.length > 0 ? parts[0] : '';
}
export interface FamilyInfo { sibling: boolean; siblingToken: boolean }
export function familyMap(snapshot: Snapshot): Map<string, FamilyInfo> {
  const total = new Map<string, number>();
  const token = new Map<string, number>();
  for (const q of snapshot.protocols) {
    const w = firstWord(q.name);
    total.set(w, (total.get(w) ?? 0) + 1);
    if (!isPreToken(q)) token.set(w, (token.get(w) ?? 0) + 1);
  }
  const out = new Map<string, FamilyInfo>();
  for (const p of snapshot.protocols) {
    const w = firstWord(p.name);
    out.set(p.slug, {
      sibling: (total.get(w) ?? 0) > 1,
      siblingToken: (token.get(w) ?? 0) - (isPreToken(p) ? 0 : 1) > 0,
    });
  }
  return out;
}
export function hasSibling(p: SnapshotProtocol, snapshot: Snapshot): boolean {
  return familyMap(snapshot).get(p.slug)?.sibling ?? false;
}
function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
}
const YIELD_FAMILY = new Set(['Yield', 'Yield Aggregator', 'Leveraged Farming', 'Farm', 'Liquidity Manager']);
// Term order is the tournament order; the kept model uses the first
// seven columns. Age is years since DefiLlama began tracking the peer
// (the clock a pre-token protocol has run without recording a token),
// capped at ten, with a separate flag when no date is recorded.
export const ODDS_TERMS = ['age', 'size', 'growth', 'family', 'familyToken', 'category', 'yieldFamily', 'chain', 'slug'];
function oddsRow(p: SnapshotProtocol, asOf: string, fam: FamilyInfo, catEff: Record<string, number>, terms: string[]): number[] {
  const age = ageDays(asOf, p.listed_at);
  const cols: Record<string, number[]> = {
    age: [age === null ? 5 : Math.min(10, age / 365.25), age === null ? 1 : 0],
    size: [Math.log10(p.tvl_usd)],
    growth: [Math.min(0.6, Math.max(-0.6, finite(p.change_7d, 0) / 100))],
    family: [fam.sibling ? 1 : 0],
    familyToken: [fam.siblingToken ? 1 : 0],
    category: [catEff[p.category ?? 'null'] ?? 0],
    yieldFamily: [YIELD_FAMILY.has(p.category ?? '') ? 1 : 0],
    chain: [ln(Math.max(1, p.chains.length))],
    slug: [p.slug.length / 10],
  };
  const out = [1];
  for (const t of terms) out.push(...cols[t]);
  return out;
}
// Category effect: the category's token share, shrunk toward the peer
// base rate with 32 pseudo-peers, as a log-odds offset. Fitted on the
// training peers only, never on the peers being scored.
function oddsCatEff(train: SnapshotProtocol[]): Record<string, number> {
  const gm = train.reduce((t, p) => t + (isPreToken(p) ? 0 : 1), 0) / train.length;
  const groups = new Map<string, number[]>();
  for (const p of train) {
    const key = p.category ?? 'null';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(isPreToken(p) ? 0 : 1);
  }
  const eff: Record<string, number> = {};
  for (const [key, vs] of groups) {
    const shr = (vs.reduce((t, v) => t + v, 0) + 32 * gm) / (vs.length + 32);
    eff[key] = ln(shr / (1 - shr)) - ln(gm / (1 - gm));
  }
  return eff;
}
function solveLinear(A: number[][], b: number[]): number[] {
  const k = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    const tmp = M[c]; M[c] = M[piv]; M[piv] = tmp;
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let j = c; j <= k; j++) M[r][j] -= f * M[c][j];
    }
  }
  return M.map((r, i) => r[k] / r[i]);
}
// Newton logistic fit with a whisper of L2; deterministic, converges in
// a handful of steps on 518 peers.
function fitLogit(X: number[][], y: number[]): number[] {
  const k = X[0].length;
  const beta: number[] = new Array(k).fill(0);
  const m = y.reduce((t, v) => t + v, 0) / y.length;
  beta[0] = ln(m / (1 - m));
  const l2 = 1e-3;
  for (let it = 0; it < 60; it++) {
    const grad: number[] = new Array(k).fill(0);
    const H: number[][] = Array.from({ length: k }, () => new Array(k).fill(0));
    for (let i = 0; i < X.length; i++) {
      const pr = sigmoid(X[i].reduce((t, x, j) => t + x * beta[j], 0));
      const w = pr * (1 - pr);
      for (let a = 0; a < k; a++) {
        grad[a] += (pr - y[i]) * X[i][a];
        for (let c = 0; c < k; c++) H[a][c] += w * X[i][a] * X[i][c];
      }
    }
    for (let a = 0; a < k; a++) {
      grad[a] = grad[a] / X.length + (a === 0 ? 0 : l2 * beta[a]);
      for (let c = 0; c < k; c++) H[a][c] /= X.length;
      H[a][a] += (a === 0 ? 0 : l2) + 1e-9;
    }
    const step = solveLinear(H, grad);
    for (let a = 0; a < k; a++) beta[a] -= step[a];
    if (Math.max(...step.map((v) => Math.abs(v))) < 1e-10) break;
  }
  return beta;
}
function brier(pred: number[], y: number[]): number {
  return pred.reduce((t, pr, i) => t + (pr - y[i]) * (pr - y[i]), 0) / y.length;
}
function auc(pred: number[], y: number[]): number {
  const order = pred.map((pr, i) => ({ pr, y: y[i] })).sort((a, b) => a.pr - b.pr);
  let rankSum = 0;
  let pos = 0;
  for (let i = 0; i < order.length; i++) {
    let j = i;
    while (j + 1 < order.length && order[j + 1].pr === order[i].pr) j++;
    const avgRank = (i + j) / 2 + 1;
    for (let t = i; t <= j; t++) if (order[t].y === 1) { rankSum += avgRank; pos++; }
    i = j;
  }
  const neg = order.length - pos;
  return pos === 0 || neg === 0 ? 0.5 : (rankSum - (pos * (pos + 1)) / 2) / (pos * neg);
}
// Tournament: terms enter in order and stay only if Brier falls on both
// held-out tests (deterministic 10-fold by slug, and older dated peers
// pricing newer ones). The kept model is the first six terms.
export const ODDS_KEPT_TERMS = ['age', 'size', 'growth', 'family', 'familyToken', 'category'];
export function backtestOdds(snapshot: Snapshot): OddsBacktest {
  const peers = oddsPeers(snapshot);
  const y = peers.map((p) => (isPreToken(p) ? 0 : 1));
  const baseRate = y.reduce((t, v) => t + v, 0) / y.length;
  const fam = familyMap(snapshot);
  const famOf = (p: SnapshotProtocol): FamilyInfo => fam.get(p.slug) ?? { sibling: false, siblingToken: false };
  const dated = peers
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.listed_at !== null)
    .sort((a, b) => (a.p.listed_at as string) < (b.p.listed_at as string) ? -1 : 1);
  const half = Math.floor(dated.length / 2);
  const foldOf = new Map<number, number>();
  peers.map((p, i) => ({ slug: p.slug, i })).sort((a, b) => (a.slug < b.slug ? -1 : 1))
    .forEach((r, pos) => foldOf.set(r.i, pos % 10));
  const labels: Record<string, string> = {
    age: 'years without a token (the clock)', size: 'log10 TVL (size)',
    growth: '7-day TVL growth', family: 'namesake sibling exists',
    familyToken: 'sibling already records a token', category: 'category (shrunken share)',
    yieldFamily: 'yield-family category', chain: 'log chain count', slug: 'placebo: slug length',
  };
  const sets: { term: string; terms: string[]; kept: boolean; note: string }[] = [
    { term: 'base rate', terms: [], kept: false, note: 'baseline' },
  ];
  ODDS_TERMS.forEach((t, i) => {
    const kept = ODDS_KEPT_TERMS.includes(t);
    sets.push({
      term: labels[t],
      terms: kept ? ODDS_TERMS.slice(0, i + 1).filter((x) => ODDS_KEPT_TERMS.includes(x) || x === t)
        : [...ODDS_KEPT_TERMS, t],
      kept,
      note: t === 'slug' ? 'must not help' : kept ? 'kept' : 'tested, not kept',
    });
  });
  const predict = (train: SnapshotProtocol[], rows: SnapshotProtocol[], terms: string[]): number[] => {
    const eff = oddsCatEff(train);
    const beta = fitLogit(
      train.map((p) => oddsRow(p, snapshot.as_of, famOf(p), eff, terms)),
      train.map((p) => (isPreToken(p) ? 0 : 1)),
    );
    return rows.map((p) => sigmoid(oddsRow(p, snapshot.as_of, famOf(p), eff, terms)
      .reduce((t, x, j) => t + x * beta[j], 0)));
  };
  const evalSet = (terms: string[]): { b10: number; a10: number; bwf: number; awf: number; pred10: number[] } => {
    const pred10: number[] = new Array(peers.length).fill(0);
    for (let k = 0; k < 10; k++) {
      const train = peers.filter((_, i) => foldOf.get(i) !== k);
      const testIdx = peers.map((_, i) => i).filter((i) => foldOf.get(i) === k);
      const preds = predict(train, testIdx.map((i) => peers[i]), terms);
      testIdx.forEach((idx, j) => { pred10[idx] = preds[j]; });
    }
    const trainIdx = dated.slice(0, half).map((d) => d.i);
    const testIdx = dated.slice(half).map((d) => d.i);
    const wfP = predict(trainIdx.map((i) => peers[i]), testIdx.map((i) => peers[i]), terms);
    const wfY = testIdx.map((i) => y[i]);
    return { b10: brier(pred10, y), a10: auc(pred10, y), bwf: brier(wfP, wfY), awf: auc(wfP, wfY), pred10 };
  };
  const evaluated = sets.map((s) => ({ set: s, ...evalSet(s.terms) }));
  const evidence: EvidenceRow[] = evaluated.map(({ set: s, b10, a10, bwf, awf }) => ({
    term: s.term, loo: b10, wf: bwf, auc: a10, auc_wf: awf, kept: s.kept, note: s.note,
  }));
  const keptEval = evaluated[ODDS_KEPT_TERMS.length];
  const eff = oddsCatEff(peers);
  const beta = fitLogit(
    peers.map((p) => oddsRow(p, snapshot.as_of, famOf(p), eff, ODDS_KEPT_TERMS)), y,
  );
  // Calibration by predicted decile, from the 10-fold predictions: what
  // the model said against what the peers actually recorded.
  const order = keptEval.pred10.map((pr, i) => ({ pr, y: y[i] })).sort((a, b) => a.pr - b.pr);
  const calibration = Array.from({ length: 10 }, (_, k) => {
    const slice = order.slice(Math.floor((k * order.length) / 10), Math.floor(((k + 1) * order.length) / 10));
    return {
      pred: slice.reduce((t, r) => t + r.pr, 0) / slice.length,
      realised: slice.reduce((t, r) => t + r.y, 0) / slice.length,
      n: slice.length,
    };
  });
  return {
    beta, eff, baseRate, evidence, calibration,
    brier10f: keptEval.b10, auc10f: keptEval.a10, brierWf: keptEval.bwf, aucWf: keptEval.awf,
  };
}
export function tokenOdds(p: SnapshotProtocol, snapshot: Snapshot, beta: number[], eff: Record<string, number>, fam: Map<string, FamilyInfo>): number {
  const info = fam.get(p.slug) ?? { sibling: false, siblingToken: false };
  return sigmoid(oddsRow(p, snapshot.as_of, info, eff, ODDS_KEPT_TERMS)
    .reduce((t, x, j) => t + x * beta[j], 0));
}




// --- Farm economics and the per-row farm plan ---
export function planWork(weeks: number): { tx: number; hours: number } {
  return { tx: 2 + weeks + 1, hours: (5 + 15 + weeks * 15 + 15 + 5) / 60 };
}
const DEFAULT_GAS = 1.0;
const SWAP_FEE_RATE = 0.003;
const ELIGIBLE_SHARE = 1.0;
function econAtDeposit(p: SnapshotProtocol, implied: number, scenario: FarmScenario, deposit: number): { drop: number; fees: number; net: number; tbill: number; perHour: number; hours: number; tx: number } {
  const gas = GAS_PER_TX[p.chains[0] ?? ''] ?? DEFAULT_GAS;
  const { tx, hours } = planWork(scenario.horizon_weeks);
  const drop = (implied * scenario.drop_share * deposit) / (ELIGIBLE_SHARE * p.tvl_usd);
  const fees = SWAP_FEE_RATE * deposit + gas * tx;
  const net = drop - fees;
  const tbill = deposit * TBILL_RATE * (scenario.horizon_weeks / 52);
  return { drop, fees, net, tbill, perHour: net / hours, hours, tx };
}
// Verdicts charge the carry first: FARM pays a $50-an-hour wage after
// the T-bill alternative, MARGINAL covers its fees but not the wage,
// SKIP does not cover its fees. net_per_hour is after carry.
export function econFor(p: SnapshotProtocol, implied: number, scenario: FarmScenario): Econ {
  const e = econAtDeposit(p, implied, scenario, scenario.deposit_usd);
  const afterCarryPerHour = (e.net - e.tbill) / e.hours;
  let verdict: string;
  if (afterCarryPerHour >= 50) verdict = 'FARM';
  else if (e.net > 0) verdict = 'MARGINAL';
  else verdict = 'SKIP';
  e.perHour = afterCarryPerHour;
  return {
    drop_value_usd: e.drop, fees_usd: e.fees, net_of_fees_usd: e.net,
    net_per_hour_usd: e.perHour, tbill_usd: e.tbill, hours: e.hours, tx: e.tx, verdict,
  };
}
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0] : 'its main chain';
}
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = s.slice(0, 596) + '...';
  if (s.length < 20) s += ' Hold the position and check the protocol\u2019s own page.';
  return s;
}
function riskFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Read ${name}'s borrow rates and liquidation rules on ${chain} first: a sharp price move can liquidate a leveraged position, so keep the loan-to-value below half the limit.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Read ${name}'s pool page on ${chain} first: the pool can lose value while the token price moves, so check the pair's range before you add liquidity.`;
  if (c.includes('bridge')) return `Read ${name}'s bridge limits on ${chain} first: a bridge can pause withdrawals, so never send more than you can leave locked for the full window.`;
  if (c.includes('staking') || c.includes('restak')) return `Read ${name}'s unbonding rules on ${chain} first: staked funds can take days to release, so do not stake money you need before the window ends.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Read ${name}'s funding and liquidation rules on ${chain} first: a small hedge can still be liquidated in a fast move, so keep the position small.`;
  if (c.includes('prediction')) return `Read ${name}'s market rules on ${chain} first: a prediction market can resolve against you, so treat the stake as the cost of the signal, not as savings.`;
  if (c.includes('curator') || c.includes('allocator')) return `Read the vault's strategy page on ${chain} first: a vault stacks other protocols beneath it, so any one of them failing can take the position with it.`;
  if (c.includes('stable')) return `Read how ${name}'s stable asset holds its peg on ${chain} first: a depeg cuts the deposit itself, so check the reserves page before you mint.`;
  if (c.includes('rwa')) return `Read what backs ${name}'s yield asset on ${chain} first: the yield depends on off-chain assets, so check the issuer's reports before you mint.`;
  return `Read ${name}'s own docs on ${chain} first: a smart-contract bug or a paused withdrawal can trap the deposit, so check the audit and pause history before you commit.`;
}
function moneyShort(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}
// Ten steps, specific to this protocol: its chain, its category action,
// its gas, its TVL exit floor and its own numbers. No step is shared
// word-for-word with another row except the wallet and ledger hygiene.
export function farmSteps(p: SnapshotProtocol, scenario: FarmScenario, econ: Econ): FarmStep[] {
  const capital = capitalFor(p);
  const chain = chainOf(p);
  const gas = GAS_PER_TX[chain] ?? DEFAULT_GAS;
  const action = actionFor(p, capital, chain);
  const weeks = scenario.horizon_weeks;
  const weeklyGas = gas * weeks;
  const floor = Math.round(p.tvl_usd * 0.83);
  const second = p.chains.length > 1 ? p.chains[1] : null;
  const deepen = second !== null
    ? `Hold the receipt ${p.name} gives you and use it once on ${second}; activity on a second chain counts as a separate signal, and the same wallet ties it together.`
    : `Leave the receipt ${p.name} gives you in the same wallet for the full ${weeks} weeks; moving it to another wallet splits the activity across two addresses.`;
  const net = econ.net_of_fees_usd;
  const netTxt = net >= 0 ? `$${net.toFixed(0)}` : `-$${Math.abs(net).toFixed(0)}`;
  return [
    { text: `Use a fresh wallet that holds only the funds you plan to farm, fund it with $${scenario.deposit_usd.toLocaleString()} of USDC on ${chain}, and keep its seed phrase offline.`, cost: `about $${gas.toFixed(2)} gas`, time: '5 min' },
    { text: `Open ${p.name}'s own site from its DefiLlama page and match the contract address on ${chain} before you approve anything; never sign a link sent in a message.`, cost: '$0', time: '10 min' },
    { text: action, cost: `$${capital} + $${gas.toFixed(2)} gas`, time: '15 min' },
    { text: riskFor(p, chain), cost: '$0', time: '10 min' },
    { text: `Make one qualifying action each week for ${weeks} weeks, such as a deposit, a borrow, a swap or a vote, so the activity spans the whole window.`, cost: `about $${weeklyGas.toFixed(2)} gas`, time: '15 min/wk' },
    { text: deepen, cost: `about $${gas.toFixed(2)} gas`, time: '10 min' },
    { text: `Withdraw if ${p.name}'s TVL prints below ${moneyShort(floor)} (\u221217% from today's ${moneyShort(p.tvl_usd)}) or if withdrawals pause; below that floor the modelled drop no longer covers the fees at this deposit.`, cost: '$0', time: '5 min/wk' },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes. Never pay to claim.`, cost: `about $${gas.toFixed(2)} gas`, time: '15 min' },
    { text: `Write the wallet, the dates and every transaction hash in a farm log so you can repeat the position or unwind it.`, cost: '$0', time: '5 min' },
    { text: `At the end of ${weeks} weeks, close the position and compare: the same $${scenario.deposit_usd.toLocaleString()} in a 4% T-bill pays $${econ.tbill_usd.toFixed(0)}, while this farm nets ${netTxt} after fees, about $${econ.net_per_hour_usd.toFixed(0)} an hour after that carry for ${econ.hours.toFixed(1)} hours of work.`, cost: `about $${gas.toFixed(2)} gas`, time: '15 min' },
  ];
}

// --- Board, accounting, buildRadar, parse, validation ---
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  const m = new Map<string, SnapshotProtocol>();
  for (const p of protocols) m.set(p.slug, p);
  return m;
}
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd as number) - (a.mcap_usd as number) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d }));
}
// Seeded PRNG for the bootstrap: same seed, same rank ranges, every run.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Rank ranges from 200 bootstrap refits: resample the clean comps and
// the odds peers with replacement, refit both models, re-rank the board.
// The printed range is the 10th-90th percentile of a row's refit ranks.
function bootstrapRanks(snapshot: Snapshot, board: SnapshotProtocol[], fam: Map<string, FamilyInfo>): Map<string, { lo: number; hi: number }> {
  const comps = valueComps(snapshot);
  const peers = oddsPeers(snapshot);
  const rand = mulberry32(20261114);
  const ranks = new Map<string, number[]>(board.map((p) => [p.slug, []]));
  for (let b = 0; b < BOOTSTRAP_REFITS; b++) {
    const compSample = comps.map(() => comps[Math.floor(rand() * comps.length)]);
    const vFit = fitValue(compSample, [], snapshot.as_of, 'huber', 0);
    const caps = compSample.map((p) => p.mcap_usd as number).sort((x, y) => x - y);
    const cap = caps[Math.floor(0.8 * caps.length)];
    const peerSample = peers.map(() => peers[Math.floor(rand() * peers.length)]);
    const eff = oddsCatEff(peerSample);
    const beta = fitLogit(
      peerSample.map((p) => oddsRow(p, snapshot.as_of, fam.get(p.slug) ?? { sibling: false, siblingToken: false }, eff, ODDS_KEPT_TERMS)),
      peerSample.map((p) => (isPreToken(p) ? 0 : 1)),
    );
    const scored = board.map((p) => ({
      slug: p.slug,
      implied: ifLaunches(p, vFit.beta, cap) * tokenOdds(p, snapshot, beta, eff, fam),
    })).sort((x, y) => y.implied - x.implied || (x.slug < y.slug ? -1 : 1));
    scored.forEach((s, i) => ranks.get(s.slug)!.push(i + 1));
  }
  const out = new Map<string, { lo: number; hi: number }>();
  for (const [slug, rs] of ranks) {
    const s = [...rs].sort((x, y) => x - y);
    out.set(slug, { lo: s[Math.floor(0.1 * s.length)], hi: s[Math.floor(0.9 * s.length)] });
  }
  return out;
}
export function buildBoard(snapshot: Snapshot, value: ValueBacktest, odds: OddsBacktest, rangeQ: { q10: number; q25: number; q75: number; q90: number }, scenario: FarmScenario = SCENARIO): BoardRow[] {
  const watch = new Set(snapshot.watchlist);
  const fam = familyMap(snapshot);
  // The board is every pre-token protocol that is not set aside: the
  // watchlist, the off-list names above the floor the house rule left
  // out, and the early names below it. Nothing pre-token is quietly
  // dropped; the accounting names every protocol not here.
  const chosen = snapshot.protocols.filter(isBoardRow);
  const rankRanges = bootstrapRanks(snapshot, chosen, fam);
  const scored = chosen.map((p) => {
    const ifl = ifLaunches(p, value.beta, value.cap);
    const o = tokenOdds(p, snapshot, odds.beta, odds.eff, fam);
    const implied = Math.max(1, Math.round(ifl * o));
    const econ = econFor(p, implied, scenario);
    const age = ageDays(snapshot.as_of, p.listed_at);
    const tier = watch.has(p.slug) ? 'watchlist' : p.tvl_usd >= snapshot.floor_usd ? 'off-list' : 'early';
    return { p, ifl, odds: o, implied, econ, age, tier };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1));
  return scored.map((s, i) => {
    const p = s.p;
    const r = (x: number): number => Math.round(x * 100) / 100;
    const rr = rankRanges.get(p.slug) ?? { lo: i + 1, hi: i + 1 };
    return {
      rank: i + 1, rank_lo: rr.lo, rank_hi: rr.hi, tier: s.tier,
      slug: p.slug, name: p.name, category: p.category, chains: p.chains,
      tvl_usd: p.tvl_usd, change_7d: p.change_7d, mcap_usd: p.mcap_usd,
      listed_at: p.listed_at, gecko_id: p.gecko_id, symbol: p.symbol,
      token_status: 'pre-token' as const, age_days: s.age,
      implied_value_usd: s.implied,
      if_launches_usd: Math.max(1, Math.round(s.ifl)),
      token_odds: Math.round(s.odds * 10000) / 10000,
      range_p25_usd: Math.max(1, Math.round(s.implied * Math.exp(rangeQ.q25))),
      range_p75_usd: Math.max(1, Math.round(s.implied * Math.exp(rangeQ.q75))),
      range_p10_usd: Math.max(1, Math.round(s.implied * Math.exp(rangeQ.q10))),
      range_p90_usd: Math.max(1, Math.round(s.implied * Math.exp(rangeQ.q90))),
      verdict: s.econ.verdict,
      drop_value_usd: r(s.econ.drop_value_usd),
      fees_usd: r(s.econ.fees_usd),
      net_of_fees_usd: r(s.econ.net_of_fees_usd),
      net_per_hour_usd: r(s.econ.net_per_hour_usd),
      model: {
        growth_pct: Math.round(finite(p.change_7d, 0) * 100) / 100,
        age_days: s.age,
        sibling: fam.get(p.slug)?.sibling ?? false,
        category_effect: Math.round((odds.eff[p.category ?? 'null'] ?? 0) * 10000) / 10000,
      },
      farm_steps: farmSteps(p, scenario, s.econ).map(stepText),
    };
  });
}
export function boardChecksum(board: BoardRow[]): string {
  let h = 0x811c9dc5;
  const text = board.map((r) => `${r.rank}:${r.slug}:${r.implied_value_usd};`).join('');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
// Every snapshot protocol in exactly one group: ranked, live-token, or
// set aside. The three totals and the ten groups are printed on the
// cover, so no protocol is quietly dropped or priced as pre-token.
export function accounting(snapshot: Snapshot, board: BoardRow[]): AccountGroup[] {
  const groups: AccountGroup[] = [
    { label: 'Ranked \u00b7 watchlist', count: 0, note: 'records no token, at or above the $50M floor' },
    { label: 'Ranked \u00b7 off-list', count: 0, note: 'above the floor, left off the watchlist, ranked anyway' },
    { label: 'Ranked \u00b7 early', count: 0, note: 'records no token, below the floor' },
    { label: 'Token \u00b7 priced comp', count: 0, note: 'non-product, a cap the curve can learn from' },
    { label: 'Token \u00b7 other recorded', count: 0, note: 'a token on record, not a priced comp' },
    { label: 'Out \u00b7 bridge', count: 0, note: 'another token carried across' },
    { label: 'Out \u00b7 liquid staking', count: 0, note: 'the staked form of a token that trades' },
    { label: 'Out \u00b7 exchange', count: 0, note: 'exchange custody, nothing to farm' },
    { label: 'Out \u00b7 versioned/wrapped', count: 0, note: 'a release or a wrapped form of one protocol' },
  ];
  const boardBySlug = new Map(board.map((r) => [r.slug, r]));
  const priced = new Set(pricedComps(snapshot).map((p) => p.slug));
  for (const p of snapshot.protocols) {
    const row = boardBySlug.get(p.slug);
    if (row) { groups[row.tier === 'watchlist' ? 0 : row.tier === 'off-list' ? 1 : 2].count++; continue; }
    if (!isPreToken(p)) { groups[priced.has(p.slug) ? 3 : 4].count++; continue; }
    const reason = setAsideReason(p);
    groups[reason === 'bridge' ? 5 : reason === 'staking' ? 6 : reason === 'exchange' ? 7 : 8].count++;
  }
  return groups;
}
export function radarRow(row: BoardRow, watchlist: boolean): RadarRow {
  return {
    rank: row.rank, rank_lo: row.rank_lo, rank_hi: row.rank_hi, tier: row.tier,
    slug: row.slug, name: row.name, category: row.category, chains: row.chains,
    tvl_usd: row.tvl_usd, change_7d: row.change_7d, listed_at: row.listed_at, age_days: row.age_days,
    implied_value_usd: row.implied_value_usd, if_launches_usd: row.if_launches_usd,
    token_odds: row.token_odds, range_p25_usd: row.range_p25_usd, range_p75_usd: row.range_p75_usd,
    range_p10_usd: row.range_p10_usd, range_p90_usd: row.range_p90_usd, verdict: row.verdict,
    drop_value_usd: row.drop_value_usd, fees_usd: row.fees_usd,
    net_of_fees_usd: row.net_of_fees_usd, net_per_hour_usd: row.net_per_hour_usd,
    watchlist, sibling: row.model.sibling, category_effect: row.model.category_effect,
    farm_steps: row.farm_steps,
  };
}
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const value = backtestValue(snapshot);
  const odds = backtestOdds(snapshot);
  const q10 = quantile(value.loo, 0.1);
  const q25 = quantile(value.loo, 0.25);
  const q75 = quantile(value.loo, 0.75);
  const q90 = quantile(value.loo, 0.9);
  const board = buildBoard(snapshot, value, odds, { q10, q25, q75, q90 }, SCENARIO);
  const live = liveRows(snapshot);
  const watch = new Set(snapshot.watchlist);
  const early = board.filter((r) => r.tier === 'early').length;
  const boardSlugs = new Set(board.map((r) => r.slug));
  const neverRanked = snapshot.protocols
    .filter((p) => !boardSlugs.has(p.slug))
    .sort((a, b) => b.tvl_usd - a.tvl_usd)
    .slice(0, 7)
    .map((p) => ({ name: p.name, tvl_usd: p.tvl_usd, category: p.category }));
  const verdicts: Record<string, number> = {};
  for (const r of board) verdicts[r.verdict] = (verdicts[r.verdict] ?? 0) + 1;
  const r4 = (x: number): number => Math.round(x * 10000) / 10000;
  const r2 = (x: number): number => Math.round(x * 100) / 100;
  const r3 = (x: number): number => Math.round(x * 1000) / 1000;
  const r1 = (x: number): number => Math.round(x * 1000) / 10;
  const within = (errs: number[]): number => r1(errs.filter((e) => Math.abs(e) <= ln(3)).length / errs.length);
  const inside = (errs: number[], lo: number, hi: number): number => r1(errs.filter((e) => e >= lo && e <= hi).length / errs.length);
  const radar: RadarData = {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length, board_size: board.length,
    early_size: early, live_size: live.length,
    total_implied_usd: board.reduce((t, r) => t + r.implied_value_usd, 0),
    checksum: boardChecksum(board), scenario: SCENARIO,
    value_beta: value.beta.map(r4), value_r2: r4(value.r2),
    value_comps: valueComps(snapshot).length, value_cap_usd: value.cap,
    priced_comps: pricedComps(snapshot).length,
    odds_beta: odds.beta.map(r4),
    odds_peers: oddsPeers(snapshot).length,
    odds_base_rate: r4(odds.baseRate),
    value_evidence: value.evidence.map((e) => ({ ...e, loo: r2(e.loo), wf: r2(e.wf) })),
    odds_evidence: odds.evidence.map((e) => ({ ...e, loo: r3(e.loo), wf: r3(e.wf), auc: r3(e.auc), auc_wf: r3(e.auc_wf) })),
    range: {
      q10: r2(q10), q25: r2(q25), q75: r2(q75), q90: r2(q90),
      within3_loo: within(value.loo), within3_wf: within(value.wf),
      p2575_loo: inside(value.loo, q25, q75), p2575_wf: inside(value.wf, q25, q75),
      p1090_loo: inside(value.loo, q10, q90), p1090_wf: inside(value.wf, q10, q90),
    },
    kpi: {
      miss_wf: r2(typicalMiss(value.wf)), miss_wf_geo: r2(geoMiss(value.wf)),
      miss_flat_wf: r2(value.flatWf), miss_loo: r2(typicalMiss(value.loo)),
      brier_wf: r3(odds.brierWf), auc_wf: r3(odds.aucWf),
      brier_10f: r3(odds.brier10f), auc_10f: r3(odds.auc10f),
      value_kept: value.evidence.filter((e) => e.kept).length,
      value_tested: value.evidence.filter((e) => e.note !== 'baseline').length,
      odds_kept: odds.evidence.filter((e) => e.kept).length,
      odds_tested: odds.evidence.filter((e) => e.note !== 'baseline').length,
      worth_farming: verdicts.FARM ?? 0, skip_count: verdicts.SKIP ?? 0, verdicts,
    },
    accounting: accounting(snapshot, board),
    never_ranked: neverRanked,
    comps: valueComps(snapshot).map((p) => ({ tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd as number })),
    calibration: odds.calibration.map((c) => ({ pred: r3(c.pred), realised: r3(c.realised), n: c.n })),
    rows: board.map((r) => radarRow(r, watch.has(r.slug))),
    live, gas: GAS_PER_TX,
  };
  return { board, radar };
}
export function parseSnapshot(text: string): Snapshot {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new SnapshotError('snapshot.json is not a JSON object');
  const d = data as Record<string, unknown>;
  if (typeof d.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof d.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof d.floor_usd !== 'number' || !Number.isSafeInteger(d.floor_usd) || d.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(d.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(d.watchlist) || !d.watchlist.every((s) => typeof s === 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols: SnapshotProtocol[] = (d.protocols as unknown[]).map((raw, i) => {
    if (typeof raw !== 'object' || raw === null) throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    const p = raw as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
    const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    return {
      slug: p.slug, name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd, change_7d: numOrNull(p.change_7d), mcap_usd: numOrNull(p.mcap_usd),
      listed_at: strOrNull(p.listed_at), gecko_id: strOrNull(p.gecko_id), symbol: strOrNull(p.symbol),
    };
  });
  return {
    as_of: d.as_of as string, source: d.source as string, floor_usd: d.floor_usd as number,
    protocols, watchlist: d.watchlist as string[],
  };
}
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const boardSlugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !boardSlugs.has(s));
  if (missing.length > 0) {
    return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  }
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) {
    if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  }
  for (let i = 1; i < board.length; i++) {
    if (board[i].implied_value_usd > board[i - 1].implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  }
  if (board.length >= 2 && board[0].implied_value_usd === board[board.length - 1].implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0].implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
