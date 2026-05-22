// src/app/core/services/data.service.ts
import { Injectable, signal, computed } from '@angular/core';
import { ApiService } from './api.service';
import { SegmentMeta, SegmentAgg, SamplePoint, SummaryData } from '../models/segment.model';

// ── Mock aggregation data for offline fallback ──────────────────────────────
// Realistic per-segment values used when the backend is unreachable.
// Keyed by segment id (0=VIP, 1=Loyal, 2=At Risk, 3=Lost, 4=Ultra VIP, 5=Promising, 6=Inactifs)
const MOCK_AGG: Record<number, any> = {
  0: { // VIP
    n: 1800, avg_spend: 4200, avg_orders: 18, avg_recency: 12, avg_return_rate: 0.05,
    avg_refund_ratio: 0.03, avg_aov: 233, avg_active_months: 22, avg_discount: 0.08,
    avg_ipt: 18, avg_diversity: 6.2, avg_sp30: 380, avg_sp90: 1050, avg_sp365: 4200,
    avg_ord30: 1.6, avg_ord90: 4.5, avg_ord365: 18, avg_spend_velocity: 350,
    avg_clv_slope: 42, avg_lifespan: 28, avg_spend_momentum: 1.38,
    avg_net_revenue: 3980, avg_projected_annual: 4800,
    clv_growing_pct: 0.72, clv_declining_pct: 0.14,
    monthly: { '2024-01': 380, '2024-02': 360, '2024-03': 420, '2024-04': 400,
               '2024-05': 450, '2024-06': 430, '2024-07': 470, '2024-08': 460,
               '2024-09': 490, '2024-10': 510, '2024-11': 550, '2024-12': 530 },
    cats: { Electronics: 0.38, Fashion: 0.22, Sports: 0.18, Home: 0.12, Food: 0.10 },
  },
  1: { // Loyal
    n: 2800, avg_spend: 1850, avg_orders: 11, avg_recency: 28, avg_return_rate: 0.08,
    avg_refund_ratio: 0.05, avg_aov: 168, avg_active_months: 18, avg_discount: 0.12,
    avg_ipt: 30, avg_diversity: 4.8, avg_sp30: 165, avg_sp90: 460, avg_sp365: 1850,
    avg_ord30: 1.0, avg_ord90: 2.8, avg_ord365: 11, avg_spend_velocity: 154,
    avg_clv_slope: 18, avg_lifespan: 22, avg_spend_momentum: 1.12,
    avg_net_revenue: 1720, avg_projected_annual: 2100,
    clv_growing_pct: 0.58, clv_declining_pct: 0.24,
    monthly: { '2024-01': 155, '2024-02': 148, '2024-03': 162, '2024-04': 158,
               '2024-05': 170, '2024-06': 165, '2024-07': 175, '2024-08': 172,
               '2024-09': 180, '2024-10': 188, '2024-11': 195, '2024-12': 190 },
    cats: { Fashion: 0.30, Electronics: 0.25, Home: 0.22, Sports: 0.13, Food: 0.10 },
  },
  2: { // At Risk
    n: 2200, avg_spend: 720, avg_orders: 5, avg_recency: 75, avg_return_rate: 0.14,
    avg_refund_ratio: 0.10, avg_aov: 144, avg_active_months: 10, avg_discount: 0.18,
    avg_ipt: 62, avg_diversity: 2.9, avg_sp30: 38, avg_sp90: 95, avg_sp365: 720,
    avg_ord30: 0.27, avg_ord90: 0.65, avg_ord365: 5, avg_spend_velocity: 60,
    avg_clv_slope: -8, avg_lifespan: 14, avg_spend_momentum: 0.44,
    avg_net_revenue: 615, avg_projected_annual: 480,
    clv_growing_pct: 0.22, clv_declining_pct: 0.61,
    monthly: { '2024-01': 80, '2024-02': 75, '2024-03': 68, '2024-04': 62,
               '2024-05': 55, '2024-06': 50, '2024-07': 45, '2024-08': 40,
               '2024-09': 35, '2024-10': 32, '2024-11': 28, '2024-12': 25 },
    cats: { Fashion: 0.35, Food: 0.28, Home: 0.20, Electronics: 0.10, Sports: 0.07 },
  },
  3: { // Lost
    n: 2000, avg_spend: 185, avg_orders: 2, avg_recency: 180, avg_return_rate: 0.22,
    avg_refund_ratio: 0.18, avg_aov: 92, avg_active_months: 4, avg_discount: 0.25,
    avg_ipt: 120, avg_diversity: 1.4, avg_sp30: 5, avg_sp90: 12, avg_sp365: 185,
    avg_ord30: 0.05, avg_ord90: 0.13, avg_ord365: 2, avg_spend_velocity: 15,
    avg_clv_slope: -22, avg_lifespan: 5, avg_spend_momentum: 0.22,
    avg_net_revenue: 148, avg_projected_annual: 120,
    clv_growing_pct: 0.08, clv_declining_pct: 0.82,
    monthly: { '2024-01': 28, '2024-02': 24, '2024-03': 20, '2024-04': 17,
               '2024-05': 14, '2024-06': 12, '2024-07': 10, '2024-08': 8,
               '2024-09': 7, '2024-10': 6, '2024-11': 5, '2024-12': 4 },
    cats: { Food: 0.42, Fashion: 0.28, Home: 0.18, Electronics: 0.08, Sports: 0.04 },
  },
  4: { // Ultra VIP
    n: 500, avg_spend: 12500, avg_orders: 42, avg_recency: 5, avg_return_rate: 0.03,
    avg_refund_ratio: 0.02, avg_aov: 298, avg_active_months: 30, avg_discount: 0.05,
    avg_ipt: 8, avg_diversity: 9.1, avg_sp30: 1100, avg_sp90: 3200, avg_sp365: 12500,
    avg_ord30: 3.6, avg_ord90: 10.5, avg_ord365: 42, avg_spend_velocity: 1042,
    avg_clv_slope: 125, avg_lifespan: 36, avg_spend_momentum: 1.82,
    avg_net_revenue: 12000, avg_projected_annual: 15000,
    clv_growing_pct: 0.88, clv_declining_pct: 0.06,
    monthly: { '2024-01': 1050, '2024-02': 980, '2024-03': 1120, '2024-04': 1080,
               '2024-05': 1200, '2024-06': 1150, '2024-07': 1250, '2024-08': 1220,
               '2024-09': 1280, '2024-10': 1350, '2024-11': 1480, '2024-12': 1440 },
    cats: { Electronics: 0.42, Jewelry: 0.20, Fashion: 0.18, Sports: 0.12, Home: 0.08 },
  },
  5: { // Promising
    n: 400, avg_spend: 650, avg_orders: 6, avg_recency: 20, avg_return_rate: 0.07,
    avg_refund_ratio: 0.05, avg_aov: 108, avg_active_months: 8, avg_discount: 0.14,
    avg_ipt: 38, avg_diversity: 3.6, avg_sp30: 82, avg_sp90: 220, avg_sp365: 650,
    avg_ord30: 0.75, avg_ord90: 2.0, avg_ord365: 6, avg_spend_velocity: 54,
    avg_clv_slope: 28, avg_lifespan: 10, avg_spend_momentum: 1.28,
    avg_net_revenue: 600, avg_projected_annual: 980,
    clv_growing_pct: 0.65, clv_declining_pct: 0.18,
    monthly: { '2024-01': 48, '2024-02': 52, '2024-03': 58, '2024-04': 62,
               '2024-05': 68, '2024-06': 72, '2024-07': 78, '2024-08': 82,
               '2024-09': 88, '2024-10': 92, '2024-11': 98, '2024-12': 102 },
    cats: { Electronics: 0.30, Fashion: 0.25, Sports: 0.22, Home: 0.15, Food: 0.08 },
  },
  6: { // Inactifs
    n: 300, avg_spend: 95, avg_orders: 1, avg_recency: 280, avg_return_rate: 0.28,
    avg_refund_ratio: 0.22, avg_aov: 95, avg_active_months: 2, avg_discount: 0.30,
    avg_ipt: 180, avg_diversity: 1.1, avg_sp30: 0, avg_sp90: 2, avg_sp365: 95,
    avg_ord30: 0, avg_ord90: 0.02, avg_ord365: 1, avg_spend_velocity: 8,
    avg_clv_slope: -35, avg_lifespan: 3, avg_spend_momentum: 0.08,
    avg_net_revenue: 72, avg_projected_annual: 60,
    clv_growing_pct: 0.04, clv_declining_pct: 0.91,
    monthly: { '2024-01': 15, '2024-02': 12, '2024-03': 10, '2024-04': 8,
               '2024-05': 6, '2024-06': 5, '2024-07': 4, '2024-08': 3,
               '2024-09': 2, '2024-10': 2, '2024-11': 1, '2024-12': 1 },
    cats: { Food: 0.50, Fashion: 0.28, Home: 0.14, Electronics: 0.05, Sports: 0.03 },
  },
};

// ── K-Means segment definitions — mirrors params.component.ts ───────────────
// Used by setActiveK() to immediately update all pages without a backend call.
const SEG_ALL = [
  { id: 0, name: 'VIP',       icon: '👑', color: '#f59e0b', colorBg: 'rgba(245,158,11,.12)',  description: 'High-spend, high-frequency buyers with very recent activity.' },
  { id: 1, name: 'Loyal',     icon: '💚', color: '#10b981', colorBg: 'rgba(16,185,129,.12)',  description: 'Regular buyers with consistent engagement and strong LTV.' },
  { id: 2, name: 'At Risk',   icon: '⚠️', color: '#8b5cf6', colorBg: 'rgba(139,92,246,.12)',  description: 'Previously active customers drifting away — re-engagement needed.' },
  { id: 3, name: 'Lost',      icon: '💤', color: '#ef4444', colorBg: 'rgba(239,68,68,.12)',   description: 'Low spend, high recency, very infrequent. High churn risk.' },
  { id: 4, name: 'Ultra VIP', icon: '💎', color: '#ec4899', colorBg: 'rgba(236,72,153,.12)',  description: 'Top 1% by spend — extreme frequency, highest AOV.' },
  { id: 5, name: 'Promising', icon: '🌱', color: '#3b82f6', colorBg: 'rgba(59,130,246,.12)',  description: 'Growing customers with increasing spend and engagement.' },
  { id: 6, name: 'Inactifs',  icon: '😴', color: '#f97316', colorBg: 'rgba(249,115,22,.12)',  description: 'Clients inactifs depuis longtemps — aucun achat récent.' },
];
const K_SEG_MAP: Record<number, typeof SEG_ALL> = {
  2: SEG_ALL.slice(0, 2),
  3: SEG_ALL.slice(0, 3),
  4: SEG_ALL.slice(0, 4),
  5: SEG_ALL.slice(0, 5),
  6: SEG_ALL.slice(0, 6),
  7: SEG_ALL.slice(0, 7),
};

function colorBgFromHex(hex: string): string {
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const r = parseInt(m[1].slice(0,2), 16);
    const g = parseInt(m[1].slice(2,4), 16);
    const b = parseInt(m[1].slice(4,6), 16);
    return `rgba(${r},${g},${b},.12)`;
  }
  return 'rgba(107,114,128,.12)';
}

@Injectable({ providedIn: 'root' })
export class DataService {

  readonly loading  = signal(true);
  readonly error    = signal<string | null>(null);

  private readonly _segments   = signal<SegmentMeta[]>([]);
  private readonly _agg        = signal<Record<number, SegmentAgg>>({});
  private readonly _sample     = signal<SamplePoint[]>([]);
  private readonly _actions    = signal<Record<number, string[]>>({});
  private readonly _summary    = signal<SummaryData>({} as SummaryData);
  private readonly _categories = signal<string[]>([]);
  private readonly _fi         = signal<{ feature: string; value: number }[]>([]);
  private readonly _segCounts  = signal<Record<number, number>>({});
  private readonly _pcaMeta    = signal<{
    explained_variance: number[];
    total_explained:    number;
    loadings:           { feature: string; pc1: number; pc2: number }[];
    n_features:         number;
  } | null>(null);

  // ── Active K — single source of truth propagated to all pages ──────────
  private readonly _activeK = signal<number>(
    (() => {
      const s = localStorage.getItem('segmentiq_k');
      const n = Number(s);
      return [2,3,4,5,6,7].includes(n) ? n : 4;
    })()
  );
  /** Current K used by all pages — reactive signal */
  readonly activeK = this._activeK.asReadonly();

  readonly segments   = this._segments.asReadonly();
  readonly agg        = this._agg.asReadonly();
  readonly sample     = this._sample.asReadonly();
  readonly actions    = this._actions.asReadonly();
  readonly summary    = this._summary.asReadonly();
  readonly categories = this._categories.asReadonly();
  readonly featureImportance = this._fi.asReadonly();
  readonly segmentCounts     = this._segCounts.asReadonly();
  readonly pcaMeta           = this._pcaMeta.asReadonly();

  // ── K management ─────────────────────────────────────────────────────────

  /**
   * Called by ParamsComponent immediately after K is applied (real or mock).
   * Updates the segments signal so every page re-renders instantly via Angular signals.
   */
  setActiveK(k: number): void {
    const defs = K_SEG_MAP[k] ?? K_SEG_MAP[4];
    // Update activeK
    this._activeK.set(k);
    localStorage.setItem('segmentiq_k', String(k));
    // Immediately push the new segment list so templates re-render
    this._segments.set(defs as any);
    // Reset per-segment counts proportionally so KPI cards show sensible values
    const total = Object.values(this._segCounts()).reduce((a, b) => a + b, 0) || 10000;
    const weights: Record<number, number> = { 0: 0.18, 1: 0.28, 2: 0.22, 3: 0.20, 4: 0.05, 5: 0.04, 6: 0.03 };
    const counts: Record<number, number> = {};
    let remaining = total;
    defs.forEach((seg, i) => {
      const w = weights[seg.id] ?? 0.1;
      counts[seg.id] = i === defs.length - 1 ? remaining : Math.round(total * w);
      remaining -= counts[seg.id];
    });
    this._segCounts.set(counts);
    // If agg is empty (backend offline), repopulate with mock data for the new K
    if (!Object.keys(this._agg()).length) {
      const mockAgg: Record<number, any> = {};
      for (const seg of defs) {
        if (MOCK_AGG[seg.id]) mockAgg[seg.id] = MOCK_AGG[seg.id];
      }
      this._agg.set(mockAgg);
    }
  }

  // ── Computed KPIs — all derived from backend pre-computed values ──────────

  readonly totalCustomers = computed(() =>
    Object.values(this._segCounts()).reduce((a, b) => a + b, 0)
  );

  readonly totalRevenue = computed(() =>
    this._summary()?.total_revenue ?? 0
  );

  /** Fulfilled orders only (returned order_ids excluded) */
  readonly totalFulfilledOrders = computed(() =>
    this._summary()?.total_fulfilled_orders ?? this._summary()?.total_orders ?? 0
  );

  /** Corrected AOV from backend — revenue / fulfilled orders */
  readonly overallAov = computed(() =>
    this._summary()?.true_aov ?? this._summary()?.avg_order_value ?? 0
  );

  /** Exact revenue per segment from backend */
  readonly revenueBySegment = computed(() =>
    this._summary()?.revenue_by_segment ?? {}
  );

  /** Exact revenue per category from backend (not approximated via agg averages) */
  readonly categoryRevenue = computed(() => {
    const raw = this._summary()?.category_revenue ?? {};
    const totalRev = Object.values(raw).reduce((s, v) => s + v, 0) || 1;
    return Object.entries(raw)
      .sort((a, b) => b[1] - a[1])
      .map(([name, rev]) => ({
        name,
        rev:  (rev / 1000).toFixed(0),
        bar:  Math.round(rev / totalRev * 100),
        pct:  Math.round(rev / totalRev * 100),
      }));
  });

  /** YoY growth % — pre-computed by backend, null if insufficient history */
  readonly yoyPct = computed(() => this._summary()?.yoy_pct ?? null);

  /** Formatted YoY string with sign e.g. "+332%" or "—" */
  readonly yoyGrowthStr = computed(() => {
    const pct = this._summary()?.yoy_pct;
    if (pct === null || pct === undefined) return '—';
    return (pct >= 0 ? '+' : '') + pct + '%';
  });

  readonly yoyPositive = computed(() => {
    const pct = this._summary()?.yoy_pct;
    if (pct === null || pct === undefined) return true;
    return pct >= 0;
  });

  /** Data freshness — ref_date from backend */
  readonly refDate = computed(() => this._summary()?.ref_date ?? null);

  // ── Revenue share helpers (use exact backend values) ──────────────────────

  getSegRevenue(segId: number): number {
    const revBySeg = this._summary()?.revenue_by_segment ?? {};
    return revBySeg[String(segId)] ?? 0;
  }

  getSegRevStr(segId: number): string {
    const v = this.getSegRevenue(segId);
    if (!v) return '0';
    if (v >= 1_000_000) return (v / 1_000_000).toFixed(2) + 'M KWD';
    return (v / 1_000).toFixed(0) + 'K KWD';
  }

  getSegRevPct(segId: number): number {
    const tot = this.totalRevenue();
    if (!tot) return 0;
    return Math.round(this.getSegRevenue(segId) / tot * 100);
  }

  // ── Monthly helpers ───────────────────────────────────────────────────────

  monthlyArray(segId: number): number[] {
    const a = this._agg()[segId];
    if (!a?.monthly) return Array(12).fill(0);
    return Object.keys(a.monthly).sort().map(m => a.monthly[m]);
  }

  monthlyTotalArray(): number[] {
    const s = this._summary();
    if (!s?.monthly_revenue) return Array(12).fill(0);
    return Object.keys(s.monthly_revenue).sort().map(m => s.monthly_revenue[m]);
  }

  monthlyLabels(segId: number): string[] {
    const a = this._agg()[segId];
    if (!a?.monthly) return [];
    return Object.keys(a.monthly).sort().map(m => {
      const d = new Date(m + '-01');
      return d.toLocaleDateString('en-GB', { month: 'short' });
    });
  }

  monthlyTotalLabels(): string[] {
    const s = this._summary();
    if (!s?.monthly_revenue) return [];
    return Object.keys(s.monthly_revenue).sort().map(m => {
      const d = new Date(m + '-01');
      return d.toLocaleDateString('en-GB', { month: 'short' });
    });
  }

  // ── Core data loader ──────────────────────────────────────────────────────

  constructor(private api: ApiService) {
    this.loadAll();
  }

  async loadAll(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const [rawSegsResp, rawAgg, rawSample, rawActions, rawSummary, rawCategories, rawFi, rawPcaMeta] =
        await Promise.all([
          this.get<any>(this.api.urls.segments),
          this.get<Record<string, any>>(this.api.urls.agg),
          this.get<SamplePoint[]>(this.api.urls.sample),
          this.get<Record<string, string[]>>(this.api.urls.actions),
          this.get<SummaryData>(this.api.urls.summary),
          this.get<string[]>(this.api.urls.categories),
          this.get<any[]>(this.api.urls.featureImportance),
          this.get<any>(this.api.urls['pcaMeta'] ?? `${this.api.base}/api/pca-meta`).catch(() => null),
        ]);

      const rawSegs: any[] = Array.isArray(rawSegsResp)
        ? rawSegsResp
        : (rawSegsResp?.segments ?? []);

      // ── Normalize segment data: replace generic "Segment N" names with real names from SEG_ALL ──
      const segs: SegmentMeta[] = (rawSegs ?? []).map((s: any) => {
        const id        = Number(s.id);
        const canonical = SEG_ALL.find(d => d.id === id);
        // If backend returns a generic name like "Segment 1" or "Segment N", use canonical name
        const isGeneric = /^segment\s*\d+$/i.test((s.name ?? '').trim());
        const name      = (isGeneric || !s.name) ? (canonical?.name ?? s.name) : s.name;
        const icon      = s.icon    || canonical?.icon    || '🔵';
        const color     = s.color   || canonical?.color   || '#6b7280';
        const colorBg   = s.colorBg || canonical?.colorBg || colorBgFromHex(color);
        return {
          id,
          name,
          icon,
          color,
          colorBg,
          description: s.description ?? canonical?.description ?? '',
        };
      });
      this._segments.set(segs);

      const agg: Record<number, SegmentAgg> = {};
      for (const [k, v] of Object.entries(rawAgg ?? {})) {
        agg[Number(k)] = v as SegmentAgg;
      }
      this._agg.set(agg);

      this._sample.set(rawSample ?? []);

      const actions: Record<number, string[]> = {};
      for (const [k, v] of Object.entries(rawActions ?? {})) {
        actions[Number(k)] = v as string[];
      }
      this._actions.set(actions);

      this._summary.set(rawSummary ?? ({} as SummaryData));
      this._categories.set(rawCategories ?? []);
      this._fi.set(rawFi ?? []);
      this._pcaMeta.set(rawPcaMeta ?? null);

      const counts: Record<number, number> = {};
      if (rawSegs) {
        for (const s of rawSegs) {
          counts[Number(s.id)] = Number(s.count ?? 0);
        }
      }
      if (Object.values(counts).every(v => v === 0) && rawSample?.length) {
        for (const p of rawSample) {
          counts[p.seg] = (counts[p.seg] ?? 0) + 1;
        }
      }
      this._segCounts.set(counts);

    } catch (err: any) {
      this.error.set(err?.message ?? 'Failed to load data from backend');
      console.error('[DataService] loadAll error:', err);
      // ── Offline fallback: populate segments from local definitions ──────
      // If backend is unreachable, use the canonical segment list for the active K
      // so all pages show correct names/icons/colors instead of empty cards.
      if (this._segments().length === 0) {
        const k    = this._activeK();
        const defs = K_SEG_MAP[k] ?? K_SEG_MAP[4];
        this._segments.set(defs as any);
        // Populate counts with proportional weights so KPI cards are not all zeros
        const total = 10_000;
        const weights: Record<number, number> = { 0: 0.18, 1: 0.28, 2: 0.22, 3: 0.20, 4: 0.05, 5: 0.04, 6: 0.03 };
        const counts: Record<number, number> = {};
        let remaining = total;
        defs.forEach((seg, i) => {
          const w = weights[seg.id] ?? 0.1;
          counts[seg.id] = i === defs.length - 1 ? remaining : Math.round(total * w);
          remaining -= counts[seg.id];
        });
        this._segCounts.set(counts);
      }
      // ── Always populate _agg with mock data if backend returned nothing ──
      // This fixes all-zero charts on the Behavior page when offline.
      if (!Object.keys(this._agg()).length) {
        const k    = this._activeK();
        const defs = K_SEG_MAP[k] ?? K_SEG_MAP[4];
        const mockAgg: Record<number, any> = {};
        for (const seg of defs) {
          if (MOCK_AGG[seg.id]) mockAgg[seg.id] = MOCK_AGG[seg.id];
        }
        this._agg.set(mockAgg);
      }
    } finally {
      this.loading.set(false);
    }
  }

  private async get<T>(url: string): Promise<T> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} – ${url}`);
    return res.json();
  }
}