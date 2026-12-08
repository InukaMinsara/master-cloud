import { MasterCalendarBundle, MasterCalendarEvent } from './types';

export interface CalendarGridCell {
  dateIso: string;
  dayNum: number;
  isCurrentMonth: boolean;
  isToday: boolean;
}

/** Formats local Date cleanly to YYYY-MM-DD without timezone shift bugs. */
export function formatDateIsoLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Builds a clean 6-week (42-cell) Sunday-first calendar grid for any month (0-indexed month). */
export function buildMonthGrid(year: number, month0: number, todayIso?: string): CalendarGridCell[] {
  const today = todayIso || formatDateIsoLocal(new Date());
  const firstDay = new Date(year, month0, 1);
  const startDow = firstDay.getDay(); // 0 = Sun
  const startCursor = new Date(year, month0, 1 - startDow);

  const cells: CalendarGridCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(startCursor.getFullYear(), startCursor.getMonth(), startCursor.getDate() + i);
    const iso = formatDateIsoLocal(cur);
    cells.push({
      dateIso: iso,
      dayNum: cur.getDate(),
      isCurrentMonth: cur.getMonth() === month0,
      isToday: iso === today,
    });
  }
  return cells;
}

/** Returns the 7 YYYY-MM-DD days of the week containing anchorDateIso (Sunday..Saturday). */
export function buildWeekDays(anchorDateIso: string): { dateIso: string; label: string; dayNum: number }[] {
  const [y, m, d] = anchorDateIso.split('-').map(Number);
  const anchor = new Date(y, (m || 1) - 1, d || 1);
  const sunday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - anchor.getDay());
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return Array.from({ length: 7 }, (_, i) => {
    const cur = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i);
    return {
      dateIso: formatDateIsoLocal(cur),
      label: names[i],
      dayNum: cur.getDate(),
    };
  });
}

function parseClockToken(token: string): string | null {
  const m = token.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let hh = parseInt(m[1], 10);
  const mm = m[2] ? parseInt(m[2], 10) : 0;
  const ap = (m[3] || '').toLowerCase();
  if (ap === 'pm' && hh < 12) hh += 12;
  if (ap === 'am' && hh === 12) hh = 0;
  if (hh > 23 || mm > 59) return null;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function addOneHour(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const nextH = Math.min(23, h + 1);
  return `${String(nextH).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}`;
}

/** Parses natural-language scheduling text like "Team Sync tomorrow 10am-11:30am @Zoom #work". */
export function parseNaturalEventInput(
  raw: string,
  referenceDateIso?: string
): {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  category: MasterCalendarEvent['category'];
} {
  const ref = referenceDateIso || formatDateIsoLocal(new Date());
  let text = String(raw || '').trim();
  let date = ref;
  let startTime = '09:00';
  let endTime = '10:00';
  let location = '';
  let category: MasterCalendarEvent['category'] = 'work';

  // Location (@Room or @Zoom)
  const locMatch = text.match(/@([^\s]+)/);
  if (locMatch) {
    location = locMatch[1].replace(/_/g, ' ');
    text = text.replace(locMatch[0], '');
  }

  // Category tag (#study, #personal, #health, #work)
  if (/#study/i.test(text)) {
    category = 'study';
    text = text.replace(/#study/gi, '');
  } else if (/#personal/i.test(text)) {
    category = 'personal';
    text = text.replace(/#personal/gi, '');
  } else if (/#health/i.test(text)) {
    category = 'health';
    text = text.replace(/#health/gi, '');
  } else if (/#work/i.test(text)) {
    category = 'work';
    text = text.replace(/#work/gi, '');
  }

  // Explicit YYYY-MM-DD
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    date = isoMatch[1];
    text = text.replace(isoMatch[0], '');
  } else if (/\btomorrow\b/i.test(text)) {
    const [y, m, d] = ref.split('-').map(Number);
    date = formatDateIsoLocal(new Date(y, m - 1, d + 1));
    text = text.replace(/\btomorrow\b/gi, '');
  } else if (/\btoday\b/i.test(text)) {
    date = ref;
    text = text.replace(/\btoday\b/gi, '');
  }

  // Time range "10am-11:30am" or single time "2pm" / "14:30"
  const rangeMatch = text.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*-\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i);
  if (rangeMatch) {
    const s = parseClockToken(rangeMatch[1]);
    const e = parseClockToken(rangeMatch[2]);
    if (s) startTime = s;
    if (e) endTime = e;
    text = text.replace(rangeMatch[0], '');
  } else {
    const singleTime = text.match(/\b(\d{1,2}(?::\d{2})\s*(?:am|pm)?|\d{1,2}\s*(?:am|pm))\b/i);
    if (singleTime) {
      const s = parseClockToken(singleTime[1]);
      if (s) {
        startTime = s;
        endTime = addOneHour(s);
      }
      text = text.replace(singleTime[0], '');
    }
  }

  return {
    title: text.replace(/\s+/g, ' ').trim() || 'New Event',
    date,
    startTime,
    endTime,
    location,
    category,
  };
}

/** Merges native calendar events with tasks that carry a dueDate into unified sorted day events. */
export function expandCalendarWithTasks(
  events: MasterCalendarEvent[],
  tasks: { id: string; title: string; dueDate: string | null; dueTime?: string | null; status: string }[],
  includeTasks = true
): MasterCalendarEvent[] {
  if (!includeTasks) return events;
  const virtualTasks: MasterCalendarEvent[] = tasks
    .filter((t) => t.dueDate && t.status !== 'done')
    .map((t) => {
      const st = t.dueTime || '17:00';
      return {
        id: `task-due-${t.id}`,
        title: `☑ ${t.title}`,
        date: t.dueDate as string,
        startTime: st,
        endTime: addOneHour(st),
        allDay: !t.dueTime,
        category: 'study',
        linkedTaskId: t.id,
        isVirtualTask: true,
      };
    });

  return [...events, ...virtualTasks].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.startTime.localeCompare(b.startTime);
  });
}

/** Built-in holiday markers (Global + Sri Lanka calendar friendly dates). */
export function getBuiltInHolidays(year: number): MasterCalendarEvent[] {
  return [
    { id: `hol-${year}-ny`, title: "🎉 New Year's Day", date: `${year}-01-01`, startTime: '00:00', endTime: '23:59', allDay: true, category: 'holiday', isHoliday: true },
    { id: `hol-${year}-sl`, title: '🇱🇰 Sri Lanka Independence Day', date: `${year}-02-04`, startTime: '00:00', endTime: '23:59', allDay: true, category: 'holiday', isHoliday: true },
    { id: `hol-${year}-avurudu`, title: '☀️ Sinhala & Tamil New Year', date: `${year}-04-14`, startTime: '00:00', endTime: '23:59', allDay: true, category: 'holiday', isHoliday: true },
    { id: `hol-${year}-may`, title: '🛠️ May Day', date: `${year}-05-01`, startTime: '00:00', endTime: '23:59', allDay: true, category: 'holiday', isHoliday: true },
    { id: `hol-${year}-xmas`, title: '🎄 Christmas Day', date: `${year}-12-25`, startTime: '00:00', endTime: '23:59', allDay: true, category: 'holiday', isHoliday: true },
  ];
}

/** Exports Master Calendar events cleanly to RFC-5545 .ics calendar format. */
export function exportEventsToIcs(events: MasterCalendarEvent[], calName = 'Master Calendar'): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Master Cloud//Master Calendar//EN',
    `X-WR-CALNAME:${calName}`,
  ];
  events
    .filter((e) => !e.isHoliday && !e.isVirtualTask)
    .forEach((ev) => {
      const ymd = ev.date.replace(/-/g, '');
      const st = `${ev.startTime.replace(':', '')}00`;
      const et = `${ev.endTime.replace(':', '')}00`;
      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${ev.id}@mastercloud`);
      lines.push(`SUMMARY:${ev.title.replace(/\n/g, ' ')}`);
      lines.push(`DTSTART:${ymd}T${st}`);
      lines.push(`DTEND:${ymd}T${et}`);
      if (ev.location) lines.push(`LOCATION:${ev.location}`);
      if (ev.description) lines.push(`DESCRIPTION:${ev.description.replace(/\n/g, '\\n')}`);
      lines.push('END:VEVENT');
    });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/** Parses standard .ics file events into MasterCalendarEvent records. */
export function importEventsFromIcs(icsText: string): MasterCalendarEvent[] {
  const out: MasterCalendarEvent[] = [];
  const blocks = String(icsText || '').split('BEGIN:VEVENT').slice(1);
  blocks.forEach((blk, idx) => {
    const endIdx = blk.indexOf('END:VEVENT');
    const body = endIdx >= 0 ? blk.slice(0, endIdx) : blk;
    const summaryMatch = body.match(/SUMMARY:(.+)/);
    const dtStartMatch = body.match(/DTSTART[^:]*:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
    const dtEndMatch = body.match(/DTEND[^:]*:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
    const locMatch = body.match(/LOCATION:(.+)/);
    if (!summaryMatch || !dtStartMatch) return;
    const date = `${dtStartMatch[1]}-${dtStartMatch[2]}-${dtStartMatch[3]}`;
    const startTime = dtStartMatch[4] ? `${dtStartMatch[4]}:${dtStartMatch[5]}` : '09:00';
    const endTime = dtEndMatch && dtEndMatch[4] ? `${dtEndMatch[4]}:${dtEndMatch[5]}` : addOneHour(startTime);
    out.push({
      id: `ics-${Date.now()}-${idx}`,
      title: summaryMatch[1].trim(),
      date,
      startTime,
      endTime,
      allDay: !dtStartMatch[4],
      category: 'work',
      location: locMatch ? locMatch[1].trim() : undefined,
    });
  });
  return out;
}

export function serializeMcalJson(bundle: MasterCalendarBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function parseMcalJson(raw: string): MasterCalendarBundle | null {
  try {
    const p = JSON.parse(raw);
    if (!p || !Array.isArray(p.events)) return null;
    return {
      version: Number(p.version || 1),
      id: String(p.id || `cal-${Date.now()}`),
      fileId: p.fileId || null,
      title: String(p.title || 'Master Calendar'),
      events: p.events,
      updatedAt: p.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
