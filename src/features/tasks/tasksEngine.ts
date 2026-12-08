import { MasterTaskItem, MasterTasksBundle, TaskPriority, TaskRecurrence } from './types';

export function formatTaskDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatIso(d: Date): string {
  return formatTaskDateIso(d);
}

/** Natural language Quick-Add parser: "Finish slides !p1 tomorrow 2pm #work" */
export function parseNaturalTaskInput(
  raw: string,
  referenceDateIso?: string
): {
  title: string;
  priority: TaskPriority;
  dueDate: string | null;
  dueTime: string | null;
  tags: string[];
  recurrence: TaskRecurrence;
} {
  const refIso = referenceDateIso || formatIso(new Date());
  let text = String(raw || '').trim();
  let priority: TaskPriority = 'p3';
  let dueDate: string | null = null;
  let dueTime: string | null = null;
  const tags: string[] = [];
  let recurrence: TaskRecurrence = 'none';

  // Priority flags
  const prioMatch = text.match(/!(p[1-4])\b/i);
  if (prioMatch) {
    priority = prioMatch[1].toLowerCase() as TaskPriority;
    text = text.replace(prioMatch[0], '');
  } else if (/\b(urgent|asap|critical)\b/i.test(text)) {
    priority = 'p1';
  }

  // Recurrence
  if (/\bevery\s+day\b|\bdaily\b/i.test(text)) {
    recurrence = 'daily';
    text = text.replace(/\bevery\s+day\b|\bdaily\b/gi, '');
  } else if (/\bevery\s+week\b|\bweekly\b/i.test(text)) {
    recurrence = 'weekly';
    text = text.replace(/\bevery\s+week\b|\bweekly\b/gi, '');
  } else if (/\bevery\s+month\b|\bmonthly\b/i.test(text)) {
    recurrence = 'monthly';
    text = text.replace(/\bevery\s+month\b|\bmonthly\b/gi, '');
  }

  // Tags (#tag)
  const tagMatches = text.match(/#([a-zA-Z0-9_-]+)/g);
  if (tagMatches) {
    tagMatches.forEach((m) => {
      tags.push(m.slice(1).toLowerCase());
      text = text.replace(m, '');
    });
  }

  // Date tokens
  const [ry, rm, rd] = refIso.split('-').map(Number);
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    dueDate = isoMatch[1];
    text = text.replace(isoMatch[0], '');
  } else if (/\btomorrow\b/i.test(text)) {
    dueDate = formatIso(new Date(ry, rm - 1, rd + 1));
    text = text.replace(/\btomorrow\b/gi, '');
  } else if (/\btoday\b/i.test(text)) {
    dueDate = refIso;
    text = text.replace(/\btoday\b/gi, '');
  } else if (/\bnext\s+week\b/i.test(text)) {
    dueDate = formatIso(new Date(ry, rm - 1, rd + 7));
    text = text.replace(/\bnext\s+week\b/gi, '');
  }

  // Time tokens (e.g. "2pm", "10:30am", "14:30")
  const timeMatch = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) || text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (timeMatch) {
    let hh = parseInt(timeMatch[1], 10);
    const mm = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
    const ap = (timeMatch[3] || '').toLowerCase();
    if (ap === 'pm' && hh < 12) hh += 12;
    if (ap === 'am' && hh === 12) hh = 0;
    if (hh <= 23 && mm <= 59) {
      dueTime = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      if (!dueDate) dueDate = refIso;
      text = text.replace(timeMatch[0], '');
    }
  }

  return {
    title: text.replace(/\s+/g, ' ').trim() || 'Untitled Task',
    priority,
    dueDate,
    dueTime,
    tags,
    recurrence,
  };
}

/** Computes next due date for recurring daily/weekly/monthly tasks cleanly. */
export function computeNextRecurringDueDate(currentIso: string | null, recurrence: TaskRecurrence): string | null {
  if (recurrence === 'none') return null;
  const base = currentIso || formatIso(new Date());
  const [y, m, d] = base.split('-').map(Number);
  if (recurrence === 'daily') return formatIso(new Date(y, m - 1, d + 1));
  if (recurrence === 'weekly') return formatIso(new Date(y, m - 1, d + 7));
  if (recurrence === 'monthly') return formatIso(new Date(y, m, d));
  return null;
}

/** Sorts open tasks by Priority (P1 -> P4) then earliest due date. */
export function sortTasksSmart(tasks: MasterTaskItem[]): MasterTaskItem[] {
  const rank: Record<TaskPriority, number> = { p1: 1, p2: 2, p3: 3, p4: 4 };
  return [...tasks].sort((a, b) => {
    if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1;
    if (rank[a.priority] !== rank[b.priority]) return rank[a.priority] - rank[b.priority];
    const da = a.dueDate || '9999-12-31';
    const db = b.dueDate || '9999-12-31';
    return da.localeCompare(db);
  });
}

/** Computes productivity summary metrics across task list cleanly. */
export function computeProductivityStats(tasks: MasterTaskItem[], todayIso?: string) {
  const today = todayIso || formatIso(new Date());
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'done').length;
  const open = tasks.filter((t) => t.status !== 'done');
  const dueToday = open.filter((t) => t.dueDate === today).length;
  const overdue = open.filter((t) => t.dueDate && t.dueDate < today).length;
  const criticalP1 = open.filter((t) => t.priority === 'p1').length;
  const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, openCount: open.length, dueToday, overdue, criticalP1, completionPct };
}

export function serializeMtaskJson(bundle: MasterTasksBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function parseMtaskJson(raw: string): MasterTasksBundle | null {
  try {
    const p = JSON.parse(raw);
    if (!p || !Array.isArray(p.tasks)) return null;
    return {
      version: Number(p.version || 1),
      id: String(p.id || `tasks-${Date.now()}`),
      fileId: p.fileId || null,
      title: String(p.title || 'Master Tasks'),
      projects: Array.isArray(p.projects) && p.projects.length > 0
        ? p.projects
        : [{ id: 'proj-inbox', name: 'Inbox', color: '#6366f1', icon: '📥' }],
      tasks: p.tasks,
      updatedAt: p.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
