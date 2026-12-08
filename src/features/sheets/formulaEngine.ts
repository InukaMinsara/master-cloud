import { SheetCell, CellStyle, WorksheetTab } from './types';

export const cellKey = (row: number, col: number): string => `${row},${col}`;

export const parseCellKey = (key: string): { row: number; col: number } => {
  const [r, c] = key.split(',').map((n) => parseInt(n, 10));
  return { row: r || 0, col: c || 0 };
};

export const colIndexToLabel = (colIndex: number): string => {
  let n = colIndex + 1;
  let label = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    label = String.fromCharCode(65 + rem) + label;
    n = Math.floor((n - 1) / 26);
  }
  return label;
};

export const labelToColIndex = (label: string): number => {
  const clean = label.toUpperCase().replace(/[^A-Z]/g, '');
  let result = 0;
  for (let i = 0; i < clean.length; i++) {
    result = result * 26 + (clean.charCodeAt(i) - 64);
  }
  return result - 1;
};

export const coordsToA1 = (row: number, col: number): string => `${colIndexToLabel(col)}${row + 1}`;

export const a1ToCoords = (ref: string): { row: number; col: number } | null => {
  const m = ref.trim().replace(/\$/g, '').match(/^([A-Z]+)(\d+)$/i);
  if (!m) return null;
  const col = labelToColIndex(m[1]);
  const row = parseInt(m[2], 10) - 1;
  if (col < 0 || row < 0) return null;
  return { row, col };
};

export const parseRangeA1 = (
  rangeStr: string
): { startRow: number; startCol: number; endRow: number; endCol: number } | null => {
  const parts = rangeStr.trim().split(':');
  if (parts.length === 1) {
    const p = a1ToCoords(parts[0]);
    if (!p) return null;
    return { startRow: p.row, startCol: p.col, endRow: p.row, endCol: p.col };
  }
  if (parts.length === 2) {
    const a = a1ToCoords(parts[0]);
    const b = a1ToCoords(parts[1]);
    if (!a || !b) return null;
    return {
      startRow: Math.min(a.row, b.row),
      startCol: Math.min(a.col, b.col),
      endRow: Math.max(a.row, b.row),
      endCol: Math.max(a.col, b.col),
    };
  }
  return null;
};

/**
 * Shift relative A1 cell references in a formula when auto-filling or copying across cells
 */
export const shiftFormulaReferences = (formula: string, dRow: number, dCol: number): string => {
  if (!formula.startsWith('=')) return formula;
  return formula.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)/gi, (_full, absC, colLetters, absR, rowStr) => {
    const baseCol = labelToColIndex(colLetters);
    const baseRow = parseInt(rowStr, 10) - 1;
    const nextCol = absC === '$' ? baseCol : Math.max(0, baseCol + dCol);
    const nextRow = absR === '$' ? baseRow : Math.max(0, baseRow + dRow);
    return `${absC}${colIndexToLabel(nextCol)}${absR}${nextRow + 1}`;
  });
};

type Scalar = string | number | boolean;

/**
 * Tokenize & evaluate an Excel formula with cross-sheet refs and dependency cycle detection
 */
export class FormulaEvaluator {
  static evaluateSheetAndRelated(sheets: WorksheetTab[], activeSheetId: string): Record<string, SheetCell> {
    const active = sheets.find((s) => s.id === activeSheetId);
    if (!active) return {};

    const cache = new Map<string, Scalar>();
    const visiting = new Set<string>();

    const evalCell = (sheet: WorksheetTab, row: number, col: number): Scalar => {
      const cacheId = `${sheet.id}::${row},${col}`;
      if (cache.has(cacheId)) return cache.get(cacheId)!;
      if (visiting.has(cacheId)) return '#CIRC!';

      const cell = sheet.cells[cellKey(row, col)];
      if (!cell || cell.raw === undefined || cell.raw === '') {
        cache.set(cacheId, '');
        return '';
      }

      const raw = cell.raw.trim();
      if (!raw.startsWith('=')) {
        const parsedNum = parseNumericLiteral(raw);
        const val: Scalar = parsedNum !== null ? parsedNum : raw;
        cache.set(cacheId, val);
        return val;
      }

      visiting.add(cacheId);
      let result: Scalar;
      try {
        result = evalExpression(raw.slice(1).trim(), sheet);
      } catch (err: any) {
        const msg = String(err?.message || '');
        if (msg.startsWith('#')) result = msg;
        else result = '#VALUE!';
      } finally {
        visiting.delete(cacheId);
      }
      cache.set(cacheId, result);
      return result;
    };

    const getRangeValues = (rangeToken: string, defaultSheet: WorksheetTab): Scalar[] => {
      let targetSheet = defaultSheet;
      let cleanRange = rangeToken.trim();
      const bangIdx = cleanRange.indexOf('!');
      if (bangIdx !== -1) {
        const sName = cleanRange.slice(0, bangIdx).replace(/^'|'$/g, '').trim();
        cleanRange = cleanRange.slice(bangIdx + 1);
        const found = sheets.find((s) => s.name.toLowerCase() === sName.toLowerCase());
        if (!found) throw new Error('#REF!');
        targetSheet = found;
      }

      const parsed = parseRangeA1(cleanRange);
      if (!parsed) throw new Error('#REF!');
      const vals: Scalar[] = [];
      for (let r = parsed.startRow; r <= parsed.endRow; r++) {
        for (let c = parsed.startCol; c <= parsed.endCol; c++) {
          vals.push(evalCell(targetSheet, r, c));
        }
      }
      return vals;
    };

    const evalExpression = (expr: string, sheet: WorksheetTab): Scalar => {
      const tokens = tokenizeFormula(expr);
      let pos = 0;

      const peek = () => tokens[pos];
      const consume = () => tokens[pos++];

      const toNum = (v: Scalar): number => {
        if (typeof v === 'number') return v;
        if (typeof v === 'boolean') return v ? 1 : 0;
        if (v === '') return 0;
        if (String(v).startsWith('#')) throw new Error(String(v));
        const cleaned = String(v).replace(/[$,%\s]/g, '');
        const n = Number(cleaned);
        if (Number.isNaN(n)) throw new Error('#VALUE!');
        return n;
      };

      const parseComparison = (): Scalar => {
        let left = parseConcat();
        while (
          peek() &&
          ['=', '==', '<>', '!=', '<', '<=', '>', '>='].includes(peek().value)
        ) {
          const op = consume().value;
          const right = parseConcat();
          if (op === '=' || op === '==') {
            left = String(left).toLowerCase() === String(right).toLowerCase() || left === right;
          } else if (op === '<>' || op === '!=') {
            left = String(left).toLowerCase() !== String(right).toLowerCase() && left !== right;
          } else {
            const ln = toNum(left);
            const rn = toNum(right);
            if (op === '<') left = ln < rn;
            else if (op === '<=') left = ln <= rn;
            else if (op === '>') left = ln > rn;
            else if (op === '>=') left = ln >= rn;
          }
        }
        return left;
      };

      const parseConcat = (): Scalar => {
        let left = parseAddSub();
        while (peek()?.value === '&') {
          consume();
          const right = parseAddSub();
          left = `${left}${right}`;
        }
        return left;
      };

      const parseAddSub = (): Scalar => {
        let left = parseMulDiv();
        while (peek() && (peek().value === '+' || peek().value === '-')) {
          const op = consume().value;
          const right = parseMulDiv();
          const ln = toNum(left);
          const rn = toNum(right);
          left = op === '+' ? ln + rn : ln - rn;
        }
        return left;
      };

      const parseMulDiv = (): Scalar => {
        let left = parsePower();
        while (peek() && (peek().value === '*' || peek().value === '/')) {
          const op = consume().value;
          const right = parsePower();
          const ln = toNum(left);
          const rn = toNum(right);
          if (op === '/' && rn === 0) throw new Error('#DIV/0!');
          left = op === '*' ? ln * rn : ln / rn;
        }
        return left;
      };

      const parsePower = (): Scalar => {
        let base = parseUnary();
        if (peek()?.value === '^') {
          consume();
          const exp = parsePower();
          base = Math.pow(toNum(base), toNum(exp));
        }
        return base;
      };

      const parseUnary = (): Scalar => {
        if (peek()?.value === '-') {
          consume();
          return -toNum(parseUnary());
        }
        if (peek()?.value === '+') {
          consume();
          return toNum(parseUnary());
        }
        return parsePrimary();
      };

      const parsePrimary = (): Scalar => {
        const tk = peek();
        if (!tk) return '';

        if (tk.type === 'number') {
          consume();
          const num = parseFloat(tk.value);
          if (peek()?.value === '%') {
            consume();
            return num / 100;
          }
          return num;
        }

        if (tk.type === 'string') {
          consume();
          return tk.value;
        }

        if (tk.value === '(') {
          consume();
          const inner = parseComparison();
          if (peek()?.value === ')') consume();
          return inner;
        }

        if (tk.type === 'ident') {
          const name = consume().value;

          // Boolean literals
          if (name.toUpperCase() === 'TRUE' && peek()?.value !== '(') return true;
          if (name.toUpperCase() === 'FALSE' && peek()?.value !== '(') return false;

          // Function call
          if (peek()?.value === '(') {
            consume(); // '('
            const argsRaw: Array<{ rawText?: string; values: Scalar[] }> = [];
            if (peek()?.value !== ')') {
              while (pos < tokens.length) {
                // Check if next argument is a pure range like A1:B5 or Sheet2!A1:B5
                if (
                  peek()?.type === 'ident' &&
                  (tokens[pos + 1]?.value === ':' || tokens[pos + 1]?.value === '!')
                ) {
                  let rangeExpr = consume().value;
                  while (
                    peek() &&
                    (peek().value === '!' || peek().value === ':' || peek().type === 'ident' || peek().type === 'number')
                  ) {
                    if (peek().value === ',' || peek().value === ')') break;
                    rangeExpr += consume().value;
                  }
                  argsRaw.push({ rawText: rangeExpr, values: getRangeValues(rangeExpr, sheet) });
                } else {
                  const val = parseComparison();
                  argsRaw.push({ values: [val] });
                }

                if (peek()?.value === ',') {
                  consume();
                  continue;
                }
                break;
              }
            }
            if (peek()?.value === ')') consume();
            return executeFunction(name.toUpperCase(), argsRaw, sheet);
          }

          // Cross-sheet ref or Cell ref
          if (peek()?.value === '!') {
            consume(); // '!'
            const refPart = consume()?.value || '';
            const vals = getRangeValues(`${name}!${refPart}`, sheet);
            return vals[0] ?? '';
          }

          const coords = a1ToCoords(name);
          if (coords) {
            return evalCell(sheet, coords.row, coords.col);
          }
          throw new Error('#NAME?');
        }

        consume();
        return '';
      };

      const executeFunction = (
        fn: string,
        args: Array<{ rawText?: string; values: Scalar[] }>,
        curSheet: WorksheetTab
      ): Scalar => {
        const flatNums = (): number[] => {
          const out: number[] = [];
          for (const a of args) {
            for (const v of a.values) {
              if (typeof v === 'number' && !Number.isNaN(v)) out.push(v);
              else if (typeof v === 'string' && v.trim() !== '') {
                const parsed = parseNumericLiteral(v);
                if (parsed !== null) out.push(parsed);
              }
            }
          }
          return out;
        };

        switch (fn) {
          case 'SUM':
            return flatNums().reduce((a, b) => a + b, 0);
          case 'AVERAGE':
          case 'AVG': {
            const ns = flatNums();
            if (ns.length === 0) throw new Error('#DIV/0!');
            return ns.reduce((a, b) => a + b, 0) / ns.length;
          }
          case 'COUNT':
            return flatNums().length;
          case 'COUNTA':
            return args.flatMap((a) => a.values).filter((v) => v !== '' && v !== undefined && v !== null).length;
          case 'MIN': {
            const ns = flatNums();
            return ns.length ? Math.min(...ns) : 0;
          }
          case 'MAX': {
            const ns = flatNums();
            return ns.length ? Math.max(...ns) : 0;
          }
          case 'MEDIAN': {
            const ns = flatNums().sort((a, b) => a - b);
            if (!ns.length) return 0;
            const mid = Math.floor(ns.length / 2);
            return ns.length % 2 !== 0 ? ns[mid] : (ns[mid - 1] + ns[mid]) / 2;
          }
          case 'COUNTIF': {
            const rangeVals = args[0]?.values || [];
            const crit = args[1]?.values[0] ?? '';
            return rangeVals.filter((v) => matchesCriteria(v, crit)).length;
          }
          case 'SUMIF': {
            const rangeVals = args[0]?.values || [];
            const crit = args[1]?.values[0] ?? '';
            const sumVals = args[2]?.values || rangeVals;
            let total = 0;
            for (let i = 0; i < rangeVals.length; i++) {
              if (matchesCriteria(rangeVals[i], crit)) {
                const n = typeof sumVals[i] === 'number' ? (sumVals[i] as number) : parseNumericLiteral(String(sumVals[i] ?? ''));
                if (n !== null) total += n;
              }
            }
            return total;
          }
          case 'ROUND': {
            const n = toNum(args[0]?.values[0] ?? 0);
            const d = toNum(args[1]?.values[0] ?? 0);
            const f = Math.pow(10, d);
            return Math.round(n * f) / f;
          }
          case 'FLOOR':
            return Math.floor(toNum(args[0]?.values[0] ?? 0));
          case 'CEIL':
          case 'CEILING':
            return Math.ceil(toNum(args[0]?.values[0] ?? 0));
          case 'ABS':
            return Math.abs(toNum(args[0]?.values[0] ?? 0));
          case 'SQRT':
            return Math.sqrt(Math.max(0, toNum(args[0]?.values[0] ?? 0)));
          case 'POWER':
            return Math.pow(toNum(args[0]?.values[0] ?? 0), toNum(args[1]?.values[0] ?? 1));
          case 'MOD': {
            const d = toNum(args[1]?.values[0] ?? 1);
            if (d === 0) throw new Error('#DIV/0!');
            return toNum(args[0]?.values[0] ?? 0) % d;
          }
          case 'IF': {
            const cond = args[0]?.values[0];
            const isTrue = typeof cond === 'boolean' ? cond : Boolean(cond && cond !== 0 && cond !== 'FALSE');
            return isTrue ? (args[1]?.values[0] ?? true) : (args[2]?.values[0] ?? false);
          }
          case 'IFERROR': {
            const val = args[0]?.values[0] ?? '';
            return String(val).startsWith('#') ? (args[1]?.values[0] ?? '') : val;
          }
          case 'AND':
            return args.flatMap((a) => a.values).every((v) => Boolean(v && v !== 'FALSE'));
          case 'OR':
            return args.flatMap((a) => a.values).some((v) => Boolean(v && v !== 'FALSE'));
          case 'NOT':
            return !Boolean(args[0]?.values[0]);
          case 'CONCAT':
          case 'CONCATENATE':
            return args.flatMap((a) => a.values).map((v) => String(v ?? '')).join('');
          case 'UPPER':
            return String(args[0]?.values[0] ?? '').toUpperCase();
          case 'LOWER':
            return String(args[0]?.values[0] ?? '').toLowerCase();
          case 'TRIM':
            return String(args[0]?.values[0] ?? '').trim();
          case 'LEN':
            return String(args[0]?.values[0] ?? '').length;
          case 'LEFT': {
            const str = String(args[0]?.values[0] ?? '');
            const len = Math.max(0, toNum(args[1]?.values[0] ?? 1));
            return str.slice(0, len);
          }
          case 'RIGHT': {
            const str = String(args[0]?.values[0] ?? '');
            const len = Math.max(0, toNum(args[1]?.values[0] ?? 1));
            return str.slice(Math.max(0, str.length - len));
          }
          case 'TODAY':
            return new Date().toLocaleDateString();
          case 'NOW':
            return new Date().toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
          case 'VLOOKUP': {
            const lookup = args[0]?.values[0];
            const rangeRaw = args[1]?.rawText;
            const colOffset = Math.max(1, Math.round(toNum(args[2]?.values[0] ?? 1))) - 1;
            if (!rangeRaw) return '#N/A';
            const rParsed = parseRangeA1(rangeRaw.includes('!') ? rangeRaw.split('!')[1] : rangeRaw);
            const targetSheet = rangeRaw.includes('!')
              ? sheets.find((s) => s.name.toLowerCase() === rangeRaw.split('!')[0].replace(/^'|'$/g, '').toLowerCase()) || curSheet
              : curSheet;
            if (!rParsed) return '#REF!';
            for (let r = rParsed.startRow; r <= rParsed.endRow; r++) {
              const keyVal = evalCell(targetSheet, r, rParsed.startCol);
              if (String(keyVal).toLowerCase() === String(lookup).toLowerCase()) {
                return evalCell(targetSheet, r, rParsed.startCol + colOffset);
              }
            }
            return '#N/A';
          }
          default:
            throw new Error('#NAME?');
        }
      };

      return parseComparison();
    };

    const nextCells: Record<string, SheetCell> = {};
    for (const [k, cell] of Object.entries(active.cells)) {
      const { row, col } = parseCellKey(k);
      const val = evalCell(active, row, col);
      const isErr = typeof val === 'string' && val.startsWith('#');
      nextCells[k] = {
        ...cell,
        value: val,
        formulaError: isErr ? val : undefined,
      };
    }

    return nextCells;
  }

  /**
   * Format a computed scalar value according to cell NumberFormat
   */
  static formatDisplayValue(cell?: SheetCell): string {
    if (!cell) return '';
    if (cell.formulaError) return cell.formulaError;
    const val = cell.value ?? cell.raw;
    if (val === undefined || val === null || val === '') return '';
    if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';

    const style: CellStyle = cell.style || {};
    const fmt = style.numberFormat || 'general';
    const decimals = style.decimals ?? 2;

    if (fmt === 'text') return String(val);

    const num = typeof val === 'number' ? val : parseNumericLiteral(String(val));
    if (num === null) return String(val);

    if (fmt === 'currency') {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(num);
    }
    if (fmt === 'percent') {
      return `${(num * 100).toFixed(style.decimals ?? 1)}%`;
    }
    if (fmt === 'integer') {
      return Math.round(num).toLocaleString('en-US');
    }
    if (fmt === 'number') {
      return num.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      });
    }

    if (typeof val === 'number') {
      if (Number.isInteger(val)) return String(val);
      return Number(val.toFixed(4)).toString();
    }
    return String(val);
  }
}

function parseNumericLiteral(str: string): number | null {
  const s = str.trim();
  if (!s) return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return parseFloat(s);
  return null;
}

function matchesCriteria(val: Scalar, criteria: Scalar): boolean {
  const cs = String(criteria).trim();
  if (cs.startsWith('>=')) return Number(val) >= Number(cs.slice(2));
  if (cs.startsWith('<=')) return Number(val) <= Number(cs.slice(2));
  if (cs.startsWith('<>')) return String(val).toLowerCase() !== cs.slice(2).toLowerCase();
  if (cs.startsWith('>')) return Number(val) > Number(cs.slice(1));
  if (cs.startsWith('<')) return Number(val) < Number(cs.slice(1));
  return String(val).toLowerCase() === cs.toLowerCase();
}

interface FormulaToken {
  type: 'number' | 'string' | 'ident' | 'op';
  value: string;
}

function tokenizeFormula(expr: string): FormulaToken[] {
  const out: FormulaToken[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let s = '';
      i++;
      while (i < expr.length && expr[i] !== '"') {
        s += expr[i++];
      }
      i++;
      out.push({ type: 'string', value: s });
      continue;
    }
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(expr[i + 1] || ''))) {
      let n = ch;
      i++;
      while (i < expr.length && /[\d.]/.test(expr[i])) n += expr[i++];
      out.push({ type: 'number', value: n });
      continue;
    }
    if (/[A-Za-z_$']/.test(ch)) {
      let id = ch;
      i++;
      if (ch === "'") {
        while (i < expr.length && expr[i] !== "'") id += expr[i++];
        if (expr[i] === "'") id += expr[i++];
      } else {
        while (i < expr.length && /[A-Za-z0-9_$]/.test(expr[i])) id += expr[i++];
      }
      out.push({ type: 'ident', value: id });
      continue;
    }
    // Two-char operators
    const two = expr.slice(i, i + 2);
    if (['<=', '>=', '<>', '!=', '=='].includes(two)) {
      out.push({ type: 'op', value: two });
      i += 2;
      continue;
    }
    out.push({ type: 'op', value: ch });
    i++;
  }
  return out;
}
