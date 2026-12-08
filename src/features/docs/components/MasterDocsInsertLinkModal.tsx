import React, { useState } from 'react';
import { Link2, X, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { EditorEngine } from '../editorEngine';
import { toast } from 'sonner';

export const MasterDocsInsertLinkModal: React.FC = () => {
  const { isInsertLinkOpen, setIsInsertLinkOpen } = useMasterDocsStore();
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');

  if (!isInsertLinkOpen) return null;

  const handleInsert = () => {
    if (!url.trim()) {
      toast.error('Please enter a target URL');
      return;
    }
    EditorEngine.insertLink(url.trim(), text.trim() || undefined);
    setIsInsertLinkOpen(false);
    setUrl('');
    setText('');
    toast.success('Link inserted');
  };

  const handleUnlink = () => {
    EditorEngine.execCommand('unlink');
    setIsInsertLinkOpen(false);
    toast.info('Link removed');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
              <Link2 className="h-4 w-4" />
            </div>
            <h3 className="font-bold text-sm">Hyperlink</h3>
          </div>
          <button
            onClick={() => setIsInsertLinkOpen(false)}
            className="p-1 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-foreground block mb-1">Display Text (optional)</label>
            <Input
              placeholder="e.g. Master Cloud Documentation"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="text-xs"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-foreground block mb-1">Target Web URL</label>
            <Input
              placeholder="https://mastercloud.io"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="text-xs"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-border/60">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleUnlink}
            className="text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
          >
            Remove Link
          </Button>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsInsertLinkOpen(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleInsert}
              className="text-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              Apply Link
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
