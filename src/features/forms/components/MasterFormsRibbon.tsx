import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Type,
  AlignLeft,
  CircleDot,
  CheckSquare,
  ChevronDownCircle,
  Star,
  Gauge,
  Calendar,
  Upload,
  SplitSquareVertical,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  FileSpreadsheet,
  Download,
  Sparkles,
  GitBranch,
  Eye,
  BarChart2,
  Settings,
  ClipboardList,
  ChevronUp,
  ChevronDown,
  LayoutList,
  Layers,
} from 'lucide-react';
import { useMasterFormsStore } from '../stores/useMasterFormsStore';
import { useMasterSheetsStore } from '@/features/sheets/stores/useMasterSheetsStore';
import { FormsConverters } from '../formsConverters';
import { FORM_THEME_BANNERS } from '../formsTemplates';
import { FormsRibbonTab } from '../types';
import { toast } from 'sonner';

const RibbonGroup: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-col justify-between h-[84px] px-2.5 border-r border-border/50 last:border-r-0 shrink-0">
    <div className="flex items-center gap-1 flex-1 min-h-0">{children}</div>
    <div className="text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground/80 text-center pb-0.5 select-none">
      {label}
    </div>
  </div>
);

const RibbonIconBtn: React.FC<{
  onClick: () => void;
  title: string;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}> = ({ onClick, title, active, disabled, danger, children }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    title={title}
    className={`h-7 px-2 rounded flex items-center justify-center gap-1 text-xs transition-all cursor-pointer disabled:opacity-35 ${
      active
        ? 'bg-[#7c3aed]/15 text-[#7c3aed] dark:text-violet-400 font-bold ring-1 ring-[#7c3aed]/40'
        : danger
        ? 'text-rose-500 hover:bg-rose-500/10'
        : 'text-foreground/85 hover:bg-secondary'
    }`}
  >
    {children}
  </button>
);

const RibbonLargeBtn: React.FC<{
  onClick: () => void;
  title: string;
  label: string;
  active?: boolean;
  children: React.ReactNode;
}> = ({ onClick, title, label, active, children }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    className={`flex flex-col items-center justify-center px-2 py-1 rounded-md h-[62px] min-w-[46px] text-[10.5px] leading-tight gap-1 transition-all cursor-pointer shrink-0 ${
      active
        ? 'bg-[#7c3aed]/15 text-[#7c3aed] dark:text-violet-400 font-bold ring-1 ring-[#7c3aed]/40'
        : 'text-foreground/90 hover:bg-secondary'
    }`}
  >
    {children}
    <span className="whitespace-nowrap">{label}</span>
  </button>
);

export const MasterFormsRibbon: React.FC = () => {
  const navigate = useNavigate();
  const {
    tabs,
    activeTabId,
    activeRibbonTab,
    setActiveRibbonTab,
    modeView,
    setModeView,
    isRibbonCollapsed,
    toggleRibbonCollapsed,
    addField,
    duplicateField,
    deleteField,
    moveField,
    updateField,
    updateTheme,
    updateSettings,
    addSampleResponse,
    clearResponses,
  } = useMasterFormsStore();

  const { openImportedWorkbook } = useMasterSheetsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const activeField = currentTab?.fields.find((f) => f.id === currentTab.activeFieldId) || null;
  const activeIdx = currentTab && activeField ? currentTab.fields.findIndex((f) => f.id === activeField.id) : -1;

  const RIBBON_TABS: Array<{ id: FormsRibbonTab; label: string }> = [
    { id: 'menu', label: 'Menu' },
    { id: 'design', label: 'Design' },
    { id: 'theme', label: 'Theme' },
    { id: 'logic', label: 'Logic & Quiz' },
    { id: 'responses', label: 'Responses' },
    { id: 'settings', label: 'Settings' },
  ];

  const handleOpenInMasterSheets = () => {
    if (!currentTab) return;
    const sheets = FormsConverters.toMasterSheetsWorksheets(currentTab);
    openImportedWorkbook(`${currentTab.title} — Responses`, sheets, null);
    toast.success('Opened Form Responses directly inside Master Sheets!');
    navigate('/canvas/sheets');
  };

  return (
    <div className="relative bg-card border-b border-border/80 select-none">
      {/* Ribbon Tab Strip + Studio Mode Switcher */}
      <div className="flex items-center justify-between px-3 h-8 border-b border-border/50 bg-secondary/20">
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          {RIBBON_TABS.map((tab) => {
            const isActive = activeRibbonTab === tab.id;
            const isMenu = tab.id === 'menu';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveRibbonTab(tab.id)}
                className={`px-3 h-7 text-[11.5px] rounded-t-md transition-all cursor-pointer shrink-0 ${
                  isMenu
                    ? 'bg-[#7c3aed] text-white font-bold hover:bg-[#6d28d9] mr-1 rounded-md h-6 my-0.5'
                    : isActive
                    ? 'bg-card text-[#7c3aed] dark:text-violet-400 font-bold border-t border-x border-border/80 translate-y-[1px]'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60 font-medium'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Center/Right Quick Mode Pills: Questions | Responses (N) | Preview */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-0.5 bg-secondary/70 border border-border/60 rounded-lg p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setModeView('builder')}
              className={`px-2.5 py-0.5 rounded-md flex items-center gap-1 cursor-pointer transition-all ${
                modeView === 'builder'
                  ? 'bg-card text-[#7c3aed] font-bold shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <ClipboardList className="h-3 w-3" />
              <span>Questions</span>
            </button>
            <button
              type="button"
              onClick={() => setModeView('responses')}
              className={`px-2.5 py-0.5 rounded-md flex items-center gap-1 cursor-pointer transition-all ${
                modeView === 'responses'
                  ? 'bg-card text-[#7c3aed] font-bold shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <BarChart2 className="h-3 w-3" />
              <span>Responses ({currentTab?.responses.length || 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setModeView('preview')}
              className={`px-2.5 py-0.5 rounded-md flex items-center gap-1 cursor-pointer transition-all ${
                modeView === 'preview'
                  ? 'bg-[#7c3aed] text-white font-bold shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Eye className="h-3 w-3" />
              <span>Preview</span>
            </button>
          </div>

          <button
            type="button"
            onClick={toggleRibbonCollapsed}
            className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-muted-foreground cursor-pointer"
          >
            {isRibbonCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Ribbon Content */}
      {!isRibbonCollapsed && currentTab && (
        <div className="h-[88px] px-2 flex items-center overflow-x-auto no-scrollbar bg-card">
          {/* ── 1. DESIGN / BUILDER TAB ── */}
          {activeRibbonTab === 'design' && (
            <>
              <RibbonGroup label="Add Form Fields">
                <RibbonLargeBtn onClick={() => addField('short-text')} title="Add Short Answer" label="Short Text">
                  <Type className="h-4 w-4 text-blue-500" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => addField('long-text')} title="Add Long Paragraph" label="Paragraph">
                  <AlignLeft className="h-4 w-4 text-indigo-500" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => addField('multiple-choice')} title="Add Single Choice Radio" label="Choice">
                  <CircleDot className="h-4 w-4 text-[#7c3aed]" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => addField('checkboxes')} title="Add Checkboxes Multi-select" label="Checklist">
                  <CheckSquare className="h-4 w-4 text-emerald-600" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => addField('dropdown')} title="Add Dropdown Menu" label="Dropdown">
                  <ChevronDownCircle className="h-4 w-4 text-cyan-600" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => addField('rating')} title="Add 5-Star Rating" label="Rating">
                  <Star className="h-4 w-4 text-amber-500" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => addField('nps')} title="Add Net Promoter Score 0-10" label="NPS">
                  <Gauge className="h-4 w-4 text-rose-500" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => addField('date')} title="Add Date Picker" label="Date">
                  <Calendar className="h-4 w-4 text-orange-500" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => addField('file-upload')} title="Add Cloud File Upload" label="Upload">
                  <Upload className="h-4 w-4 text-teal-600" />
                </RibbonLargeBtn>
                <RibbonLargeBtn onClick={() => addField('section')} title="Add Section Break Header" label="Section">
                  <SplitSquareVertical className="h-4 w-4 text-slate-500" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Active Question">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-0.5">
                    <RibbonIconBtn
                      disabled={!activeField}
                      active={!!activeField?.required}
                      onClick={() => activeField && updateField(activeField.id, { required: !activeField.required })}
                      title="Toggle Required Validation"
                    >
                      <span className="text-[11px] font-semibold">Required</span>
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      disabled={!activeField}
                      onClick={() => activeField && duplicateField(activeField.id)}
                      title="Duplicate Question"
                    >
                      <Copy className="h-3.5 w-3.5 text-blue-500" />
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      danger
                      disabled={!activeField || currentTab.fields.length <= 1}
                      onClick={() => activeField && deleteField(activeField.id)}
                      title="Delete Question"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </RibbonIconBtn>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <RibbonIconBtn
                      disabled={!activeField || activeIdx <= 0}
                      onClick={() => activeIdx > 0 && moveField(activeIdx, activeIdx - 1)}
                      title="Move Question Up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      <span className="text-[10.5px]">Up</span>
                    </RibbonIconBtn>
                    <RibbonIconBtn
                      disabled={!activeField || activeIdx >= currentTab.fields.length - 1}
                      onClick={() =>
                        activeIdx >= 0 &&
                        activeIdx < currentTab.fields.length - 1 &&
                        moveField(activeIdx, activeIdx + 1)
                      }
                      title="Move Question Down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                      <span className="text-[10.5px]">Down</span>
                    </RibbonIconBtn>
                  </div>
                </div>
              </RibbonGroup>
            </>
          )}

          {/* ── 2. THEME TAB ── */}
          {activeRibbonTab === 'theme' && (
            <>
              <RibbonGroup label="Header Cover Style">
                <div className="flex items-center gap-1.5">
                  {FORM_THEME_BANNERS.map((b) => {
                    const active = currentTab.theme.headerBannerName === b.name;
                    return (
                      <button
                        key={b.name}
                        type="button"
                        onClick={() =>
                          updateTheme({
                            accentColor: b.accent,
                            headerGradient: b.gradient,
                            headerBannerName: b.name,
                          })
                        }
                        style={{ background: b.gradient }}
                        className={`w-20 h-12 rounded-md p-1.5 flex items-end text-left text-[9.5px] font-bold text-white cursor-pointer transition-all ${
                          active ? 'ring-2 ring-offset-1 ring-[#7c3aed] scale-[1.03]' : 'opacity-85 hover:opacity-100'
                        }`}
                      >
                        {b.name}
                      </button>
                    );
                  })}
                </div>
              </RibbonGroup>

              <RibbonGroup label="Responder Presentation Layout">
                <RibbonLargeBtn
                  active={currentTab.theme.displayStyle === 'classic'}
                  onClick={() => updateTheme({ displayStyle: 'classic' })}
                  title="Google / Microsoft Forms vertical multi-card layout"
                  label="Classic Scroll"
                >
                  <LayoutList className="h-5 w-5 text-[#7c3aed]" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  active={currentTab.theme.displayStyle === 'conversational'}
                  onClick={() => updateTheme({ displayStyle: 'conversational' })}
                  title="Typeform-style card-by-card interactive flow"
                  label="Card Flow"
                >
                  <Layers className="h-5 w-5 text-pink-500" />
                </RibbonLargeBtn>
              </RibbonGroup>
            </>
          )}

          {/* ── 3. LOGIC & QUIZ TAB ── */}
          {activeRibbonTab === 'logic' && (
            <>
              <RibbonGroup label="Grading & Assessment">
                <RibbonLargeBtn
                  active={currentTab.settings.isQuiz}
                  onClick={() => {
                    updateSettings({ isQuiz: !currentTab.settings.isQuiz });
                    toast.success(
                      currentTab.settings.isQuiz ? 'Switched to standard Survey mode' : 'Auto-Graded Quiz Mode Enabled!'
                    );
                  }}
                  title="Enable Answer Keys & Point Scoring"
                  label="Quiz Scoring"
                >
                  <Sparkles className="h-5 w-5 text-emerald-600" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Conditional Skip Branching">
                <div className="flex items-center gap-2 text-xs px-1">
                  <GitBranch className="h-5 w-5 text-[#7c3aed] shrink-0" />
                  <div className="text-[11px] text-muted-foreground max-w-xs leading-tight">
                    Select any <strong>Multiple Choice</strong> question and use the right Inspector pane to set{' '}
                    <code>If Option → Jump To</code> conditional branching rules.
                  </div>
                </div>
              </RibbonGroup>
            </>
          )}

          {/* ── 4. RESPONSES & SHEETS TAB ── */}
          {activeRibbonTab === 'responses' && (
            <>
              <RibbonGroup label="Analytics & Spreadsheet">
                <RibbonLargeBtn
                  onClick={handleOpenInMasterSheets}
                  title="Convert and open all responses inside Master Sheets"
                  label="Open Sheets"
                >
                  <FileSpreadsheet className="h-5 w-5 text-[#107c41]" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  onClick={() => {
                    const blob = FormsConverters.exportResponsesXlsxBlob(currentTab);
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${currentTab.title}_Responses.xlsx`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast.success('Downloaded .xlsx');
                  }}
                  title="Download Excel .xlsx"
                  label="Excel .xlsx"
                >
                  <Download className="h-5 w-5 text-blue-600" />
                </RibbonLargeBtn>
              </RibbonGroup>

              <RibbonGroup label="Sample Testing & Collection">
                <RibbonIconBtn
                  onClick={() => {
                    addSampleResponse();
                    toast.success('Added sample respondent submission');
                  }}
                  title="Generate Realistic Test Submission"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#7c3aed]" />
                  <span>+ Sample Entry</span>
                </RibbonIconBtn>
                <RibbonIconBtn
                  danger
                  disabled={currentTab.responses.length === 0}
                  onClick={() => {
                    clearResponses();
                    toast.success('Cleared collected responses');
                  }}
                  title="Clear All Responses"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear ({currentTab.responses.length})</span>
                </RibbonIconBtn>
              </RibbonGroup>
            </>
          )}

          {/* ── 5. SETTINGS TAB ── */}
          {activeRibbonTab === 'settings' && (
            <RibbonGroup label="Form Controls">
              <div className="flex items-center gap-1.5">
                <RibbonLargeBtn
                  active={currentTab.settings.acceptingResponses}
                  onClick={() =>
                    updateSettings({ acceptingResponses: !currentTab.settings.acceptingResponses })
                  }
                  title="Toggle Whether Respondents Can Submit"
                  label={currentTab.settings.acceptingResponses ? 'Accepting ON' : 'Closed'}
                >
                  <CheckSquare className="h-5 w-5 text-emerald-600" />
                </RibbonLargeBtn>
                <RibbonLargeBtn
                  active={currentTab.settings.showProgressBar}
                  onClick={() => updateSettings({ showProgressBar: !currentTab.settings.showProgressBar })}
                  title="Show Progress Bar to Respondents"
                  label="Progress Bar"
                >
                  <Settings className="h-5 w-5 text-[#7c3aed]" />
                </RibbonLargeBtn>
              </div>
            </RibbonGroup>
          )}
        </div>
      )}
    </div>
  );
};
