import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileSpreadsheet,
  Download,
  BarChart2,
  Users,
  Clock,
  Star,
  Sparkles,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterFormsStore } from '../stores/useMasterFormsStore';
import { useMasterSheetsStore } from '@/features/sheets/stores/useMasterSheetsStore';
import { FormsConverters } from '../formsConverters';
import { toast } from 'sonner';

const CHART_PALETTE = ['#7c3aed', '#2563eb', '#10b981', '#f59e0b', '#ec4899', '#06b6d4'];

export const MasterFormsAnalytics: React.FC = () => {
  const navigate = useNavigate();
  const { tabs, activeTabId, addSampleResponse } = useMasterFormsStore();
  const { openImportedWorkbook } = useMasterSheetsStore();
  const [tableFilter, setTableFilter] = useState('');

  const currentTab = tabs.find((t) => t.id === activeTabId);
  if (!currentTab) return null;

  const responses = currentTab.responses;
  const totalCount = responses.length;
  const avgSec =
    totalCount > 0
      ? Math.round(responses.reduce((s, r) => s + r.completionSec, 0) / totalCount)
      : 0;

  // Compute Rating / NPS headline metrics
  const ratingField = currentTab.fields.find((f) => f.type === 'rating');
  let avgRating = '—';
  if (ratingField && totalCount > 0) {
    const vals = responses
      .map((r) => Number(r.answers[ratingField.id]))
      .filter((n) => !Number.isNaN(n) && n > 0);
    if (vals.length > 0) {
      avgRating = `${(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)} ★`;
    }
  }

  const npsField = currentTab.fields.find((f) => f.type === 'nps');
  let npsScoreStr = '—';
  if (npsField && totalCount > 0) {
    const vals = responses
      .map((r) => Number(r.answers[npsField.id]))
      .filter((n) => !Number.isNaN(n));
    if (vals.length > 0) {
      const promoters = vals.filter((n) => n >= 9).length;
      const detractors = vals.filter((n) => n <= 6).length;
      const nps = Math.round(((promoters - detractors) / vals.length) * 100);
      npsScoreStr = nps >= 0 ? `+${nps}` : `${nps}`;
    }
  }

  const handleOpenInSheets = () => {
    const sheets = FormsConverters.toMasterSheetsWorksheets(currentTab);
    openImportedWorkbook(`${currentTab.title} — Responses`, sheets, null);
    toast.success('Exported Responses live into Master Sheets!');
    navigate('/canvas/sheets');
  };

  const questionFields = currentTab.fields.filter((f) => f.type !== 'section');
  const filteredResponses = responses.filter((r) =>
    !tableFilter.trim()
      ? true
      : r.respondentName.toLowerCase().includes(tableFilter.toLowerCase()) ||
        Object.values(r.answers).some((v) => String(v).toLowerCase().includes(tableFilter.toLowerCase()))
  );

  return (
    <div className="flex-1 overflow-y-auto bg-muted/40 p-6 pb-20 space-y-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Action Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold">{currentTab.title} — Live Analytics</h2>
            <p className="text-xs text-muted-foreground">
              Real-time visualization &amp; tabular inspection across {totalCount} collected submission(s)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                addSampleResponse();
                toast.success('Added sample response');
              }}
              className="h-8 text-xs gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#7c3aed]" /> + Sample Response
            </Button>
            <Button
              size="sm"
              onClick={handleOpenInSheets}
              className="h-8 text-xs gap-1.5 bg-[#107c41] hover:bg-[#0c6132] text-white"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Open in Master Sheets
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const blob = FormsConverters.exportResponsesXlsxBlob(currentTab);
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${currentTab.title}_Responses.xlsx`;
                a.click();
                URL.revokeObjectURL(url);
                toast.success('Downloaded Excel .xlsx');
              }}
              className="h-8 text-xs gap-1.5"
            >
              <Download className="h-3.5 w-3.5" /> .xlsx
            </Button>
          </div>
        </div>

        {/* 4 Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl border border-border bg-card shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total Responses</span>
              <Users className="h-4 w-4 text-[#7c3aed]" />
            </div>
            <div className="text-2xl font-black mt-1 text-foreground">{totalCount}</div>
          </div>
          <div className="p-4 rounded-2xl border border-border bg-card shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Avg. Time to Complete</span>
              <Clock className="h-4 w-4 text-blue-500" />
            </div>
            <div className="text-2xl font-black mt-1 text-foreground">{avgSec}s</div>
          </div>
          <div className="p-4 rounded-2xl border border-border bg-card shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Avg. Satisfaction</span>
              <Star className="h-4 w-4 text-amber-500" />
            </div>
            <div className="text-2xl font-black mt-1 text-amber-500">{avgRating}</div>
          </div>
          <div className="p-4 rounded-2xl border border-border bg-card shadow-xs">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Net Promoter Score</span>
              <BarChart2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black mt-1 text-emerald-600">{npsScoreStr}</div>
          </div>
        </div>

        {/* Per-Question Analytics Charts Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {questionFields.map((field, idx) => {
            const isChoice =
              field.type === 'multiple-choice' ||
              field.type === 'checkboxes' ||
              field.type === 'dropdown';

            const optionCounts: Record<string, number> = {};
            if (isChoice) {
              (field.options || []).forEach((o) => (optionCounts[o] = 0));
              responses.forEach((r) => {
                const ans = r.answers[field.id];
                if (Array.isArray(ans)) {
                  ans.forEach((x) => {
                    optionCounts[x] = (optionCounts[x] || 0) + 1;
                  });
                } else if (typeof ans === 'string' && ans) {
                  optionCounts[ans] = (optionCounts[ans] || 0) + 1;
                }
              });
            }

            const totalSelections = Math.max(
              1,
              Object.values(optionCounts).reduce((a, b) => a + b, 0)
            );

            return (
              <div key={field.id} className="rounded-2xl border border-border bg-card p-5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-sm text-foreground">
                    {idx + 1}. {field.title}
                  </div>
                  <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-secondary text-muted-foreground shrink-0">
                    {field.type}
                  </span>
                </div>

                {isChoice ? (
                  <div className="flex items-center gap-4">
                    {/* Donut SVG */}
                    <svg viewBox="0 0 110 110" className="w-24 h-24 shrink-0">
                      {(() => {
                        let offset = 0;
                        const r = 36;
                        const circ = 2 * Math.PI * r;
                        return Object.entries(optionCounts).map(([label, cnt], oi) => {
                          const seg = (cnt / totalSelections) * circ;
                          const circle = (
                            <circle
                              key={label}
                              cx="55"
                              cy="55"
                              r={r}
                              fill="transparent"
                              stroke={CHART_PALETTE[oi % CHART_PALETTE.length]}
                              strokeWidth="16"
                              strokeDasharray={`${seg} ${circ}`}
                              strokeDashoffset={-offset}
                              transform="rotate(-90 55 55)"
                            />
                          );
                          offset += seg;
                          return circle;
                        });
                      })()}
                    </svg>

                    {/* Bar Legend */}
                    <div className="flex-1 space-y-1.5 text-xs min-w-0">
                      {Object.entries(optionCounts).map(([opt, cnt], oi) => {
                        const pct = Math.round((cnt / totalSelections) * 100);
                        return (
                          <div key={opt} className="space-y-0.5">
                            <div className="flex justify-between text-[11px]">
                              <span className="truncate font-medium">{opt}</span>
                              <span className="font-mono text-muted-foreground">
                                {cnt} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: CHART_PALETTE[oi % CHART_PALETTE.length],
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : field.type === 'rating' || field.type === 'nps' ? (
                  <div className="space-y-2">
                    <div className="flex items-end gap-1.5 h-24 pt-2">
                      {Array.from({ length: field.maxRating || 5 }, (_, n) => {
                        const valNum = field.type === 'nps' ? n : n + 1;
                        const hits = responses.filter((r) => Number(r.answers[field.id]) === valNum).length;
                        const pct = totalCount > 0 ? Math.max(8, Math.round((hits / totalCount) * 100)) : 8;
                        return (
                          <div key={valNum} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
                            <span className="text-[10px] font-mono">{hits}</span>
                            <div
                              className="w-full rounded-t bg-[#7c3aed]"
                              style={{ height: `${pct}%`, opacity: hits > 0 ? 1 : 0.15 }}
                            />
                            <span className="text-[10px] font-mono text-muted-foreground">{valNum}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* Text responses list */
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {responses.slice(0, 4).map((r) => {
                      const ans = r.answers[field.id];
                      if (!ans) return null;
                      return (
                        <div key={r.id} className="p-2 rounded-lg bg-secondary/40 text-xs">
                          <span className="font-semibold text-[#7c3aed] mr-1.5">{r.respondentName}:</span>
                          <span>{String(ans)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Tabular Submissions Browser */}
        <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-border/60 flex items-center justify-between gap-3">
            <div className="font-bold text-sm">Individual Submissions ({filteredResponses.length})</div>
            <div className="relative w-56">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={tableFilter}
                onChange={(e) => setTableFilter(e.target.value)}
                placeholder="Search submissions..."
                className="w-full h-7 pl-8 pr-2.5 rounded-lg border border-border bg-background text-xs outline-none focus:border-[#7c3aed]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-secondary/50 border-b border-border text-muted-foreground">
                  <th className="py-2 px-3 font-semibold">Respondent</th>
                  <th className="py-2 px-3 font-semibold">Submitted</th>
                  {questionFields.slice(0, 4).map((f) => (
                    <th key={f.id} className="py-2 px-3 font-semibold truncate max-w-[160px]">
                      {f.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredResponses.map((r) => (
                  <tr key={r.id} className="hover:bg-secondary/30">
                    <td className="py-2.5 px-3 font-semibold text-foreground">{r.respondentName}</td>
                    <td className="py-2.5 px-3 text-muted-foreground font-mono text-[11px]">{r.submittedAt}</td>
                    {questionFields.slice(0, 4).map((f) => {
                      const val = r.answers[f.id];
                      return (
                        <td key={f.id} className="py-2.5 px-3 truncate max-w-[180px]">
                          {Array.isArray(val) ? val.join(', ') : String(val ?? '—')}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
