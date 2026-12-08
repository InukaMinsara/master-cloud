// Comprehensive test suite for Master Forms Studio, Branching Logic & Responses XLSX Exporter
import * as XLSX from 'xlsx';

console.log('====================================================');
console.log(' MASTER CLOUD: MASTER FORMS & ANALYTICS TEST SUITE');
console.log('====================================================');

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

// 1. Conditional Branching Path Resolution
function resolveVisibleFields(fields, answers) {
  const out = [];
  let i = 0;
  const visited = new Set();
  while (i < fields.length) {
    const f = fields[i];
    if (visited.has(f.id)) break;
    visited.add(f.id);
    out.push(f.id);
    const ans = answers[f.id];
    const rule = f.branchRules && f.branchRules.find((r) => r.optionValue === ans);
    if (rule) {
      if (rule.jumpToFieldId === 'submit') break;
      const targetIdx = fields.findIndex((x) => x.id === rule.jumpToFieldId);
      if (targetIdx > i) {
        i = targetIdx;
        continue;
      }
    }
    i++;
  }
  return out;
}

const sampleFields = [
  { id: 'q1', type: 'rating' },
  {
    id: 'q2',
    type: 'multiple-choice',
    branchRules: [{ optionValue: 'Individual Creator', jumpToFieldId: 'q4' }],
  },
  { id: 'q3', type: 'checkboxes' },
  { id: 'q4', type: 'nps' },
];

const skippedPath = resolveVisibleFields(sampleFields, { q2: 'Individual Creator' });
assert(skippedPath.join(',') === 'q1,q2,q4', 'Conditional branching skips intermediate q3 cleanly');
const defaultPath = resolveVisibleFields(sampleFields, { q2: 'Enterprise Organization' });
assert(defaultPath.join(',') === 'q1,q2,q3,q4', 'Non-matching branch traverses all sequential fields');

// 2. Auto-Graded Quiz Scoring & Net Promoter Score (NPS) Check
function computeNps(scores) {
  const promoters = scores.filter((s) => s >= 9).length;
  const detractors = scores.filter((s) => s <= 6).length;
  return Math.round(((promoters - detractors) / scores.length) * 100);
}
assert(computeNps([10, 9, 8, 10, 9, 10]) === 83, 'NPS calculation computes (%Promoters - %Detractors) accurately (83)');
assert(computeNps([10, 5, 4]) === -33, 'NPS calculation handles negative detractor dominance (-33)');

// 3. Responses Export to Excel (.xlsx) Archive Check
const aoa = [
  ['Submission ID', 'Respondent', 'Overall Satisfaction', 'Tier'],
  ['resp_1', 'Nethmi Perera', '5', 'Enterprise Organization'],
  ['resp_2', 'Kasun Silva', '4', 'Startup Team'],
];
const wb = XLSX.utils.book_new();
const ws = XLSX.utils.aoa_to_sheet(aoa);
XLSX.utils.book_append_sheet(wb, ws, 'Form Responses');
const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
assert(buf.length > 900, `Generated valid Form Responses .xlsx workbook (${buf.length} bytes)`);

const parsed = XLSX.read(buf, { type: 'buffer' });
assert(parsed.SheetNames[0] === 'Form Responses', 'Exported workbook names sheet "Form Responses"');
assert(parsed.Sheets['Form Responses']['B2'].v === 'Nethmi Perera', 'Form respondent record preserved cleanly in .xlsx');

console.log('====================================================');
console.log(`MASTER FORMS TESTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
