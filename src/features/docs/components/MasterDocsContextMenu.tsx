import React, { useEffect, useState, useRef } from 'react';
import {
  Scissors,
  Copy,
  Clipboard,
  Bold,
  Italic,
  Underline,
  Type,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Link2,
  Image as ImageIcon,
  MessageSquarePlus,
  RemoveFormatting,
  BarChart2,
  Table as TableIcon,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Trash2,
  Palette,
  Sparkles,
} from 'lucide-react';
import { EditorEngine } from '../editorEngine';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { toast } from 'sonner';

interface ContextMenuState {
  isOpen: boolean;
  x: number;
  y: number;
  isInsideTable: boolean;
  selectedCell: HTMLTableCellElement | null;
  hasSelection: boolean;
}

export const MasterDocsContextMenu: React.FC = () => {
  const [menu, setMenu] = useState<ContextMenuState>({
    isOpen: false,
    x: 0,
    y: 0,
    isInsideTable: false,
    selectedCell: null,
    hasSelection: false,
  });

  const menuRef = useRef<HTMLDivElement>(null);

  const {
    setIsFontModalOpen,
    setIsInsertLinkOpen,
    setIsInsertImageOpen,
    setIsWordCountOpen,
    addComment,
    activeTable,
  } = useMasterDocsStore();

  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const editor = target.closest('.master-docs-page-canvas [contenteditable]');

      if (!editor) {
        setMenu((prev) => (prev.isOpen ? { ...prev, isOpen: false } : prev));
        return;
      }

      e.preventDefault();
      EditorEngine.saveSelection();

      const sel = window.getSelection();
      const hasText = Boolean(sel && !sel.isCollapsed && sel.toString().trim().length > 0);

      const cell = target.closest('td, th') as HTMLTableCellElement | null;

      // Viewport bounds clamping (menu is ~260px wide, ~440px max high)
      const menuW = 260;
      const menuH = cell ? 460 : 380;
      const posX = Math.min(e.clientX, window.innerWidth - menuW - 16);
      const posY = Math.min(e.clientY, window.innerHeight - menuH - 16);

      setMenu({
        isOpen: true,
        x: Math.max(12, posX),
        y: Math.max(12, posY),
        isInsideTable: Boolean(cell),
        selectedCell: cell,
        hasSelection: hasText,
      });
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenu((prev) => (prev.isOpen ? { ...prev, isOpen: false } : prev));
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu((prev) => (prev.isOpen ? { ...prev, isOpen: false } : prev));
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const closeMenu = () => {
    setMenu((prev) => ({ ...prev, isOpen: false }));
  };

  const handleCut = async () => {
    EditorEngine.restoreSelection();
    document.execCommand('cut');
    closeMenu();
    toast.success('Cut to clipboard');
  };

  const handleCopy = async () => {
    EditorEngine.restoreSelection();
    document.execCommand('copy');
    closeMenu();
    toast.success('Copied to clipboard');
  };

  const handlePaste = async () => {
    EditorEngine.restoreSelection();
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        EditorEngine.execCommand('insertText', text);
        toast.success('Pasted from clipboard');
      }
    } catch {
      document.execCommand('paste');
    }
    closeMenu();
  };

  if (!menu.isOpen) return null;

  return (
    <div
      ref={menuRef}
      style={{
        position: 'fixed',
        left: `${menu.x}px`,
        top: `${menu.y}px`,
        zIndex: 60,
      }}
      className="w-64 max-h-[calc(100vh-32px)] overflow-y-auto rounded-xl bg-card/95 backdrop-blur-xl border border-border/80 shadow-2xl text-foreground text-xs p-1 select-none animate-in fade-in-50 zoom-in-95 duration-100"
    >
      {/* 1. Quick Mini Formatting Strip */}
      <div className="flex items-center justify-between p-1 bg-secondary/40 rounded-lg mb-1 border border-border/50">
        <button
          onClick={() => {
            EditorEngine.restoreSelection();
            EditorEngine.execCommand('bold');
            closeMenu();
          }}
          className="p-1 rounded hover:bg-secondary text-foreground font-bold"
          title="Bold (Ctrl+B)"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => {
            EditorEngine.restoreSelection();
            EditorEngine.execCommand('italic');
            closeMenu();
          }}
          className="p-1 rounded hover:bg-secondary text-foreground italic"
          title="Italic (Ctrl+I)"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => {
            EditorEngine.restoreSelection();
            EditorEngine.execCommand('underline');
            closeMenu();
          }}
          className="p-1 rounded hover:bg-secondary text-foreground underline"
          title="Underline (Ctrl+U)"
        >
          <Underline className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => {
            EditorEngine.restoreSelection();
            EditorEngine.execCommand('justifyLeft');
            closeMenu();
          }}
          className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
          title="Align Left"
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => {
            EditorEngine.restoreSelection();
            EditorEngine.execCommand('justifyCenter');
            closeMenu();
          }}
          className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
          title="Align Center"
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => {
            EditorEngine.restoreSelection();
            EditorEngine.execCommand('insertUnorderedList');
            closeMenu();
          }}
          className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground"
          title="Bullets"
        >
          <List className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 2. Clipboard Group */}
      <div className="space-y-0.5">
        <button
          onClick={handleCut}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Scissors className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Cut</span>
          </div>
          <span className="text-[10px] text-muted-foreground font-mono">Ctrl+X</span>
        </button>

        <button
          onClick={handleCopy}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Copy</span>
          </div>
          <span className="text-[10px] text-muted-foreground font-mono">Ctrl+C</span>
        </button>

        <button
          onClick={handlePaste}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Clipboard className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Paste</span>
          </div>
          <span className="text-[10px] text-muted-foreground font-mono">Ctrl+V</span>
        </button>
      </div>

      <div className="h-px bg-border/60 my-1" />

      {/* 3. Typography & Styling */}
      <div className="space-y-0.5">
        <button
          onClick={() => {
            closeMenu();
            setIsFontModalOpen(true);
          }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Type className="h-3.5 w-3.5 text-blue-500" />
            <span>Font Properties...</span>
          </div>
          <span className="text-[10px] text-muted-foreground font-mono">Ctrl+D</span>
        </button>

        <button
          onClick={() => {
            EditorEngine.restoreSelection();
            EditorEngine.execCommand('removeFormat');
            closeMenu();
            toast.success('Cleared formatting');
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
        >
          <RemoveFormatting className="h-3.5 w-3.5 text-muted-foreground" />
          <span>Clear Formatting</span>
        </button>
      </div>

      {/* 4. Table Context Actions (if inside a Table) */}
      {menu.isInsideTable && (
        <>
          <div className="h-px bg-border/60 my-1" />
          <div className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Table Tools
          </div>
          <div className="space-y-0.5">
            <button
              onClick={() => {
                if (menu.selectedCell) {
                  EditorEngine.addTableRowAbove(menu.selectedCell);
                  toast.success('Inserted row above');
                }
                closeMenu();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
            >
              <ArrowUp className="h-3.5 w-3.5 text-primary" />
              <span>Insert Row Above</span>
            </button>
            <button
              onClick={() => {
                if (menu.selectedCell) {
                  EditorEngine.addTableRowBelow(menu.selectedCell);
                  toast.success('Inserted row below');
                }
                closeMenu();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
            >
              <ArrowDown className="h-3.5 w-3.5 text-primary" />
              <span>Insert Row Below</span>
            </button>
            <button
              onClick={() => {
                if (menu.selectedCell) {
                  EditorEngine.addTableColumnLeft(menu.selectedCell);
                  toast.success('Inserted column left');
                }
                closeMenu();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-primary" />
              <span>Insert Column Left</span>
            </button>
            <button
              onClick={() => {
                if (menu.selectedCell) {
                  EditorEngine.addTableColumnRight(menu.selectedCell);
                  toast.success('Inserted column right');
                }
                closeMenu();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
            >
              <ArrowRight className="h-3.5 w-3.5 text-primary" />
              <span>Insert Column Right</span>
            </button>
            <button
              onClick={() => {
                if (menu.selectedCell) {
                  EditorEngine.deleteTableRow(menu.selectedCell);
                  toast.success('Deleted row');
                }
                closeMenu();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-rose-500/10 text-rose-500 transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Row</span>
            </button>
            <button
              onClick={() => {
                if (menu.selectedCell) {
                  EditorEngine.deleteTableColumn(menu.selectedCell);
                  toast.success('Deleted column');
                }
                closeMenu();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-rose-500/10 text-rose-500 transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Column</span>
            </button>
          </div>
        </>
      )}

      <div className="h-px bg-border/60 my-1" />

      {/* 5. Insertions & Collaboration */}
      <div className="space-y-0.5">
        <button
          onClick={() => {
            closeMenu();
            setIsInsertLinkOpen(true);
          }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Link2 className="h-3.5 w-3.5 text-indigo-500" />
            <span>Hyperlink...</span>
          </div>
          <span className="text-[10px] text-muted-foreground font-mono">Ctrl+K</span>
        </button>

        <button
          onClick={() => {
            closeMenu();
            setIsInsertImageOpen(true);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
        >
          <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />
          <span>Insert Picture...</span>
        </button>

        <button
          onClick={() => {
            const sel = window.getSelection()?.toString() || 'Selected text';
            addComment(sel, '');
            closeMenu();
          }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="h-3.5 w-3.5 text-amber-500" />
            <span>Add Comment</span>
          </div>
          <span className="text-[10px] text-muted-foreground font-mono">Ctrl+Alt+M</span>
        </button>

        <button
          onClick={() => {
            closeMenu();
            setIsWordCountOpen(true);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-secondary/80 text-foreground transition-colors cursor-pointer"
        >
          <BarChart2 className="h-3.5 w-3.5 text-muted-foreground" />
          <span>Word Count Statistics</span>
        </button>
      </div>
    </div>
  );
};
