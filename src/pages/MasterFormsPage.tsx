import React, { useEffect, useState } from 'react';
import { useSearchParams, useParams } from 'react-router-dom';
import { MasterFormsNavbar } from '@/features/forms/components/MasterFormsNavbar';
import { MasterFormsRibbon } from '@/features/forms/components/MasterFormsRibbon';
import { MasterFormsBuilder } from '@/features/forms/components/MasterFormsBuilder';
import { MasterFormsResponder } from '@/features/forms/components/MasterFormsResponder';
import { MasterFormsAnalytics } from '@/features/forms/components/MasterFormsAnalytics';
import { MasterFormsModals } from '@/features/forms/components/MasterFormsModals';
import { MasterFormsBackstage } from '@/features/forms/components/MasterFormsBackstage';
import { FORMS_TEMPLATES } from '@/features/forms/formsTemplates';
import { useMasterFormsStore } from '@/features/forms/stores/useMasterFormsStore';
import { api } from '@/services/api';
import { toast } from 'sonner';

export const MasterFormsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { formId } = useParams();

  const fileIdParam = searchParams.get('fileId') || formId;
  const templateIdParam = searchParams.get('template');

  const {
    tabs,
    activeTabId,
    uiSkin,
    modeView,
    setModeView,
    openNewForm,
    openImportedForm,
    setActiveTabId,
    saveForm,
    undo,
    redo,
    updateSettings,
  } = useMasterFormsStore();

  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const currentTab = tabs.find((t) => t.id === activeTabId);

  useEffect(() => {
    let isMounted = true;
    async function loadForm() {
      if (fileIdParam) {
        const existing = tabs.find((t) => t.fileId === fileIdParam);
        if (existing) {
          setActiveTabId(existing.id);
          return;
        }
        setIsLoadingFile(true);
        try {
          const [file, blob] = await Promise.all([
            api.getFileById(fileIdParam),
            api.getFileBlob(fileIdParam),
          ]);
          if (isMounted && file && blob) {
            try {
              const data = JSON.parse(await blob.text());
              openImportedForm(data, file.id);
            } catch {
              openNewForm('product-feedback', file.name.replace(/\.[^/.]+$/, ''));
            }
            toast.success(`Opened "${file.name}"`);
          }
        } catch (err) {
          console.error('Failed loading Master Form:', err);
          toast.error('Could not load form from Master Cloud');
        } finally {
          if (isMounted) setIsLoadingFile(false);
        }
      } else if (templateIdParam) {
        const tpl = FORMS_TEMPLATES.find((t) => t.id === templateIdParam);
        if (tpl) openNewForm(tpl.id);
      }
    }
    loadForm();
    return () => {
      isMounted = false;
    };
  }, [fileIdParam, templateIdParam]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveForm();
        toast.success('Form saved');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setModeView(modeView === 'preview' ? 'builder' : 'preview');
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveForm, undo, redo, setModeView, modeView]);

  return (
    <div
      data-wps-skin={uiSkin}
      className="master-forms-root flex flex-col h-screen w-full overflow-hidden bg-background text-foreground relative"
    >
      <style>{`
        .master-forms-root[data-wps-skin="wps-violet"] {
          --background: 262 28% 95%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 263 83% 58%;
          --primary-foreground: 0 0% 100%;
          --secondary: 262 24% 94%;
          --secondary-foreground: 222 47% 18%;
          --muted: 262 18% 89%;
          --muted-foreground: 215 16% 42%;
          --accent: 262 32% 91%;
          --accent-foreground: 222 47% 14%;
          --border: 262 20% 85%;
          --input: 262 20% 85%;
        }
        .master-forms-root[data-wps-skin="wps-light"] {
          --background: 215 24% 92%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 263 83% 58%;
          --primary-foreground: 0 0% 100%;
          --secondary: 214 24% 95%;
          --secondary-foreground: 222 47% 18%;
          --muted: 214 20% 88%;
          --muted-foreground: 215 16% 42%;
          --accent: 214 30% 91%;
          --accent-foreground: 222 47% 14%;
          --border: 214 22% 85%;
          --input: 214 22% 85%;
        }
        .master-forms-root[data-wps-skin="wps-dark"] {
          --background: 222 30% 10%;
          --foreground: 210 30% 95%;
          --card: 222 28% 14%;
          --card-foreground: 210 30% 95%;
          --popover: 222 28% 15%;
          --popover-foreground: 210 30% 95%;
          --primary: 263 85% 66%;
          --primary-foreground: 0 0% 100%;
          --secondary: 222 24% 20%;
          --secondary-foreground: 210 30% 94%;
          --muted: 222 22% 24%;
          --muted-foreground: 215 16% 68%;
          --accent: 222 24% 22%;
          --accent-foreground: 210 30% 95%;
          --border: 222 20% 24%;
          --input: 222 20% 24%;
        }
        .master-forms-root[data-wps-skin="wps-violet"] .wps-forms-header {
          background: linear-gradient(90deg, #f8f5ff 0%, #efe9fe 100%);
        }
        .master-forms-root[data-wps-skin="wps-light"] .wps-forms-header {
          background-color: #f3f5f8;
        }
      `}</style>

      {/* Top Navbar */}
      <MasterFormsNavbar />

      {/* Ribbon Toolbar */}
      <div className="relative z-30 shrink-0">
        <MasterFormsRibbon />
      </div>

      {/* Main Studio Area */}
      <div className="flex-1 relative flex overflow-hidden z-10">
        {isLoadingFile ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <div className="h-8 w-8 rounded-full border-2 border-[#7c3aed] border-t-transparent animate-spin" />
            <span className="text-sm">Opening form from Master Cloud...</span>
          </div>
        ) : modeView === 'preview' ? (
          <MasterFormsResponder />
        ) : modeView === 'responses' ? (
          <MasterFormsAnalytics />
        ) : modeView === 'settings' && currentTab ? (
          <div className="flex-1 overflow-y-auto p-8 pb-20 flex justify-center bg-muted/40">
            <div className="w-full max-w-xl rounded-2xl border border-border bg-card p-6 space-y-5 shadow-sm h-fit">
              <h2 className="text-lg font-extrabold border-b border-border/60 pb-2.5">
                Form Settings &amp; Confirmation
              </h2>
              <div className="space-y-4 text-xs">
                <label className="flex items-center justify-between p-3 rounded-xl bg-secondary/30 cursor-pointer">
                  <div>
                    <div className="font-bold">Accept Responses</div>
                    <div className="text-muted-foreground">Allow anyone with the form link to submit</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={currentTab.settings.acceptingResponses}
                    onChange={(e) => updateSettings({ acceptingResponses: e.target.checked })}
                    className="accent-[#7c3aed] h-4 w-4"
                  />
                </label>
                <label className="flex items-center justify-between p-3 rounded-xl bg-secondary/30 cursor-pointer">
                  <div>
                    <div className="font-bold">Auto-Graded Quiz Mode</div>
                    <div className="text-muted-foreground">Assign point scores &amp; answer keys</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={currentTab.settings.isQuiz}
                    onChange={(e) => updateSettings({ isQuiz: e.target.checked })}
                    className="accent-[#7c3aed] h-4 w-4"
                  />
                </label>
                <label className="flex items-center justify-between p-3 rounded-xl bg-secondary/30 cursor-pointer">
                  <div>
                    <div className="font-bold">Show Live Progress Bar</div>
                    <div className="text-muted-foreground">Display completion percentage header to respondents</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={currentTab.settings.showProgressBar}
                    onChange={(e) => updateSettings({ showProgressBar: e.target.checked })}
                    className="accent-[#7c3aed] h-4 w-4"
                  />
                </label>
                <div className="space-y-1.5">
                  <label className="font-bold block">Thank-You Confirmation Heading</label>
                  <input
                    value={currentTab.settings.thankYouTitle}
                    onChange={(e) => updateSettings({ thankYouTitle: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl border border-border bg-background"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-bold block">Confirmation Message</label>
                  <textarea
                    rows={2}
                    value={currentTab.settings.thankYouMessage}
                    onChange={(e) => updateSettings({ thankYouMessage: e.target.value })}
                    className="w-full p-3 rounded-xl border border-border bg-background"
                  />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <MasterFormsBuilder />
        )}
      </div>

      {/* Bottom Status Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 h-7 bg-card/95 backdrop-blur-md border-t border-border/80 px-3 sm:px-4 flex items-center justify-between text-[11px] text-muted-foreground select-none">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-[#7c3aed] dark:text-violet-400">
            {currentTab?.fields.length || 0} Questions
          </span>
          <span className="opacity-40">&bull;</span>
          <span>{currentTab?.responses.length || 0} Responses Collected</span>
          <span className="opacity-40 hidden sm:inline">&bull;</span>
          <span className="hidden sm:inline">
            Layout: {currentTab?.theme.displayStyle === 'conversational' ? 'Card Flow' : 'Classic Scroll'}
          </span>
        </div>
        <div className="sm:pr-52 text-[10.5px] font-medium">
          {currentTab?.settings.acceptingResponses ? 'Accepting Responses' : 'Closed'}
        </div>
      </div>

      <MasterFormsModals />
      <MasterFormsBackstage />
    </div>
  );
};

export default MasterFormsPage;
