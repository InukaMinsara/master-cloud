import React from 'react';
import { X, Keyboard, Command } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';

export const MasterDocsShortcutsModal: React.FC = () => {
  const { isKeyboardShortcutsOpen, setIsKeyboardShortcutsOpen } = useMasterDocsStore();

  if (!isKeyboardShortcutsOpen) return null;

  const SHORTCUTS = [
    { cat: 'Formatting', items: [
      { key: 'Ctrl + B', desc: 'Bold text' },
      { key: 'Ctrl + I', desc: 'Italic text' },
      { key: 'Ctrl + U', desc: 'Underline text' },
      { key: 'Ctrl + L', desc: 'Align left' },
      { key: 'Ctrl + E', desc: 'Align center' },
      { key: 'Ctrl + R', desc: 'Align right' },
      { key: 'Ctrl + J', desc: 'Justify' },
    ]},
    { cat: 'Editing & History', items: [
      { key: 'Ctrl + Z', desc: 'Undo' },
      { key: 'Ctrl + Y', desc: 'Redo (or Ctrl+Shift+Z)' },
      { key: 'Ctrl + S', desc: 'Save to Master Cloud' },
      { key: 'Ctrl + F', desc: 'Find & Replace' },
      { key: 'Ctrl + K', desc: 'Insert Hyperlink' },
      { key: 'Ctrl + P', desc: 'Print Document' },
    ]},
    { cat: 'Navigation & Indents', items: [
      { key: 'Tab', desc: 'Indent paragraph / next table cell' },
      { key: 'Shift + Tab', desc: 'Outdent paragraph / previous table cell' },
      { key: 'Esc', desc: 'Exit Backstage view / dismiss modal' },
    ]}
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs animate-in fade-in-50 duration-150 select-none">
      <div className="w-full max-w-lg rounded-xl border border-border bg-card shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border/60 bg-secondary/30">
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded-md bg-blue-500/10 text-blue-600 flex items-center justify-center">
              <Keyboard className="h-3.5 w-3.5" />
            </div>
            <h3 className="font-bold text-xs text-foreground">Keyboard Shortcuts</h3>
          </div>
          <button
            onClick={() => setIsKeyboardShortcutsOpen(false)}
            className="p-1 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 max-h-[60vh] overflow-y-auto space-y-4 text-xs">
          {SHORTCUTS.map((group) => (
            <div key={group.cat} className="space-y-1.5">
              <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider block">
                {group.cat}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {group.items.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between p-2 rounded-lg bg-secondary/40 border border-border/50 text-xs"
                  >
                    <span className="text-muted-foreground">{item.desc}</span>
                    <kbd className="px-2 py-0.5 rounded-md bg-card border border-border font-mono font-semibold text-[10px] text-foreground shadow-xs">
                      {item.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-secondary/30 border-t border-border/60 flex justify-end">
          <Button
            size="sm"
            onClick={() => setIsKeyboardShortcutsOpen(false)}
            className="h-8 text-xs px-4 bg-[#185abd] text-white hover:bg-[#124b9f]"
          >
            Got it
          </Button>
        </div>
      </div>
    </div>
  );
};
