import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  X,
  Search,
  Copy,
  Check,
  Share2,
  Keyboard,
  Eye,
  BarChart2,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterFormsStore } from '../stores/useMasterFormsStore';
import { toast } from 'sonner';

export const MasterFormsModals: React.FC = () => {
  const {
    tabs,
    activeTabId,
    isShareModalOpen,
    setIsShareModalOpen,
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    setModeView,
    addField,
    addSampleResponse,
  } = useMasterFormsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const [cmdQuery, setCmdQuery] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/canvas/forms?formId=${currentTab?.id || 'demo'}`
      : 'https://mastercloud.local/canvas/forms';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'q') {
        e.preventDefault();
        setIsCommandPaletteOpen(!isCommandPaletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isCommandPaletteOpen, setIsCommandPaletteOpen]);

  const commands = [
    { label: 'Preview Fillable Form', icon: Eye, action: () => setModeView('preview') },
    { label: 'View Responses & Analytics', icon: BarChart2, action: () => setModeView('responses') },
    { label: 'Add Multiple Choice Question', icon: Plus, action: () => addField('multiple-choice') },
    { label: 'Add Star Rating Question', icon: Plus, action: () => addField('rating') },
    { label: 'Add NPS (0–10) Scale', icon: Plus, action: () => addField('nps') },
    { label: 'Share / Collect Form QR Link', icon: Share2, action: () => setIsShareModalOpen(true) },
    { label: 'Generate Sample Respondent Entry', icon: Plus, action: addSampleResponse },
  ];

  return (
    <>
      {/* 1. COLLECT RESPONSES & QR SHARE MODAL */}
      {isShareModalOpen && currentTab && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Share2 className="h-4 w-4 text-[#7c3aed]" /> Collect Responses — {currentTab.title}
              </h3>
              <button onClick={() => setIsShareModalOpen(false)} className="p-1 rounded-lg hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col items-center p-4 rounded-xl bg-white border border-border">
              <QRCodeSVG value={shareUrl} size={140} />
              <span className="text-[11px] font-semibold text-slate-600 mt-2">
                Scan QR Code to Open Form Responder
              </span>
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="font-semibold block">Direct Responder URL</label>
              <div className="flex gap-1.5">
                <input
                  readOnly
                  value={shareUrl}
                  className="flex-1 h-8 px-2.5 rounded-lg border border-border bg-secondary/40 font-mono text-[11px]"
                />
                <Button
                  size="sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(shareUrl);
                    setCopiedLink(true);
                    toast.success('Copied responder link');
                    setTimeout(() => setCopiedLink(false), 1800);
                  }}
                  className="h-8 bg-[#7c3aed] hover:bg-[#6d28d9] text-white gap-1"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. COMMAND PALETTE (Alt+Q) */}
      {isCommandPaletteOpen && (
        <div
          onClick={() => setIsCommandPaletteOpen(false)}
          className="fixed inset-0 z-[100] flex items-start justify-center pt-20 bg-black/50 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl overflow-hidden text-foreground"
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border/60">
              <Search className="h-4 w-4 text-[#7c3aed]" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Tell Master Forms what to do..."
                className="flex-1 bg-transparent text-sm outline-none"
              />
              <button onClick={() => setIsCommandPaletteOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {commands
                .filter((c) => c.label.toLowerCase().includes(cmdQuery.toLowerCase()))
                .map((cmd, i) => {
                  const Icon = cmd.icon;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setIsCommandPaletteOpen(false);
                        cmd.action();
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-secondary text-left text-xs font-medium cursor-pointer"
                    >
                      <Icon className="h-4 w-4 text-[#7c3aed]" />
                      <span>{cmd.label}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* 3. SHORTCUTS MODAL */}
      {isShortcutsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-3">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-[#7c3aed]" /> Master Forms Shortcuts
              </h3>
              <button onClick={() => setIsShortcutsOpen(false)} className="p-1 rounded-lg hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['Ctrl + S', 'Save Form Structure & Responses'],
                ['Ctrl + Z / Ctrl + Y', 'Undo / Redo Question Edit'],
                ['Alt + Q', 'Open Form Command Palette'],
                ['Ctrl + P', 'Toggle Live Fillable Preview'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between py-1 border-b border-border/40 last:border-0">
                  <span className="text-muted-foreground">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-secondary font-mono font-bold text-[10.5px]">{k}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
