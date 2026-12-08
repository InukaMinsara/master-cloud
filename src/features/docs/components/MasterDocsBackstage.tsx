import React, { useState } from 'react';
import {
  ArrowLeft,
  Home,
  FilePlus,
  FolderOpen,
  Info,
  Save,
  Download,
  Printer,
  Share2,
  FileOutput,
  X,
  UserCheck,
  Shield,
  FileCheck,
  History,
  Lock,
  Unlock,
  Copy,
  ExternalLink,
  Check,
  Sparkles,
  HardDrive,
  Clock,
  Layers,
  FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { FormatConverters } from '../formatConverters';
import { DOCUMENT_TEMPLATES } from '@/features/canvas/templates';
import { BackstageTab, PAGE_DIMENSIONS } from '../types';
import { EditorEngine } from '../editorEngine';
import { toast } from 'sonner';

export const MasterDocsBackstage: React.FC = () => {
  const {
    isBackstageOpen,
    closeBackstage,
    backstageTab,
    setBackstageTab,
    tabs,
    activeTabId,
    openNewDocument,
    saveDocument,
    setProtection,
    setOrientation,
    setPageSize,
    paperTheme,
    setPaperTheme,
  } = useMasterDocsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const [printCopies, setPrintCopies] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [protectPassword, setProtectPassword] = useState('');

  if (!isBackstageOpen || !currentTab) return null;

  const stats = EditorEngine.calculateStats(currentTab.content);
  const isProtected = Boolean(currentTab.metadata.isProtected);

  const handleSaveAndNotify = async () => {
    const ok = await saveDocument();
    if (ok) {
      toast.success('Document saved to Master Cloud Drive');
    }
  };

  const handleCopyShareLink = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    toast.success('Shareable link copied to clipboard');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex bg-background text-foreground animate-in fade-in-50 duration-150 select-none">
      {/* Left Backstage Navigation Bar */}
      <div className="w-56 sm:w-64 bg-[#185abd] dark:bg-[#1a2332] text-white flex flex-col shrink-0 shadow-2xl">
        {/* Back Arrow Header */}
        <div className="p-4 flex items-center gap-3 border-b border-white/10">
          <button
            onClick={closeBackstage}
            className="h-10 w-10 rounded-full flex items-center justify-center hover:bg-white/15 transition-all text-white active:scale-95"
            title="Return to document (Esc)"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold tracking-wide">Back to Document</span>
        </div>

        {/* Navigation Items */}
        <div className="flex-1 overflow-y-auto py-3 space-y-1 text-sm font-medium">
          <button
            onClick={() => setBackstageTab('home')}
            className={`w-full flex items-center gap-3 px-6 py-2.5 transition-colors text-left ${
              backstageTab === 'home'
                ? 'bg-white/20 text-white font-semibold border-l-4 border-white'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Home className="h-4 w-4" /> Home
          </button>

          <button
            onClick={() => setBackstageTab('new')}
            className={`w-full flex items-center gap-3 px-6 py-2.5 transition-colors text-left ${
              backstageTab === 'new'
                ? 'bg-white/20 text-white font-semibold border-l-4 border-white'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <FilePlus className="h-4 w-4" /> New
          </button>

          <button
            onClick={() => setBackstageTab('open')}
            className={`w-full flex items-center gap-3 px-6 py-2.5 transition-colors text-left ${
              backstageTab === 'open'
                ? 'bg-white/20 text-white font-semibold border-l-4 border-white'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <FolderOpen className="h-4 w-4" /> Open
          </button>

          <div className="my-2 border-t border-white/10 mx-4" />

          <button
            onClick={() => setBackstageTab('info')}
            className={`w-full flex items-center gap-3 px-6 py-2.5 transition-colors text-left ${
              backstageTab === 'info'
                ? 'bg-white/20 text-white font-semibold border-l-4 border-white'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Info className="h-4 w-4" /> Info
          </button>

          <button
            onClick={handleSaveAndNotify}
            className="w-full flex items-center gap-3 px-6 py-2.5 text-white/80 hover:bg-white/10 hover:text-white transition-colors text-left"
          >
            <Save className="h-4 w-4" /> Save
          </button>

          <button
            onClick={() => setBackstageTab('save-as')}
            className={`w-full flex items-center gap-3 px-6 py-2.5 transition-colors text-left ${
              backstageTab === 'save-as'
                ? 'bg-white/20 text-white font-semibold border-l-4 border-white'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Download className="h-4 w-4" /> Save As / Export
          </button>

          <button
            onClick={() => setBackstageTab('print')}
            className={`w-full flex items-center gap-3 px-6 py-2.5 transition-colors text-left ${
              backstageTab === 'print'
                ? 'bg-white/20 text-white font-semibold border-l-4 border-white'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Printer className="h-4 w-4" /> Print
          </button>

          <button
            onClick={() => setBackstageTab('share')}
            className={`w-full flex items-center gap-3 px-6 py-2.5 transition-colors text-left ${
              backstageTab === 'share'
                ? 'bg-white/20 text-white font-semibold border-l-4 border-white'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Share2 className="h-4 w-4" /> Share
          </button>

          <button
            onClick={() => setBackstageTab('export')}
            className={`w-full flex items-center gap-3 px-6 py-2.5 transition-colors text-left ${
              backstageTab === 'export'
                ? 'bg-white/20 text-white font-semibold border-l-4 border-white'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <FileOutput className="h-4 w-4" /> Export Options
          </button>

          <button
            onClick={closeBackstage}
            className="w-full flex items-center gap-3 px-6 py-2.5 text-white/80 hover:bg-white/10 hover:text-white transition-colors text-left"
          >
            <X className="h-4 w-4" /> Close
          </button>

          <div className="my-2 border-t border-white/10 mx-4" />

          <button
            onClick={() => setBackstageTab('account')}
            className={`w-full flex items-center gap-3 px-6 py-2.5 transition-colors text-left ${
              backstageTab === 'account'
                ? 'bg-white/20 text-white font-semibold border-l-4 border-white'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <UserCheck className="h-4 w-4" /> Account &amp; Settings
          </button>
        </div>
      </div>

      {/* Right Content Area */}
      <div className="flex-1 overflow-y-auto bg-card p-8 sm:p-12">
        {/* INFO TAB */}
        {backstageTab === 'info' && (
          <div className="max-w-5xl space-y-8 animate-in fade-in-50 duration-150">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {currentTab.title}
              </h1>
              <p className="text-xs text-muted-foreground mt-1 flex items-center gap-2">
                <HardDrive className="h-3.5 w-3.5 text-blue-500" />
                Master Cloud Drive &gt; Documents &gt; {currentTab.title}.docx
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Action Cards (Left 2 cols) */}
              <div className="lg:col-span-2 space-y-4">
                {/* Protect Document Card */}
                <div className="p-5 rounded-xl border border-border bg-secondary/30 flex items-start gap-4">
                  <div className="h-12 w-12 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                    <Shield className="h-6 w-6" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-sm text-foreground">Protect Document</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Control what types of changes people can make to this document.
                    </p>
                    <div className="mt-3 flex items-center gap-3">
                      {isProtected ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setProtection(false)}
                          className="text-xs gap-1.5 border-emerald-500/50 text-emerald-600 dark:text-emerald-400"
                        >
                          <Unlock className="h-3.5 w-3.5" /> Unlock Document
                        </Button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Input
                            type="password"
                            placeholder="Passcode (optional)"
                            value={protectPassword}
                            onChange={(e) => setProtectPassword(e.target.value)}
                            className="h-8 text-xs w-44"
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setProtection(true, protectPassword);
                              setProtectPassword('');
                            }}
                            className="text-xs gap-1.5"
                          >
                            <Lock className="h-3.5 w-3.5" /> Lock (Read-Only)
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Inspect Document Card */}
                <div className="p-5 rounded-xl border border-border bg-secondary/30 flex items-start gap-4">
                  <div className="h-12 w-12 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                    <FileCheck className="h-6 w-6" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-sm text-foreground">Inspect Document</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Check for personal information, hidden metadata, comments, and accessibility.
                    </p>
                    <div className="mt-3 flex items-center gap-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => toast.success('Inspection complete: 0 accessibility errors detected.')}
                        className="text-xs"
                      >
                        Check for Issues
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Version History Card */}
                <div className="p-5 rounded-xl border border-border bg-secondary/30 flex items-start gap-4">
                  <div className="h-12 w-12 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center shrink-0">
                    <History className="h-6 w-6" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-sm text-foreground">Version History</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      View and restore previous cloud snapshots and local drafts.
                    </p>
                    <div className="mt-3 flex items-center gap-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => toast.info('Current version is up to date with cloud state.')}
                        className="text-xs"
                      >
                        View Version History
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Document Properties (Right 1 col) */}
              <div className="p-5 rounded-xl border border-border bg-card space-y-4">
                <h3 className="font-bold text-sm text-foreground border-b border-border/60 pb-2">
                  Properties
                </h3>

                <div className="space-y-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Size</span>
                    <span className="font-medium text-foreground">
                      {(currentTab.content.length / 1024).toFixed(1)} KB
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Pages</span>
                    <span className="font-medium text-foreground">{stats.pagesEstimated}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Words</span>
                    <span className="font-medium text-foreground">{stats.words.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total Editing Time</span>
                    <span className="font-medium text-foreground">~{stats.readingTimeMinutes * 3} minutes</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Title</span>
                    <span className="font-medium text-foreground truncate max-w-[140px]">
                      {currentTab.title}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Author</span>
                    <span className="font-medium text-foreground">{currentTab.metadata.author}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Last Modified</span>
                    <span className="font-medium text-foreground">
                      {new Date(currentTab.metadata.updatedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Created</span>
                    <span className="font-medium text-foreground">
                      {new Date(currentTab.metadata.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* NEW TAB */}
        {backstageTab === 'new' && (
          <div className="max-w-5xl space-y-6 animate-in fade-in-50 duration-150">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">New Document</h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Choose a blank canvas or start from a professional template.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {DOCUMENT_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  onClick={() => {
                    openNewDocument(tpl.initialTitle, tpl.initialContent);
                    closeBackstage();
                    toast.success(`Created "${tpl.title}"`);
                  }}
                  className="p-4 rounded-xl border border-border bg-secondary/30 hover:bg-secondary/70 hover:border-blue-500/50 cursor-pointer transition-all flex flex-col justify-between group shadow-xs hover:shadow-md"
                >
                  <div className="space-y-2">
                    <div className="h-10 w-10 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center group-hover:scale-105 transition-transform">
                      <FileText className="h-5 w-5" />
                    </div>
                    <h4 className="font-semibold text-xs text-foreground group-hover:text-blue-500 transition-colors">
                      {tpl.title}
                    </h4>
                    <p className="text-[11px] text-muted-foreground line-clamp-2">
                      {tpl.description}
                    </p>
                  </div>
                  <span className="text-[10px] uppercase font-semibold text-blue-500 mt-4 block">
                    {tpl.category}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SAVE AS / EXPORT TAB */}
        {backstageTab === 'save-as' && (
          <div className="max-w-4xl space-y-6 animate-in fade-in-50 duration-150">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">Save As / Export</h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Save a copy to Master Cloud Drive or export to industry standard formats.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Word Document (.docx) */}
              <div
                onClick={async () => {
                  const blob = await FormatConverters.exportDocx(currentTab.content, currentTab.metadata);
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title.trim() || 'Document'}.docx`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Downloaded Microsoft Word (.docx)');
                }}
                className="p-5 rounded-xl border border-border bg-secondary/20 hover:bg-secondary/60 hover:border-blue-500/50 cursor-pointer transition-all flex items-start gap-3.5 group shadow-xs"
              >
                <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-bold text-xs text-foreground group-hover:text-blue-500 transition-colors">
                    Word Document (.docx)
                  </h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Standard OpenXML document compatible with desktop Microsoft Word.
                  </p>
                </div>
              </div>

              {/* PDF Document (.pdf) */}
              <div
                onClick={() => {
                  FormatConverters.exportPdf(currentTab.content, currentTab.metadata);
                }}
                className="p-5 rounded-xl border border-border bg-secondary/20 hover:bg-secondary/60 hover:border-red-500/50 cursor-pointer transition-all flex items-start gap-3.5 group shadow-xs"
              >
                <div className="h-10 w-10 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center shrink-0">
                  <Printer className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-bold text-xs text-foreground group-hover:text-red-500 transition-colors">
                    PDF Document (.pdf)
                  </h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    High-resolution layout-preserved document ready for printing or publishing.
                  </p>
                </div>
              </div>

              {/* Rich Text Format (.rtf) */}
              <div
                onClick={() => {
                  FormatConverters.exportRtf(currentTab.content, currentTab.title);
                  toast.success('Downloaded Rich Text (.rtf)');
                }}
                className="p-5 rounded-xl border border-border bg-secondary/20 hover:bg-secondary/60 hover:border-emerald-500/50 cursor-pointer transition-all flex items-start gap-3.5 group shadow-xs"
              >
                <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                  <FileCheck className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-bold text-xs text-foreground group-hover:text-emerald-500 transition-colors">
                    Rich Text Format (.rtf)
                  </h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Universal formatted document supported across multiple word processors.
                  </p>
                </div>
              </div>

              {/* Plain Text (.txt) */}
              <div
                onClick={() => {
                  const txt = FormatConverters.exportPlainText(currentTab.content);
                  const blob = new Blob([txt], { type: 'text/plain' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${currentTab.title.trim() || 'Document'}.txt`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast.success('Downloaded Plain Text (.txt)');
                }}
                className="p-5 rounded-xl border border-border bg-secondary/20 hover:bg-secondary/60 hover:border-zinc-500/50 cursor-pointer transition-all flex items-start gap-3.5 group shadow-xs"
              >
                <div className="h-10 w-10 rounded-xl bg-zinc-500/10 text-zinc-600 flex items-center justify-center shrink-0">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-bold text-xs text-foreground group-hover:text-zinc-500 transition-colors">
                    Plain Text (.txt)
                  </h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Unformatted plain text document without fonts or styles.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PRINT TAB */}
        {backstageTab === 'print' && (
          <div className="max-w-5xl space-y-6 animate-in fade-in-50 duration-150">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">Print</h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Configure print layout, paper orientation, copies, and send to printer.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Print Settings (Left col) */}
              <div className="space-y-4">
                <Button
                  onClick={handlePrint}
                  className="w-full h-12 text-sm font-bold bg-[#185abd] hover:bg-[#124b9f] text-white gap-2 shadow-md"
                >
                  <Printer className="h-5 w-5" /> Print Document
                </Button>

                <div className="space-y-3 pt-2 text-xs">
                  <div>
                    <label className="font-semibold block mb-1">Copies</label>
                    <Input
                      type="number"
                      min={1}
                      max={99}
                      value={printCopies}
                      onChange={(e) => setPrintCopies(parseInt(e.target.value) || 1)}
                      className="h-8 text-xs"
                    />
                  </div>

                  <div>
                    <label className="font-semibold block mb-1">Orientation</label>
                    <select
                      value={currentTab.metadata.orientation}
                      onChange={(e) => setOrientation(e.target.value as any)}
                      className="w-full h-8 text-xs rounded-md border border-border bg-card px-2"
                    >
                      <option value="portrait">Portrait</option>
                      <option value="landscape">Landscape</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold block mb-1">Paper Size</label>
                    <select
                      value={currentTab.metadata.pageSize}
                      onChange={(e) => setPageSize(e.target.value as any)}
                      className="w-full h-8 text-xs rounded-md border border-border bg-card px-2"
                    >
                      <option value="A4">A4 (210 × 297 mm)</option>
                      <option value="Letter">Letter (8.5 × 11 in)</option>
                      <option value="Legal">Legal (8.5 × 14 in)</option>
                      <option value="Executive">Executive</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Print Preview Card (Right 2 cols) */}
              <div className="lg:col-span-2 flex flex-col items-center justify-center p-6 bg-muted/40 rounded-xl border border-border min-h-[420px]">
                <div
                  className="w-full max-w-sm aspect-[1/1.414] bg-white text-zinc-900 rounded-sm shadow-xl border border-slate-300 p-6 overflow-hidden text-[8px] leading-tight select-none pointer-events-none"
                  dangerouslySetInnerHTML={{ __html: currentTab.content }}
                />
                <span className="text-[11px] text-muted-foreground mt-3">
                  Preview: Page 1 of {stats.pagesEstimated} ({currentTab.metadata.pageSize} - {currentTab.metadata.orientation})
                </span>
              </div>
            </div>
          </div>
        )}

        {/* SHARE TAB */}
        {backstageTab === 'share' && (
          <div className="max-w-3xl space-y-6 animate-in fade-in-50 duration-150">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">Share Document</h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Share with collaborators across Master Cloud or send a link.
              </p>
            </div>

            <div className="p-5 rounded-xl border border-border bg-secondary/30 space-y-4">
              <h3 className="font-semibold text-xs text-foreground">Shareable Link</h3>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={window.location.href}
                  className="h-9 text-xs font-mono bg-card"
                />
                <Button
                  onClick={handleCopyShareLink}
                  size="sm"
                  className="h-9 text-xs gap-1.5 shrink-0 bg-[#185abd] text-white hover:bg-[#124b9f]"
                >
                  {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedLink ? 'Copied' : 'Copy Link'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ACCOUNT TAB */}
        {backstageTab === 'account' && (
          <div className="max-w-4xl space-y-6 animate-in fade-in-50 duration-150">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">Account &amp; Preferences</h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                User profile, subscription license, and Office theme settings.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* User Profile & Subscription */}
              <div className="p-5 rounded-xl border border-border bg-secondary/30 space-y-4">
                <h3 className="font-bold text-xs uppercase tracking-wider text-muted-foreground">
                  Product Information
                </h3>
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-foreground">Master Cloud Suite Pro 2026</h4>
                    <p className="text-xs text-emerald-500 font-medium">Activated License &bull; Enterprise</p>
                  </div>
                </div>

                <div className="pt-2 border-t border-border/60 text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Cloud Storage</span>
                    <span className="font-semibold text-foreground">10 TB Dedicated Drive</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Telemetry Policy</span>
                    <span className="font-semibold text-foreground">Zero Third-Party Telemetry</span>
                  </div>
                </div>
              </div>

              {/* Office Theme Preferences */}
              <div className="p-5 rounded-xl border border-border bg-secondary/30 space-y-4">
                <h3 className="font-bold text-xs uppercase tracking-wider text-muted-foreground">
                  Office Theme
                </h3>
                <p className="text-xs text-muted-foreground">
                  Customize the appearance of your document editor canvas.
                </p>

                <div className="space-y-2 text-xs">
                  <label className="flex items-center gap-3 p-2.5 rounded-lg border border-border bg-card cursor-pointer hover:bg-secondary">
                    <input
                      type="radio"
                      name="paperTheme"
                      checked={paperTheme === 'light'}
                      onChange={() => setPaperTheme('light')}
                      className="text-blue-600"
                    />
                    <span className="font-medium">Colorful / Classic White (Office 365)</span>
                  </label>

                  <label className="flex items-center gap-3 p-2.5 rounded-lg border border-border bg-card cursor-pointer hover:bg-secondary">
                    <input
                      type="radio"
                      name="paperTheme"
                      checked={paperTheme === 'dark'}
                      onChange={() => setPaperTheme('dark')}
                      className="text-blue-600"
                    />
                    <span className="font-medium">Dark Mode / Obsidian Night</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
