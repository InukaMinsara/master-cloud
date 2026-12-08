import React from 'react';
import { Clock, ShieldCheck, HardDrive, CheckCircle2, History } from 'lucide-react';
import { CanvasDocumentItem } from '../types';
import { formatDistanceToNow } from 'date-fns';

interface Props {
  documents: CanvasDocumentItem[];
}

export const MasterCanvasActivityFeed: React.FC<Props> = ({ documents }) => {
  const recentDocs = [...documents]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 5);

  return (
    <div className="rounded-2xl border border-border/80 bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
          <History className="h-4 w-4 text-blue-500" /> Recent Activity & Storage
        </h3>
        <span className="text-[10px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Cloud Synced
        </span>
      </div>

      {/* Cloud Drive Status Card */}
      <div className="p-3.5 rounded-xl bg-secondary/50 border border-border/60 flex items-center gap-3">
        <div className="h-9 w-9 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
          <HardDrive className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-foreground">10 TB Master Cloud Drive</span>
            <span className="text-muted-foreground">{documents.length} Docs Stored</span>
          </div>
          <div className="w-full bg-border/80 rounded-full h-1.5 mt-2 overflow-hidden">
            <div className="bg-gradient-to-r from-blue-500 to-indigo-500 h-full w-[1.2%]" />
          </div>
        </div>
      </div>

      {/* Activity Timeline */}
      <div className="space-y-3 pt-1">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
          Document Timeline
        </span>
        {recentDocs.length === 0 ? (
          <p className="text-xs text-muted-foreground italic">No recent document actions logged.</p>
        ) : (
          <div className="space-y-2.5">
            {recentDocs.map((doc) => (
              <div key={doc.id} className="flex items-start gap-2.5 text-xs">
                <div className="h-2 w-2 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <span className="font-medium text-foreground truncate block">
                    {doc.title}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    Saved {formatDistanceToNow(new Date(doc.updatedAt), { addSuffix: true })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Security Shield Callout */}
      <div className="pt-2 border-t border-border/40 flex items-center gap-2 text-[11px] text-muted-foreground">
        <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
        <span>End-to-end encrypted &amp; versioned across Master Cloud storage</span>
      </div>
    </div>
  );
};
