import React from 'react';
import {
  Type,
  AlignLeft,
  CircleDot,
  CheckSquare,
  ChevronDownCircle,
  Star,
  Gauge,
  Calendar,
  Upload,
  SplitSquareVertical,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  Plus,
  X,
  GitBranch,
  GripVertical,
} from 'lucide-react';
import { useMasterFormsStore } from '../stores/useMasterFormsStore';
import { FORM_FIELD_CATALOG } from '../formsTemplates';
import { FormFieldType } from '../types';

export const MasterFormsBuilder: React.FC = () => {
  const {
    tabs,
    activeTabId,
    updateFormMeta,
    setActiveFieldId,
    addField,
    updateField,
    duplicateField,
    deleteField,
    moveField,
  } = useMasterFormsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);
  if (!currentTab) return null;

  const activeField = currentTab.fields.find((f) => f.id === currentTab.activeFieldId) || currentTab.fields[0] || null;

  const getFieldIcon = (type: FormFieldType) => {
    switch (type) {
      case 'short-text':
        return <Type className="h-3.5 w-3.5 text-blue-500" />;
      case 'long-text':
        return <AlignLeft className="h-3.5 w-3.5 text-indigo-500" />;
      case 'multiple-choice':
        return <CircleDot className="h-3.5 w-3.5 text-[#7c3aed]" />;
      case 'checkboxes':
        return <CheckSquare className="h-3.5 w-3.5 text-emerald-600" />;
      case 'dropdown':
        return <ChevronDownCircle className="h-3.5 w-3.5 text-cyan-600" />;
      case 'rating':
        return <Star className="h-3.5 w-3.5 text-amber-500" />;
      case 'nps':
        return <Gauge className="h-3.5 w-3.5 text-rose-500" />;
      case 'date':
        return <Calendar className="h-3.5 w-3.5 text-orange-500" />;
      case 'file-upload':
        return <Upload className="h-3.5 w-3.5 text-teal-600" />;
      default:
        return <SplitSquareVertical className="h-3.5 w-3.5 text-slate-500" />;
    }
  };

  return (
    <div className="flex-1 flex overflow-hidden bg-muted/40">
      {/* Left Pane: Field Toolbox & Form Outline */}
      <aside className="w-56 border-r border-border/70 bg-card/85 backdrop-blur-xs flex flex-col shrink-0 overflow-y-auto pb-10 select-none">
        <div className="p-3 border-b border-border/50">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
            Add Field Types
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {FORM_FIELD_CATALOG.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => addField(item.type)}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-border/60 bg-secondary/30 hover:border-[#7c3aed] hover:bg-violet-500/5 text-left text-[11px] font-medium transition-all cursor-pointer"
                title={item.description}
              >
                {getFieldIcon(item.type)}
                <span className="truncate">{item.label.split(' ')[0]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 flex-1">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
            Question Outline ({currentTab.fields.length})
          </div>
          <div className="space-y-1">
            {currentTab.fields.map((f, idx) => {
              const isAct = f.id === activeField?.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFieldId(f.id)}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-[11.5px] cursor-pointer transition-all ${
                    isAct
                      ? 'bg-[#7c3aed]/15 text-[#7c3aed] dark:text-violet-300 font-semibold'
                      : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-70 w-4">{idx + 1}.</span>
                  {getFieldIcon(f.type)}
                  <span className="truncate flex-1">{f.title}</span>
                  {f.required && <span className="text-rose-500 font-bold">*</span>}
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Center Interactive Form Designer Canvas */}
      <div className="flex-1 overflow-y-auto p-6 pb-20 flex flex-col items-center">
        <div className="w-full max-w-2xl space-y-4">
          {/* Aesthetic Top Banner Title Card (Google/MS Forms Authentic Signature) */}
          <div className="rounded-2xl border border-border/80 bg-card shadow-md overflow-hidden">
            <div style={{ background: currentTab.theme.headerGradient }} className="h-24 p-5 flex items-end">
              <span className="text-[11px] font-bold uppercase tracking-widest text-white/85">
                {currentTab.settings.isQuiz ? 'Auto-Graded Assessment Quiz' : 'Interactive Survey Form'}
              </span>
            </div>
            <div className="p-6 space-y-2">
              <input
                value={currentTab.title}
                onChange={(e) => updateFormMeta(e.target.value, undefined)}
                placeholder="Form Title"
                className="w-full text-2xl font-extrabold text-foreground bg-transparent outline-none border-b border-transparent focus:border-[#7c3aed] pb-1"
              />
              <textarea
                rows={2}
                value={currentTab.description}
                onChange={(e) => updateFormMeta(undefined, e.target.value)}
                placeholder="Add instructions or context for respondents..."
                className="w-full text-xs text-muted-foreground bg-transparent outline-none resize-none leading-relaxed"
              />
            </div>
          </div>

          {/* Question Cards Stack */}
          {currentTab.fields.map((field, idx) => {
            const isSelected = field.id === activeField?.id;
            const hasBranching = (field.branchRules?.length || 0) > 0;

            return (
              <div
                key={field.id}
                onClick={() => setActiveFieldId(field.id)}
                className={`group relative rounded-2xl border bg-card p-5 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#7c3aed] ring-2 ring-[#7c3aed]/20 shadow-lg border-l-[6px]'
                    : 'border-border/80 hover:border-foreground/30 shadow-xs'
                }`}
              >
                {/* Header Row */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <GripVertical className="h-4 w-4 opacity-40" />
                    <span
                      style={{ backgroundColor: currentTab.theme.accentColor }}
                      className="h-5 w-5 rounded-md text-white text-[10.5px] font-bold flex items-center justify-center shrink-0"
                    >
                      {idx + 1}
                    </span>
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-secondary">
                      {field.type.replace('-', ' ')}
                    </span>
                    {hasBranching && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 flex items-center gap-1">
                        <GitBranch className="h-3 w-3" /> Branching
                      </span>
                    )}
                    {currentTab.settings.isQuiz && field.points && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600">
                        {field.points} pts
                      </span>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div
                    className={`flex items-center gap-0.5 transition-opacity ${
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveField(idx, idx - 1)}
                      className="p-1.5 rounded hover:bg-secondary text-muted-foreground disabled:opacity-30 cursor-pointer"
                      title="Move Up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === currentTab.fields.length - 1}
                      onClick={() => moveField(idx, idx + 1)}
                      className="p-1.5 rounded hover:bg-secondary text-muted-foreground disabled:opacity-30 cursor-pointer"
                      title="Move Down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateField(field.id)}
                      className="p-1.5 rounded hover:bg-secondary text-blue-500 cursor-pointer"
                      title="Duplicate Question"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {currentTab.fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteField(field.id)}
                        className="p-1.5 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                        title="Delete Question"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Editable Prompt & Subtitle */}
                <input
                  value={field.title}
                  onChange={(e) => updateField(field.id, { title: e.target.value })}
                  className="w-full text-base font-bold text-foreground bg-transparent outline-none border-b border-transparent focus:border-[#7c3aed] pb-0.5 mb-1"
                  placeholder="Enter your question..."
                />
                {isSelected && field.type !== 'section' && (
                  <input
                    value={field.subtitle || ''}
                    onChange={(e) => updateField(field.id, { subtitle: e.target.value })}
                    placeholder="Optional helper subtitle..."
                    className="w-full text-xs text-muted-foreground bg-transparent outline-none mb-3"
                  />
                )}

                {/* Field Preview / Options Editor */}
                <div className="mt-2">
                  {(field.type === 'multiple-choice' ||
                    field.type === 'checkboxes' ||
                    field.type === 'dropdown') && (
                    <div className="space-y-1.5">
                      {(field.options || []).map((opt, optIdx) => (
                        <div key={optIdx} className="flex items-center gap-2 text-xs">
                          <span className="h-4 w-4 rounded-full border border-border/90 flex items-center justify-center text-[9px] text-muted-foreground shrink-0">
                            {field.type === 'dropdown' ? optIdx + 1 : field.type === 'checkboxes' ? '✓' : ''}
                          </span>
                          <input
                            value={opt}
                            onChange={(e) => {
                              const next = [...(field.options || [])];
                              next[optIdx] = e.target.value;
                              updateField(field.id, { options: next });
                            }}
                            className="flex-1 h-7 px-2 rounded bg-secondary/30 border border-transparent focus:border-[#7c3aed] outline-none"
                          />
                          {isSelected && (field.options?.length || 0) > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = (field.options || []).filter((_, i) => i !== optIdx);
                                updateField(field.id, { options: next });
                              }}
                              className="p-1 text-muted-foreground hover:text-rose-500 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                      {isSelected && (
                        <button
                          type="button"
                          onClick={() =>
                            updateField(field.id, {
                              options: [...(field.options || []), `Option ${(field.options?.length || 0) + 1}`],
                            })
                          }
                          className="mt-1 text-xs font-semibold text-[#7c3aed] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Option
                        </button>
                      )}
                    </div>
                  )}

                  {field.type === 'short-text' && (
                    <div className="h-9 px-3 rounded-lg border border-dashed border-border bg-secondary/20 flex items-center text-xs text-muted-foreground">
                      {field.placeholder || 'Short answer text input...'}
                    </div>
                  )}

                  {field.type === 'long-text' && (
                    <div className="h-16 p-3 rounded-lg border border-dashed border-border bg-secondary/20 text-xs text-muted-foreground">
                      {field.placeholder || 'Multi-line paragraph response area...'}
                    </div>
                  )}

                  {field.type === 'rating' && (
                    <div className="flex items-center gap-2 py-1">
                      {Array.from({ length: field.maxRating || 5 }, (_, s) => (
                        <Star key={s} className="h-6 w-6 text-amber-400 fill-amber-400/30" />
                      ))}
                    </div>
                  )}

                  {field.type === 'nps' && (
                    <div className="grid grid-cols-11 gap-1 pt-1">
                      {Array.from({ length: 11 }, (_, n) => (
                        <div
                          key={n}
                          className="h-7 rounded border border-border bg-secondary/30 flex items-center justify-center text-[11px] font-mono text-muted-foreground"
                        >
                          {n}
                        </div>
                      ))}
                    </div>
                  )}

                  {field.type === 'date' && (
                    <div className="h-9 w-48 px-3 rounded-lg border border-dashed border-border bg-secondary/20 flex items-center justify-between text-xs text-muted-foreground">
                      <span>MM / DD / YYYY</span>
                      <Calendar className="h-3.5 w-3.5" />
                    </div>
                  )}

                  {field.type === 'file-upload' && (
                    <div className="h-14 rounded-lg border border-dashed border-border bg-secondary/20 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                      <Upload className="h-4 w-4 text-teal-600" />
                      <span>Respondent file attachment dropzone</span>
                    </div>
                  )}
                </div>

                {/* Card Footer: Required Toggle */}
                {field.type !== 'section' && (
                  <div className="mt-4 pt-2.5 border-t border-border/40 flex items-center justify-between text-xs">
                    <span className="text-[11px] text-muted-foreground">
                      {field.validation && field.validation !== 'none'
                        ? `Validation: ${field.validation.toUpperCase()}`
                        : 'No extra validation'}
                    </span>
                    <label
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-2 cursor-pointer font-medium"
                    >
                      <span>Required</span>
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) => updateField(field.id, { required: e.target.checked })}
                        className="accent-[#7c3aed] h-3.5 w-3.5 cursor-pointer"
                      />
                    </label>
                  </div>
                )}
              </div>
            );
          })}

          {/* Quick Bottom Add Question Strip */}
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => addField('multiple-choice')}
              className="px-4 py-2 rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-semibold flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Add New Question
            </button>
          </div>
        </div>
      </div>

      {/* Right Pane: Field Properties, Validation & Conditional Branching Inspector */}
      <aside className="w-64 border-l border-border/70 bg-card/90 backdrop-blur-md p-3.5 pb-14 overflow-y-auto shrink-0 select-none">
        {!activeField ? (
          <div className="text-xs text-muted-foreground text-center py-8">Select a question card to configure logic &amp; validation.</div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="font-bold uppercase tracking-wider text-[11px] text-[#7c3aed] border-b border-border/60 pb-2">
              Field Inspector
            </div>

            <div>
              <label className="font-semibold block mb-1">Question Type</label>
              <select
                value={activeField.type}
                onChange={(e) => updateField(activeField.id, { type: e.target.value as FormFieldType })}
                className="w-full h-8 px-2 rounded-lg border border-border bg-background outline-none"
              >
                {FORM_FIELD_CATALOG.map((c) => (
                  <option key={c.type} value={c.type}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            {(activeField.type === 'short-text' || activeField.type === 'long-text') && (
              <div>
                <label className="font-semibold block mb-1">Input Validation Rule</label>
                <select
                  value={activeField.validation || 'none'}
                  onChange={(e) => updateField(activeField.id, { validation: e.target.value as any })}
                  className="w-full h-8 px-2 rounded-lg border border-border bg-background outline-none"
                >
                  <option value="none">No Validation</option>
                  <option value="email">Valid Email Address</option>
                  <option value="number">Numeric Value Only</option>
                  <option value="min-10">Minimum 10 Characters</option>
                </select>
              </div>
            )}

            {/* Quiz Answer Key & Score (When Quiz Mode Active) */}
            {currentTab.settings.isQuiz &&
              (activeField.type === 'multiple-choice' || activeField.type === 'dropdown') && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300 text-[11px] uppercase">
                    Quiz Answer Key
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Correct Option</label>
                    <select
                      value={activeField.correctOption || ''}
                      onChange={(e) => updateField(activeField.id, { correctOption: e.target.value })}
                      className="w-full h-7 px-2 rounded border border-border bg-background"
                    >
                      <option value="">-- Select Answer --</option>
                      {(activeField.options || []).map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">Points Weight</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={activeField.points || 10}
                      onChange={(e) => updateField(activeField.id, { points: Number(e.target.value) || 10 })}
                      className="w-full h-7 px-2 rounded border border-border bg-background font-mono"
                    />
                  </div>
                </div>
              )}

            {/* Conditional Skip Branching */}
            {activeField.type === 'multiple-choice' && (
              <div className="p-3 rounded-xl bg-secondary/40 border border-border space-y-2.5">
                <div className="font-bold flex items-center gap-1.5 text-[11px] uppercase text-foreground">
                  <GitBranch className="h-3.5 w-3.5 text-[#7c3aed]" /> Conditional Branching
                </div>
                <p className="text-[10.5px] text-muted-foreground leading-snug">
                  Route respondents directly to a target question or submit based on chosen option:
                </p>
                {(activeField.options || []).map((opt) => {
                  const rule = activeField.branchRules?.find((r) => r.optionValue === opt);
                  return (
                    <div key={opt} className="space-y-1">
                      <div className="text-[10.5px] font-semibold truncate">If &ldquo;{opt}&rdquo; &rarr;</div>
                      <select
                        value={rule?.jumpToFieldId || ''}
                        onChange={(e) => {
                          const target = e.target.value;
                          const rest = (activeField.branchRules || []).filter((r) => r.optionValue !== opt);
                          const nextRules = target ? [...rest, { optionValue: opt, jumpToFieldId: target }] : rest;
                          updateField(activeField.id, { branchRules: nextRules });
                        }}
                        className="w-full h-7 px-1.5 rounded border border-border bg-background text-[11px]"
                      >
                        <option value="">Next Question (Default)</option>
                        {currentTab.fields
                          .filter((f) => f.id !== activeField.id)
                          .map((targetF, i) => (
                            <option key={targetF.id} value={targetF.id}>
                              Q{currentTab.fields.findIndex((x) => x.id === targetF.id) + 1}: {targetF.title.slice(0, 22)}
                            </option>
                          ))}
                        <option value="submit">End &amp; Submit Form</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
