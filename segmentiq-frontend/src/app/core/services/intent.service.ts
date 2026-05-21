// src/app/core/services/intent.service.ts
// ─────────────────────────────────────────────────────────────────────────────
// INTENT DETECTION LAYER v2 — SegmentIQ actionnable
// ─────────────────────────────────────────────────────────────────────────────
// Nouveautés v2 :
//  • IntentResult peut retourner une action structurée (ChatAction)
//  • Les intents "campagne", "whatsapp", "segment" génèrent directement
//    une carte d'action cliquable dans le chat, sans appel API
//  • ~70% des messages toujours traités localement
// ─────────────────────────────────────────────────────────────────────────────

import { Injectable } from '@angular/core';
import { DataService } from './data.service';

export interface ActionParams {
  segment?:       string;
  channel?:       string;
  subject?:       string;
  body?:          string;
  discount?:      string;
  filter_label?:  string;
  count?:         number;
  [key: string]: any;
}

export interface ChatAction {
  type:   'create_campaign' | 'send_whatsapp' | 'create_segment';
  label:  string;
  icon:   string;
  params: ActionParams;
}

export interface IntentResult {
  intent:     string;
  confidence: 'high' | 'medium';
  response:   string;
  action?:    ChatAction;   // ← NOUVEAU
}

interface IntentRule {
  intent:           string;
  keywords:         string[];
  excludeKeywords?: string[];
  buildResponse:    (data: DataService) => { text: string; action?: ChatAction };
}

const ACTION_ICONS: Record<string, string> = {
  create_campaign: '🚀',
  send_whatsapp:   '💬',
  create_segment:  '🎯',
};

@Injectable({ providedIn: 'root' })
export class IntentService {

  constructor(private data: DataService) {}

  detect(message: string): IntentResult | null {
    const normalized = this.normalize(message);
    for (const rule of INTENT_RULES) {
      if (this.matches(normalized, rule)) {
        const { text, action } = rule.buildResponse(this.data);
        return { intent: rule.intent, confidence: 'high', response: text, action };
      }
    }
    return null;
  }

  private normalize(text: string): string {
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private matches(normalized: string, rule: IntentRule): boolean {
    const hasKeyword = rule.keywords.some(kw => normalized.includes(kw));
    if (!hasKeyword) return false;
    if (rule.excludeKeywords?.length) {
      const hasExcluded = rule.excludeKeywords.some(kw => normalized.includes(kw));
      if (hasExcluded) return false;
    }
    return true;
  }
}


// ══════════════════════════════════════════════════════════════════════════════
// INTENT RULES v2
// ══════════════════════════════════════════════════════════════════════════════

const INTENT_RULES: IntentRule[] = [

  // ── 1. Greeting ────────────────────────────────────────────────────────────
  {
    intent: 'greeting',
    keywords: ['bonjour', 'salut', 'hello', 'hi', 'hey', 'bonsoir', 'salam', 'coucou'],
    excludeKeywords: ['segment', 'churn', 'vip', 'client', 'alert'],
    buildResponse: () => ({
      text:
        `👋 **Hello!** I'm your SegmentIQ AI assistant.\n\n` +
        `I can help you:\n` +
        `- 📊 Analyze your **customer segments** (VIP, Loyal, At Risk, Lost)\n` +
        `- ⚠️ Monitor **churn alerts** in real time\n` +
        `- 💰 Identify **revenue opportunities**\n` +
        `- 🚀 **Launch campaigns** directly from this chat\n\n` +
        `What would you like to explore today?`,
    }),
  },

  // ── 2. Help / Capabilities ─────────────────────────────────────────────────
  {
    intent: 'help',
    keywords: ['aide', 'help', 'que peux-tu', 'que sais-tu', 'que peux tu', 'capacite', 'fonctionnalite', 'comment tu', 'what can you', 'capabilities', 'features'],
    buildResponse: () => ({
      text:
        `🤖 **Here's what I can do:**\n\n` +
        `**Analytics:** segments, KPIs, trends, comparisons\n` +
        `**Retention:** identify at-risk customers, action plans\n` +
        `**Growth:** revenue opportunities, VIP conversion\n` +
        `**Direct actions from chat:**\n` +
        `  🚀 Launch a campaign (email / SMS / push)\n` +
        `  💬 Send a WhatsApp message to a segment\n` +
        `  🎯 Create a custom customer segment\n` +
        `**Alerts:** automatic At Risk monitoring every 5 min\n\n` +
        `Ask me anything about your data — and I'll let you act on it directly!`,
    }),
  },

  // ── 3. Segment overview ────────────────────────────────────────────────────
  {
    intent: 'segment_overview',
    keywords: ['segment', 'tous les segments', 'vue ensemble', 'overview', 'resume', 'combien de segments', 'all segments', 'segment overview', 'show segments'],
    excludeKeywords: ['at risk', 'vip', 'lost', 'loyal', 'churn', 'campaign', 'campagne', 'action', 'compare', 'vs ', 'convert', 'risk', 'danger'],
    buildResponse: (ds) => {
      const segs    = ds.segments();
      const counts  = ds.segmentCounts();
      const total   = ds.totalCustomers();
      const revenue = ds.totalRevenue();

      if (!segs.length) return { text: `⏳ Segment data is loading. Please try again in a few seconds.` };

      const lines = segs.map(s => {
        const count = counts[s.id] ?? 0;
        const pct   = total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
        return `- **${s.name}** : ${count.toLocaleString()} customers (${pct}%)`;
      }).join('\n');

      return {
        text:
          `📊 **Customer segment overview:**\n\n` +
          lines + '\n\n' +
          `**Total:** ${total.toLocaleString()} customers · ` +
          `**Total revenue:** ${revenue.toLocaleString()} KWD\n\n` +
          `💡 Which segment would you like to act on?`,
      };
    },
  },

  // ── 4. At Risk ─────────────────────────────────────────────────────────────
  {
    intent: 'at_risk_status',
    keywords: ['at risk', 'risque', 'churn', 'perdre', 'churning', 'danger', 'alerte', 'alert', 'risk', 'losing customers'],
    excludeKeywords: ['campaign', 'campagne', 'email', 'whatsapp', 'plan', 'action', 'lancer'],
    buildResponse: (ds) => {
      const segs   = ds.segments();
      const counts = ds.segmentCounts();
      const total  = ds.totalCustomers();
      const agg    = ds.agg();

      const atRisk  = segs.find(s => s.name.toLowerCase().includes('risk'));
      if (!atRisk) return { text: `⚠️ The **At Risk** segment is not loaded yet.` };

      const count    = counts[atRisk.id] ?? 0;
      const pct      = total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
      const aggData  = agg[atRisk.id];
      const recency  = aggData?.avg_recency?.toFixed(0) ?? '?';
      const spend    = aggData?.avg_spend?.toFixed(0) ?? '?';

      return {
        text:
          `⚠️ **At Risk Segment — current status:**\n\n` +
          `- **${count.toLocaleString()} customers** (${pct}% of your base)\n` +
          `- Average recency: **${recency} days** since last purchase\n` +
          `- Average spend: **${spend} KWD**\n\n` +
          `**Risk signals:** These customers show departure signals (declining frequency, recent inactivity).\n\n` +
          `💡 I've prepared a retention campaign ready to launch — click the button below to execute it.`,
        action: {
          type:  'create_campaign',
          label: `Retention campaign — At Risk (${count.toLocaleString()} customers)`,
          icon:  '🚀',
          params: {
            segment:  atRisk.name,
            channel:  'email',
            subject:  `We miss you — your exclusive ${spend !== '?' ? Math.round(parseInt(spend) * 0.15) + ' KWD' : '15%'} offer`,
            body:     `Hi [First Name],\n\nWe noticed you haven't visited us lately. As a valued customer, we're offering you an exclusive discount on your next order.\n\nCode: COMEBACK15 — valid for 72 hours\n\nWe'd love to see you again!`,
            discount: '-15%',
            count:    count,
          },
        },
      };
    },
  },

  // ── 5. VIP segment ────────────────────────────────────────────────────────
  {
    intent: 'vip_status',
    keywords: ['vip', 'meilleur client', 'top client', 'client premium', 'fidele', 'loyal', 'best customers', 'top customers', 'premium customers'],
    excludeKeywords: ['convertir', 'convert', 'passer', 'devenir', 'comment', 'strategie', 'campagne', 'campaign', 'upgrade', 'en vip', 'to vip'],
    buildResponse: (ds) => {
      const segs   = ds.segments();
      const counts = ds.segmentCounts();
      const total  = ds.totalCustomers();
      const agg    = ds.agg();

      const vip = segs.find(s => s.name.toLowerCase().includes('vip'));
      if (!vip) return { text: `⏳ VIP data is loading.` };

      const count   = counts[vip.id] ?? 0;
      const pct     = total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
      const aggData = agg[vip.id];
      const spend   = aggData?.avg_spend?.toFixed(0) ?? '?';
      const aov     = aggData?.avg_aov?.toFixed(0) ?? '?';
      const orders  = aggData?.avg_orders?.toFixed(1) ?? '?';

      return {
        text:
          `⭐ **VIP Segment — your best customers:**\n\n` +
          `- **${count.toLocaleString()} customers** (${pct}% of your base)\n` +
          `- Average total spend: **${spend} KWD**\n` +
          `- Average order value (AOV): **${aov} KWD**\n` +
          `- Average order count: **${orders}**\n\n` +
          `💡 Send them a VIP exclusive offer to reinforce their loyalty.`,
        action: {
          type:  'create_campaign',
          label: `VIP exclusive offer campaign (${count.toLocaleString()} customers)`,
          icon:  '⭐',
          params: {
            segment:  vip.name,
            channel:  'email',
            subject:  `[VIP Exclusive] A special gift just for you`,
            body:     `Hi [First Name],\n\nAs one of our most valued VIP customers, you deserve something special.\n\nEnjoy early access to our new collection + free premium shipping on your next order.\n\nThank you for your loyalty! 🌟`,
            count:    count,
          },
        },
      };
    },
  },

  // ── 6. Revenue ────────────────────────────────────────────────────────────
  {
    intent: 'revenue_question',
    keywords: ['revenu', 'revenue', 'chiffre', 'ca ', 'argent', 'vente', 'kwd', 'profit', 'combien rapport', 'sales', 'income', 'earnings', 'money', 'financial'],
    buildResponse: (ds) => {
      const summary = ds.summary();
      const revenue = ds.totalRevenue();
      const aov     = ds.overallAov();
      const total   = ds.totalCustomers();
      if (!revenue) return { text: `⏳ Financial data is loading.` };
      const returnRate = summary?.return_rate ? (summary.return_rate * 100).toFixed(1) : '?';
      const clvGrowing = summary?.clv_growing_pct ?? '?';
      return {
        text:
          `💰 **Financial KPIs — live data:**\n\n` +
          `- **Total revenue:** ${revenue.toLocaleString()} KWD\n` +
          `- **Average order value (AOV):** ${aov.toFixed(0)} KWD\n` +
          `- **Customer base:** ${total.toLocaleString()} customers\n` +
          `- **Return rate:** ${returnRate}%\n` +
          `- **Growing CLV:** ${clvGrowing}% of customers\n\n` +
          `💡 Would you like me to identify the **top 3 opportunities to grow this revenue**?`,
      };
    },
  },

  // ── 7. Campaign request (générique) ───────────────────────────────────────
  {
    intent: 'campaign_request',
    keywords: ['campagne', 'campaign', 'lancer campagne', 'creer campagne', 'create campaign', 'launch campaign', 'send campaign'],
    excludeKeywords: ['at risk', 'alert', 'alerte', 'vip', 'lost', 'perdu'],
    buildResponse: (ds) => {
      const segs   = ds.segments();
      const atRisk = segs.find(s => s.name.toLowerCase().includes('risk'));
      const counts = ds.segmentCounts();
      const count  = atRisk ? (counts[atRisk.id] ?? 0) : 0;
      return {
        text:
          `🎯 **Campaign builder — ready to launch:**\n\n` +
          `I've prepared a standard retention campaign. You can customize the segment, channel, and message before executing.\n\n` +
          (atRisk && count > 0
            ? `💡 **Suggestion:** your **At Risk** segment has **${count.toLocaleString()} customers** — highest ROI for a retention campaign.`
            : `Specify your target and I'll generate the full message.`),
        action: {
          type:  'create_campaign',
          label: `Launch retention campaign`,
          icon:  '🚀',
          params: {
            segment:  atRisk?.name ?? 'At Risk',
            channel:  'email',
            subject:  `We have something special for you`,
            body:     `Hi [First Name],\n\nWe've prepared an exclusive offer just for you.\n\nUse code SPECIAL15 for 15% off your next order — valid for 72 hours.`,
            discount: '-15%',
            count:    count,
          },
        },
      };
    },
  },

  // ── 8. WhatsApp send request ───────────────────────────────────────────────
  {
    intent: 'whatsapp_request',
    keywords: ['whatsapp', 'envoyer whatsapp', 'send whatsapp', 'message whatsapp', 'wa ', 'wapp'],
    buildResponse: (ds) => {
      const segs   = ds.segments();
      const atRisk = segs.find(s => s.name.toLowerCase().includes('risk'));
      const counts = ds.segmentCounts();
      const count  = atRisk ? (counts[atRisk.id] ?? 0) : 0;
      return {
        text:
          `💬 **WhatsApp campaign — ready to send:**\n\n` +
          `I've prepared a personalized WhatsApp message for your At Risk customers. ` +
          `Click the button below to queue the send — messages will be delivered within the hour.`,
        action: {
          type:  'send_whatsapp',
          label: `Send WhatsApp to At Risk segment`,
          icon:  '💬',
          params: {
            segment: atRisk?.name ?? 'At Risk',
            body:    `Hi [First Name] 👋\n\nWe miss you! Here's an exclusive offer: *15% off* your next order.\n\nReply YES to get your code. Valid 72h only ⏳`,
            count:   count,
          },
        },
      };
    },
  },

  // ── 9. Create segment request ──────────────────────────────────────────────
  {
    intent: 'create_segment_request',
    keywords: ['creer segment', 'create segment', 'nouveau segment', 'new segment', 'segmenter', 'filtrer clients', 'filter customers', 'audience'],
    buildResponse: (ds) => {
      const total = ds.totalCustomers();
      return {
        text:
          `🎯 **Create a custom segment:**\n\n` +
          `I'll create a new segment based on your most actionable customers — ` +
          `those who purchased in the last 90 days but haven't returned since.\n\n` +
          `You can edit the filter name before confirming.`,
        action: {
          type:  'create_segment',
          label: `Create "At Risk - High Value" segment`,
          icon:  '🎯',
          params: {
            filter_label: 'At Risk - High Value (purchased 90-180d ago, spend > median)',
            count:        Math.round(total * 0.15),
          },
        },
      };
    },
  },

  // ── 10. Lost / inactive customers ─────────────────────────────────────────
  {
    intent: 'lost_customers',
    keywords: ['perdu', 'inactif', 'lost', 'reactiver', 'reactivation', 'win back', 'winback', 'recuperer', 'inactive', 'reactivate', 'lapsed'],
    buildResponse: (ds) => {
      const segs    = ds.segments();
      const lost    = segs.find(s => s.name.toLowerCase().includes('lost'));
      const counts  = ds.segmentCounts();
      const total   = ds.totalCustomers();
      if (!lost) return { text: `⏳ Data is loading.` };
      const count   = counts[lost.id] ?? 0;
      const pct     = total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
      const agg     = ds.agg();
      const aggData = agg[lost.id];
      const recency = aggData?.avg_recency?.toFixed(0) ?? '?';
      return {
        text:
          `🔄 **Lost Segment — customers to reactivate:**\n\n` +
          `- **${count.toLocaleString()} customers** (${pct}% of your base)\n` +
          `- Inactive for **${recency} days** on average\n\n` +
          `**Best reactivation strategy:** a "We miss you" campaign with a time-limited offer.\n\n` +
          `I've prepared a ready-to-send win-back campaign:`,
        action: {
          type:  'create_campaign',
          label: `Win-back campaign — Lost customers (${count.toLocaleString()})`,
          icon:  '🔄',
          params: {
            segment:  lost.name,
            channel:  'email+whatsapp',
            subject:  `It's been a while... here's something just for you`,
            body:     `Hi [First Name],\n\nWe haven't seen you in a while and we miss you!\n\nWe're offering you an exclusive comeback discount — 20% off your next order.\n\nCode: COMEBACK20 — expires in 72 hours ⏰`,
            discount: '-20%',
            count:    count,
          },
        },
      };
    },
  },

  // ── 11. Compare segments ──────────────────────────────────────────────────
  {
    intent: 'compare_segments',
    keywords: ['comparer', 'comparaison', 'compare', 'difference', 'vs', 'versus', 'quel est le meilleur', 'comparison', 'which segment', 'best segment'],
    buildResponse: (ds) => {
      const segs   = ds.segments();
      const counts = ds.segmentCounts();
      const agg    = ds.agg();
      const total  = ds.totalCustomers();
      if (!segs.length) return { text: `⏳ Data is loading.` };
      const rows = segs.map(s => {
        const a     = agg[s.id] ?? {};
        const count = counts[s.id] ?? 0;
        const pct   = total > 0 ? ((count / total) * 100).toFixed(1) : '0.0';
        return (
          `**${s.name}** (${pct}%) · ` +
          `Spend: ${(a.avg_spend ?? 0).toFixed(0)} KWD · ` +
          `AOV: ${(a.avg_aov ?? 0).toFixed(0)} KWD · ` +
          `Recency: ${(a.avg_recency ?? 0).toFixed(0)}d`
        );
      }).join('\n');
      return {
        text:
          `📈 **All segments comparison:**\n\n${rows}\n\n` +
          `💡 Which segment would you like to act on?`,
      };
    },
  },

  // ── 12. Total customers ───────────────────────────────────────────────────
  {
    intent: 'total_customers',
    keywords: ['combien de client', 'nombre de client', 'total client', 'base client', 'how many customers', 'total customers', 'customer count'],
    buildResponse: (ds) => {
      const total  = ds.totalCustomers();
      const segs   = ds.segments();
      const counts = ds.segmentCounts();
      if (!total) return { text: `⏳ Data is loading.` };
      const breakdown = segs.map(s => {
        const c   = counts[s.id] ?? 0;
        const pct = ((c / total) * 100).toFixed(1);
        return `${s.name}: ${c.toLocaleString()} (${pct}%)`;
      }).join(' · ');
      return { text: `👥 **Total customer base: ${total.toLocaleString()} customers**\n\n${breakdown}` };
    },
  },

  // ── 13. Convert Loyal → VIP ───────────────────────────────────────────────
  {
    intent: 'convert_to_vip',
    keywords: ['convertir', 'convert', 'passer en vip', 'devenir vip', 'loyal en vip', 'upgrade', 'convert to vip', 'become vip', 'loyal to vip'],
    buildResponse: (ds) => {
      const segs   = ds.segments();
      const counts = ds.segmentCounts();
      const loyal  = segs.find(s => s.name.toLowerCase().includes('loyal'));
      const agg    = ds.agg();
      const count   = loyal ? (counts[loyal.id] ?? 0) : 0;
      const aggData = loyal ? agg[loyal.id] : null;
      const spend   = aggData?.avg_spend?.toFixed(0) ?? '?';
      return {
        text:
          `🚀 **Loyal → VIP conversion strategy:**\n\n` +
          (loyal ? `You have **${count.toLocaleString()} Loyal customers** (avg. spend ${spend} KWD) to convert.\n\n` : '') +
          `**3-step plan:**\n` +
          `1. **Identify** high-potential Loyal customers (high AOV, recency < 30d)\n` +
          `2. **Incentivize**: points program, early access, loyalty discount -10%\n` +
          `3. **Personalize**: "You're almost VIP" email with progress bar\n\n` +
          `I've prepared the conversion campaign:`,
        action: {
          type:  'create_campaign',
          label: `VIP upgrade campaign — Loyal customers (${count.toLocaleString()})`,
          icon:  '⭐',
          params: {
            segment:  loyal?.name ?? 'Loyal',
            channel:  'email',
            subject:  `You're almost VIP — only one step away 🌟`,
            body:     `Hi [First Name],\n\nYou're among our most loyal customers — and you're *this close* to VIP status!\n\nMake one more purchase this month and unlock:\n✓ Free premium shipping forever\n✓ Early access to new collections\n✓ Exclusive VIP offers\n\nYou deserve it!`,
            discount: '-10% on next order',
            count:    count,
          },
        },
      };
    },
  },

  // ── 14. Thanks ────────────────────────────────────────────────────────────
  {
    intent: 'thanks',
    keywords: ['merci', 'thanks', 'thank you', 'parfait', 'super', 'excellent', 'bravo', 'nickel', 'great', 'awesome', 'perfect'],
    excludeKeywords: ['mais', 'but', 'however', 'segment', 'client', 'customer'],
    buildResponse: () => ({
      text: `You're welcome! 😊 Feel free to ask if you need more insights or want to launch another campaign.`,
    }),
  },
];