/**
 * src/features/ai/extreme/MasterExtremeHeader.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — Header with 5 Intelligent Modes, Model Selector & Engine Status
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import {
  Sparkles,
  Cpu,
  Layers,
  Award,
  Sliders,
  Plus,
  ChevronDown,
  Search,
  Check,
  CheckSquare,
  Square,
  Activity,
} from 'lucide-react';
import { useMasterExtremeStore, ExtremeMode, ExpertCategory } from './useMasterExtremeStore';

const MODES: Array<{ id: ExtremeMode; label: string; icon: any; desc: string }> = [
  { id: 'auto', label: 'Auto Mode', icon: Sparkles, desc: 'Dynamic intent analysis & smart routing' },
  { id: 'best', label: 'Best Model', icon: Award, desc: 'Highest benchmark model' },
  { id: 'multi', label: 'Multi-Model', icon: Layers, desc: 'Parallel multi-provider execution' },
  { id: 'expert', label: 'Expert Mode', icon: Cpu, desc: 'Domain specialized routing' },
  { id: 'manual', label: 'Manual', icon: Sliders, desc: 'Direct selection from 10 providers' },
];

const EXPERT_CATS: Array<{ id: ExpertCategory; label: string }> = [
  { id: 'reasoning', label: '🧠 Reasoning' },
  { id: 'coding', label: '💻 Coding' },
  { id: 'analysis', label: '📊 Analysis' },
  { id: 'writing', label: '✍️ Writing' },
  { id: 'speed', label: '⚡ Ultra-Speed' },
];

export const MasterExtremeHeader: React.FC = () => {
  const {
    currentMode,
    setMode,
    expertCategory,
    setExpertCategory,
    allModels,
    selectedManualModelId,
    setSelectedManualModelId,
    selectedMultiModels,
    setSelectedMultiModels,
    newConversation,
    lastRoutingExplanation,
  } = useMasterExtremeStore();

  const [isManualMenuOpen, setIsManualMenuOpen] = useState(false);
  const [isMultiMenuOpen, setIsMultiMenuOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');

  const filteredModels = allModels.filter((m) =>
    (m.name || m.id).toLowerCase().includes(modelSearch.toLowerCase()) ||
    (m.provider || '').toLowerCase().includes(modelSearch.toLowerCase())
  );

  const toggleMultiModel = (id: string) => {
    if (selectedMultiModels.includes(id)) {
      if (selectedMultiModels.length > 1) {
        setSelectedMultiModels(selectedMultiModels.filter((m) => m !== id));
      }
    } else {
      setSelectedMultiModels([...selectedMultiModels, id]);
    }
  };

  const selectedManualModel = allModels.find((m) => m.id === selectedManualModelId);

  return (
    <header className="flex-none border-b border-purple-500/20 bg-gradient-to-r from-zinc-950 via-purple-950/20 to-zinc-950 px-4 py-3 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-emerald-400 p-0.5 shadow-lg shadow-purple-500/20">
            <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-zinc-950">
              <Cpu className="h-5 w-5 text-purple-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-white">MASTER EXTREME</h1>
              <span className="rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-purple-300">
                All-Provider Engine
              </span>
              <span className="flex items-center gap-1 text-[11px] text-zinc-400">
                <Activity className="h-3 w-3 text-emerald-400 animate-pulse" />
                {allModels.length > 0 ? `${allModels.length} Models • 10 Providers` : 'Connected'}
              </span>
            </div>
            {lastRoutingExplanation && (
              <p className="line-clamp-1 max-w-md text-[11px] text-purple-300/80">
                ⚡ Route: {lastRoutingExplanation}
              </p>
            )}
          </div>
        </div>

        {/* Center: 5 Execution Modes Switcher */}
        <div className="flex items-center rounded-xl border border-white/10 bg-zinc-900/80 p-1 backdrop-blur-md shadow-inner">
          {MODES.map((mode) => {
            const Icon = mode.icon;
            const isActive = currentMode === mode.id;
            return (
              <button
                key={mode.id}
                onClick={() => setMode(mode.id)}
                title={mode.desc}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-purple-500/20 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-white' : 'text-zinc-400'}`} />
                <span className="hidden sm:inline">{mode.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Controls: Mode Sub-Selectors & New Chat */}
        <div className="flex items-center gap-2">
          {/* Expert Category Selector */}
          {currentMode === 'expert' && (
            <div className="flex items-center gap-1 rounded-lg border border-purple-500/30 bg-purple-950/30 p-1">
              {EXPERT_CATS.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setExpertCategory(cat.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-all ${
                    expertCategory === cat.id
                      ? 'bg-purple-600 text-white shadow'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}

          {/* Manual Model Dropdown */}
          {currentMode === 'manual' && (
            <div className="relative">
              <button
                onClick={() => setIsManualMenuOpen(!isManualMenuOpen)}
                className="flex items-center gap-2 rounded-lg border border-purple-500/30 bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 transition-colors"
              >
                <span className="max-w-[140px] truncate">
                  {selectedManualModel?.name || selectedManualModelId}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-purple-400" />
              </button>

              {isManualMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-1.5 w-80 rounded-xl border border-purple-500/30 bg-zinc-900 p-2 shadow-2xl shadow-purple-950/50 backdrop-blur-xl">
                  <div className="relative mb-2">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                    <input
                      type="text"
                      placeholder="Search 10 providers..."
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-zinc-950 py-1.5 pl-8 pr-3 text-xs text-white placeholder-zinc-500 focus:border-purple-500 focus:outline-none"
                    />
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-1">
                    {filteredModels.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => {
                          setSelectedManualModelId(m.id);
                          setIsManualMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                          selectedManualModelId === m.id
                            ? 'bg-purple-600/30 text-purple-200 border border-purple-500/30'
                            : 'text-zinc-300 hover:bg-white/5'
                        }`}
                      >
                        <div className="truncate">
                          <p className="font-medium text-white truncate">{m.name || m.id}</p>
                          <p className="text-[10px] text-zinc-500 uppercase">{m.provider}</p>
                        </div>
                        {selectedManualModelId === m.id && (
                          <Check className="h-3.5 w-3.5 text-purple-400 flex-shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Multi-Model Picker Dropdown */}
          {currentMode === 'multi' && (
            <div className="relative">
              <button
                onClick={() => setIsMultiMenuOpen(!isMultiMenuOpen)}
                className="flex items-center gap-1.5 rounded-lg border border-purple-500/30 bg-purple-950/40 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-900/50 transition-colors"
              >
                <Layers className="h-3.5 w-3.5 text-purple-400" />
                <span>{selectedMultiModels.length} Models Selected</span>
                <ChevronDown className="h-3 w-3 text-purple-400" />
              </button>

              {isMultiMenuOpen && (
                <div className="absolute right-0 top-full z-50 mt-1.5 w-80 rounded-xl border border-purple-500/30 bg-zinc-900 p-2 shadow-2xl shadow-purple-950/50 backdrop-blur-xl">
                  <p className="px-2 py-1 text-[11px] font-medium text-purple-300">
                    Select models to run concurrently:
                  </p>
                  <div className="max-h-60 overflow-y-auto space-y-1 mt-1">
                    {allModels.map((m) => {
                      const isSelected = selectedMultiModels.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          onClick={() => toggleMultiModel(m.id)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                            isSelected
                              ? 'bg-purple-600/20 text-purple-200'
                              : 'text-zinc-400 hover:bg-white/5'
                          }`}
                        >
                          <div className="truncate pr-2">
                            <p className="font-medium text-white truncate">{m.name || m.id}</p>
                            <p className="text-[10px] text-zinc-500 uppercase">{m.provider}</p>
                          </div>
                          {isSelected ? (
                            <CheckSquare className="h-4 w-4 text-purple-400 flex-shrink-0" />
                          ) : (
                            <Square className="h-4 w-4 text-zinc-600 flex-shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* New Chat Button */}
          <button
            onClick={newConversation}
            className="flex items-center gap-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-purple-600/30 transition-all hover:scale-[1.02]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New Session</span>
          </button>
        </div>
      </div>
    </header>
  );
};
