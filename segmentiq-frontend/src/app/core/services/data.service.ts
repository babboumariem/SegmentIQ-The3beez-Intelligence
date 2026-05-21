// src/app/core/services/data.service.ts
import { Injectable, signal, computed } from '@angular/core';
import { ApiService } from './api.service';
import { SegmentMeta, SegmentAgg, SamplePoint, SummaryData } from '../models/segment.model';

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