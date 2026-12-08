import React from 'react';
import {
  Plus,
  Trash2,
  Table as TableIcon,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { EditorEngine } from '../editorEngine';

export const MasterDocsTableToolbar: React.FC = () => {
  const { activeTable } = useMasterDocsStore();

  if (!activeTable.tableElement || !activeTable.selectedCell) return null;

  return (
    <div className="flex items-center gap-1 p-1 bg-card/95 backdrop-blur-md border border-border shadow-lg rounded-xl text-xs text-foreground animate-in fade-in duration-150">
      <div className="flex items-center gap-1 px-1.5 text-muted-foreground font-semibold">
        <TableIcon className="h-3.5 w-3.5 text-primary" />
        <span className="text-[11px]">Table</span>
      </div>

      <div className="h-4 w-px bg-border/60" />

      {/* Row Actions */}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => EditorEngine.addTableRowAbove(activeTable.selectedCell)}
        className="h-6 px-1.5 text-[11px] gap-1"
        title="Add row above"
      >
        <ArrowUp className="h-3 w-3" />
        <span>+Row Above</span>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => EditorEngine.addTableRowBelow(activeTable.selectedCell)}
        className="h-6 px-1.5 text-[11px] gap-1"
        title="Add row below"
      >
        <ArrowDown className="h-3 w-3" />
        <span>+Row Below</span>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => EditorEngine.deleteTableRow(activeTable.selectedCell)}
        className="h-6 px-1.5 text-[11px] text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
        title="Delete current row"
      >
        <Trash2 className="h-3 w-3" />
        <span>Row</span>
      </Button>

      <div className="h-4 w-px bg-border/60" />

      {/* Column Actions */}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => EditorEngine.addTableColumnLeft(activeTable.selectedCell)}
        className="h-6 px-1.5 text-[11px] gap-1"
        title="Add column left"
      >
        <ArrowLeft className="h-3 w-3" />
        <span>+Col Left</span>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => EditorEngine.addTableColumnRight(activeTable.selectedCell)}
        className="h-6 px-1.5 text-[11px] gap-1"
        title="Add column right"
      >
        <ArrowRight className="h-3 w-3" />
        <span>+Col Right</span>
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => EditorEngine.deleteTableColumn(activeTable.selectedCell)}
        className="h-6 px-1.5 text-[11px] text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
        title="Delete current column"
      >
        <Trash2 className="h-3 w-3" />
        <span>Col</span>
      </Button>

      <div className="h-4 w-px bg-border/60" />

      {/* Delete Table */}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => EditorEngine.deleteTable(activeTable.selectedCell)}
        className="h-6 px-1.5 text-[11px] text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
        title="Delete table"
      >
        <Trash2 className="h-3 w-3" />
        <span>Delete Table</span>
      </Button>
    </div>
  );
};
