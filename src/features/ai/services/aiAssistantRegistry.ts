/**
 * src/features/ai/services/aiAssistantRegistry.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD — AI ASSISTANT ECOSYSTEM REGISTRY
 * Defines canonical identities, routes, visual styling, and live status for:
 * 1. MASTER FAST    — Groq LPU Ultra-Low Latency AI
 * 2. MASTER CODER   — Claude + Gemini + GPT Coding & Systems AI
 * 3. MASTER EXTREME — All-Provider Multi-Model Intelligent AI
 * 4. MASTER AI      — Enterprise Multimodal Platform
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface AiAssistantDefinition {
  id: 'fast' | 'coder' | 'extreme' | 'master';
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  route: string;
  badge: string;
  accentColor: string; // Tailwind color class or hex
  gradientClass: string;
  borderClass: string;
  iconName: string;
  providerSummary: string;
  coreStrengths: string[];
  samplePrompts: string[];
}

export const AI_ASSISTANTS: AiAssistantDefinition[] = [
  {
    id: 'fast',
    name: 'MASTER FAST',
    shortName: 'Fast',
    tagline: 'Groq LPU Ultra-Low Latency Inference',
    description: 'Blazing first-token latency and generation speeds up to 1,150 tokens/sec. Optimized for instant answers and high-velocity workflow.',
    route: '/ai/fast',
    badge: '1,150 tok/s',
    accentColor: '#f97316', // orange
    gradientClass: 'from-orange-500/20 via-amber-500/10 to-transparent',
    borderClass: 'border-orange-500/30 hover:border-orange-500/60',
    iconName: 'Zap',
    providerSummary: 'Groq LPU Hardware Acceleration',
    coreStrengths: [
      'Sub-200ms Time-to-First-Token',
      'Real-time Generation Velocity (up to 1,150 tok/s)',
      'Automated Speed-Tier Task Routing',
      'Zero Lag Interactive Conversations',
    ],
    samplePrompts: [
      'Explain quantum computing in 3 simple bullet points.',
      'Convert this JSON data into clean CSV format.',
      'Summarize key principles of REST API design.',
      'Draft a professional follow-up email in 30 seconds.',
    ],
  },
  {
    id: 'coder',
    name: 'MASTER CODER',
    shortName: 'Coder',
    tagline: 'Claude + Gemini + GPT Coding Intelligence',
    description: 'Elite programming assistant unifying Anthropic Claude, Google Gemini, and OpenAI GPT with an autonomous Coding Team mode.',
    route: '/ai/coder',
    badge: 'Claude • Gemini • GPT',
    accentColor: '#06b6d4', // cyan
    gradientClass: 'from-cyan-500/20 via-blue-500/10 to-transparent',
    borderClass: 'border-cyan-500/30 hover:border-cyan-500/60',
    iconName: 'Code2',
    providerSummary: 'Anthropic Claude, Google Gemini & OpenAI GPT',
    coreStrengths: [
      'Coding Team Mode (Multi-model concurrent execution)',
      'Deep Architecture & Design Patterns Analysis',
      'Multi-File Codebase & Document Ingestion (up to 2M context)',
      'Syntax-Highlighted Code with Copy & Download',
    ],
    samplePrompts: [
      'Design a resilient WebSocket reconnection architecture in TypeScript.',
      'Debug this React concurrency hook race condition.',
      'Compare solutions between Claude and GPT for this algorithm.',
      'Refactor this legacy monolithic function into clean SOLID modules.',
    ],
  },
  {
    id: 'extreme',
    name: 'MASTER EXTREME',
    shortName: 'Extreme',
    tagline: 'Unified All-Provider Multi-Model AI',
    description: 'The most advanced AI in the ecosystem. Orchestrates 50+ models across 10 connected providers with Auto Mode, Best Model, and Multi-Model synthesis.',
    route: '/ai/extreme',
    badge: '10 Providers • 50+ Models',
    accentColor: '#a855f7', // purple
    gradientClass: 'from-purple-500/20 via-indigo-500/10 to-transparent',
    borderClass: 'border-purple-500/30 hover:border-purple-500/60',
    iconName: 'Sparkles',
    providerSummary: '10 Connected Providers (Groq, Gemini, NVIDIA, Claude, xKiro, OpenRouter...)',
    coreStrengths: [
      'Auto-Routing Engine (Analyzes intent & picks optimal model)',
      'Multi-Model Mode (2-4 models answer side-by-side)',
      'Autonomous Response Comparison & Synthesis',
      'Expert Domain Routing (Coding, Reasoning, Analysis, Writing)',
    ],
    samplePrompts: [
      'Auto Mode: Solve this complex logical dilemma and explain the chosen model.',
      'Multi-Model: Compare how 3 different AI providers view modern AGI timelines.',
      'Expert Mode: Run deep financial risk analysis on this scenario.',
      'Best Model Mode: Provide the highest-fidelity comprehensive thesis.',
    ],
  },
  {
    id: 'master',
    name: 'MASTER AI',
    shortName: 'Master AI',
    tagline: 'Enterprise Multimodal Intelligence',
    description: 'Core MASTER CLOUD intelligence platform featuring complete multimodal file analysis (PDF, Word, Excel, PPTX, Video) and cloud storage integration.',
    route: '/ai',
    badge: 'Enterprise',
    accentColor: '#3b82f6', // blue
    gradientClass: 'from-blue-500/20 via-indigo-500/10 to-transparent',
    borderClass: 'border-blue-500/30 hover:border-blue-500/60',
    iconName: 'Cpu',
    providerSummary: 'Multi-Provider Cloud Ecosystem',
    coreStrengths: [
      'Full Multimodal File & Media Intelligence',
      'Dual-Model Side-by-Side Comparison',
      'Video Player In-Engine Integration',
      'Cloud Storage Vault Integration',
    ],
    samplePrompts: [
      'Analyze this attached financial PDF spreadsheet.',
      'Extract dialogue and timestamps from video bookmarks.',
      'Provide an executive summary of this multi-page document.',
      'Search web and compile market intelligence.',
    ],
  },
];

export interface AiAssistantStatus {
  available: boolean;
  modelsCount: number;
}

export interface AssistantStatusReport {
  fast: { available: boolean; modelCount: number; modelsCount: number; provider: string };
  coder: { available: boolean; modelCount: number; modelsCount: number; families: string[] };
  extreme: { available: boolean; modelCount: number; modelsCount: number; connectedProviders: number };
  master: { available: boolean; modelCount: number; modelsCount: number };
  [key: string]: any;
}

export async function fetchAssistantsStatus(): Promise<Record<string, AiAssistantStatus>> {
  const defaultStatus: Record<string, AiAssistantStatus> = {
    fast: { available: true, modelsCount: 4 },
    coder: { available: true, modelsCount: 12 },
    extreme: { available: true, modelsCount: 59 },
    master: { available: true, modelsCount: 98 },
  };

  try {
    const res = await fetch('/api/ai/status', { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const data = await res.json();
      if (data?.assistants) {
        defaultStatus.fast.available = Boolean(data.assistants.fast?.available);
        defaultStatus.coder.available = Boolean(data.assistants.coder?.available);
        defaultStatus.extreme.available = Boolean(data.assistants.extreme?.available);
      }
    }
  } catch {}

  // Fetch actual counts
  try {
    const [fastRes, coderRes, extremeRes, allRes] = await Promise.all([
      fetch('/api/ai/fast/models', { signal: AbortSignal.timeout(3000) }),
      fetch('/api/ai/coder/models', { signal: AbortSignal.timeout(3000) }),
      fetch('/api/ai/extreme/models', { signal: AbortSignal.timeout(3000) }),
      fetch('/api/ai/models', { signal: AbortSignal.timeout(3000) }),
    ]);

    if (fastRes.ok) {
      const d = await fastRes.json();
      if (Array.isArray(d?.models)) defaultStatus.fast.modelsCount = d.models.length;
    }
    if (coderRes.ok) {
      const d = await coderRes.json();
      if (Array.isArray(d?.models)) defaultStatus.coder.modelsCount = d.models.length;
    }
    if (extremeRes.ok) {
      const d = await extremeRes.json();
      if (Array.isArray(d?.models)) defaultStatus.extreme.modelsCount = d.models.length;
    }
    if (allRes.ok) {
      const d = await allRes.json();
      if (Array.isArray(d?.models)) defaultStatus.master.modelsCount = d.models.length;
    }
  } catch {}

  return defaultStatus;
}
