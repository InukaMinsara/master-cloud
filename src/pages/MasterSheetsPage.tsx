import React, { useEffect, useState } from 'react';
import { useSearchParams, useParams } from 'react-router-dom';
import { MasterSheetsNavbar } from '@/features/sheets/components/MasterSheetsNavbar';
import { MasterSheetsRibbon } from '@/features/sheets/components/MasterSheetsRibbon';
import { MasterSheetsFormulaBar } from '@/features/sheets/components/MasterSheetsFormulaBar';
import { MasterSheetsGrid } from '@/features/sheets/components/MasterSheetsGrid';
import { MasterSheetsModals } from '@/features/sheets/components/MasterSheetsModals';
import { MasterSheetsBackstage } from '@/features/sheets/components/MasterSheetsBackstage';
import { SheetsConverters } from '@/features/sheets/sheetsConverters';
import { SHEETS_TEMPLATES } from '@/features/sheets/sheetsTemplates';
import { useMasterSheetsStore } from '@/features/sheets/stores/useMasterSheetsStore';
import { api } from '@/services/api';
import { toast } from 'sonner';

export const MasterSheetsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { sheetId } = useParams();

  const fileIdParam = searchParams.get('fileId') || sheetId;
  const templateIdParam = searchParams.get('template');

  const {
    tabs,
    uiSkin,
    activeCell,
    openNewWorkbook,
    openImportedWorkbook,
    setActiveTabId,
    saveWorkbook,
    undo,
    redo,
    copySelection,
    pasteAtActiveCell,
    applyStyleToSelection,
    applyAutoSum,
    setIsFindReplaceOpen,
    tabs: wbTabs,
    activeTabId,
  } = useMasterSheetsStore();

  const [isLoadingFile, setIsLoadingFile] = useState(false);

  // Load spreadsheet file or template
  useEffect(() => {
    let isMounted = true;
    async function loadWorkbook() {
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
            const ext = file.extension.toLowerCase();
            if (ext === 'msheet' || ext === 'json') {
              const data = JSON.parse(await blob.text());
              openImportedWorkbook(
                data.title || file.name.replace(/\.[^/.]+$/, ''),
                Array.isArray(data.sheets) ? data.sheets : [],
                file.id
              );
            } else {
              const sheets = await SheetsConverters.importSpreadsheet(
                blob,
                file.name.replace(/\.[^/.]+$/, '')
              );
              openImportedWorkbook(file.name.replace(/\.[^/.]+$/, ''), sheets, file.id);
            }
            toast.success(`Opened "${file.name}"`);
          }
        } catch (err) {
          console.error('Failed loading Master Sheets workbook:', err);
          toast.error('Could not load spreadsheet from Master Cloud');
        } finally {
          if (isMounted) setIsLoadingFile(false);
        }
      } else if (templateIdParam) {
        const tpl = SHEETS_TEMPLATES.find((t) => t.id === templateIdParam);
        if (tpl) openNewWorkbook(tpl.id);
      }
    }
    loadWorkbook();
    return () => {
      isMounted = false;
    };
  }, [fileIdParam, templateIdParam]);

  // Global Spreadsheet Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveWorkbook();
        toast.success('Workbook saved');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setIsFindReplaceOpen(true);
      } else if (e.altKey && e.key === '=') {
        e.preventDefault();
        applyAutoSum('SUM');
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        copySelection();
        toast.success('Copied selection');
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        pasteAtActiveCell();
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        const curTab = wbTabs.find((t) => t.id === activeTabId);
        const curSheet = curTab?.sheets.find((s) => s.id === curTab.activeSheetId);
        const curBold = !!curSheet?.cells[`${activeCell.row},${activeCell.col}`]?.style?.bold;
        applyStyleToSelection({ bold: !curBold });
      } else if (!inInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        const curTab = wbTabs.find((t) => t.id === activeTabId);
        const curSheet = curTab?.sheets.find((s) => s.id === curTab.activeSheetId);
        const curIt = !!curSheet?.cells[`${activeCell.row},${activeCell.col}`]?.style?.italic;
        applyStyleToSelection({ italic: !curIt });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    saveWorkbook,
    undo,
    redo,
    copySelection,
    pasteAtActiveCell,
    applyStyleToSelection,
    applyAutoSum,
    setIsFindReplaceOpen,
    wbTabs,
    activeTabId,
    activeCell,
  ]);

  return (
    <div
      data-wps-skin={uiSkin}
      className="master-sheets-root flex flex-col h-screen w-full overflow-hidden bg-background text-foreground relative"
    >
      {/* Scoped WPS Spreadsheets Office Skin Tokens */}
      <style>{`
        .master-sheets-root[data-wps-skin="wps-emerald"] {
          --background: 150 20% 94%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 147 77% 27%;
          --primary-foreground: 0 0% 100%;
          --secondary: 148 22% 94%;
          --secondary-foreground: 222 47% 18%;
          --muted: 150 18% 89%;
          --muted-foreground: 215 16% 42%;
          --accent: 148 32% 91%;
          --accent-foreground: 222 47% 14%;
          --border: 150 18% 84%;
          --input: 150 18% 84%;
        }
        .master-sheets-root[data-wps-skin="wps-light"] {
          --background: 215 24% 92%;
          --foreground: 222 47% 14%;
          --card: 0 0% 100%;
          --card-foreground: 222 47% 14%;
          --popover: 0 0% 100%;
          --popover-foreground: 222 47% 14%;
          --primary: 147 77% 27%;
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
        .master-sheets-root[data-wps-skin="wps-dark"] {
          --background: 222 30% 10%;
          --foreground: 210 30% 95%;
          --card: 222 28% 14%;
          --card-foreground: 210 30% 95%;
          --popover: 222 28% 15%;
          --popover-foreground: 210 30% 95%;
          --primary: 150 75% 42%;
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
        .master-sheets-root[data-wps-skin="wps-emerald"] .wps-sheets-header {
          background: linear-gradient(90deg, #f2fbf6 0%, #e7f6ee 100%);
        }
        .master-sheets-root[data-wps-skin="wps-light"] .wps-sheets-header {
          background-color: #f3f5f8;
        }
      `}</style>

      {/* Top WPS Spreadsheets Navbar */}
      <MasterSheetsNavbar />

      {/* Ribbon Toolbar */}
      <div className="relative z-30 shrink-0">
        <MasterSheetsRibbon />
      </div>

      {/* Name Box + Live Formula Bar */}
      <MasterSheetsFormulaBar />

      {/* Main Grid Workspace */}
      <div className="flex-1 relative flex overflow-hidden z-10">
        {isLoadingFile ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <div className="h-8 w-8 rounded-full border-2 border-[#107c41] border-t-transparent animate-spin" />
            <span className="text-sm">Opening spreadsheet from Master Cloud...</span>
          </div>
        ) : (
          <MasterSheetsGrid />
        )}
      </div>

      {/* Modals & Backstage View */}
      <MasterSheetsModals />
      <MasterSheetsBackstage />
    </div>
  );
};

export default MasterSheetsPage;
