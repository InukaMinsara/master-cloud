import React, { useState, useRef, useEffect } from 'react';
import {
  MessageSquare,
  History,
  Check,
  X,
  Reply,
  Trash2,
  CheckCheck,
  XCircle,
  Plus,
  Send,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';

export const MasterDocsCommentsSidebar: React.FC = () => {
  const {
    showCommentsSidebar,
    toggleCommentsSidebar,
    pendingCommentSelection,
    setPendingCommentSelection,
    tabs,
    activeTabId,
    trackChangesEnabled,
    toggleTrackChanges,
    addComment,
    replyComment,
    resolveComment,
    deleteComment,
    acceptTrackedChange,
    rejectTrackedChange,
    acceptAllChanges,
    rejectAllChanges,
  } = useMasterDocsStore();

  const [activeTab, setActiveTab] = useState<'comments' | 'changes'>('comments');
  const [newCommentText, setNewCommentText] = useState('');
  const [replyTextMap, setReplyTextMap] = useState<Record<string, string>>({});
  const commentInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pendingCommentSelection && showCommentsSidebar) {
      setActiveTab('comments');
      setTimeout(() => commentInputRef.current?.focus(), 60);
    }
  }, [pendingCommentSelection, showCommentsSidebar]);

  const currentTab = tabs.find((t) => t.id === activeTabId);

  if (!showCommentsSidebar || !currentTab) return null;

  const handleAddCommentSubmit = () => {
    if (!newCommentText.trim()) return;
    const sel = pendingCommentSelection || window.getSelection()?.toString()?.trim();
    addComment(sel || 'Document comment', newCommentText.trim());
    setNewCommentText('');
    setPendingCommentSelection(null);
  };

  const handleReplySubmit = (commentId: string) => {
    const text = replyTextMap[commentId];
    if (!text || !text.trim()) return;
    replyComment(commentId, text.trim());
    setReplyTextMap({ ...replyTextMap, [commentId]: '' });
  };

  return (
    <aside className="w-80 border-l border-border bg-card/90 backdrop-blur-md flex flex-col h-full select-none shrink-0 animate-in slide-in-from-right-4 duration-150 z-20">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border/60">
        <span className="text-xs font-bold text-foreground flex items-center gap-2">
          {activeTab === 'comments' ? (
            <MessageSquare className="h-4 w-4 text-blue-500" />
          ) : (
            <History className="h-4 w-4 text-emerald-500" />
          )}
          <span>Review Workspace</span>
        </span>
        <button
          onClick={toggleCommentsSidebar}
          className="p-1 rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
          title="Close Review Pane"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border/40 bg-secondary/30 text-xs">
        <button
          onClick={() => setActiveTab('comments')}
          className={`flex-1 py-1.5 font-medium border-b-2 transition-colors ${
            activeTab === 'comments'
              ? 'border-primary text-foreground font-semibold bg-card'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Comments ({currentTab.comments.length})
        </button>
        <button
          onClick={() => setActiveTab('changes')}
          className={`flex-1 py-1.5 font-medium border-b-2 transition-colors ${
            activeTab === 'changes'
              ? 'border-primary text-foreground font-semibold bg-card'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Track Changes ({currentTab.trackedChanges.length})
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {activeTab === 'comments' ? (
          <>
            {/* New Comment Box */}
            <div className="p-3 rounded-xl border border-border bg-secondary/40 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground block">
                  Add Comment to Selection
                </span>
                {pendingCommentSelection && (
                  <button
                    type="button"
                    onClick={() => setPendingCommentSelection(null)}
                    className="text-[10px] text-muted-foreground hover:text-foreground"
                  >
                    Clear quote
                  </button>
                )}
              </div>
              {pendingCommentSelection && (
                <div className="p-1.5 rounded bg-blue-500/10 border-l-2 border-blue-500 text-[11px] italic text-foreground truncate">
                  &ldquo;{pendingCommentSelection}&rdquo;
                </div>
              )}
              <Input
                ref={commentInputRef}
                placeholder="Type your feedback..."
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddCommentSubmit();
                }}
                className="text-xs h-8"
              />
              <Button
                variant="default"
                size="sm"
                onClick={handleAddCommentSubmit}
                disabled={!newCommentText.trim()}
                className="w-full text-xs h-7 bg-blue-600 hover:bg-blue-700 text-white gap-1"
              >
                <Plus className="h-3 w-3" />
                <span>Post Comment</span>
              </Button>
            </div>

            {/* Comment Threads */}
            {currentTab.comments.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground italic pt-4">
                No comments on this document.
              </p>
            ) : (
              currentTab.comments.map((cmt) => (
                <div
                  key={cmt.id}
                  className={`p-3 rounded-xl border transition-colors space-y-2 text-xs ${
                    cmt.resolved
                      ? 'border-border/60 bg-secondary/20 opacity-70'
                      : 'border-border bg-card shadow-xs'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground">{cmt.author}</span>
                    <span className="text-[10px] text-muted-foreground">{cmt.createdAt}</span>
                  </div>

                  {/* Quoted selected text */}
                  <div className="p-1.5 rounded-md bg-secondary/50 border-l-2 border-blue-500 text-[11px] text-muted-foreground italic truncate">
                    &ldquo;{cmt.selectedText}&rdquo;
                  </div>

                  <p className="text-foreground leading-relaxed">{cmt.comment}</p>

                  {/* Replies */}
                  {cmt.replies.length > 0 && (
                    <div className="space-y-1.5 pl-3 border-l border-border/60 pt-1">
                      {cmt.replies.map((rep) => (
                        <div key={rep.id} className="text-[11px] space-y-0.5">
                          <div className="flex items-center justify-between text-muted-foreground">
                            <span className="font-semibold text-foreground">{rep.author}</span>
                            <span>{rep.createdAt}</span>
                          </div>
                          <p className="text-foreground">{rep.text}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Reply Input */}
                  <div className="flex items-center gap-1.5 pt-1">
                    <Input
                      placeholder="Reply..."
                      value={replyTextMap[cmt.id] || ''}
                      onChange={(e) =>
                        setReplyTextMap({ ...replyTextMap, [cmt.id]: e.target.value })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleReplySubmit(cmt.id);
                      }}
                      className="text-xs h-7 flex-1"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleReplySubmit(cmt.id)}
                      className="h-7 w-7 p-0"
                    >
                      <Send className="h-3 w-3 text-blue-500" />
                    </Button>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-1 pt-1 border-t border-border/40 text-[11px]">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => resolveComment(cmt.id)}
                      className="h-6 text-[10px] px-2 text-muted-foreground hover:text-foreground"
                    >
                      {cmt.resolved ? 'Unresolve' : 'Resolve'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteComment(cmt.id)}
                      className="h-6 text-[10px] px-2 text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))
            )}
          </>
        ) : (
          /* Track Changes Tab */
          <div className="space-y-3">
            {/* Toggle Status Card */}
            <div className="p-3 rounded-xl border border-border bg-secondary/40 flex items-center justify-between">
              <div>
                <span className="font-bold text-xs text-foreground block">Track Changes</span>
                <span className="text-[11px] text-muted-foreground">
                  {trackChangesEnabled ? 'Logging revisions' : 'Tracking paused'}
                </span>
              </div>
              <Button
                variant={trackChangesEnabled ? 'default' : 'outline'}
                size="sm"
                onClick={toggleTrackChanges}
                className="text-xs h-7"
              >
                {trackChangesEnabled ? 'Enabled' : 'Disabled'}
              </Button>
            </div>

            {/* Bulk Accept / Reject Buttons */}
            {currentTab.trackedChanges.length > 0 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={acceptAllChanges}
                  className="flex-1 text-xs h-7 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10 gap-1"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Accept All
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={rejectAllChanges}
                  className="flex-1 text-xs h-7 text-rose-600 border-rose-500/30 hover:bg-rose-500/10 gap-1"
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject All
                </Button>
              </div>
            )}

            {/* List of Changes */}
            {currentTab.trackedChanges.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground italic pt-4">
                No pending tracked changes.
              </p>
            ) : (
              currentTab.trackedChanges.map((tc) => (
                <div key={tc.id} className="p-3 rounded-xl border border-border bg-card space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground">{tc.author}</span>
                    <span className="text-[10px] text-muted-foreground">{tc.timestamp}</span>
                  </div>
                  <div className="p-1.5 rounded-md bg-secondary/50 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                    + {tc.text}
                  </div>
                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => rejectTrackedChange(tc.id)}
                      className="h-6 text-[10px] px-2 text-rose-500 hover:text-rose-600 border-border"
                    >
                      Reject
                    </Button>
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => acceptTrackedChange(tc.id)}
                      className="h-6 text-[10px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      Accept
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
