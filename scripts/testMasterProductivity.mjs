// Self-contained verification suite for Master Notes, Master Tasks & Master Calendar engines
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('===========================================================');
console.log(' MASTER CLOUD: NOTES + TASKS + CALENDAR TEST SUITE');
console.log('===========================================================');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`✅ [PASS] ${message}`);
  } else {
    failed++;
    console.error(`❌ [FAIL] ${message}`);
  }
}

const vite = await createServer({
  root: rootDir,
  configFile: false,
  logLevel: 'silent',
  server: { middlewareMode: true, ws: false },
  appType: 'custom',
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'src'),
    },
  },
});

try {
  const notesEngine = await vite.ssrLoadModule('/src/features/notes/notesEngine.ts');
  const tasksEngine = await vite.ssrLoadModule('/src/features/tasks/tasksEngine.ts');
  const calEngine = await vite.ssrLoadModule('/src/features/calendar/calendarEngine.ts');

  // === 1. MASTER NOTES TESTS ===
  const mdSample = `# Project Alpha\nSome intro with **bold** and [[Design Spec]] and [[Meeting Log]].\n## Goals\n### Phase 1\n- [ ] Ship UI`;
  const headings = notesEngine.extractNoteHeadings(mdSample);
  assert(headings.length === 3 && headings[0].level === 1 && headings[2].level === 3, 'Notes extracts Markdown heading hierarchy');

  const wikis = notesEngine.extractWikiLinks(mdSample);
  assert(wikis.length === 2 && wikis.includes('Design Spec') && wikis.includes('Meeting Log'), 'Notes parses Obsidian-style [[WikiLinks]]');

  const nStats = notesEngine.computeNoteStats(mdSample);
  assert(nStats.words >= 15 && nStats.readMins >= 1, 'Notes computes accurate word count & read time');

  const sampleNotes = [
    { id: 'n1', notebookId: 'nb1', title: 'Alpha Note', icon: '📝', accentColor: '#000', content: 'Hello world', checklist: [], tags: ['work'], pinned: false, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-03T10:00:00Z' },
    { id: 'n2', notebookId: 'nb2', title: 'Pinned Study', icon: '🧠', accentColor: '#000', content: 'RAG transformer', checklist: [], tags: ['study'], pinned: true, createdAt: '2026-12-01T08:00:00Z', updatedAt: '2026-12-02T08:00:00Z' },
  ];
  const sortedNotes = notesEngine.filterAndSortNotes(sampleNotes, { notebookId: 'all' });
  assert(sortedNotes[0].id === 'n2', 'Notes sorts pinned entries first');
  assert(notesEngine.filterAndSortNotes(sampleNotes, { tag: 'work' }).length === 1, 'Notes filters accurately by #tag');

  const nHtml = notesEngine.noteMarkdownToHtml(sampleNotes[1]);
  assert(nHtml.includes('<h1>🧠 Pinned Study</h1>') && nHtml.includes('RAG transformer'), 'Notes renders clean HTML for preview & Master Docs export');

  const mnoteBundle = { version: 1, id: 'nb-bundle-1', fileId: null, title: 'My Notes', notebooks: [{ id: 'nb1', name: 'Work', icon: '💼', color: '#6366f1' }], notes: sampleNotes, updatedAt: '2026-12-03T12:00:00Z' };
  const parsedNoteBundle = notesEngine.parseMnoteJson(notesEngine.serializeMnoteJson(mnoteBundle));
  assert(parsedNoteBundle !== null && parsedNoteBundle.notes.length === 2, '.mnote JSON round-trips cleanly');

  // === 2. MASTER TASKS TESTS ===
  const parsedTask = tasksEngine.parseNaturalTaskInput('Submit report tomorrow 2:30pm !p1 #work weekly', '2026-12-03');
  assert(
    parsedTask.title === 'Submit report' &&
      parsedTask.priority === 'p1' &&
      parsedTask.dueDate === '2026-12-04' &&
      parsedTask.dueTime === '14:30' &&
      parsedTask.tags.includes('work') &&
      parsedTask.recurrence === 'weekly',
    'Tasks natural language parser extracts title, !p1 priority, tomorrow date, 2:30pm time, #tag & recurrence'
  );

  assert(tasksEngine.computeNextRecurringDueDate('2026-12-03', 'daily') === '2026-12-04', 'Daily recurrence increments +1 day');
  assert(tasksEngine.computeNextRecurringDueDate('2026-12-03', 'weekly') === '2026-12-10', 'Weekly recurrence increments +7 days');
  assert(tasksEngine.computeNextRecurringDueDate('2026-12-03', 'monthly') === '2027-01-03', 'Monthly recurrence rolls cleanly across year end');

  const taskList = [
    { id: 't1', title: 'Low P4', status: 'todo', priority: 'p4', dueDate: '2026-12-03', projectId: 'inbox', tags: [], recurrence: 'none', subtasks: [], pomodorosCompleted: 0, createdAt: '2026-12-01' },
    { id: 't2', title: 'Done Item', status: 'done', priority: 'p1', dueDate: '2026-12-02', projectId: 'inbox', tags: [], recurrence: 'none', subtasks: [], pomodorosCompleted: 1, createdAt: '2026-12-01' },
    { id: 't3', title: 'Urgent Overdue', status: 'todo', priority: 'p1', dueDate: '2026-12-01', projectId: 'inbox', tags: [], recurrence: 'none', subtasks: [], pomodorosCompleted: 0, createdAt: '2026-12-01' },
  ];
  const smartSorted = tasksEngine.sortTasksSmart(taskList);
  assert(smartSorted[0].id === 't3' && smartSorted[2].id === 't2', 'Tasks smart sorter places open P1 first and done tasks last');

  const tStats = tasksEngine.computeProductivityStats(taskList, '2026-12-03');
  assert(tStats.total === 3 && tStats.completed === 1 && tStats.dueToday === 1 && tStats.overdue === 1 && tStats.criticalP1 === 1, 'Tasks productivity stats compute today/overdue/critical counts');

  const parsedMtask = tasksEngine.parseMtaskJson(tasksEngine.serializeMtaskJson({ version: 1, id: 'tb1', fileId: null, title: 'Tasks', projects: [], tasks: taskList, updatedAt: '2026-12-03' }));
  assert(parsedMtask !== null && parsedMtask.tasks.length === 3, '.mtask JSON round-trips cleanly');

  // === 3. MASTER CALENDAR TESTS ===
  const grid = calEngine.buildMonthGrid(2026, 11, '2026-12-03'); // Dec 2026
  assert(grid.length === 42 && grid.some((c) => c.dateIso === '2026-12-03' && c.isToday && c.isCurrentMonth), 'Calendar builds 42-cell month matrix highlighting Today');

  const week = calEngine.buildWeekDays('2026-12-03');
  assert(week.length === 7 && week[0].label === 'Sun' && week[6].label === 'Sat', 'Calendar builds clean 7-day Sunday-Saturday week');

  const parsedEv = calEngine.parseNaturalEventInput('Team Sync tomorrow 10am-11:30am @Zoom #study', '2026-12-03');
  assert(
    parsedEv.title === 'Team Sync' &&
      parsedEv.date === '2026-12-04' &&
      parsedEv.startTime === '10:00' &&
      parsedEv.endTime === '11:30' &&
      parsedEv.location === 'Zoom' &&
      parsedEv.category === 'study',
    'Calendar natural parser extracts title, tomorrow, time range, @location & category'
  );

  const mergedWithTasks = calEngine.expandCalendarWithTasks(
    [{ id: 'ev1', title: 'Meeting', date: '2026-12-03', startTime: '09:00', endTime: '10:00', category: 'work' }],
    taskList,
    true
  );
  assert(mergedWithTasks.some((e) => e.isVirtualTask && e.linkedTaskId === 't1') && !mergedWithTasks.some((e) => e.linkedTaskId === 't2'), 'Calendar overlays pending Tasks with due dates while skipping done tasks');

  const icsOut = calEngine.exportEventsToIcs(
    [{ id: 'ev1', title: 'Colombo Tech Meetup', date: '2026-12-10', startTime: '18:00', endTime: '20:00', category: 'work', location: 'Hatch' }],
    'Master Cal'
  );
  const icsParsed = calEngine.importEventsFromIcs(icsOut);
  assert(icsOut.includes('BEGIN:VCALENDAR') && icsParsed.length === 1 && icsParsed[0].title === 'Colombo Tech Meetup' && icsParsed[0].location === 'Hatch' && icsParsed[0].startTime === '18:00', 'RFC-5545 .ics export & import round-trips losslessly');

  const holidays = calEngine.getBuiltInHolidays(2026);
  assert(holidays.length >= 5 && holidays.some((h) => h.date === '2026-04-14'), 'Calendar provides Sri Lanka & global holiday markers');

  const parsedMcal = calEngine.parseMcalJson(calEngine.serializeMcalJson({ version: 1, id: 'cb1', fileId: null, title: 'Cal', events: icsParsed, updatedAt: '2026-12-03' }));
  assert(parsedMcal !== null && parsedMcal.events.length === 1, '.mcal JSON round-trips cleanly');
} finally {
  await vite.close();
}

console.log('-----------------------------------------------------------');
console.log(` RESULTS: ${passed} passed, ${failed} failed`);
console.log('===========================================================');
if (failed > 0) process.exit(1);
