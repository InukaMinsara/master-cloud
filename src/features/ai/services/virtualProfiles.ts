/**
 * src/features/ai/services/virtualProfiles.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER AI VIRTUAL MODEL PROFILES
 * Three specialized intelligence profiles inside the Master AI model selector:
 * 1. MASTER FAST   — Groq LPU Ultra-Low Latency Engine
 * 2. MASTER CODER  — Claude + Gemini + GPT Coding & Systems Intelligence
 * 3. MASTER EXTREME — Omni-Provider Central Brain across all connected pools
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { UnifiedChatModel } from '../types/aiTypes';

export type VirtualProfileId = 'profile:fast' | 'profile:coder' | 'profile:extreme';

export interface VirtualAiProfile {
  id: VirtualProfileId;
  name: string;
  badge: string;
  tagline: string;
  description: string;
  icon: 'zap' | 'code' | 'layers';
  color: string;
  accentClass: string;
  bgClass: string;
  borderClass: string;
  supportedFamilies: string[];
}

export const VIRTUAL_PROFILES: Record<VirtualProfileId, VirtualAiProfile> = {
  'profile:fast': {
    id: 'profile:fast',
    name: 'Master Fast',
    badge: 'Groq LPU',
    tagline: 'Hyper-Speed Engine',
    description: 'Ultra-low latency streaming inference powered strictly by Groq chat models.',
    icon: 'zap',
    color: '#f59e0b',
    accentClass: 'text-amber-400',
    bgClass: 'bg-amber-500/10 hover:bg-amber-500/15',
    borderClass: 'border-amber-500/30',
    supportedFamilies: ['Groq LPU', 'Qwen LPU', 'Llama LPU'],
  },
  'profile:coder': {
    id: 'profile:coder',
    name: 'Master Coder',
    badge: 'Claude + Gemini + GPT',
    tagline: 'Code & Systems Architect',
    description: 'Specialized programming intelligence with Claude, Gemini, and GPT. Includes Coding Team mode.',
    icon: 'code',
    color: '#06b6d4',
    accentClass: 'text-cyan-400',
    bgClass: 'bg-cyan-500/10 hover:bg-cyan-500/15',
    borderClass: 'border-cyan-500/30',
    supportedFamilies: ['Anthropic Claude', 'Google Gemini', 'OpenAI GPT'],
  },
  'profile:extreme': {
    id: 'profile:extreme',
    name: 'Master Extreme',
    badge: 'All-Provider Omni',
    tagline: 'Central Intelligence Brain',
    description: 'Intelligent multi-model brain across all 10 connected providers with Master Cloud tools.',
    icon: 'layers',
    color: '#a855f7',
    accentClass: 'text-purple-400',
    bgClass: 'bg-purple-500/10 hover:bg-purple-500/15',
    borderClass: 'border-purple-500/30',
    supportedFamilies: ['Groq', 'Gemini', 'Claude', 'GPT', 'NVIDIA', 'OpenRouter', 'xKiro'],
  },
};

export class VirtualProfileService {
  public static isVirtualProfile(id?: string): id is VirtualProfileId {
    return id === 'profile:fast' || id === 'profile:coder' || id === 'profile:extreme';
  }

  public static getProfile(id?: string): VirtualAiProfile | undefined {
    if (!this.isVirtualProfile(id)) return undefined;
    return VIRTUAL_PROFILES[id];
  }

  /**
   * Filter available models to those permitted in the given profile's model pool.
   */
  public static getModelsForProfile(
    profileId: VirtualProfileId,
    allModels: UnifiedChatModel[]
  ): UnifiedChatModel[] {
    switch (profileId) {
      case 'profile:fast':
        return allModels.filter(
          (m) =>
            m.provider === 'groq' ||
            m.id.startsWith('openai/gpt-oss') ||
            m.id.startsWith('qwen/') ||
            m.id.startsWith('meta-llama/')
        );

      case 'profile:coder':
        return allModels.filter((m) => {
          const id = m.id.toLowerCase();
          const prov = m.provider?.toLowerCase() || '';
          return (
            prov === 'anthropic' ||
            prov === 'abhibots' ||
            prov === 'gemini' ||
            prov === 'openai' ||
            id.includes('claude') ||
            id.includes('gemini') ||
            id.includes('gemma') ||
            id.includes('gpt') ||
            id.includes('codestral') ||
            m.category === 'coding'
          );
        });

      case 'profile:extreme':
      default:
        return allModels;
    }
  }

  /**
   * Resolves the actual internal model to invoke for a virtual profile request.
   */
  public static resolveModel(
    profileId: VirtualProfileId,
    allModels: UnifiedChatModel[],
    manualSubModel?: string,
    promptText = ''
  ): { resolvedModelId: string; provider?: string; explanation: string } {
    const pool = this.getModelsForProfile(profileId, allModels);

    // 1. If user chose a specific sub-model inside this profile, strictly respect it
    if (manualSubModel && pool.some((m) => m.id === manualSubModel)) {
      const target = pool.find((m) => m.id === manualSubModel)!;
      return {
        resolvedModelId: target.id,
        provider: target.provider,
        explanation: `User selected ${target.name} under ${VIRTUAL_PROFILES[profileId].name}`,
      };
    }

    const lowerPrompt = promptText.toLowerCase();
    const isCoding = /(code|function|typescript|javascript|python|react|html|css|class|interface|sql|query|api|regex|bug|error|refactor)/i.test(
      lowerPrompt
    );
    const isComplex = /(architect|algorithm|calculate|solve|proof|optimize|compare|analyze|evaluate|debug|complex|theory|system)/i.test(
      lowerPrompt
    );

    // 2. Intelligent routing per profile rules
    if (profileId === 'profile:fast') {
      // Prioritize low-latency Groq models
      if (isCoding) {
        const coderModel = pool.find((m) => m.id === 'qwen/qwen3.8-27b') || pool.find((m) => m.id === 'openai/gpt-oss-120b');
        if (coderModel) {
          return {
            resolvedModelId: coderModel.id,
            provider: 'groq',
            explanation: `Master Fast auto-routed to ${coderModel.name} for code acceleration`,
          };
        }
      }

      if (promptText.length < 150 && !isComplex) {
        const speedModel = pool.find((m) => m.id === 'openai/gpt-oss-20b');
        if (speedModel) {
          return {
            resolvedModelId: speedModel.id,
            provider: 'groq',
            explanation: `Master Fast selected ${speedModel.name} for instant first-token response`,
          };
        }
      }

      const defaultGroq = pool.find((m) => m.id === 'openai/gpt-oss-120b') || pool[0];
      return {
        resolvedModelId: defaultGroq?.id || 'openai/gpt-oss-120b',
        provider: 'groq',
        explanation: `Master Fast selected ${defaultGroq?.name || 'Groq LPU'} flagship`,
      };
    }

    if (profileId === 'profile:coder') {
      // Prioritize Claude, Gemini, and GPT coding models
      if (isComplex) {
        const flagshipClaude = pool.find((m) => m.id.includes('claude-3-5-sonnet') || m.id.includes('claude-3.5'));
        if (flagshipClaude) {
          return {
            resolvedModelId: flagshipClaude.id,
            provider: flagshipClaude.provider,
            explanation: `Master Coder selected ${flagshipClaude.name} for deep architectural analysis`,
          };
        }
      }

      // Default high-performance coding model
      const geminiFlash = pool.find((m) => m.id === 'gemini-3.5-flash');
      if (geminiFlash) {
        return {
          resolvedModelId: geminiFlash.id,
          provider: 'gemini',
          explanation: `Master Coder selected ${geminiFlash.name} for high-speed code generation & debugging`,
        };
      }

      const fallbackGpt = pool.find((m) => m.id === 'openai/gpt-oss-120b') || pool[0];
      return {
        resolvedModelId: fallbackGpt?.id || 'openai/gpt-oss-120b',
        provider: fallbackGpt?.provider || 'groq',
        explanation: `Master Coder selected ${fallbackGpt?.name || 'Coding Engine'}`,
      };
    }

    // Master Extreme: Routes across all pools
    if (isComplex) {
      const topModel = pool.find((m) => m.id === 'openai/gpt-oss-120b') || pool.find((m) => m.id === 'gemini-3.5-flash');
      if (topModel) {
        return {
          resolvedModelId: topModel.id,
          provider: topModel.provider,
          explanation: `Master Extreme selected ${topModel.name} for high-complexity reasoning`,
        };
      }
    }

    const defaultExtreme = pool.find((m) => m.id === 'gemini-3.5-flash-lite') || pool.find((m) => m.id === 'openai/gpt-oss-120b') || pool[0];
    return {
      resolvedModelId: defaultExtreme?.id || 'gemini-3.5-flash-lite',
      provider: defaultExtreme?.provider || 'gemini',
      explanation: `Master Extreme selected ${defaultExtreme?.name || 'Omni Engine'}`,
    };
  }

  /**
   * Returns default candidate models for Coding Team mode (1 Claude, 1 Gemini, 1 GPT).
   */
  public static getCodingTeamDefaultCandidates(allModels: UnifiedChatModel[]): string[] {
    const claude = allModels.find((m) => m.id.toLowerCase().includes('claude'))?.id || 'claude-3-5-sonnet-20241022';
    const gemini = allModels.find((m) => m.id === 'gemini-3.5-flash' || m.id === 'gemini-3.5-flash-lite')?.id || 'gemini-3.5-flash';
    const gpt = allModels.find((m) => m.id === 'openai/gpt-oss-120b' || m.id.includes('gpt'))?.id || 'openai/gpt-oss-120b';
    return [claude, gemini, gpt];
  }
}
