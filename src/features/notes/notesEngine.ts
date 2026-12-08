import { MasterNoteItem, MasterNotesBundle } from './types';

/** Extracts markdown headings (#, ##, ###) for Table of Contents outline navigation. */
export function extractNoteHeadings(markdown: string): { level: number; text: string; line: number }[] {
  const headings: { level: number; text: string; line: number }[] = [];
  const lines = String(markdown || '').split('\n');
  lines.forEach((raw, idx) => {
    const m = raw.match(/^(#{1,3})\s+(.+)$/);
    if (m) {
      headings.push({
        level: m[1].length,
        text: m[2].trim(),
        line: idx + 1,
      });
    }
  });
  return headings;
}

/** Finds all [[WikiLink]] note references inside markdown body for Obsidian-style linking. */
export function extractWikiLinks(markdown: string): string[] {
  const links = new Set<string>();
  const re = /\[\[([^\]]+)\]\]/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(String(markdown || ''))) !== null) {
    const clean = match[1].trim();
    if (clean) links.add(clean);
  }
  return Array.from(links);
}

/** Computes word count, character count, and estimated reading minutes cleanly. */
export function computeNoteStats(markdown: string): { words: number; chars: number; readMins: number } {
  const clean = String(markdown || '').trim();
  if (!clean) return { words: 0, chars: 0, readMins: 0 };
  const words = clean.split(/\s+/).filter(Boolean).length;
  return {
    words,
    chars: clean.length,
    readMins: Math.max(1, Math.ceil(words / 200)),
  };
}

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Converts Master Note content + checklist into clean HTML for live reading preview or Master Docs export. */
export function noteMarkdownToHtml(note: MasterNoteItem): string {
  const lines = String(note.content || '').split('\n');
  const htmlParts: string[] = [`<h1>${escapeHtml(note.icon)} ${escapeHtml(note.title)}</h1>`];

  lines.forEach((raw) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      htmlParts.push('<br/>');
      return;
    }
    if (trimmed.startsWith('### ')) {
      htmlParts.push(`<h3>${escapeHtml(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith('## ')) {
      htmlParts.push(`<h2>${escapeHtml(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith('# ')) {
      htmlParts.push(`<h1>${escapeHtml(trimmed.slice(2))}</h1>`);
    } else if (trimmed.startsWith('> ')) {
      htmlParts.push(`<blockquote>${escapeHtml(trimmed.slice(2))}</blockquote>`);
    } else if (trimmed.startsWith('- [x] ') || trimmed.startsWith('- [X] ')) {
      htmlParts.push(`<p>✅ <s>${escapeHtml(trimmed.slice(6))}</s></p>`);
    } else if (trimmed.startsWith('- [ ] ')) {
      htmlParts.push(`<p>⬜ ${escapeHtml(trimmed.slice(6))}</p>`);
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      htmlParts.push(`<p>• ${escapeHtml(trimmed.slice(2))}</p>`);
    } else {
      const formatted = escapeHtml(trimmed)
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\[\[([^\]]+)\]\]/g, '<span class="wikilink">[$1]</span>');
      htmlParts.push(`<p>${formatted}</p>`);
    }
  });

  if (note.checklist && note.checklist.length > 0) {
    htmlParts.push('<h2>Checklist</h2>');
    note.checklist.forEach((c) => {
      htmlParts.push(`<p>${c.done ? '✅' : '⬜'} ${escapeHtml(c.text)}</p>`);
    });
  }

  return htmlParts.join('\n');
}

/** Filters notes by notebook, pinned state, tag, or full-text search, sorting pinned first then newest. */
export function filterAndSortNotes(
  notes: MasterNoteItem[],
  opts: { notebookId?: string; onlyPinned?: boolean; tag?: string | null; query?: string }
): MasterNoteItem[] {
  const q = (opts.query || '').trim().toLowerCase();
  return notes
    .filter((n) => {
      if (n.archived) return false;
      if (opts.notebookId && opts.notebookId !== 'all' && n.notebookId !== opts.notebookId) return false;
      if (opts.onlyPinned && !n.pinned) return false;
      if (opts.tag && !n.tags.includes(opts.tag)) return false;
      if (q) {
        const hay = `${n.title} ${n.content} ${n.tags.join(' ')} ${n.checklist.map((c) => c.text).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
}

export function serializeMnoteJson(bundle: MasterNotesBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function parseMnoteJson(raw: string): MasterNotesBundle | null {
  try {
    const p = JSON.parse(raw);
    if (!p || !Array.isArray(p.notes)) return null;
    return {
      version: Number(p.version || 1),
      id: String(p.id || `notes-${Date.now()}`),
      fileId: p.fileId || null,
      title: String(p.title || 'Master Notebook'),
      notebooks: Array.isArray(p.notebooks) && p.notebooks.length > 0
        ? p.notebooks
        : [{ id: 'nb-general', name: 'General', icon: '📓', color: '#4f46e5' }],
      notes: p.notes,
      updatedAt: p.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
