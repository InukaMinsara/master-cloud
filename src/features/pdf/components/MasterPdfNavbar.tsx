import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Cloud,
  Download,
  Droplets,
  FilePlus2,
  FileStack,
  FileText,
  FolderOpen,
  LayoutGrid,
  PanelLeft,
  Redo2,
  Scissors,
  Search,
  Sparkles,
  Stamp,
  Undo2,
} from 'lucide-react';
import { useMasterPdfStore } from '../stores/useMasterPdfStore';

export const MasterPdfNavbar: React.FC = () => {
  const navigate = useNavigate();
  const openInputRef = useRef<HTMLInputElement | null>(null);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);

  const {
    title,
    pages,
    pageTexts,
    undoStack,
    redoStack,
    searchQuery,
    showThumbnails,
    isSaving,
    setTitle,
    setSearchQuery,
    setCurrentPageIndex,
    setShowThumbnails,
    setShowOrganizeModal,
    setShowWatermarkModal,
    setShowSplitModal,
    setShowAiDrawer,
    undo,
    redo,
    createBlankDocument,
    loadPdfBytes,
    mergePdfFiles,
    flattenCurrentEdits,
    buildFinalEditedPdfBytes,
    saveEditedPdfToCloud,
    saveProjectMpdfToCloud,
  } = useMasterPdfStore();

  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const matchedPages: number[] = [];
    pageTexts.forEach((txt, idx) => {
      if (txt.toLowerCase().includes(q)) matchedPages.push(idx);
    });
    return matchedPages;
  }, [searchQuery, pageTexts]);

  const handleOpenLocalPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const buf = new Uint8Array(await f.arrayBuffer());
    await loadPdfBytes(buf, f.name, null);
    e.target.value = '';
  };

  const handleMergeLocalPdfs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const list: Uint8Array[] = [];
    for (let i = 0; i < files.length; i++) {
      list.push(new Uint8Array(await files[i].arrayBuffer()));
    }
    await mergePdfFiles(list);
    e.target.value = '';
  };

  const handleDownloadPdf = async () => {
    const finalBytes = await buildFinalEditedPdfBytes();
    if (!finalBytes) return;
    const cleanBuf = new Uint8Array(finalBytes).buffer;
    const blob = new Blob([cleanBuf], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = title.toLowerCase().endsWith('.pdf') ? title : `${title || 'edited'}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportMenuOpen(false);
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 sm:px-4 gap-2 z-30">
      {/* Left: Back, Brand, Title, Open & Merge */}
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          onClick={() => navigate('/canvas')}
          title="Back to Master Canvas Suite"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <button
          onClick={() => setShowThumbnails(!showThumbnails)}
          title="Toggle Page Thumbnails"
          className={`flex h-8 w-8 items-center justify-center rounded-xl shrink-0 transition ${
            showThumbnails ? 'bg-red-50 text-red-600' : 'text-slate-500 hover:bg-slate-100'
          }`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-600 text-white shadow-sm shrink-0">
            <FileText className="h-4 w-4" />
          </div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="PDF Document Title"
            className="w-32 sm:w-44 truncate rounded-lg bg-transparent px-1.5 py-0.5 text-sm font-bold text-slate-900 outline-none focus:bg-slate-100"
          />
        </div>

        <div className="h-5 w-px bg-slate-200 mx-1 hidden md:block" />

        <button
          onClick={() => openInputRef.current?.click()}
          title="Open PDF from your device"
          className="hidden sm:flex items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
        >
          <FolderOpen className="h-3.5 w-3.5 text-red-600" />
          <span className="hidden lg:inline">Open PDF</span>
        </button>

        <button
          onClick={() => createBlankDocument()}
          title="Start with a fresh blank A4 PDF"
          className="hidden xl:flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          <span>Blank</span>
        </button>

        <button
          onClick={() => mergeInputRef.current?.click()}
          title="Merge another PDF onto this document"
          className="hidden md:flex items-center gap-1.5 rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
        >
          <FileStack className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Merge</span>
        </button>
      </div>

      {/* Center: Quick Find in PDF */}
      <div className="hidden xl:flex items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1 w-56">
        <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        <input
          value={searchQuery}
          onChange={(e) => {
            const val = e.target.value;
            setSearchQuery(val);
            if (val.trim()) {
              const firstIdx = pageTexts.findIndex((t) => t.toLowerCase().includes(val.trim().toLowerCase()));
              if (firstIdx >= 0) setCurrentPageIndex(firstIdx);
            }
          }}
          placeholder={`Find in ${pages.length} pages...`}
          className="w-full bg-transparent text-xs outline-none text-slate-800"
        />
        {searchQuery && (
          <button
            onClick={() => searchMatches.length > 0 && setCurrentPageIndex(searchMatches[0])}
            className="text-[10px] font-bold text-red-600 whitespace-nowrap"
          >
            {searchMatches.length} pg
          </button>
        )}
      </div>

      {/* Right: Undo/Redo, Organize, Watermark, AI Copilot, Save Cloud, Export */}
      <div className="flex items-center gap-1">
        <button
          onClick={undo}
          disabled={undoStack.length === 0}
          title="Undo (Ctrl+Z)"
          className="hidden sm:flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 disabled:opacity-35"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          onClick={redo}
          disabled={redoStack.length === 0}
          title="Redo (Ctrl+Y)"
          className="hidden sm:flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 disabled:opacity-35"
        >
          <Redo2 className="h-4 w-4" />
        </button>

        <button
          onClick={() => setShowOrganizeModal(true)}
          title="Organize Pages Grid (Reorder, Rotate, Duplicate, Delete)"
          className="hidden md:flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <LayoutGrid className="h-3.5 w-3.5 text-sky-600" />
          <span className="hidden lg:inline">Organize</span>
        </button>

        <button
          onClick={() => setShowSplitModal(true)}
          title="Split & Extract Pages to New PDF"
          className="hidden xl:flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <Scissors className="h-3.5 w-3.5 text-emerald-600" />
          <span>Split</span>
        </button>

        <button
          onClick={() => setShowWatermarkModal(true)}
          title="Add Watermark & Page Numbers"
          className="hidden md:flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          <Droplets className="h-3.5 w-3.5 text-indigo-600" />
          <span className="hidden lg:inline">Watermark</span>
        </button>

        <button
          onClick={() => setShowAiDrawer(true)}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:brightness-110"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Ask AI</span>
        </button>

        <button
          onClick={() => saveEditedPdfToCloud()}
          disabled={isSaving}
          title="Save Edited PDF directly to Master Cloud Drive"
          className="flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"
        >
          <Cloud className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{isSaving ? 'Saving...' : 'Save Cloud'}</span>
        </button>

        <div className="relative">
          <button
            onClick={() => setExportMenuOpen((v) => !v)}
            className="flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export PDF</span>
          </button>

          {exportMenuOpen && (
            <div className="absolute right-0 top-11 w-60 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl z-50 space-y-1">
              <button
                onClick={handleDownloadPdf}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-slate-800 hover:bg-emerald-50"
              >
                <Download className="h-4 w-4 text-emerald-600" />
                <div>
                  <div>Download Edited .pdf</div>
                  <div className="text-[10px] font-normal text-slate-500">Applies text edits, signs &amp; stamps</div>
                </div>
              </button>
              <button
                onClick={() => {
                  flattenCurrentEdits();
                  setExportMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Stamp className="h-4 w-4 text-amber-600" />
                <div>
                  <div>Flatten All Annotations</div>
                  <div className="text-[10px] font-normal text-slate-500">Lock edits permanently into pages</div>
                </div>
              </button>
              <button
                onClick={() => {
                  saveProjectMpdfToCloud();
                  setExportMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Cloud className="h-4 w-4 text-indigo-600" />
                <div>
                  <div>Save Editable .mpdf Project</div>
                  <div className="text-[10px] font-normal text-slate-500">Keeps layers editable later in Cloud</div>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>

      <input ref={openInputRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={handleOpenLocalPdf} />
      <input ref={mergeInputRef} type="file" accept=".pdf,application/pdf" multiple className="hidden" onChange={handleMergeLocalPdfs} />
    </header>
  );
};
