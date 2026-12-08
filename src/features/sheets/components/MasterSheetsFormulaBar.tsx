import React, { useState, useEffect } from 'react';
import { Check, X, FunctionSquare } from 'lucide-react';
import { useMasterSheetsStore } from '../stores/useMasterSheetsStore';
import { coordsToA1, a1ToCoords } from '../formulaEngine';

export const MasterSheetsFormulaBar: React.FC = () => {
  const {
    activeCell,
    selection,
    draftInput,
    setDraftInput,
    commitEditing,
    cancelEditing,
    selectCell,
    showFormulaBar,
    setIsInsertFunctionOpen,
    setCellValue,
  } = useMasterSheetsStore();

  const isMulti =
    selection.startRow !== selection.endRow || selection.startCol !== selection.endCol;
  const activeA1 = isMulti
    ? `${coordsToA1(
        Math.min(selection.startRow, selection.endRow),
        Math.min(selection.startCol, selection.endCol)
      )}:${coordsToA1(
        Math.max(selection.startRow, selection.endRow),
        Math.max(selection.startCol, selection.endCol)
      )}`
    : coordsToA1(activeCell.row, activeCell.col);

  const [nameBoxVal, setNameBoxVal] = useState(activeA1);

  useEffect(() => {
    setNameBoxVal(activeA1);
  }, [activeA1]);

  if (!showFormulaBar) return null;

  const handleJump = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const target = a1ToCoords(nameBoxVal.split(':')[0]);
      if (target) {
        selectCell(target.row, target.col);
      } else {
        setNameBoxVal(activeA1);
      }
      e.currentTarget.blur();
    }
  };

  return (
    <div className="h-8 px-2.5 bg-card border-b border-border/70 flex items-center gap-2 text-xs shrink-0 select-none">
      {/* Name Box */}
      <input
        value={nameBoxVal}
        onChange={(e) => setNameBoxVal(e.target.value)}
        onKeyDown={handleJump}
        onBlur={() => setNameBoxVal(activeA1)}
        title="Active Cell / Range Reference (Type e.g. B5 and press Enter to jump)"
        className="w-24 h-6 px-2 rounded border border-border/80 bg-background font-mono text-[11px] font-semibold text-center text-foreground outline-none focus:border-[#107c41]"
      />

      {/* Cancel / Commit / fx buttons */}
      <div className="flex items-center gap-0.5 border-r border-border/60 pr-2">
        <button
          type="button"
          onClick={cancelEditing}
          className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-rose-500 cursor-pointer"
          title="Cancel Cell Edit (Esc)"
        >
          <X className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={commitEditing}
          className="h-6 w-6 rounded hover:bg-secondary flex items-center justify-center text-emerald-600 cursor-pointer"
          title="Commit Entry (Enter)"
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setIsInsertFunctionOpen(true)}
          className="h-6 px-1.5 rounded hover:bg-secondary flex items-center justify-center text-[#107c41] dark:text-emerald-400 font-serif italic font-bold cursor-pointer"
          title="Insert Formula Function (fx)"
        >
          <FunctionSquare className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Live Formula / Value Bar */}
      <input
        value={draftInput}
        onChange={(e) => setDraftInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            setCellValue(activeCell.row, activeCell.col, draftInput);
            selectCell(activeCell.row + 1, activeCell.col);
          } else if (e.key === 'Escape') {
            cancelEditing();
          }
        }}
        placeholder="Enter value or =formula (e.g. =SUM(B4:E4), =IF(F4>1000,'High','Low'))"
        className="flex-1 h-6 px-2 rounded bg-background/60 border border-transparent focus:border-[#107c41]/50 font-mono text-xs text-foreground outline-none"
      />
    </div>
  );
};
