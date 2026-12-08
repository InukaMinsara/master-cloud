import * as XLSX from 'xlsx';
import { FormDocumentTab } from './types';
import { createBlankWorksheet } from '@/features/sheets/sheetsTemplates';
import { WorksheetTab, SheetCell } from '@/features/sheets/types';
import { cellKey, FormulaEvaluator } from '@/features/sheets/formulaEngine';

export class FormsConverters {
  /**
   * Build 2D table rows representing all responses + headers
   */
  static buildResponsesTableAoA(form: FormDocumentTab): string[][] {
    const answerFields = form.fields.filter((f) => f.type !== 'section');
    const headers = [
      'Submission ID',
      'Respondent',
      'Submitted At',
      'Time (s)',
      ...(form.settings.isQuiz ? ['Quiz Score'] : []),
      ...answerFields.map((f) => f.title),
    ];

    const rows = form.responses.map((resp) => {
      const cells = answerFields.map((f) => {
        const val = resp.answers[f.id];
        if (Array.isArray(val)) return val.join(', ');
        if (val === undefined || val === null) return '';
        return String(val);
      });
      return [
        resp.id,
        resp.respondentName,
        resp.submittedAt,
        String(resp.completionSec),
        ...(form.settings.isQuiz
          ? [`${resp.quizScore ?? 0}/${resp.quizTotal ?? 0}`]
          : []),
        ...cells,
      ];
    });

    return [headers, ...rows];
  }

  /**
   * Export form responses directly into an Excel (.xlsx) Blob
   */
  static exportResponsesXlsxBlob(form: FormDocumentTab): Blob {
    const aoa = this.buildResponsesTableAoA(form);
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    XLSX.utils.book_append_sheet(wb, ws, 'Form Responses');
    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Blob([buf], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  /**
   * Export form responses as CSV string
   */
  static exportResponsesCsv(form: FormDocumentTab): string {
    const aoa = this.buildResponsesTableAoA(form);
    return aoa
      .map((row) =>
        row
          .map((cell) =>
            cell.includes(',') || cell.includes('"') || cell.includes('\n')
              ? `"${cell.replace(/"/g, '""')}"`
              : cell
          )
          .join(',')
      )
      .join('\n');
  }

  /**
   * Convert collected Form Responses into a styled Master Sheets WorksheetTab
   */
  static toMasterSheetsWorksheets(form: FormDocumentTab): WorksheetTab[] {
    const aoa = this.buildResponsesTableAoA(form);
    const ws = createBlankWorksheet(
      `${form.title.slice(0, 24)} Data`,
      Math.max(35, aoa.length + 10),
      Math.max(12, (aoa[0]?.length || 6) + 2)
    );
    ws.tabColor = form.theme.accentColor;
    ws.freezeRow = 1;
    ws.filterEnabled = true;

    const cells: Record<string, SheetCell> = {};
    aoa.forEach((row, rIdx) => {
      row.forEach((val, cIdx) => {
        if (cIdx === 0 || cIdx === 2) ws.colWidths[cIdx] = 140;
        else if (rIdx === 0) ws.colWidths[cIdx] = Math.max(135, Math.min(240, val.length * 7.5));

        cells[cellKey(rIdx, cIdx)] = {
          raw: val,
          style:
            rIdx === 0
              ? {
                  bold: true,
                  color: '#ffffff',
                  backgroundColor: form.theme.accentColor || '#7c3aed',
                  borderBottom: '2px solid #0f172a',
                }
              : rIdx % 2 === 0
              ? { backgroundColor: '#f8fafc' }
              : undefined,
        };
      });
    });

    ws.cells = cells;
    ws.cells = FormulaEvaluator.evaluateSheetAndRelated([ws], ws.id);
    return [ws];
  }

  /**
   * Print clean Form Summary / Questionnaire Sheet
   */
  static printFormSummary(form: FormDocumentTab): void {
    const fieldsHtml = form.fields
      .map(
        (f, i) =>
          `<div style="border:1px solid #cbd5e1;border-radius:10px;padding:14px;margin-bottom:12px;"><div style="font-weight:700;font-size:13px;margin-bottom:6px;">${
            f.type === 'section' ? `SECTION: ${f.title}` : `${i + 1}. ${f.title}${f.required ? ' *' : ''}`
          }</div>${
            f.options
              ? `<ul style="margin:6px 0 0 18px;font-size:12px;color:#475569;">${f.options
                  .map((o) => `<li>${o}</li>`)
                  .join('')}</ul>`
              : `<div style="height:26px;border-bottom:1px dashed #94a3b8;margin-top:8px;"></div>`
          }</div>`
      )
      .join('');

    const win = window.open('', '_blank', 'width=900,height=720');
    if (!win) return;
    win.document.write(
      `<!DOCTYPE html><html><head><title>${form.title}</title><style>body{font-family:Inter,system-ui,sans-serif;max-width:740px;margin:28px auto;color:#0f172a;}</style></head><body><h1 style="color:${form.theme.accentColor};margin-bottom:6px;">${form.title}</h1><p style="color:#475569;font-size:13px;margin-bottom:24px;">${form.description}</p>${fieldsHtml}</body></html>`
    );
    win.document.close();
    setTimeout(() => win.print(), 250);
  }
}
