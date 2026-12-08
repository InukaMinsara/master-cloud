import React, { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckSquare,
  FilePlus2,
  FolderOpen,
  Download,
  Info,
  Printer,
  FileCode,
  FileSpreadsheet,
  FileText,
  Presentation,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterFormsStore } from '../stores/useMasterFormsStore';
import { FORMS_TEMPLATES } from '../formsTemplates';
import { FormsConverters } from '../formsConverters';
import { toast } from 'sonner';

export const MasterFormsBackstage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    isBackstageOpen,
    closeBackstage,
    backstageSection,
    openBackstage,
    tabs,
    activeTabId,
    openNewForm,
    openImportedForm,
    saveForm,
  } = useMasterFormsStore();

  if (!isBackstageOpen) return null;

  const currentTab = tabs.find((t) => t.id === activeTabId);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      if (Array.isArray(json.fields)) {
        openImportedForm(json, null);
        toast.success(`Opened "${json.title || file.name}"`);
      }
    } catch (err: any) {
      toast.error(`Import failed: ${err.message}`);
    }
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-[90] flex bg-background text-foreground animate-in fade-in duration-150">
      {/* Left Sidebar (Master Forms Violet signature) */}
      <div className="w-60 bg-gradient-to-b from-[#5b21b6] via-[#6d28d9] to-[#4c1d95] text-white flex flex-col justify-between p-4 shrink-0 shadow-2xl">
        <div className="space-y-6">
          <button
            type="button"
            onClick={closeBackstage}
            className="flex items-center gap-2.5 text-white/90 hover:text-white font-semibold text-sm cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Back to Form</span>
          </button>

          <div className="flex items-center gap-2.5 px-2">
            <div className="h-9 w-9 rounded-xl bg-white/20 flex items-center justify-center font-serif font-black text-lg">
              F
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">Master Forms</div>
              <div className="text-[10px] text-white/75">Surveys, Quizzes &amp; Analytics</div>
            </div>
          </div>

          <nav className="space-y-1 text-xs font-medium">
            {[
              { id: 'info' as const, label: 'Form Telemetry', icon: Info },
              { id: 'new' as const, label: 'New from Template', icon: FilePlus2 },
              { id: 'open' as const, label: 'Open / Import (.mform)', icon: FolderOpen },
              { id: 'export' as const, label: 'Export Data & Print', icon: Download },
            ].map((item) => {
              const Icon = item.icon;
              const active = backstageSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openBackstage(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all cursor-pointer ${
                    active ? 'bg-white text-[#5b21b6] font-bold shadow-sm' : 'text-white/90 hover:bg-white/15'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-1.5 border-t border-white/20 pt-3 text-xs">
          <button
            type="button"
            onClick={() => navigate('/canvas/docs')}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            <span>Open Master Docs</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/canvas/slides')}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <Presentation className="h-4 w-4" />
            <span>Open Master Slides</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/canvas/sheets')}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Open Master Sheets</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/canvas')}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-white/15 text-white/90 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Master Canvas Hub</span>
          </button>
        </div>
      </div>

      {/* Right Content */}
      <div className="flex-1 overflow-y-auto p-8 sm:p-12 bg-card">
        {backstageSection === 'info' && currentTab && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold">{currentTab.title}</h2>
              <p className="text-xs text-muted-foreground mt-1">{currentTab.description}</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Questions</div>
                <div className="text-2xl font-bold mt-1">{currentTab.fields.length}</div>
              </div>
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Responses</div>
                <div className="text-2xl font-bold mt-1 text-[#7c3aed]">{currentTab.responses.length}</div>
              </div>
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Mode</div>
                <div className="text-2xl font-bold mt-1">{currentTab.settings.isQuiz ? 'Quiz' : 'Survey'}</div>
              </div>
              <div className="p-4 rounded-xl bg-secondary/40 border border-border">
                <div className="text-[11px] text-muted-foreground">Status</div>
                <div className="text-2xl font-bold mt-1 text-emerald-600">
                  {currentTab.settings.acceptingResponses ? 'Live' : 'Closed'}
                </div>
              </div>
            </div>
            <div className="flex gap-3">
              <Button
                onClick={async () => {
                  await saveForm();
                  toast.success('Form saved');
                }}
                className="bg-[#7c3aed] hover:bg-[#6d28d9] text-white"
              >
                Save Current Form
              </Button>
              <Button variant="outline" onClick={closeBackstage}>
                Return to Form Builder
              </Button>
            </div>
          </div>
        )}

        {backstageSection === 'new' && (
          <div className="max-w-4xl space-y-6">
            <div>
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <Sparkles className="h-6 w-6 text-[#7c3aed]" /> Curated Form &amp; Quiz Templates
              </h2>
              <p className="text-xs text-muted-foreground mt-1">Deploy responsive surveys &amp; quizzes in seconds</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {FORMS_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    openNewForm(tpl.id);
                    toast.success(`Created form from "${tpl.name}"`);
                  }}
                  className="p-5 rounded-2xl border border-border bg-secondary/20 hover:border-[#7c3aed] hover:bg-violet-500/5 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full text-white" style={{ backgroundColor: tpl.accent }}>
                      {tpl.category}
                    </span>
                    <CheckSquare className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <h3 className="font-bold text-base">{tpl.name}</h3>
                  <p className="text-xs text-muted-foreground mt-1">{tpl.description}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {backstageSection === 'open' && (
          <div className="max-w-2xl space-y-5">
            <h2 className="text-2xl font-bold">Open or Import Form (.mform)</h2>
            <input ref={fileInputRef} type="file" accept=".mform,.json" className="hidden" onChange={handleImport} />
            <Button onClick={() => fileInputRef.current?.click()} className="bg-[#7c3aed] hover:bg-[#6d28d9] text-white gap-2">
              <FolderOpen className="h-4 w-4" /> Browse Form File (.mform)
            </Button>
          </div>
        )}

        {backstageSection === 'export' && currentTab && (
          <div className="max-w-2xl space-y-4">
            <h2 className="text-2xl font-bold">Export Collected Data</h2>
            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                onClick={() => {
                  const blob = FormsConverters.exportResponsesXlsxBlob(currentTab);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title}_Responses.xlsx`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported .xlsx');
                }}
                className="p-4 rounded-xl border border-border hover:border-[#107c41] flex items-center gap-3 text-left cursor-pointer"
              >
                <FileSpreadsheet className="h-6 w-6 text-[#107c41]" />
                <div>
                  <div className="font-bold text-sm">Export Responses to Excel (.xlsx)</div>
                  <div className="text-xs text-muted-foreground">Ready for Master Sheets pivot &amp; formulas</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => FormsConverters.printFormSummary(currentTab)}
                className="p-4 rounded-xl border border-border hover:border-rose-500 flex items-center gap-3 text-left cursor-pointer"
              >
                <Printer className="h-6 w-6 text-rose-500" />
                <div>
                  <div className="font-bold text-sm">Print Paper Survey Sheet / PDF</div>
                  <div className="text-xs text-muted-foreground">Clean offline questionnaire layout</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(currentTab, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title}.mform`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Exported .mform');
                }}
                className="p-4 rounded-xl border border-border hover:border-[#7c3aed] flex items-center gap-3 text-left cursor-pointer"
              >
                <FileCode className="h-6 w-6 text-[#7c3aed]" />
                <div>
                  <div className="font-bold text-sm">Master Forms Archive (.mform)</div>
                  <div className="text-xs text-muted-foreground">Includes branching logic, theme, and responses</div>
                </div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
