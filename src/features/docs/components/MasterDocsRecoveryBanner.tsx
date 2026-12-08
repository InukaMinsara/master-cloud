import React from 'react';
import { AlertCircle, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';

interface Props {
  tabId: string;
}

export const MasterDocsRecoveryBanner: React.FC<Props> = ({ tabId }) => {
  const { recoveredDrafts, restoreRecoveredDraft, discardRecoveredDraft } = useMasterDocsStore();
  const draft = recoveredDrafts[tabId];

  if (!draft) return null;

  const timeFormatted = new Date(draft.savedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 flex items-center justify-between text-xs text-amber-900 dark:text-amber-200 animate-in fade-in duration-200">
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
        <span>
          <strong>Autosave Recovery:</strong> An unsaved working draft was restored from your previous session (at {timeFormatted}).
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="default"
          onClick={() => restoreRecoveredDraft(tabId)}
          className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white gap-1 px-2.5"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Restore Draft</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => discardRecoveredDraft(tabId)}
          className="h-7 text-xs text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 px-2"
        >
          <X className="h-3.5 w-3.5" />
          <span>Discard</span>
        </Button>
      </div>
    </div>
  );
};
