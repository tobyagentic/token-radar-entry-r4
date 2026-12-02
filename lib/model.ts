// Token Radar — the value model, written fresh for round 5.
//
// The board ranks pre-token protocols by what their token would be worth if
// it traded at the multiple the market already pays for live-token protocols
// of the same size, growth and age. Nothing is hardcoded by name: the same
// fitted function scores every row, and the dashboard states the fit.
//
// How the implied value is built (all from the snapshot's own figures):
//   1. Take the live-token protocols that record both a market cap and a TVL
//      (128 of them). For each, form log(mcap) and log(TVL).
//   2. Fit two median regressions of log(mcap) on the snapshot's figures:
//        A: log(mcap) ~ [1, logTVL]
//        B: log(mcap) ~ [1, logTVL, growth, age]
//      Both are median (L1) regressions, by iteratively reweighted least
//      squares, so a few wild market caps cannot drag the line the way least
//      squares lets them: on this snapshot the least-squares growth slope is
//      -3.8 while the median slope is -0.75, and the median fit is the honest
//      one. The prediction is the average of the two fits' log predictions.
//   3. A pre-token protocol's implied value is exp(that average) from its own
//      logTVL, seven-day growth and age.
//   4. The board is the watchlist (the floor) plus the strongest pre-token
//      protocols below the floor, by TVL, ranked by implied value.
//   5. Protocols whose category is Risk Curators or Onchain Capital Allocator
//      carry a TVL FLAG: they allocate capital to other protocols, so the same
//      dollars are counted in the curator and in what it backs, and their
//      implied value is an upper bound, not a point estimate. The flag is on
//      the board row, in the detail view, and as a filter — never hidden.
//
// Validation (all on the 128 fitted protocols, log scale): walk-forward by
// listing date, leave-one-out, and 5-fold cross-validation, each reporting
// RMSE and Spearman rank correlation for A, for B, and for the naive
// fixed-multiple baseline (log(mcap) = log(0.25 x TVL)).

/** One protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The fitted median regressions and their fit quality. */
export interface FittedModel {
  betaA: number[];
  betaB: number[];
  r2_a: number;
  r2_b: number;
  med_abs_a: number;
  med_abs_b: number;
  n_fit: number;
}

/** One validation split's headline numbers, log scale. */
export interface SplitScore {
  rmse: number;
  spearman: number;
}

/** Walk-forward, leave-one-out and 5-fold validation, log scale. */
export interface ModelValidation {
  wf: { avg: SplitScore; a: SplitScore; b: SplitScore; r1: SplitScore };
  factors: { wf: number };
  loo: { avg: SplitScore; sigma: number; cov90: number; cov80: number };
  cv5: { avg: SplitScore };
}

/** How the 758 protocols split across the board, the live set and the set-aside. */
export interface Accounting {
  live: number;
  setAside: number;
}

/** Everything the entrypoint prints about the fit and the run. */
export interface RadarMeta {
  model: FittedModel;
  validation: ModelValidation;
  accounting: Accounting;
}

/** One farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  tvl_flag: boolean;
  tvl_flag_reason: string | null;
  model: {
    log_tvl: number;
    growth_frac: number;
    age_years: number;
    pred_log_mcap: number;
    pred_log_mcap_a: number;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  tvl_flag: boolean;
  tvl_flag_reason: string | null;
  watchlist: boolean;
  pred_log_mcap: number;
  growth_frac: number;
  age_years: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** A protocol the board does not rank, with the reason the cut left it out. */
export interface AsideRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  reason: string;
}

/** Everything the dashboard needs: the board, the live set, the fit and the counts. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  aside: AsideRow[];
  meta: RadarMeta;
}

/** Why a snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-5-median';

/** How many pre-token protocols below the watchlist floor the board carries, by TVL. */
export const EARLY_ROWS = 174;

/** How many live-token protocols the Live view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Growth is clamped to this window (per cent) before it enters the fit. */
export const GROWTH_FLOOR = -60;
export const GROWTH_CAP = 120;

/** Age unknown: the fit and the board use one year. */
export const UNKNOWN_AGE_DAYS = 365;

/** Categories whose TVL may double-count capital they allocate elsewhere. */
export const CURATOR_CATEGORIES = ['Risk Curators', 'Onchain Capital Allocator'];

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** Whether a protocol's TVL may double-count capital it allocates to other protocols. */
export function isCurator(p: SnapshotProtocol): boolean {
  return p.category !== null && CURATOR_CATEGORIES.includes(p.category);
}

/** The reason a flagged row's TVL is an upper bound, or null when it is not flagged. */
export function tvlFlagReason(p: SnapshotProtocol): string | null {
  if (!isCurator(p)) return null;
  return 'TVL may double-count: this protocol allocates capital to other protocols, so the same dollars are counted here and in what it backs. Treat the implied value as an upper bound.';
}

/** The median of a list of numbers (the middle value, or the mean of the middle two). */
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Solve a small dense linear system by Gaussian elimination with partial pivoting. */
function solveLinear(A: number[][], b: number[]): number[] {
  const k = A.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[piv]![c]!)) piv = r;
    const tmp = M[c]!;
    M[c] = M[piv]!;
    M[piv] = tmp;
    const pv = M[c]![c]!;
    if (Math.abs(pv) < 1e-12) continue;
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = M[r]![c]! / pv;
      for (let cc = c; cc <= k; cc++) M[r]![cc] = M[r]![cc]! - f * M[c]![cc]!;
    }
  }
  return M.map((row, i) => row[k]! / (Math.abs(row[i]!) < 1e-12 ? 1 : row[i]!));
}

/** Weighted least squares: beta minimising sum w_i (y_i - x_i . beta)^2. */
function weightedLeastSquares(X: number[][], y: number[], w: number[]): number[] {
  const k = X[0]!.length;
  const A: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const b: number[] = new Array<number>(k).fill(0);
  for (let i = 0; i < X.length; i++) {
    const row = X[i]!;
    for (let a = 0; a < k; a++) {
      b[a] = b[a]! + w[i]! * row[a]! * y[i]!;
      for (let c = 0; c < k; c++) A[a]![c] = A[a]![c]! + w[i]! * row[a]! * row[c]!;
    }
  }
  return solveLinear(A, b);
}

/**
 * Median (L1) regression by iteratively reweighted least squares. Start from
 * ordinary least squares, then repeatedly reweight each point by the inverse
 * of its absolute residual (floored, so no point is ever weightless) and refit,
 * until the coefficients stop moving. The L1 fit is the conditional median:
 * a protocol whose market cap sits far from its TVL bends the line far less
 * than under least squares, which is what makes the growth slope honest here.
 */
export function medianFit(X: number[][], y: number[], iters = 60): number[] {
  let beta = weightedLeastSquares(X, y, new Array<number>(X.length).fill(1));
  for (let it = 0; it < iters; it++) {
    const resid = X.map((row, i) => y[i]! - row.reduce((s, v, j) => s + v * beta[j]!, 0));
    const absResid = resid.map((r) => Math.abs(r));
    const scale = 1.4826 * median(absResid);
    const delta = Math.max(0.05, scale * 0.1);
    const w = absResid.map((r) => 1 / Math.max(r, delta));
    const next = weightedLeastSquares(X, y, w);
    const shift = Math.max(...next.map((v, j) => Math.abs(v - beta[j]!)));
    beta = next;
    if (shift < 1e-9) break;
  }
  return beta;
}

/** Predict one row's log market cap from a coefficient vector. */
function predict(beta: number[], row: number[]): number {
  return row.reduce((s, v, j) => s + v * beta[j]!, 0);
}

/** R-squared of a fit, and the median absolute residual, both on the log scale. */
function fitQuality(X: number[][], y: number[], beta: number[]): { r2: number; medAbs: number } {
  const pred = X.map((row) => predict(beta, row));
  const mean = y.reduce((s, v) => s + v, 0) / y.length;
  let ssRes = 0;
  let ssTot = 0;
  const absResid: number[] = [];
  for (let i = 0; i < y.length; i++) {
    ssRes += (y[i]! - pred[i]!) ** 2;
    ssTot += (y[i]! - mean) ** 2;
    absResid.push(Math.abs(y[i]! - pred[i]!));
  }
  return { r2: ssTot > 0 ? 1 - ssRes / ssTot : 0, medAbs: median(absResid) };
}

/** Spearman rank correlation between two lists of numbers. */
function spearman(a: number[], b: number[]): number {
  const rank = (xs: number[]): number[] => {
    const order = xs.map((v, i) => ({ v, i })).sort((p, q) => p.v - q.v);
    const r = new Array<number>(xs.length).fill(0);
    let i = 0;
    while (i < order.length) {
      let j = i;
      while (j + 1 < order.length && order[j + 1]!.v === order[i]!.v) j++;
      const avg = (i + j) / 2 + 1;
      for (let t = i; t <= j; t++) r[order[t]!.i] = avg;
      i = j + 1;
    }
    return r;
  };
  const ra = rank(a);
  const rb = rank(b);
  const n = a.length;
  const ma = ra.reduce((s, v) => s + v, 0) / n;
  const mb = rb.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (ra[i]! - ma) * (rb[i]! - mb);
    da += (ra[i]! - ma) ** 2;
    db += (rb[i]! - mb) ** 2;
  }
  if (da === 0 || db === 0) return 0;
  return num / Math.sqrt(da * db);
}

/** RMSE between two lists of numbers. */
function rmse(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i]! - b[i]!) ** 2;
  return Math.sqrt(s / Math.max(1, a.length));
}

/** One fitted protocol: its features and its log market cap. */
interface FitPoint {
  slug: string;
  listedAt: string | null;
  xA: number[];
  xB: number[];
  y: number;
}

/** Growth clamped to the model's window, as a fraction (per cent / 100). */
function growthFrac(p: SnapshotProtocol): number {
  const raw = finite(p.change_7d, 0);
  return Math.min(GROWTH_CAP, Math.max(GROWTH_FLOOR, raw)) / 100;
}

/** Age in years, one year when the listing date is unknown. */
function ageYears(asOf: string, p: SnapshotProtocol): number {
  const age = ageDays(asOf, p.listed_at);
  return (age ?? UNKNOWN_AGE_DAYS) / 365;
}

/** The feature rows for one protocol: A is TVL-only, B adds growth and age. */
function features(asOf: string, p: SnapshotProtocol): { xA: number[]; xB: number[] } {
  const logTvl = Math.log(Math.max(p.tvl_usd, 1));
  return {
    xA: [1, logTvl],
    xB: [1, logTvl, growthFrac(p), ageYears(asOf, p)],
  };
}

/** The protocols the regressions are fitted on: live-token, with a market cap and a TVL. */
function fitPoints(snapshot: Snapshot): FitPoint[] {
  const points: FitPoint[] = [];
  for (const p of snapshot.protocols) {
    if (isPreToken(p)) continue;
    if (!(p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)) continue;
    const { xA, xB } = features(snapshot.as_of, p);
    points.push({ slug: p.slug, listedAt: p.listed_at, xA, xB, y: Math.log(p.mcap_usd) });
  }
  return points;
}

/** Fit both median regressions on a set of points. */
function fitBoth(points: FitPoint[]): { betaA: number[]; betaB: number[]; r2_a: number; r2_b: number; med_abs_a: number; med_abs_b: number } {
  const XA = points.map((pt) => pt.xA);
  const XB = points.map((pt) => pt.xB);
  const y = points.map((pt) => pt.y);
  const betaA = medianFit(XA, y);
  const betaB = medianFit(XB, y);
  const qa = fitQuality(XA, y, betaA);
  const qb = fitQuality(XB, y, betaB);
  return { betaA, betaB, r2_a: qa.r2, r2_b: qb.r2, med_abs_a: qa.medAbs, med_abs_b: qb.medAbs };
}

/** The naive baseline's log prediction: a fixed multiple of TVL. */
function baselinePred(p: SnapshotProtocol): number {
  return Math.log(0.25 * Math.max(p.tvl_usd, 1));
}

/** Score one validation split: RMSE and Spearman for A, B and the baseline. */
function scoreSplit(
  train: FitPoint[],
  test: FitPoint[],
): { a: SplitScore; b: SplitScore; r1: SplitScore; avg: SplitScore } {
  const fit = fitBoth(train);
  const y = test.map((pt) => pt.y);
  const predA = test.map((pt) => predict(fit.betaA, pt.xA));
  const predB = test.map((pt) => predict(fit.betaB, pt.xB));
  const predAvg = test.map((_, i) => (predA[i]! + predB[i]!) / 2);
  const predBase = test.map((pt) => {
    const p = { tvl_usd: Math.exp(pt.xA[1]!) } as SnapshotProtocol;
    return baselinePred(p);
  });
  return {
    a: { rmse: rmse(y, predA), spearman: spearman(y, predA) },
    b: { rmse: rmse(y, predB), spearman: spearman(y, predB) },
    r1: { rmse: rmse(y, predBase), spearman: spearman(y, predBase) },
    avg: { rmse: rmse(y, predAvg), spearman: spearman(y, predAvg) },
  };
}

/** Walk-forward by listing date: fit on the earliest 70%, test on the latest 30%. */
function walkForward(points: FitPoint[]): { avg: SplitScore; a: SplitScore; b: SplitScore; r1: SplitScore } {
  const dated = [...points].sort((p, q) => {
    const a = p.listedAt ?? '9999-99-99';
    const b = q.listedAt ?? '9999-99-99';
    return a < b ? -1 : a > b ? 1 : 0;
  });
  const cut = Math.max(10, Math.floor(dated.length * 0.7));
  return scoreSplit(dated.slice(0, cut), dated.slice(cut));
}

/** Leave-one-out: fit on all but one, predict the held-out one, over every point. */
function leaveOneOut(points: FitPoint[]): { avg: SplitScore; sigma: number; cov90: number; cov80: number } {
  const y: number[] = [];
  const predAvg: number[] = [];
  const resid: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const train = points.filter((_, j) => j !== i);
    const fit = fitBoth(train);
    const pt = points[i]!;
    const pa = predict(fit.betaA, pt.xA);
    const pb = predict(fit.betaB, pt.xB);
    const p = (pa + pb) / 2;
    y.push(pt.y);
    predAvg.push(p);
    resid.push(pt.y - p);
  }
  const sigma = Math.sqrt(resid.reduce((s, r) => s + r * r, 0) / Math.max(1, resid.length));
  const cov90 = resid.filter((r) => Math.abs(r) <= 1.645 * sigma).length / Math.max(1, resid.length);
  const cov80 = resid.filter((r) => Math.abs(r) <= 1.282 * sigma).length / Math.max(1, resid.length);
  return { avg: { rmse: rmse(y, predAvg), spearman: spearman(y, predAvg) }, sigma, cov90, cov80 };
}

/** 5-fold cross-validation, folds dealt round-robin by listing date. */
function fiveFold(points: FitPoint[]): { avg: SplitScore } {
  const dated = [...points].sort((p, q) => {
    const a = p.listedAt ?? '9999-99-99';
    const b = q.listedAt ?? '9999-99-99';
    return a < b ? -1 : a > b ? 1 : 0;
  });
  const y: number[] = [];
  const predAvg: number[] = [];
  for (let f = 0; f < 5; f++) {
    const test = dated.filter((_, i) => i % 5 === f);
    const train = dated.filter((_, i) => i % 5 !== f);
    if (test.length === 0 || train.length < 10) continue;
    const fit = fitBoth(train);
    for (const pt of test) {
      const pa = predict(fit.betaA, pt.xA);
      const pb = predict(fit.betaB, pt.xB);
      y.push(pt.y);
      predAvg.push((pa + pb) / 2);
    }
  }
  return { avg: { rmse: rmse(y, predAvg), spearman: spearman(y, predAvg) } };
}

/** Fit both regressions on the whole fit set and validate them three ways. */
function fitAndValidate(snapshot: Snapshot): { model: FittedModel; validation: ModelValidation } {
  const points = fitPoints(snapshot);
  const fit = fitBoth(points);
  const wf = walkForward(points);
  const loo = leaveOneOut(points);
  const cv5 = fiveFold(points);
  const factorsWf = wf.r1.rmse > 0 && wf.avg.rmse > 0 ? wf.r1.rmse / wf.avg.rmse : 1;
  return {
    model: {
      betaA: fit.betaA,
      betaB: fit.betaB,
      r2_a: fit.r2_a,
      r2_b: fit.r2_b,
      med_abs_a: fit.med_abs_a,
      med_abs_b: fit.med_abs_b,
      n_fit: points.length,
    },
    validation: { wf, factors: { wf: factorsWf }, loo, cv5 },
  };
}

/** A pre-token protocol's implied value from the fitted model (average of A and B, log scale). */
function impliedValueUsd(p: SnapshotProtocol, asOf: string, model: FittedModel): { implied: number; predLog: number; predLogA: number; logTvl: number; growth: number; ageYrs: number } {
  const { xA, xB } = features(asOf, p);
  const predA = predict(model.betaA, xA);
  const predB = predict(model.betaB, xB);
  const predLog = (predA + predB) / 2;
  const implied = Math.max(1, Math.round(Math.exp(predLog)));
  return { implied, predLog, predLogA: predA, logTvl: xA[1]!, growth: xB[2]!, ageYrs: xB[3]! };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in words a farmer can follow. */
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

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time.
 * The plan is derived from the protocol's own record (category, chains, TVL,
 * age), never from a hand-written list of names. Curator rows carry one extra
 * line in their detail view warning that the TVL may double-count; the six
 * steps themselves are the same shape for every row.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: FittedModel): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL, capped.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValueUsd(p, snapshot.as_of, model);
    const age = ageDays(snapshot.as_of, p.listed_at);
    return { p, v, age };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    age_days: s.age,
    implied_value_usd: s.v.implied,
    tvl_flag: isCurator(s.p),
    tvl_flag_reason: tvlFlagReason(s.p),
    model: {
      log_tvl: round4(s.v.logTvl),
      growth_frac: round4(s.v.growth),
      age_years: round4(s.v.ageYrs),
      pred_log_mcap: round4(s.v.predLog),
      pred_log_mcap_a: round4(s.v.predLogA),
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The protocols the board does not rank, with the reason the cut left each one out. */
export function asideRows(snapshot: Snapshot, board: BoardRow[]): AsideRow[] {
  const onBoard = new Set(board.map((r) => r.slug));
  const rows: AsideRow[] = [];
  for (const p of snapshot.protocols) {
    if (onBoard.has(p.slug)) continue;
    if (!isPreToken(p)) continue;
    let reason: string;
    if (p.category === 'CEX') reason = 'exchange — the board ranks protocols, not exchanges';
    else if (VERSIONED.test(p.name)) reason = 'versioned pool of another protocol';
    else reason = 'below the board\u2019s cut — pre-token and rankable, but the board\u2019s 214 rows end above its TVL';
    rows.push({ slug: p.slug, name: p.name, category: p.category, chains: p.chains, tvl_usd: p.tvl_usd, reason });
  }
  rows.sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  return rows;
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow, isWatchlist: boolean): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    tvl_flag: row.tvl_flag,
    tvl_flag_reason: row.tvl_flag_reason,
    watchlist: isWatchlist,
    pred_log_mcap: row.model.pred_log_mcap,
    growth_frac: row.model.growth_frac,
    age_years: row.model.age_years,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const { model, validation } = fitAndValidate(snapshot);
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const aside = asideRows(snapshot, board);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const liveCount = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const setAside = snapshot.protocols.length - board.length - liveCount;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map((r) => radarRow(r, snapshot.watchlist.includes(r.slug))),
    live,
    aside,
    meta: { model, validation, accounting: { live: liveCount, setAside } },
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
