import React, { useEffect, useCallback } from 'react';
import { Search, Replace, ChevronDown, ChevronUp, X, CheckCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { toast } from 'sonner';

function getEditorElement(): HTMLElement | null {
  return document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
}

function clearFindHighlights(editor: HTMLElement | null) {
  if (!editor) return;
  const highlights = editor.querySelectorAll('span.master-docs-find-match, span.master-docs-find-active');
  if (highlights.length === 0) return;
  highlights.forEach((span) => {
    const parent = span.parentNode;
    if (parent) {
      while (span.firstChild) {
        parent.insertBefore(span.firstChild, span);
      }
      parent.removeChild(span);
    }
  });
  editor.normalize();
}

export const MasterDocsFindReplaceModal: React.FC = () => {
  const { findReplace, setFindReplace, tabs, activeTabId, updateContent } = useMasterDocsStore();
  const currentTab = tabs.find((t) => t.id === activeTabId);

  const highlightMatches = useCallback(
    (query: string, matchCase: boolean, matchWholeWord: boolean, targetIndex: number): number => {
      const editor = getEditorElement();
      if (!editor) return 0;

      clearFindHighlights(editor);
      if (!query.trim()) return 0;

      const flags = matchCase ? 'g' : 'gi';
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = matchWholeWord ? `\\b${escaped}\\b` : escaped;

      let regex: RegExp;
      try {
        regex = new RegExp(pattern, flags);
      } catch {
        return 0;
      }

      const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      let n: Node | null;
      while ((n = walker.nextNode())) {
        if (n.textContent && n.textContent.trim().length > 0) {
          nodes.push(n as Text);
        }
      }

      const occurrences: { node: Text; start: number; end: number }[] = [];
      nodes.forEach((textNode) => {
        const text = textNode.textContent || '';
        regex.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = regex.exec(text)) !== null) {
          if (m[0].length === 0) break;
          occurrences.push({ node: textNode, start: m.index, end: m.index + m[0].length });
        }
      });

      const total = occurrences.length;
      if (total === 0) return 0;

      const clampedTarget = Math.min(Math.max(1, targetIndex), total);
      let activeSpan: HTMLElement | null = null;

      // Wrap occurrences in reverse order so node offsets stay intact
      for (let i = occurrences.length - 1; i >= 0; i--) {
        const occ = occurrences[i];
        try {
          const range = document.createRange();
          range.setStart(occ.node, occ.start);
          range.setEnd(occ.node, occ.end);

          const span = document.createElement('span');
          const isCurrent = i + 1 === clampedTarget;
          span.className = isCurrent ? 'master-docs-find-active' : 'master-docs-find-match';
          range.surroundContents(span);
          if (isCurrent) activeSpan = span;
        } catch {
          // Ignore partial range boundary anomalies
        }
      }

      if (activeSpan) {
        (activeSpan as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      return total;
    },
    []
  );

  // Clean up highlights on close or unmount
  useEffect(() => {
    if (!findReplace.isOpen) {
      clearFindHighlights(getEditorElement());
    }
    return () => {
      clearFindHighlights(getEditorElement());
    };
  }, [findReplace.isOpen]);

  if (!findReplace.isOpen || !currentTab) return null;

  const handleSearch = (query: string, matchCase = findReplace.matchCase, matchWholeWord = findReplace.matchWholeWord) => {
    const total = highlightMatches(query, matchCase, matchWholeWord, 1);
    setFindReplace({
      searchQuery: query,
      totalMatches: total,
      currentIndex: total > 0 ? 1 : 0,
    });
  };

  const handleNext = () => {
    if (findReplace.totalMatches <= 0) return;
    const next = findReplace.currentIndex >= findReplace.totalMatches ? 1 : findReplace.currentIndex + 1;
    highlightMatches(findReplace.searchQuery, findReplace.matchCase, findReplace.matchWholeWord, next);
    setFindReplace({ currentIndex: next });
  };

  const handlePrev = () => {
    if (findReplace.totalMatches <= 0) return;
    const prev = findReplace.currentIndex <= 1 ? findReplace.totalMatches : findReplace.currentIndex - 1;
    highlightMatches(findReplace.searchQuery, findReplace.matchCase, findReplace.matchWholeWord, prev);
    setFindReplace({ currentIndex: prev });
  };

  const handleReplace = () => {
    const editor = getEditorElement();
    if (!editor || !findReplace.searchQuery || findReplace.totalMatches === 0) return;

    const activeSpan =
      editor.querySelector('span.master-docs-find-active') ||
      editor.querySelector('span.master-docs-find-match');

    if (activeSpan) {
      activeSpan.replaceWith(document.createTextNode(findReplace.replaceText));
      clearFindHighlights(editor);
      updateContent(editor.innerHTML);
      const nextTotal = highlightMatches(
        findReplace.searchQuery,
        findReplace.matchCase,
        findReplace.matchWholeWord,
        findReplace.currentIndex
      );
      setFindReplace({
        totalMatches: nextTotal,
        currentIndex: nextTotal > 0 ? Math.min(findReplace.currentIndex, nextTotal) : 0,
      });
      toast.success('Replaced occurrence');
    }
  };

  const handleReplaceAll = () => {
    const editor = getEditorElement();
    if (!editor || !findReplace.searchQuery || findReplace.totalMatches === 0) return;

    const spans = editor.querySelectorAll('span.master-docs-find-match, span.master-docs-find-active');
    const count = spans.length;
    spans.forEach((span) => {
      span.replaceWith(document.createTextNode(findReplace.replaceText));
    });
    editor.normalize();
    updateContent(editor.innerHTML);
    setFindReplace({ totalMatches: 0, currentIndex: 0 });
    toast.success(`Replaced ${count} occurrences`);
  };

  const handleClose = () => {
    clearFindHighlights(getEditorElement());
    setFindReplace({ isOpen: false });
  };

  return (
    <div className="fixed top-28 right-6 z-50 w-80 rounded-2xl bg-card/95 backdrop-blur-md border border-border shadow-2xl p-4 text-foreground space-y-3 animate-in slide-in-from-top-4 duration-150">
      <div className="flex items-center justify-between border-b border-border/60 pb-2">
        <span className="text-xs font-bold flex items-center gap-1.5 text-foreground">
          <Search className="h-3.5 w-3.5 text-blue-500" /> Find and Replace
        </span>
        <button
          type="button"
          onClick={handleClose}
          className="p-1 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Find Input */}
      <div className="space-y-1">
        <div className="relative">
          <Input
            placeholder="Find in document..."
            value={findReplace.searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleNext();
              if (e.key === 'Escape') handleClose();
            }}
            className="h-8 text-xs pr-16"
            autoFocus
          />
          {findReplace.searchQuery.trim() && (
            <span className="absolute right-2 top-2 text-[10px] font-semibold text-muted-foreground">
              {findReplace.totalMatches > 0 ? `${findReplace.currentIndex} of ${findReplace.totalMatches}` : '0 found'}
            </span>
          )}
        </div>
      </div>

      {/* Replace Input */}
      <div className="space-y-1">
        <Input
          placeholder="Replace with..."
          value={findReplace.replaceText}
          onChange={(e) => setFindReplace({ replaceText: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Escape') handleClose();
          }}
          className="h-8 text-xs"
        />
      </div>

      {/* Match Options */}
      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={findReplace.matchCase}
            onChange={(e) => {
              const checked = e.target.checked;
              setFindReplace({ matchCase: checked });
              handleSearch(findReplace.searchQuery, checked, findReplace.matchWholeWord);
            }}
            className="rounded text-blue-600 focus:ring-0 h-3 w-3"
          />
          Match Case
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={findReplace.matchWholeWord}
            onChange={(e) => {
              const checked = e.target.checked;
              setFindReplace({ matchWholeWord: checked });
              handleSearch(findReplace.searchQuery, findReplace.matchCase, checked);
            }}
            className="rounded text-blue-600 focus:ring-0 h-3 w-3"
          />
          Whole Word
        </label>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between pt-1 border-t border-border/60">
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={handlePrev}
            disabled={findReplace.totalMatches <= 0}
            className="h-7 w-7 p-0"
            title="Previous match"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={handleNext}
            disabled={findReplace.totalMatches <= 0}
            className="h-7 w-7 p-0"
            title="Next match"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={handleReplace}
            disabled={findReplace.totalMatches === 0}
            className="h-7 text-xs px-2 gap-1"
          >
            <Replace className="h-3 w-3" />
            <span>Replace</span>
          </Button>
          <Button
            size="sm"
            variant="default"
            onClick={handleReplaceAll}
            disabled={findReplace.totalMatches === 0}
            className="h-7 text-xs px-2.5 bg-blue-600 hover:bg-blue-700 text-white gap-1"
          >
            <CheckCheck className="h-3 w-3" />
            <span>All</span>
          </Button>
        </div>
      </div>
    </div>
  );
};
