import React, { useState, useMemo } from 'react';
import {
  Star,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Send,
  LayoutList,
  Layers,
  Upload,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMasterFormsStore } from '../stores/useMasterFormsStore';
import { FormField, FormResponseSubmission } from '../types';

export const MasterFormsResponder: React.FC = () => {
  const {
    tabs,
    activeTabId,
    updateTheme,
    submitResponse,
    setModeView,
  } = useMasterFormsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  const [respondentName, setRespondentName] = useState('');
  const [answers, setAnswers] = useState<Record<string, string | string[] | number>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [cardStep, setCardStep] = useState(0);
  const [startedAt] = useState(() => Date.now());
  const [submittedRecord, setSubmittedRecord] = useState<FormResponseSubmission | null>(null);

  // Compute active visible field order accounting for Conditional Branching
  const visibleFields = useMemo(() => {
    if (!currentTab) return [];
    const list: FormField[] = [];
    const fields = currentTab.fields;
    let i = 0;
    const visited = new Set<string>();
    while (i < fields.length) {
      const f = fields[i];
      if (visited.has(f.id)) break;
      visited.add(f.id);
      list.push(f);

      const ans = answers[f.id];
      const rule =
        f.branchRules && typeof ans === 'string'
          ? f.branchRules.find((r) => r.optionValue === ans)
          : undefined;
      if (rule) {
        if (rule.jumpToFieldId === 'submit') break;
        const jumpIdx = fields.findIndex((x) => x.id === rule.jumpToFieldId);
        if (jumpIdx > i) {
          i = jumpIdx;
          continue;
        }
      }
      i++;
    }
    return list;
  }, [currentTab, answers]);

  if (!currentTab) return null;

  const isConversational = currentTab.theme.displayStyle === 'conversational';
  const questionFields = visibleFields.filter((f) => f.type !== 'section');

  const answeredCount = questionFields.filter((f) => {
    const v = answers[f.id];
    return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== '';
  }).length;
  const progressPct =
    questionFields.length > 0 ? Math.round((answeredCount / questionFields.length) * 100) : 100;

  const validateFields = (targetFields: FormField[]): boolean => {
    const nextErrors: Record<string, string> = {};
    targetFields.forEach((f) => {
      if (f.type === 'section') return;
      const val = answers[f.id];
      const isEmpty = Array.isArray(val)
        ? val.length === 0
        : val === undefined || String(val).trim() === '';

      if (f.required && isEmpty) {
        nextErrors[f.id] = 'This question is required.';
        return;
      }
      if (!isEmpty && typeof val === 'string') {
        if (f.validation === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim())) {
          nextErrors[f.id] = 'Please enter a valid email address.';
        } else if (f.validation === 'number' && Number.isNaN(Number(val.trim()))) {
          nextErrors[f.id] = 'Please enter a numeric value.';
        } else if (f.validation === 'min-10' && val.trim().length < 10) {
          nextErrors[f.id] = 'Please enter at least 10 characters.';
        }
      }
    });
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!validateFields(visibleFields)) return;
    const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
    const saved = submitResponse(respondentName, answers, elapsedSec);
    if (saved) setSubmittedRecord(saved);
  };

  const renderFieldInput = (field: FormField) => {
    const val = answers[field.id];
    const err = errors[field.id];

    return (
      <div
        key={field.id}
        className={`rounded-2xl border bg-card p-5 space-y-3 shadow-xs ${
          err ? 'border-rose-500 ring-1 ring-rose-500/30' : 'border-border/80'
        }`}
      >
        <div>
          <div className="font-bold text-base text-foreground">
            {field.title}
            {field.required && <span className="text-rose-500 ml-1">*</span>}
          </div>
          {field.subtitle && (
            <p className="text-xs text-muted-foreground mt-0.5">{field.subtitle}</p>
          )}
        </div>

        {field.type === 'short-text' && (
          <input
            value={String(val || '')}
            onChange={(e) => setAnswers((a) => ({ ...a, [field.id]: e.target.value }))}
            placeholder={field.placeholder || 'Your answer...'}
            className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm outline-none focus:border-[#7c3aed]"
          />
        )}

        {field.type === 'long-text' && (
          <textarea
            rows={3}
            value={String(val || '')}
            onChange={(e) => setAnswers((a) => ({ ...a, [field.id]: e.target.value }))}
            placeholder={field.placeholder || 'Write your detailed response...'}
            className="w-full p-3 rounded-xl border border-border bg-background text-sm outline-none focus:border-[#7c3aed]"
          />
        )}

        {field.type === 'multiple-choice' && (
          <div className="space-y-2">
            {(field.options || []).map((opt) => {
              const checked = val === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setAnswers((a) => ({ ...a, [field.id]: opt }))}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-sm flex items-center gap-3 cursor-pointer transition-all ${
                    checked
                      ? 'border-[#7c3aed] bg-[#7c3aed]/10 font-semibold text-foreground'
                      : 'border-border hover:bg-secondary/50'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      checked ? 'border-[#7c3aed]' : 'border-muted-foreground/50'
                    }`}
                  >
                    {checked && <span className="h-2 w-2 rounded-full bg-[#7c3aed]" />}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {field.type === 'checkboxes' && (
          <div className="space-y-2">
            {(field.options || []).map((opt) => {
              const arr = Array.isArray(val) ? val : [];
              const checked = arr.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    const next = checked ? arr.filter((x) => x !== opt) : [...arr, opt];
                    setAnswers((a) => ({ ...a, [field.id]: next }));
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-left text-sm flex items-center gap-3 cursor-pointer transition-all ${
                    checked
                      ? 'border-[#7c3aed] bg-[#7c3aed]/10 font-semibold text-foreground'
                      : 'border-border hover:bg-secondary/50'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded border flex items-center justify-center text-[10px] shrink-0 ${
                      checked
                        ? 'bg-[#7c3aed] border-[#7c3aed] text-white font-bold'
                        : 'border-muted-foreground/50'
                    }`}
                  >
                    {checked ? '✓' : ''}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {field.type === 'dropdown' && (
          <select
            value={String(val || '')}
            onChange={(e) => setAnswers((a) => ({ ...a, [field.id]: e.target.value }))}
            className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm outline-none focus:border-[#7c3aed]"
          >
            <option value="">Select an option...</option>
            {(field.options || []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        )}

        {field.type === 'rating' && (
          <div className="flex items-center gap-2 py-1">
            {Array.from({ length: field.maxRating || 5 }, (_, i) => i + 1).map((n) => {
              const active = Number(val || 0) >= n;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setAnswers((a) => ({ ...a, [field.id]: n }))}
                  className="p-1 rounded-lg hover:scale-110 transition-transform cursor-pointer"
                >
                  <Star
                    className={`h-8 w-8 ${
                      active ? 'text-amber-400 fill-amber-400' : 'text-muted-foreground/30'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        )}

        {field.type === 'nps' && (
          <div className="grid grid-cols-11 gap-1.5 pt-1">
            {Array.from({ length: 11 }, (_, n) => {
              const selected = val === n;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setAnswers((a) => ({ ...a, [field.id]: n }))}
                  className={`h-9 rounded-lg border text-xs font-mono font-bold cursor-pointer transition-all ${
                    selected
                      ? 'bg-[#7c3aed] text-white border-[#7c3aed] shadow-sm scale-105'
                      : 'border-border bg-secondary/30 hover:bg-secondary'
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>
        )}

        {field.type === 'date' && (
          <input
            type="date"
            value={String(val || '')}
            onChange={(e) => setAnswers((a) => ({ ...a, [field.id]: e.target.value }))}
            className="h-10 px-3 rounded-xl border border-border bg-background text-sm outline-none focus:border-[#7c3aed]"
          />
        )}

        {field.type === 'file-upload' && (
          <label className="flex items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-border hover:border-[#7c3aed] cursor-pointer text-xs text-muted-foreground">
            <Upload className="h-4 w-4 text-[#7c3aed]" />
            <span>{val ? `Attached: ${val}` : 'Click to attach local file'}</span>
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setAnswers((a) => ({ ...a, [field.id]: f.name }));
              }}
            />
          </label>
        )}

        {err && (
          <div className="text-xs text-rose-500 font-medium flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5" /> {err}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto bg-muted/40 p-6 pb-20 flex flex-col items-center">
      {/* Preview Layout Switcher */}
      <div className="w-full max-w-2xl mb-4 flex items-center justify-between text-xs">
        <span className="font-semibold text-muted-foreground">
          Live Interactive Preview
        </span>
        <div className="flex items-center gap-1 bg-card border border-border rounded-xl p-1">
          <button
            type="button"
            onClick={() => updateTheme({ displayStyle: 'classic' })}
            className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              !isConversational ? 'bg-[#7c3aed] text-white font-semibold' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" /> Classic Forms
          </button>
          <button
            type="button"
            onClick={() => {
              updateTheme({ displayStyle: 'conversational' });
              setCardStep(0);
            }}
            className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              isConversational ? 'bg-[#7c3aed] text-white font-semibold' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Layers className="h-3.5 w-3.5" /> Card Flow
          </button>
        </div>
      </div>

      {!currentTab.settings.acceptingResponses ? (
        <div className="w-full max-w-xl rounded-2xl border border-border bg-card p-8 text-center space-y-2 shadow-lg">
          <h3 className="font-bold text-lg">This Form Is Closed</h3>
          <p className="text-xs text-muted-foreground">
            Enable &ldquo;Accepting ON&rdquo; in Settings to collect new submissions.
          </p>
        </div>
      ) : submittedRecord ? (
        <div className="w-full max-w-xl rounded-2xl border border-border bg-card overflow-hidden shadow-xl">
          <div style={{ background: currentTab.theme.headerGradient }} className="h-4" />
          <div className="p-8 text-center space-y-4">
            <CheckCircle2 className="h-14 w-14 text-emerald-500 mx-auto" />
            <h2 className="text-2xl font-extrabold">{currentTab.settings.thankYouTitle}</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              {currentTab.settings.thankYouMessage}
            </p>
            {currentTab.settings.isQuiz && submittedRecord.quizTotal !== undefined && (
              <div className="inline-block px-5 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
                <div className="text-xs uppercase font-bold text-emerald-600">Quiz Score</div>
                <div className="text-3xl font-black text-emerald-600">
                  {submittedRecord.quizScore} / {submittedRecord.quizTotal}
                </div>
              </div>
            )}
            <div className="flex justify-center gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setAnswers({});
                  setSubmittedRecord(null);
                  setCardStep(0);
                }}
              >
                Submit Another Response
              </Button>
              <Button
                onClick={() => setModeView('responses')}
                className="bg-[#7c3aed] hover:bg-[#6d28d9] text-white"
              >
                View Analytics ({currentTab.responses.length})
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="w-full max-w-2xl space-y-4">
          {/* Header Banner */}
          <div className="rounded-2xl border border-border/80 bg-card shadow-md overflow-hidden">
            <div style={{ background: currentTab.theme.headerGradient }} className="h-20 p-5 flex items-end justify-between text-white">
              <span className="font-bold text-xs uppercase tracking-wider opacity-90">Master Forms</span>
              {currentTab.settings.showProgressBar && (
                <span className="text-xs font-mono font-bold bg-black/25 px-2.5 py-0.5 rounded-full">
                  {progressPct}% Completed
                </span>
              )}
            </div>
            <div className="p-6 space-y-3">
              <h1 className="text-2xl font-extrabold">{currentTab.title}</h1>
              <p className="text-xs text-muted-foreground leading-relaxed">{currentTab.description}</p>
              <input
                value={respondentName}
                onChange={(e) => setRespondentName(e.target.value)}
                placeholder="Your Name (optional)"
                className="w-full sm:w-72 h-8 px-3 rounded-lg border border-border bg-secondary/30 text-xs outline-none focus:border-[#7c3aed]"
              />
            </div>
          </div>

          {isConversational ? (
            /* Conversational Card-by-Card Flow */
            <div className="space-y-4">
              {visibleFields[cardStep] && renderFieldInput(visibleFields[cardStep])}
              <div className="flex items-center justify-between">
                <Button
                  type="button"
                  variant="outline"
                  disabled={cardStep === 0}
                  onClick={() => setCardStep((s) => Math.max(0, s - 1))}
                  className="gap-1.5"
                >
                  <ArrowLeft className="h-4 w-4" /> Previous
                </Button>
                <span className="text-xs text-muted-foreground font-mono">
                  Step {cardStep + 1} of {visibleFields.length}
                </span>
                {cardStep < visibleFields.length - 1 ? (
                  <Button
                    type="button"
                    onClick={() => {
                      const curF = visibleFields[cardStep];
                      if (curF && !validateFields([curF])) return;
                      setCardStep((s) => Math.min(visibleFields.length - 1, s + 1));
                    }}
                    className="bg-[#7c3aed] hover:bg-[#6d28d9] text-white gap-1.5"
                  >
                    Next <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button type="submit" className="bg-[#7c3aed] hover:bg-[#6d28d9] text-white gap-1.5">
                    <Send className="h-4 w-4" /> Submit Form
                  </Button>
                )}
              </div>
            </div>
          ) : (
            /* Classic Multi-Card Forms Scroll */
            <>
              {visibleFields.map((field) =>
                field.type === 'section' ? (
                  <div key={field.id} className="rounded-xl bg-[#7c3aed]/10 border-l-4 border-[#7c3aed] p-4">
                    <h3 className="font-bold text-sm">{field.title}</h3>
                    {field.subtitle && <p className="text-xs text-muted-foreground">{field.subtitle}</p>}
                  </div>
                ) : (
                  renderFieldInput(field)
                )
              )}

              <div className="flex justify-end pt-2">
                <Button type="submit" className="bg-[#7c3aed] hover:bg-[#6d28d9] text-white px-6 gap-2 font-semibold shadow-md">
                  <Send className="h-4 w-4" /> Submit Response
                </Button>
              </div>
            </>
          )}
        </form>
      )}
    </div>
  );
};
