import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckSquare,
  Cloud,
  Columns,
  Download,
  Eye,
  FileText,
  FolderPlus,
  Hash,
  PenLine,
  Pin,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '@/services/api';
import { useMasterDocsStore } from '@/features/docs/stores/useMasterDocsStore';
import {
  computeNoteStats,
  extractNoteHeadings,
  extractWikiLinks,
  filterAndSortNotes,
  noteMarkdownToHtml,
  parseMnoteJson,
  serializeMnoteJson,
} from '@/features/notes/notesEngine';
import { useMasterNotesStore } from '@/features/notes/stores/useMasterNotesStore';

const NOTE_EMOJIS = ['📝', '🚀', '💡', '🧠', '📅', '🎯', '📖', '⚡', '🌱', '🎨'];

export const MasterNotesPage: React.FC = () => {
  const navigate = useNavigate();
  const { noteId } = useParams<{ noteId?: string }>();
  const [searchParams] = useSearchParams();
  const fileId = searchParams.get('fileId') || (noteId && noteId !== 'new' ? noteId : null);

  const {
    bundle,
    activeNoteId,
    filterNotebookId,
    filterTag,
    searchQuery,
    viewMode,
    aiSummaryResult,
    isAiBusy,
    isSaving,
    toastMessage,
    setActiveNoteId,
    setFilterNotebookId,
    setFilterTag,
    setSearchQuery,
    setViewMode,
    setToastMessage,
    clearAiSummary,
    createNotebook,
    createNote,
    createOrOpenDailyNote,
    updateNote,
    togglePinNote,
    deleteNote,
    addTagToNote,
    removeTagFromNote,
    addChecklistItem,
    toggleChecklistItem,
    removeChecklistItem,
    runAiSummarize,
    loadBundle,
    saveToCloudDrive,
  } = useMasterNotesStore();

  const [newCheckText, setNewCheckText] = useState('');
  const [newTagText, setNewTagText] = useState('');
  const [newNbName, setNewNbName] = useState('');
  const [showNbInput, setShowNbInput] = useState(false);

  // Load .mnote or .md file from Master Cloud if fileId is supplied
  useEffect(() => {
    if (!fileId) return;
    let cancelled = false;
    (async () => {
      try {
        const [meta, blob] = await Promise.all([api.getFileById(fileId), api.getFileBlob(fileId)]);
        if (cancelled || !blob) return;
        const text = await blob.text();
        const ext = (meta?.extension || '').toLowerCase();
        if (ext === 'mnote') {
          const parsed = parseMnoteJson(text);
          if (parsed) loadBundle(parsed, fileId);
        } else {
          createNote({
            title: meta?.name?.replace(/\.[^/.]+$/, '') || 'Cloud Note',
            content: text,
          });
        }
      } catch {
        // Ignore error if not found
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fileId, loadBundle, createNote]);

  const filteredNotes = useMemo(
    () =>
      filterAndSortNotes(bundle.notes, {
        notebookId: filterNotebookId === 'pinned' ? 'all' : filterNotebookId,
        onlyPinned: filterNotebookId === 'pinned',
        tag: filterTag,
        query: searchQuery,
      }),
    [bundle.notes, filterNotebookId, filterTag, searchQuery]
  );

  const activeNote =
    bundle.notes.find((n) => n.id === activeNoteId) || filteredNotes[0] || bundle.notes[0] || null;

  const allTags = useMemo(() => {
    const s = new Set<string>();
    bundle.notes.forEach((n) => n.tags.forEach((t) => s.add(t)));
    return Array.from(s).sort();
  }, [bundle.notes]);

  const stats = useMemo(() => computeNoteStats(activeNote?.content || ''), [activeNote?.content]);
  const headings = useMemo(() => extractNoteHeadings(activeNote?.content || ''), [activeNote?.content]);
  const wikiLinks = useMemo(() => extractWikiLinks(activeNote?.content || ''), [activeNote?.content]);

  const insertFormatSnippet = (snippet: string) => {
    if (!activeNote) return;
    const prefix = activeNote.content && !activeNote.content.endsWith('\n') ? '\n' : '';
    updateNote(activeNote.id, { content: `${activeNote.content}${prefix}${snippet}` });
  };

  const handleOpenInDocs = () => {
    if (!activeNote) return;
    useMasterDocsStore.getState().openNewDocument(activeNote.title, noteMarkdownToHtml(activeNote));
    navigate('/canvas/docs');
  };

  const handleDownloadMd = () => {
    if (!activeNote) return;
    const blob = new Blob([`# ${activeNote.title}\n\n${activeNote.content}`], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeNote.title || 'note'}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadMnote = () => {
    const blob = new Blob([serializeMnoteJson(bundle)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bundle.title || 'Master Notebook'}.mnote`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="flex h-screen w-screen flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* Standalone Master Notes Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 gap-3">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/canvas')}
            title="Back to Master Canvas Suite"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-900 leading-tight">Master Notes</h1>
              <p className="text-[10px] text-slate-400 leading-none hidden sm:block">Markdown Notebooks &amp; Wiki</p>
            </div>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5">
          {activeNote && (
            <>
              <div className="hidden md:flex items-center rounded-xl bg-slate-100 p-0.5 mr-1">
                <button
                  onClick={() => setViewMode('edit')}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${viewMode === 'edit' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}
                >
                  <PenLine className="h-3.5 w-3.5" /> Write
                </button>
                <button
                  onClick={() => setViewMode('split')}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${viewMode === 'split' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}
                >
                  <Columns className="h-3.5 w-3.5" /> Split
                </button>
                <button
                  onClick={() => setViewMode('read')}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${viewMode === 'read' ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500'}`}
                >
                  <Eye className="h-3.5 w-3.5" /> Read
                </button>
              </div>

              <button
                onClick={() => runAiSummarize(activeNote.id)}
                disabled={isAiBusy}
                className="flex items-center gap-1.5 rounded-xl bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 transition disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">AI Summarize</span>
              </button>

              <button
                onClick={handleOpenInDocs}
                title="Open formatted note in Master Docs"
                className="hidden sm:flex items-center gap-1.5 rounded-xl bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                <FileText className="h-3.5 w-3.5 text-blue-600" />
                <span className="hidden xl:inline">Export Docs</span>
              </button>

              <button
                onClick={handleDownloadMd}
                title="Download .md Markdown"
                className="hidden sm:flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
              >
                <Download className="h-4 w-4" />
              </button>
            </>
          )}

          <button
            onClick={() => saveToCloudDrive()}
            disabled={isSaving}
            className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            <Cloud className="h-3.5 w-3.5" />
            <span>{isSaving ? 'Saving...' : 'Save .mnote'}</span>
          </button>
        </div>
      </header>

      {/* Main 3-Pane Apple Notes + Notion Layout */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Pane 1: Notebooks & Smart Filters */}
        <aside className="hidden md:flex w-56 shrink-0 flex-col border-r border-slate-200 bg-slate-100/70 p-3 gap-4 overflow-y-auto">
          <div className="space-y-1">
            <button
              onClick={() => {
                createNote();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 transition"
            >
              <Plus className="h-4 w-4" /> New Note
            </button>
            <button
              onClick={() => createOrOpenDailyNote()}
              className="flex w-full items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-700 border border-slate-200/80 hover:bg-amber-50 hover:text-amber-900 transition"
            >
              <Calendar className="h-3.5 w-3.5 text-amber-500" />
              <span>Today&apos;s Daily Note</span>
            </button>
          </div>

          <div>
            <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Library</div>
            <button
              onClick={() => { setFilterNotebookId('all'); setFilterTag(null); }}
              className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium ${filterNotebookId === 'all' && !filterTag ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-700 hover:bg-slate-200/60'}`}
            >
              <span>📚 All Notes</span>
              <span className="text-[11px] opacity-70">{bundle.notes.length}</span>
            </button>
            <button
              onClick={() => { setFilterNotebookId('pinned'); setFilterTag(null); }}
              className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium ${filterNotebookId === 'pinned' ? 'bg-amber-50 text-amber-800 font-semibold' : 'text-slate-700 hover:bg-slate-200/60'}`}
            >
              <span>📌 Pinned</span>
              <span className="text-[11px] opacity-70">{bundle.notes.filter((n) => n.pinned).length}</span>
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between px-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Notebooks</span>
              <button onClick={() => setShowNbInput((v) => !v)} title="New Notebook" className="text-slate-400 hover:text-indigo-600">
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </div>
            {showNbInput && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createNotebook(newNbName);
                  setNewNbName('');
                  setShowNbInput(false);
                }}
                className="mb-2 flex gap-1"
              >
                <input
                  autoFocus
                  value={newNbName}
                  onChange={(e) => setNewNbName(e.target.value)}
                  placeholder="Notebook name..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs outline-none"
                />
              </form>
            )}
            <div className="space-y-0.5">
              {bundle.notebooks.map((nb) => (
                <button
                  key={nb.id}
                  onClick={() => { setFilterNotebookId(nb.id); setFilterTag(null); }}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-medium ${filterNotebookId === nb.id ? 'bg-white text-slate-900 shadow-sm font-semibold' : 'text-slate-700 hover:bg-slate-200/60'}`}
                >
                  <span className="truncate">{nb.icon} {nb.name}</span>
                  <span className="text-[11px] opacity-60">{bundle.notes.filter((n) => n.notebookId === nb.id).length}</span>
                </button>
              ))}
            </div>
          </div>

          {allTags.length > 0 && (
            <div>
              <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Tags</div>
              <div className="flex flex-wrap gap-1 px-1">
                {allTags.map((t) => (
                  <button
                    key={t}
                    onClick={() => setFilterTag(filterTag === t ? null : t)}
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                      filterTag === t ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    #{t}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-auto pt-3 border-t border-slate-200">
            <button onClick={handleDownloadMnote} className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-200/60">
              <Download className="h-3.5 w-3.5" /> Backup All (.mnote)
            </button>
          </div>
        </aside>

        {/* Left Pane 2: Note Cards List */}
        <section className="w-64 sm:w-72 shrink-0 flex flex-col border-r border-slate-200 bg-white overflow-hidden">
          <div className="p-3 border-b border-slate-100 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search notes, #tags..."
                className="w-full rounded-xl bg-slate-100 pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-indigo-400/40"
              />
            </div>
            <button onClick={() => createNote()} className="md:hidden flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {filteredNotes.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No matching notes. Click <strong>+ New Note</strong> to create one!
              </div>
            ) : (
              filteredNotes.map((n) => {
                const isActive = activeNote?.id === n.id;
                const snippet = n.content.replace(/[#>*`-]/g, '').trim().slice(0, 75);
                return (
                  <button
                    key={n.id}
                    onClick={() => setActiveNoteId(n.id)}
                    className={`w-full rounded-2xl p-3 text-left transition ${
                      isActive ? 'bg-indigo-50/90 ring-1 ring-indigo-300' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-sm font-bold text-slate-900">
                        {n.icon} {n.title || 'Untitled Note'}
                      </span>
                      {n.pinned && <Pin className="h-3 w-3 shrink-0 text-amber-500 fill-amber-500" />}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">{snippet || 'Empty note...'}</p>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                      <span>{new Date(n.updatedAt).toLocaleDateString()}</span>
                      {n.checklist.length > 0 && (
                        <span className="font-semibold text-teal-600">
                          ✓ {n.checklist.filter((c) => c.done).length}/{n.checklist.length}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Main Workspace: Distraction-free Note Canvas */}
        <main className="flex-1 flex flex-col min-w-0 bg-white overflow-y-auto">
          {!activeNote ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <BookOpen className="h-12 w-12 text-indigo-300 mb-3" />
              <h2 className="text-lg font-bold text-slate-800">Create your first Master Note</h2>
              <p className="text-xs text-slate-500 mt-1 mb-4">Write notes, organize checklists, and extract action items with AI.</p>
              <button onClick={() => createNote()} className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow">
                + New Note
              </button>
            </div>
          ) : (
            <div className="flex flex-1 flex-col max-w-5xl w-full mx-auto px-6 sm:px-10 py-6">
              {/* Note Header Controls: Emoji, Pin, Tags, Delete */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-1.5">
                  <select
                    value={activeNote.icon}
                    onChange={(e) => updateNote(activeNote.id, { icon: e.target.value })}
                    className="rounded-xl bg-slate-100 px-2 py-1 text-lg outline-none cursor-pointer"
                  >
                    {NOTE_EMOJIS.map((em) => (
                      <option key={em} value={em}>{em}</option>
                    ))}
                  </select>
                  <span className="text-xs font-medium text-slate-400">
                    {stats.words} words · {stats.readMins} min read
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => togglePinNote(activeNote.id)}
                    className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold transition ${
                      activeNote.pinned ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" />
                    <span>{activeNote.pinned ? 'Pinned' : 'Pin'}</span>
                  </button>
                  <button
                    onClick={() => deleteNote(activeNote.id)}
                    title="Delete Note"
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Editable Title */}
              <input
                value={activeNote.title}
                onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                placeholder="Note Title..."
                className="w-full text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 outline-none bg-transparent mb-3"
              />

              {/* Tag Chips Row */}
              <div className="flex flex-wrap items-center gap-1.5 mb-4">
                {activeNote.tags.map((tag) => (
                  <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                    <Hash className="h-3 w-3" />
                    {tag}
                    <button onClick={() => removeTagFromNote(activeNote.id, tag)} className="hover:text-rose-600">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addTagToNote(activeNote.id, newTagText);
                    setNewTagText('');
                  }}
                  className="inline-flex items-center"
                >
                  <Tag className="h-3 w-3 text-slate-400 mr-1" />
                  <input
                    value={newTagText}
                    onChange={(e) => setNewTagText(e.target.value)}
                    placeholder="Add tag..."
                    className="w-24 text-xs text-slate-600 outline-none bg-transparent"
                  />
                </form>
              </div>

              {/* AI Summary Callout Box */}
              {aiSummaryResult && (
                <div className="mb-5 rounded-2xl border border-violet-200 bg-violet-50/70 p-4">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-violet-800">
                      <Sparkles className="h-3.5 w-3.5" /> AI Note Summary
                    </span>
                    <button onClick={clearAiSummary} className="text-violet-400 hover:text-violet-700">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="text-xs leading-relaxed text-violet-950 whitespace-pre-wrap">{aiSummaryResult}</div>
                </div>
              )}

              {/* Quick Format Helper Chips */}
              {viewMode !== 'read' && (
                <div className="mb-3 flex flex-wrap items-center gap-1 rounded-xl bg-slate-50 border border-slate-200/70 p-1.5">
                  {[
                    { label: 'H1 Heading', snippet: '# ' },
                    { label: 'H2 Section', snippet: '## ' },
                    { label: 'Bullet', snippet: '- ' },
                    { label: 'Callout Quote', snippet: '> ' },
                    { label: 'Code', snippet: '```\n\n```' },
                    { label: 'Link [[Note]]', snippet: '[[Note Title]]' },
                  ].map((b) => (
                    <button
                      key={b.label}
                      onClick={() => insertFormatSnippet(b.snippet)}
                      className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 transition"
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Editor + Live Preview Grid */}
              <div className={`grid gap-6 ${viewMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
                {viewMode !== 'read' && (
                  <textarea
                    value={activeNote.content}
                    onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                    placeholder="Start writing Markdown, study notes, ideas, or [[Wiki Links]]..."
                    rows={14}
                    className="w-full min-h-[340px] rounded-2xl border border-slate-200 bg-slate-50/40 p-4 font-sans text-sm leading-relaxed text-slate-800 outline-none focus:bg-white focus:border-indigo-400 resize-y"
                  />
                )}

                {viewMode !== 'edit' && (
                  <div
                    className="min-h-[340px] rounded-2xl border border-slate-100 bg-white p-5 prose prose-sm max-w-none text-slate-800"
                    dangerouslySetInnerHTML={{ __html: noteMarkdownToHtml(activeNote) }}
                  />
                )}
              </div>

              {/* Interactive Action Checklist Section */}
              <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <CheckSquare className="h-4 w-4 text-indigo-600" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Checklist</span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {activeNote.checklist.filter((c) => c.done).length}/{activeNote.checklist.length} done
                  </span>
                </div>

                <div className="space-y-1.5 mb-3">
                  {activeNote.checklist.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-slate-200/70">
                      <label className="flex flex-1 items-center gap-2.5 cursor-pointer text-sm">
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => toggleChecklistItem(activeNote.id, item.id)}
                          className="h-4 w-4 rounded accent-teal-600"
                        />
                        <span className={item.done ? 'line-through text-slate-400' : 'text-slate-800'}>{item.text}</span>
                      </label>
                      <button onClick={() => removeChecklistItem(activeNote.id, item.id)} className="text-slate-300 hover:text-rose-500">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addChecklistItem(activeNote.id, newCheckText);
                    setNewCheckText('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={newCheckText}
                    onChange={(e) => setNewCheckText(e.target.value)}
                    placeholder="+ Add checklist action item..."
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-teal-500"
                  />
                  <button type="submit" className="rounded-xl bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-900">
                    Add
                  </button>
                </form>
              </div>

              {/* WikiLinks & Document Outline Footer */}
              {(headings.length > 0 || wikiLinks.length > 0) && (
                <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500 pt-3 border-t border-slate-100">
                  {headings.length > 0 && (
                    <div>
                      <span className="font-semibold text-slate-700 mr-2">Outline:</span>
                      {headings.map((h, i) => (
                        <span key={i} className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">{h.text}</span>
                      ))}
                    </div>
                  )}
                  {wikiLinks.length > 0 && (
                    <div>
                      <span className="font-semibold text-indigo-700 mr-2">Linked Notes:</span>
                      {wikiLinks.map((lnk) => {
                        const target = bundle.notes.find((x) => x.title.toLowerCase() === lnk.toLowerCase());
                        return (
                          <button
                            key={lnk}
                            onClick={() => target && setActiveNoteId(target.id)}
                            className="mr-2 underline text-indigo-600 hover:text-indigo-800"
                          >
                            [[{lnk}]]
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default MasterNotesPage;
