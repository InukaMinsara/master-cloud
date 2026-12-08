import React, { useEffect, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignCenter,
  List,
  MessageSquarePlus,
  Palette,
} from 'lucide-react';
import { EditorEngine } from '../editorEngine';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';

export const MasterDocsMiniToolbar: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const {
    activeFormatting,
    setPendingCommentSelection,
    showCommentsSidebar,
    toggleCommentsSidebar,
  } = useMasterDocsStore();

  useEffect(() => {
    const handleMouseUp = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        setVisible(false);
        return;
      }

      const range = sel.getRangeAt(0);
      const container = range.commonAncestorContainer;
      const editor = (
        container.nodeType === Node.ELEMENT_NODE ? (container as Element) : container.parentElement
      )?.closest('.master-docs-page-canvas [contenteditable]');

      if (!editor) {
        setVisible(false);
        return;
      }

      const rect = range.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const clampedX = Math.max(12, Math.min(window.innerWidth - 310, rect.left + rect.width / 2 - 145));
        const clampedY = Math.max(12, rect.top - 48);
        setCoords({ x: clampedX, y: clampedY });
        setVisible(true);
      }
    };

    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setVisible(false);
      }
    };

    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('selectionchange', handleSelectionChange);

    return () => {
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, []);

  if (!visible) return null;

  const btnCls = (active?: boolean) =>
    `h-7 w-7 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
      active
        ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/40 font-bold'
        : 'hover:bg-secondary text-foreground'
    }`;

  return (
    <div
      style={{
        position: 'fixed',
        left: `${coords.x}px`,
        top: `${coords.y}px`,
        zIndex: 70,
      }}
      className="flex items-center gap-0.5 px-2 py-1 rounded-lg bg-card/95 backdrop-blur-md border border-border/90 shadow-2xl animate-in fade-in-50 zoom-in-95 duration-100 select-none text-foreground"
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        type="button"
        onClick={() => EditorEngine.execCommand('bold')}
        className={btnCls(activeFormatting.bold)}
        title="Bold (Ctrl+B)"
      >
        <Bold className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={() => EditorEngine.execCommand('italic')}
        className={btnCls(activeFormatting.italic)}
        title="Italic (Ctrl+I)"
      >
        <Italic className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={() => EditorEngine.execCommand('underline')}
        className={btnCls(activeFormatting.underline)}
        title="Underline (Ctrl+U)"
      >
        <Underline className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={() => EditorEngine.execCommand('strikeThrough')}
        className={btnCls(activeFormatting.strike)}
        title="Strikethrough"
      >
        <Strikethrough className="h-3.5 w-3.5" />
      </button>

      <div className="h-4 w-px bg-border/60 mx-1" />

      <button
        type="button"
        onClick={() => EditorEngine.execCommand('foreColor', '#2563eb')}
        className="h-7 w-7 rounded-md hover:bg-secondary flex flex-col items-center justify-center transition-colors cursor-pointer"
        title="Accent Blue Text"
      >
        <span className="text-xs font-bold leading-none">A</span>
        <div className="h-0.5 w-3 bg-blue-600 rounded-full mt-0.5" />
      </button>

      <button
        type="button"
        onClick={() => EditorEngine.execCommand('hiliteColor', '#fef08a')}
        className="h-7 w-7 rounded-md hover:bg-secondary flex flex-col items-center justify-center transition-colors cursor-pointer"
        title="Highlight Yellow"
      >
        <Palette className="h-3.5 w-3.5 text-amber-500" />
      </button>

      <div className="h-4 w-px bg-border/60 mx-1" />

      <button
        type="button"
        onClick={() => EditorEngine.execCommand('justifyCenter')}
        className={btnCls(activeFormatting.align === 'center')}
        title="Center"
      >
        <AlignCenter className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={() => EditorEngine.execCommand('insertUnorderedList')}
        className={btnCls(activeFormatting.unorderedList)}
        title="Bullets"
      >
        <List className="h-3.5 w-3.5" />
      </button>

      <div className="h-4 w-px bg-border/60 mx-1" />

      <button
        type="button"
        onClick={() => {
          const selText = window.getSelection()?.toString()?.trim() || 'Selected passage';
          setPendingCommentSelection(selText);
          if (!showCommentsSidebar) toggleCommentsSidebar();
          setVisible(false);
        }}
        className="h-7 px-2 rounded-md hover:bg-secondary flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 font-medium transition-colors cursor-pointer"
        title="Add Comment to Selection"
      >
        <MessageSquarePlus className="h-3.5 w-3.5" />
        <span className="text-[11px]">Comment</span>
      </button>
    </div>
  );
};
