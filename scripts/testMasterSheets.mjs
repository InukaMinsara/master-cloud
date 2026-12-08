// Comprehensive test suite for Master Sheets Formula Engine & XLSX Spreadsheet Studio
import * as XLSX from 'xlsx';

console.log('====================================================');
console.log(' MASTER CLOUD: MASTER SHEETS SPREADSHEET TEST SUITE');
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

// 1. A1 Coordinate & Column Label Conversion Check
function colIndexToLabel(colIndex) {
  let n = colIndex + 1;
  let label = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    label = String.fromCharCode(65 + rem) + label;
    n = Math.floor((n - 1) / 26);
  }
  return label;
}

assert(colIndexToLabel(0) === 'A', 'Column index 0 maps to A');
assert(colIndexToLabel(25) === 'Z', 'Column index 25 maps to Z');
assert(colIndexToLabel(26) === 'AA', 'Column index 26 maps cleanly to AA');

// 2. Relative vs Absolute Formula Reference Shifting (AutoFill)
function shiftFormulaReferences(formula, dRow, dCol) {
  return formula.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)/gi, (_full, absC, colLetters, absR, rowStr) => {
    const baseCol = colLetters.toUpperCase().charCodeAt(0) - 65;
    const baseRow = parseInt(rowStr, 10) - 1;
    const nextCol = absC === '$' ? baseCol : Math.max(0, baseCol + dCol);
    const nextRow = absR === '$' ? baseRow : Math.max(0, baseRow + dRow);
    return `${absC}${colIndexToLabel(nextCol)}${absR}${nextRow + 1}`;
  });
}

assert(shiftFormulaReferences('=SUM(B4:B8)', 0, 1) === '=SUM(C4:C8)', 'Horizontal AutoFill shifts column refs cleanly');
assert(shiftFormulaReferences('=B4*$A$1', 1, 0) === '=B5*$A$1', 'Vertical AutoFill preserves $A$1 absolute lock while shifting B4 -> B5');

// 3. SheetJS Real Multi-Tab XLSX Generation & Round-Trip Verification
function testXlsxRoundTrip() {
  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.aoa_to_sheet([
    ['Line Item', 'Q1', 'Q2', 'FY Total'],
    ['Cloud ARR', 240000, 385000, { t: 'n', f: 'SUM(B2:C2)', v: 625000 }],
  ]);
  const ws2 = XLSX.utils.aoa_to_sheet([
    ['Summary KPI', 'Amount'],
    ['Linked Total', { t: 'n', f: "'Operating Model'!D2", v: 625000 }],
  ]);
  XLSX.utils.book_append_sheet(wb, ws1, 'Operating Model');
  XLSX.utils.book_append_sheet(wb, ws2, 'Executive Summary');

  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
  assert(buf.length > 1000, `Generated valid OpenXML .xlsx workbook (${buf.length} bytes)`);

  const readBack = XLSX.read(buf, { type: 'buffer' });
  assert(readBack.SheetNames.length === 2, 'Round-tripped .xlsx contains both worksheets');
  assert(readBack.Sheets['Operating Model']['D2'].f === 'SUM(B2:C2)', 'Formula preserved in .xlsx cell D2');
  assert(readBack.Sheets['Operating Model']['D2'].v === 625000, 'Cached numeric result preserved cleanly');
}

testXlsxRoundTrip();

console.log('====================================================');
console.log(`MASTER SHEETS TESTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
