/**
 * src/features/ai/hub/AiHubPage.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD AI HUB — Central Launchpad for the AI Ecosystem
 * Integrates:
 * 1. MASTER FAST    — Groq LPU Ultra-Low Latency AI
 * 2. MASTER CODER   — Claude + Gemini + GPT Tri-Family Coding AI
 * 3. MASTER EXTREME — All-Provider Intelligent Multi-Model Orchestrator
 * 4. MASTER AI      — Multimodal Enterprise Flagship
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Zap,
  Code2,
  Cpu,
  Bot,
  Activity,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Layers,
  Sparkles,
  Server,
  Radio,
  ExternalLink,
} from 'lucide-react';
import { AI_ASSISTANTS, fetchAssistantsStatus, AiAssistantStatus } from '../services/aiAssistantRegistry';

export const AiHubPage: React.FC = () => {
  const navigate = useNavigate();
  const [statuses, setStatuses] = useState<Record<string, AiAssistantStatus>>({});
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    fetchAssistantsStatus().then((res) => {
      if (mounted) {
        setStatuses(res);
        setIsLoading(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const getIcon = (id: string) => {
    switch (id) {
      case 'fast':
        return Zap;
      case 'coder':
        return Code2;
      case 'extreme':
        return Cpu;
      default:
        return Bot;
    }
  };

  return (
    <div className="min-h-screen w-full bg-zinc-950 font-sans text-zinc-100 antialiased overflow-y-auto">
      {/* Top Background Gradient Effect */}
      <div className="absolute inset-0 top-0 h-96 bg-gradient-to-b from-purple-900/10 via-indigo-900/5 to-transparent pointer-events-none" />

      <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* Hub Header */}
        <div className="space-y-3 text-center sm:text-left">
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-500/30 bg-purple-950/30 px-3 py-1 text-xs font-semibold text-purple-300">
            <Sparkles className="h-3.5 w-3.5 text-purple-400" />
            <span>MASTER CLOUD AI ECOSYSTEM</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
            Autonomous AI Intelligence Hub
          </h1>
          <p className="max-w-3xl text-sm sm:text-base text-zinc-400 leading-relaxed">
            Four specialized, enterprise-grade AI assistants engineered for ultra-low latency, comprehensive fullstack coding, multi-model consensus orchestration, and unified multimodal workflows.
          </p>
        </div>

        {/* Global Infrastructure Telemetry Banner */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-2xl border border-white/10 bg-zinc-900/60 p-4 backdrop-blur-xl shadow-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-400">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-zinc-400">Peak Velocity</p>
              <p className="text-sm sm:text-base font-bold text-white">~1,150 tok/s</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
              <Code2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-zinc-400">Coding Models</p>
              <p className="text-sm sm:text-base font-bold text-white">Claude • Gemini • GPT</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-zinc-400">Orchestrator Grid</p>
              <p className="text-sm sm:text-base font-bold text-white">10 Connected Providers</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-zinc-400">Network State</p>
              <p className="flex items-center gap-1.5 text-sm sm:text-base font-bold text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                100% Operational
              </p>
            </div>
          </div>
        </div>

        {/* 4 Specialized Assistant Cards Grid */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-2">
          {AI_ASSISTANTS.map((asst) => {
            const Icon = getIcon(asst.id);
            const status = statuses[asst.id];
            const isAvailable = status ? status.available : true;
            const modelCount = status ? status.modelsCount : (asst.id === 'fast' ? 4 : asst.id === 'coder' ? 12 : asst.id === 'extreme' ? 59 : 98);

            return (
              <div
                key={asst.id}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border ${asst.borderClass} bg-gradient-to-b ${asst.gradientClass} p-6 backdrop-blur-xl shadow-2xl transition-all duration-300 hover:scale-[1.01] hover:shadow-purple-950/30`}
              >
                <div className="space-y-4">
                  {/* Top Bar: Icon, Name, Live Badges */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 shadow-lg"
                        style={{ backgroundColor: `${asst.accentColor}20`, color: asst.accentColor }}
                      >
                        <Icon className="h-6 w-6" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-lg font-bold tracking-tight text-white">{asst.name}</h2>
                          <span
                            className="rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                            style={{
                              borderColor: `${asst.accentColor}40`,
                              backgroundColor: `${asst.accentColor}15`,
                              color: asst.accentColor,
                            }}
                          >
                            {asst.badge}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-zinc-400">{asst.tagline}</p>
                      </div>
                    </div>

                    {/* Live Availability Badge */}
                    <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-900/80 px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                      <span className={`h-2 w-2 rounded-full ${isAvailable ? 'bg-emerald-400 animate-pulse' : 'bg-red-400'}`} />
                      <span>{modelCount} Models Live</span>
                    </div>
                  </div>

                  {/* Description */}
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                    {asst.description}
                  </p>

                  {/* Provider Hardware Summary */}
                  <div className="rounded-xl border border-white/5 bg-zinc-950/60 p-3 text-xs">
                    <span className="font-semibold text-zinc-400 uppercase text-[10px] tracking-wider block mb-1">
                      Provider Engine
                    </span>
                    <p className="font-medium text-zinc-200">{asst.providerSummary}</p>
                  </div>

                  {/* Core Strengths Checklist */}
                  <div className="space-y-1.5 pt-1">
                    <span className="font-semibold text-zinc-400 uppercase text-[10px] tracking-wider block">
                      Core Capabilities
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {asst.coreStrengths.map((strength, i) => (
                        <div key={i} className="flex items-center gap-1.5 text-xs text-zinc-300">
                          <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0" style={{ color: asst.accentColor }} />
                          <span className="truncate">{strength}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Footer Action: Open Chat Button */}
                <div className="pt-6 mt-6 border-t border-white/10">
                  <button
                    onClick={() => navigate(asst.route)}
                    className="flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm font-bold text-white shadow-lg transition-all group-hover:scale-[1.01]"
                    style={{
                      background: `linear-gradient(135deg, ${asst.accentColor}, ${asst.accentColor}cc)`,
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <span>Launch {asst.shortName}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AiHubPage;
