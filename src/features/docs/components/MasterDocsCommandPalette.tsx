import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Bold,
  Italic,
  Underline,
  Table,
  Image,
  Link2,
  Download,
  Printer,
  Eye,
  ShieldAlert,
  BarChart2,
  CheckCheck,
  FileText,
  Palette,
  Maximize2,
  Layers,
  Sparkles,
  Command,
  X,
} from 'lucide-react';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { EditorEngine } from '../editorEngine';
import { FormatConverters } from '../formatConverters';
import { toast } from 'sonner';

interface CommandItem {
  id: string;
  name: string;
  category: string;
  shortcut?: string;
  icon: React.ReactNode;
  action: () => void;
}

export const MasterDocsCommandPalette: React.FC = () => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    tabs,
    activeTabId,
    setIsInsertImageOpen,
    setIsInsertLinkOpen,
    setIsWordCountOpen,
    setIsProtectOpen,
    setIsWatermarkOpen,
    setIsSpellingOpen,
    setIsBookmarkModalOpen,
    setIsFootnoteModalOpen,
    setIsPageBorderOpen,
    setIsCoverPageOpen,
    setIsTextToTableOpen,
    setIsParagraphModalOpen,
    setIsTranslateOpen,
    setUiSkin,
    paperTheme,
    setPaperTheme,
    setViewMode,
    setZoomLevel,
  } = useMasterDocsStore();

  const onClose = () => setIsCommandPaletteOpen(false);
  const currentTab = tabs.find((t) => t.id === activeTabId);

  const COMMANDS: CommandItem[] = [
    // Export & Print
    {
      id: 'export-pdf',
      name: 'Export to Adobe PDF',
      category: 'File & Export',
      shortcut: 'Ctrl+P',
      icon: <Printer className="h-4 w-4 text-rose-500" />,
      action: () => {
        if (currentTab) FormatConverters.exportPdf(currentTab.content, currentTab.metadata);
      },
    },
    {
      id: 'export-docx',
      name: 'Export Microsoft Word (.docx)',
      category: 'File & Export',
      icon: <FileText className="h-4 w-4 text-blue-600" />,
      action: async () => {
        if (!currentTab) return;
        try {
          const blob = await FormatConverters.exportDocx(currentTab.content, currentTab.metadata);
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${currentTab.title.trim() || 'Document'}.docx`;
          a.click();
          URL.revokeObjectURL(url);
          toast.success('Exported Word document (.docx)');
        } catch (err: any) {
          toast.error(`Export failed: ${err.message}`);
        }
      },
    },
    {
      id: 'export-md',
      name: 'Export Markdown (.md)',
      category: 'File & Export',
      icon: <Download className="h-4 w-4 text-indigo-500" />,
      action: () => {
        if (!currentTab) return;
        const md = FormatConverters.exportMarkdown(currentTab.content);
        const blob = new Blob([md], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${currentTab.title.trim() || 'Document'}.md`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Exported Markdown (.md)');
      },
    },

    // Insert
    {
      id: 'insert-table',
      name: 'Insert Table',
      category: 'Insert',
      icon: <Table className="h-4 w-4 text-blue-500" />,
      action: () => {
        EditorEngine.insertTable(3, 3);
        toast.success('Inserted 3×3 Table');
      },
    },
    {
      id: 'insert-page-break',
      name: 'Insert Page Break',
      category: 'Insert',
      shortcut: 'Ctrl+Enter',
      icon: <Layers className="h-4 w-4 text-indigo-500" />,
      action: () => {
        EditorEngine.insertPageBreak();
        toast.success('Inserted Page Break');
      },
    },
    {
      id: 'insert-image',
      name: 'Insert Picture / Image',
      category: 'Insert',
      icon: <Image className="h-4 w-4 text-emerald-500" />,
      action: () => setIsInsertImageOpen(true),
    },
    {
      id: 'insert-link',
      name: 'Insert Hyperlink',
      category: 'Insert',
      shortcut: 'Ctrl+K',
      icon: <Link2 className="h-4 w-4 text-purple-500" />,
      action: () => setIsInsertLinkOpen(true),
    },

    // Formatting
    {
      id: 'format-bold',
      name: 'Bold Text',
      category: 'Formatting',
      shortcut: 'Ctrl+B',
      icon: <Bold className="h-4 w-4" />,
      action: () => EditorEngine.execCommand('bold'),
    },
    {
      id: 'format-italic',
      name: 'Italic Text',
      category: 'Formatting',
      shortcut: 'Ctrl+I',
      icon: <Italic className="h-4 w-4" />,
      action: () => EditorEngine.execCommand('italic'),
    },
    {
      id: 'format-underline',
      name: 'Underline Text',
      category: 'Formatting',
      shortcut: 'Ctrl+U',
      icon: <Underline className="h-4 w-4" />,
      action: () => EditorEngine.execCommand('underline'),
    },

    // Tools & Proofing
    {
      id: 'word-count',
      name: 'Word Count Statistics',
      category: 'Proofing',
      icon: <BarChart2 className="h-4 w-4 text-emerald-500" />,
      action: () => setIsWordCountOpen(true),
    },
    {
      id: 'spelling',
      name: 'Spelling and Grammar Check',
      category: 'Proofing',
      icon: <CheckCheck className="h-4 w-4 text-emerald-500" />,
      action: () => setIsSpellingOpen(true),
    },
    {
      id: 'protect-doc',
      name: 'Protect Document (Read-Only)',
      category: 'Security',
      icon: <ShieldAlert className="h-4 w-4 text-amber-500" />,
      action: () => setIsProtectOpen(true),
    },
    {
      id: 'watermark',
      name: 'Document Watermark',
      category: 'Page Setup',
      icon: <Layers className="h-4 w-4 text-sky-500" />,
      action: () => setIsWatermarkOpen(true),
    },
    {
      id: 'page-borders',
      name: 'Page Borders & Frames',
      category: 'Page Setup',
      icon: <Layers className="h-4 w-4 text-blue-500" />,
      action: () => setIsPageBorderOpen(true),
    },
    {
      id: 'cover-page',
      name: 'Insert Styled Cover Page',
      category: 'Insert',
      icon: <FileText className="h-4 w-4 text-blue-600" />,
      action: () => setIsCoverPageOpen(true),
    },
    {
      id: 'bookmarks',
      name: 'Bookmark Manager',
      category: 'References',
      icon: <Sparkles className="h-4 w-4 text-rose-500" />,
      action: () => setIsBookmarkModalOpen(true),
    },
    {
      id: 'footnotes',
      name: 'Insert Footnote / Endnote',
      category: 'References',
      icon: <FileText className="h-4 w-4 text-emerald-600" />,
      action: () => setIsFootnoteModalOpen(true),
    },
    {
      id: 'paragraph-settings',
      name: 'Paragraph Spacing & Indentation',
      category: 'Formatting',
      icon: <FileText className="h-4 w-4 text-indigo-500" />,
      action: () => setIsParagraphModalOpen(true),
    },
    {
      id: 'text-to-table',
      name: 'Convert Text to Table',
      category: 'Insert',
      icon: <Table className="h-4 w-4 text-blue-600" />,
      action: () => setIsTextToTableOpen(true),
    },
    {
      id: 'translate',
      name: 'Translate Selection / Document',
      category: 'Review',
      icon: <Sparkles className="h-4 w-4 text-blue-500" />,
      action: () => setIsTranslateOpen(true),
    },
    {
      id: 'skin-light',
      name: 'Switch Skin: WPS Classic Light',
      category: 'Appearance',
      icon: <Palette className="h-4 w-4 text-blue-500" />,
      action: () => setUiSkin('wps-light'),
    },
    {
      id: 'skin-blue',
      name: 'Switch Skin: WPS Royal Blue',
      category: 'Appearance',
      icon: <Palette className="h-4 w-4 text-indigo-600" />,
      action: () => setUiSkin('wps-blue'),
    },
    {
      id: 'skin-dark',
      name: 'Switch Skin: WPS Night Dark',
      category: 'Appearance',
      icon: <Palette className="h-4 w-4 text-slate-400" />,
      action: () => setUiSkin('wps-dark'),
    },

    // View & Themes
    {
      id: 'eye-comfort',
      name: 'Toggle Eye Comfort Mode (Soft Green Paper)',
      category: 'View & Theme',
      icon: <Eye className="h-4 w-4 text-emerald-500" />,
      action: () => setPaperTheme(paperTheme === 'eye-protection' ? 'light' : 'eye-protection'),
    },
    {
      id: 'sepia-theme',
      name: 'Sepia Paper Theme',
      category: 'View & Theme',
      icon: <Palette className="h-4 w-4 text-amber-500" />,
      action: () => setPaperTheme('sepia'),
    },
    {
      id: 'read-mode',
      name: 'Read Mode (Full Reading View)',
      category: 'View & Theme',
      icon: <FileText className="h-4 w-4 text-blue-500" />,
      action: () => setViewMode('read'),
    },
    {
      id: 'print-layout',
      name: 'Print Layout View',
      category: 'View & Theme',
      icon: <FileText className="h-4 w-4 text-blue-500" />,
      action: () => setViewMode('print'),
    },
    {
      id: 'zoom-100',
      name: 'Zoom 100% (Actual Size)',
      category: 'View & Theme',
      icon: <Maximize2 className="h-4 w-4" />,
      action: () => setZoomLevel(100),
    },
  ];

  const filtered = COMMANDS.filter((cmd) => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    return (
      cmd.name.toLowerCase().includes(q) ||
      cmd.category.toLowerCase().includes(q) ||
      cmd.id.includes(q)
    );
  });

  useEffect(() => {
    if (isCommandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isCommandPaletteOpen]);

  useEffect(() => {
    if (!isCommandPaletteOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1 >= filtered.length ? 0 : prev + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 < 0 ? filtered.length - 1 : prev - 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filtered[selectedIndex]) {
          filtered[selectedIndex].action();
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isCommandPaletteOpen, filtered, selectedIndex]);

  if (!isCommandPaletteOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-start justify-center pt-24 sm:pt-28 bg-black/50 backdrop-blur-xs animate-in fade-in-50 duration-150"
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-card border border-border/80 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border/60 bg-secondary/20">
          <Search className="h-4 w-4 text-blue-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Tell me what you want to do (Alt+Q)..."
            className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-hidden"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <span className="text-[10px] uppercase font-bold text-muted-foreground/80 px-1.5 py-0.5 rounded bg-secondary border border-border/40">
            Esc
          </span>
        </div>

        {/* Results List */}
        <div className="max-h-80 overflow-y-auto p-1.5 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              No matching features or commands found
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={cmd.id}
                  onClick={() => {
                    cmd.action();
                    onClose();
                  }}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer select-none ${
                    isSelected
                      ? 'bg-blue-600 text-white font-medium'
                      : 'hover:bg-secondary text-foreground'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`p-1.5 rounded-lg ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-secondary text-muted-foreground'
                      }`}
                    >
                      {cmd.icon}
                    </div>
                    <div className="flex flex-col">
                      <span className="font-semibold">{cmd.name}</span>
                      <span
                        className={`text-[10px] ${
                          isSelected ? 'text-white/80' : 'text-muted-foreground'
                        }`}
                      >
                        {cmd.category}
                      </span>
                    </div>
                  </div>
                  {cmd.shortcut && (
                    <span
                      className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-secondary/70 text-muted-foreground border border-border/50'
                      }`}
                    >
                      {cmd.shortcut}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-4 py-2 border-t border-border/40 bg-secondary/10 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Navigate with &uarr; &darr;, press Enter to run</span>
          <span>WPS Smart Search</span>
        </div>
      </div>
    </div>
  );
};
