/**
 * src/features/ai/coder/MasterCoderHeader.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CODER — HEADER BAR & CODING ORCHESTRATION CONTROLS
 * Unified model selector across Claude, Gemini, and GPT, Coding Team Mode toggle,
 * and coding mode presets (Generate, Debug, Review, Refactor, Architecture).
 * ─────────────────────────────────────────────────────────────────────────────
 */

import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Code2,
  Users2,
  Sparkles,
  ChevronDown,
  Search,
  Plus,
  ArrowLeft,
  Settings2,
  Bug,
  FileCode,
  ShieldCheck,
  Cpu,
  Layers,
  Check,
} from 'lucide-react';
import { useMasterCoderStore, CodingMode } from './useMasterCoderStore';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown';

const CODING_MODES: Array<{ id: CodingMode; label: string; icon: any; desc: string }> = [
  { id: 'generate', label: 'Generate Code', icon: FileCode, desc: 'Production-ready fullstack implementations' },
  { id: 'debug', label: 'Debug & Fix', icon: Bug, desc: 'Root cause analysis and exact patch' },
  { id: 'review', label: 'Code Review', icon: ShieldCheck, desc: 'Security, clean code & performance' },
  { id: 'refactor', label: 'Refactor & Clean', icon: Layers, desc: 'Modern design patterns & optimization' },
  { id: 'architecture', label: 'Architecture', icon: Cpu, desc: 'System design, database schemas & APIs' },
];

export function MasterCoderHeader() {
  const {
    models,
    selectedModelId,
    setSelectedModelId,
    familyFilter,
    setFamilyFilter,
    activeCodingMode,
    setActiveCodingMode,
    isTeamMode,
    toggleTeamMode,
    selectedTeamModels,
    newConversation,
  } = useMasterCoderStore();

  const [searchFilter, setSearchFilter] = useState('');

  const currentModel = models.find((m) => m.id === selectedModelId) || models[0];

  const filteredModels = models.filter((m) => {
    const matchesFamily = familyFilter === 'all' || m.family === familyFilter;
    const matchesSearch =
      m.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
      m.specialization.toLowerCase().includes(searchFilter.toLowerCase());
    return matchesFamily && matchesSearch;
  });

  const activeModeObj = CODING_MODES.find((m) => m.id === activeCodingMode) || CODING_MODES[0];
  const ModeIcon = activeModeObj.icon;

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
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/20">
            <Code2 className="w-5 h-5" />
          </div>
          <div className="hidden sm:flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm tracking-tight bg-gradient-to-r from-cyan-500 to-blue-500 bg-clip-text text-transparent">
                MASTER CODER
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
                TRI-FAMILY
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground font-medium">
              Claude • Gemini • GPT
            </span>
          </div>
        </div>

        {/* Model Selector Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger>
            <Button
              variant="outline"
              size="sm"
              className="h-9 px-3 gap-2 rounded-xl border-cyan-500/20 hover:border-cyan-500/40 bg-cyan-500/5 hover:bg-cyan-500/10 text-foreground transition-all"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <span className="truncate max-w-[130px] md:max-w-[170px]">{currentModel?.name}</span>
                <span className="text-[10px] font-mono text-cyan-500 px-1 py-0.2 rounded bg-cyan-500/10">
                  Score {currentModel?.codingScore}
                </span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-0.5" />
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="left" className="w-84 p-2 rounded-2xl border-border shadow-xl backdrop-blur-xl">
            {/* Family filter pills */}
            <div className="flex items-center gap-1 p-1 mb-2 bg-accent/40 rounded-xl">
              {(['all', 'claude', 'gemini', 'openai'] as const).map((fam) => (
                <button
                  key={fam}
                  onClick={() => setFamilyFilter(fam)}
                  className={`flex-1 py-1 text-[10px] font-bold rounded-lg uppercase tracking-wider transition-all ${
                    familyFilter === fam
                      ? 'bg-cyan-500 text-white shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {fam === 'all' ? 'All' : fam}
                </button>
              ))}
            </div>

            {/* Search filter input */}
            <div className="px-1 pb-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search coding models..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-accent/40 border border-border/80 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>
            </div>

            <DropdownMenuLabel className="text-[10px] font-bold text-muted-foreground tracking-wider uppercase px-2 py-1">
              Verified Coding Engines
            </DropdownMenuLabel>

            <div className="max-h-64 overflow-y-auto space-y-1 pr-1">
              {filteredModels.map((m) => {
                const isSelected = selectedModelId === m.id;
                return (
                  <DropdownMenuItem
                    key={m.id}
                    onClick={() => setSelectedModelId(m.id)}
                    className={`p-2 rounded-xl cursor-pointer flex items-center justify-between ${
                      isSelected ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-medium' : ''
                    }`}
                  >
                    <div className="flex flex-col min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{m.name}</span>
                        <span className="text-[9px] px-1 py-0.2 rounded bg-accent text-muted-foreground font-mono">
                          {m.familyBadge}
                        </span>
                      </div>
                      <span className="text-[10px] text-muted-foreground line-clamp-1">{m.specialization}</span>
                    </div>

                    <div className="flex flex-col items-end shrink-0 pl-1">
                      <span className="text-[11px] font-mono font-bold text-cyan-500">
                        {m.codingScore}/100
                      </span>
                      <span className="text-[9px] text-muted-foreground">{m.contextBadge}</span>
                    </div>
                  </DropdownMenuItem>
                );
              })}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Coding Mode Selector */}
        <DropdownMenu>
          <DropdownMenuTrigger>
            <Button
              variant="ghost"
              size="sm"
              className="h-9 px-2.5 gap-1.5 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hidden lg:flex"
            >
              <ModeIcon className="w-3.5 h-3.5 text-cyan-500" />
              <span>{activeModeObj.label}</span>
              <ChevronDown className="w-3 h-3 ml-0.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="left" className="w-64 p-1.5 rounded-2xl">
            {CODING_MODES.map((mode) => {
              const Icon = mode.icon;
              const isSelected = activeCodingMode === mode.id;
              return (
                <DropdownMenuItem
                  key={mode.id}
                  onClick={() => setActiveCodingMode(mode.id)}
                  className={`p-2 rounded-xl cursor-pointer flex items-center gap-2.5 ${
                    isSelected ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-semibold' : ''
                  }`}
                >
                  <Icon className="w-4 h-4 text-cyan-500 shrink-0" />
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold">{mode.label}</span>
                    <span className="text-[10px] text-muted-foreground">{mode.desc}</span>
                  </div>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Right: Coding Team Toggle & New Chat */}
      <div className="flex items-center gap-2">
        {/* Coding Team Mode Toggle Pill */}
        <button
          onClick={toggleTeamMode}
          title="Toggle Multi-Model Coding Team mode"
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
            isTeamMode
              ? 'border-cyan-500 bg-cyan-500 text-white shadow-md shadow-cyan-500/20'
              : 'border-border/80 bg-accent/40 text-muted-foreground hover:text-foreground hover:border-cyan-500/30'
          }`}
        >
          <Users2 className="w-3.5 h-3.5" />
          <span>Coding Team</span>
          <span
            className={`text-[10px] px-1 py-0.2 rounded font-mono ${
              isTeamMode ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground'
            }`}
          >
            {selectedTeamModels.length}
          </span>
        </button>

        {/* New Session Button */}
        <Button
          onClick={newConversation}
          size="sm"
          className="h-9 gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white shadow-md shadow-cyan-500/20 text-xs font-semibold"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">New Session</span>
        </Button>
      </div>
    </header>
  );
}
