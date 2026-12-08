/**
 * src/features/ai/fast/MasterFastHeader.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER FAST — HEADER & SPEED TELEMETRY BAR
 * Features live tokens/sec counter, sub-200ms TTFT badge, model search,
 * and Auto-Speed mode toggle.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Zap,
  Gauge,
  Sparkles,
  ChevronDown,
  Search,
  Plus,
  ArrowLeft,
  RotateCcw,
  Check,
} from 'lucide-react';
import { useMasterFastStore } from './useMasterFastStore';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown';

export function MasterFastHeader() {
  const {
    models,
    selectedModelId,
    setSelectedModelId,
    isAutoSpeedEnabled,
    setAutoSpeedEnabled,
    newConversation,
    firstTokenLatencyMs,
    currentTokensPerSec,
    isStreaming,
  } = useMasterFastStore();

  const [searchFilter, setSearchFilter] = useState('');

  const currentModel = models.find((m) => m.id === selectedModelId) || models[0];

  const filteredModels = models.filter(
    (m) =>
      m.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
      m.id.toLowerCase().includes(searchFilter.toLowerCase()) ||
      m.speedTier.toLowerCase().includes(searchFilter.toLowerCase())
  );

  return (
    <header className="h-16 px-4 border-b border-border/80 bg-background/90 backdrop-blur-md flex items-center justify-between shrink-0 select-none z-10">
      {/* Left: Branding & Model Selector */}
      <div className="flex items-center gap-3">
        <NavLink
          to="/ai/hub"
          title="Return to AI Hub"
          className="flex items-center justify-center h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </NavLink>

        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-orange-500 to-amber-400 flex items-center justify-center text-white shadow-md shadow-orange-500/20">
            <Zap className="w-5 h-5 fill-white" />
          </div>
          <div className="hidden sm:flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm tracking-tight bg-gradient-to-r from-orange-500 to-amber-500 bg-clip-text text-transparent">
                MASTER FAST
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                GROQ LPU
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground font-medium">
              Ultra-Low Latency Inference
            </span>
          </div>
        </div>

        {/* Model Selector Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger>
            <Button
              variant="outline"
              size="sm"
              className="h-9 px-3 gap-2 rounded-xl border-orange-500/20 hover:border-orange-500/40 bg-orange-500/5 hover:bg-orange-500/10 text-foreground transition-all"
            >
              <Gauge className="w-4 h-4 text-orange-500" />
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <span className="truncate max-w-[120px] md:max-w-[160px]">
                  {isAutoSpeedEnabled ? 'Auto-Speed Mode' : currentModel?.name}
                </span>
                <span className="text-[10px] font-mono text-orange-500 px-1 py-0.2 rounded bg-orange-500/10">
                  {currentModel?.speedTokensPerSec} t/s
                </span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-0.5" />
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="left" className="w-80 p-2 rounded-2xl border-border shadow-xl backdrop-blur-xl">
            {/* Search filter input */}
            <div className="px-2 pb-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Filter speed models..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-accent/40 border border-border/80 focus:outline-none focus:ring-1 focus:ring-orange-500"
                />
              </div>
            </div>

            {/* Auto Speed Preset */}
            <DropdownMenuItem
              onClick={() => setAutoSpeedEnabled(true)}
              className={`p-2.5 rounded-xl cursor-pointer ${
                isAutoSpeedEnabled ? 'bg-orange-500/10 text-orange-500 font-semibold' : ''
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-orange-500" />
                  <div className="flex flex-col">
                    <span className="text-xs font-bold">Auto-Speed Routing</span>
                    <span className="text-[10px] text-muted-foreground">
                      Dynamic routing based on prompt length and complexity
                    </span>
                  </div>
                </div>
                {isAutoSpeedEnabled && <Check className="w-4 h-4 text-orange-500 shrink-0" />}
              </div>
            </DropdownMenuItem>

            <DropdownMenuSeparator className="my-1.5" />
            <DropdownMenuLabel className="text-[10px] font-bold text-muted-foreground tracking-wider uppercase px-2 py-1">
              Verified Groq Chat Models
            </DropdownMenuLabel>

            <div className="max-h-60 overflow-y-auto space-y-1 pr-1">
              {filteredModels.map((m) => {
                const isSelected = !isAutoSpeedEnabled && selectedModelId === m.id;
                return (
                  <DropdownMenuItem
                    key={m.id}
                    onClick={() => setSelectedModelId(m.id)}
                    className={`p-2 rounded-xl cursor-pointer flex items-center justify-between ${
                      isSelected ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400 font-medium' : ''
                    }`}
                  >
                    <div className="flex flex-col min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{m.name}</span>
                        {m.isFastDefault && (
                          <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold">
                            FASTEST
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-muted-foreground line-clamp-1">{m.description}</span>
                    </div>

                    <div className="flex flex-col items-end shrink-0 pl-1">
                      <span className="text-[11px] font-mono font-bold text-orange-500">
                        ~{m.speedTokensPerSec} t/s
                      </span>
                      <span className="text-[9px] text-muted-foreground">~{m.latencyAvgMs}ms TTFT</span>
                    </div>
                  </DropdownMenuItem>
                );
              })}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Right: Live Telemetry & Quick Actions */}
      <div className="flex items-center gap-2">
        {/* Live Velocity & Latency Indicator */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-orange-500/20 bg-orange-500/5">
          <div className="flex items-center gap-1">
            <span
              className={`w-2 h-2 rounded-full ${
                isStreaming ? 'bg-orange-500 animate-ping' : 'bg-emerald-500'
              }`}
            />
            <span className="text-[10px] font-medium text-muted-foreground hidden md:inline">
              {isStreaming ? 'Generating:' : 'Engine:'}
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs font-bold text-orange-600 dark:text-orange-400">
            <span>
              {isStreaming && currentTokensPerSec > 0
                ? `${currentTokensPerSec} tok/s`
                : `${currentModel?.speedTokensPerSec || 1150} tok/s`}
            </span>
            {firstTokenLatencyMs && (
              <span className="text-[10px] text-muted-foreground font-normal border-l border-border pl-2">
                {firstTokenLatencyMs}ms TTFT
              </span>
            )}
          </div>
        </div>

        {/* New Chat Button */}
        <Button
          onClick={newConversation}
          size="sm"
          className="h-9 gap-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white shadow-md shadow-orange-500/20 text-xs font-semibold"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">New Chat</span>
        </Button>
      </div>
    </header>
  );
}
