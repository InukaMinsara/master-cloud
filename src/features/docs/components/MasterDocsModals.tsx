import React, { useState } from 'react';
import {
  X,
  Type,
  PieChart,
  Shapes,
  Mail,
  BookMarked,
  ShieldAlert,
  Sparkles,
  Check,
  Plus,
  Trash2,
  Lock,
  Unlock,
  Info,
  HardDrive,
  Cpu,
  CheckCircle2,
  Globe,
  Keyboard,
  Bookmark,
  Footprints,
  Frame,
  Table as TableIcon,
  Sliders,
  Languages,
  ArrowRight,
  FilePlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMasterDocsStore } from '../stores/useMasterDocsStore';
import { EditorEngine } from '../editorEngine';
import { CitationItem, MailMergeRecipient } from '../types';
import { toast } from 'sonner';

export const MasterDocsModals: React.FC = () => {
  const {
    isSymbolsOpen,
    setIsSymbolsOpen,
    isEquationsOpen,
    setIsEquationsOpen,
    isChartOpen,
    setIsChartOpen,
    isShapesOpen,
    setIsShapesOpen,
    isMailMergeOpen,
    setIsMailMergeOpen,
    isCitationsOpen,
    setIsCitationsOpen,
    isWatermarkOpen,
    setIsWatermarkOpen,
    isProtectOpen,
    setIsProtectOpen,
    isSpellingOpen,
    setIsSpellingOpen,
    isAboutOpen,
    setIsAboutOpen,
    isBookmarkModalOpen,
    setIsBookmarkModalOpen,
    isFootnoteModalOpen,
    setIsFootnoteModalOpen,
    isPageBorderOpen,
    setIsPageBorderOpen,
    isCoverPageOpen,
    setIsCoverPageOpen,
    isTextToTableOpen,
    setIsTextToTableOpen,
    isParagraphModalOpen,
    setIsParagraphModalOpen,
    isTranslateOpen,
    setIsTranslateOpen,
    setIsKeyboardShortcutsOpen,
    setIsFontModalOpen,
    paperTheme,
    setPaperTheme,
    tabs,
    activeTabId,
    setWatermark,
    setPageBorder,
    setProtection,
    addCitation,
    mailMerge,
    setMailMergeRecipients,
    toggleMailMergePreview,
    updateContent,
  } = useMasterDocsStore();

  const currentTab = tabs.find((t) => t.id === activeTabId);

  // Global Escape key handler for all sub-modals
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSymbolsOpen(false);
        setIsEquationsOpen(false);
        setIsChartOpen(false);
        setIsShapesOpen(false);
        setIsMailMergeOpen(false);
        setIsCitationsOpen(false);
        setIsWatermarkOpen(false);
        setIsProtectOpen(false);
        setIsSpellingOpen(false);
        setIsAboutOpen(false);
        setIsKeyboardShortcutsOpen(false);
        setIsBookmarkModalOpen(false);
        setIsFootnoteModalOpen(false);
        setIsPageBorderOpen(false);
        setIsCoverPageOpen(false);
        setIsTextToTableOpen(false);
        setIsParagraphModalOpen(false);
        setIsTranslateOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Symbol groups
  const SYMBOL_GROUPS = [
    { name: 'Common', symbols: ['©', '®', '™', '§', '¶', '•', '—', '–', '†', '‡'] },
    { name: 'Currency', symbols: ['$', '€', '£', '¥', '₹', '₽', '₩', '₿', '¢'] },
    { name: 'Math', symbols: ['±', '×', '÷', '≠', '≈', '≤', '≥', '∞', '∑', '√', '∫', '∆'] },
    { name: 'Arrows', symbols: ['←', '→', '↑', '↓', '↔', '⇒', '⇔', '↗', '↘'] },
    { name: 'Greek', symbols: ['α', 'β', 'γ', 'δ', 'ε', 'θ', 'λ', 'μ', 'π', 'σ', 'φ', 'Ω'] },
  ];

  // Equations state
  const [customEquation, setCustomEquation] = useState('x = (-b ± √(b² - 4ac)) / (2a)');
  const [equationLabel, setEquationLabel] = useState('Eq. 1');

  // Chart state
  const [chartType, setChartType] = useState<'bar' | 'pie' | 'line'>('bar');
  const [chartTitle, setChartTitle] = useState('Quarterly Performance Breakdown');
  const [chartData, setChartData] = useState([
    { label: 'Q1', value: 45 },
    { label: 'Q2', value: 78 },
    { label: 'Q3', value: 62 },
    { label: 'Q4', value: 95 },
  ]);

  // Bookmark & Footnote state
  const [bookmarkName, setBookmarkName] = useState('');
  const [footnoteText, setFootnoteText] = useState('');
  const [isEndnoteMode, setIsEndnoteMode] = useState(false);

  // Page Border state
  const [borderStyle, setBorderStyle] = useState<'none' | 'thin' | 'double' | 'dashed' | 'accent'>(
    currentTab?.metadata.pageBorder?.style || 'thin'
  );
  const [borderColor, setBorderColor] = useState(currentTab?.metadata.pageBorder?.color || '#2563eb');

  // Text-to-Table state
  const [rawTableText, setRawTableText] = useState('Item, Department, Budget\nCloud Drive, Infrastructure, $2400\nWPS Engine, Frontend, $1800');
  const [tableDelimiter, setTableDelimiter] = useState(',');

  // Paragraph Dialog state
  const [paraLineHeight, setParaLineHeight] = useState('1.5');
  const [paraBeforePt, setParaBeforePt] = useState(0);
  const [paraAfterPt, setParaAfterPt] = useState(8);
  const [paraLeftIndent, setParaLeftIndent] = useState(0);
  const [paraFirstLine, setParaFirstLine] = useState(0);
  const [paraAlign, setParaAlign] = useState<'left' | 'center' | 'right' | 'justify'>('left');

  // Translate Helper state
  const [translateSrc, setTranslateSrc] = useState('');
  const [translateTargetLang, setTranslateTargetLang] = useState('si');
  const [translateResult, setTranslateResult] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);

  React.useEffect(() => {
    if (isTranslateOpen) {
      const sel = window.getSelection()?.toString()?.trim();
      if (sel) setTranslateSrc(sel);
    }
  }, [isTranslateOpen]);

  React.useEffect(() => {
    if (isTextToTableOpen) {
      const sel = window.getSelection()?.toString()?.trim();
      if (sel && sel.includes('\n')) setRawTableText(sel);
    }
  }, [isTextToTableOpen]);

  // Watermark state
  const [wmText, setWmText] = useState(currentTab?.metadata.watermark.text || 'CONFIDENTIAL');
  const [wmColor, setWmColor] = useState(currentTab?.metadata.watermark.color || '#94a3b8');
  const [wmOpacity, setWmOpacity] = useState(currentTab?.metadata.watermark.opacity || 0.15);

  // Citation state
  const [citAuthor, setCitAuthor] = useState('');
  const [citTitle, setCitTitle] = useState('');
  const [citYear, setCitYear] = useState('2026');
  const [citType, setCitType] = useState<'book' | 'journal' | 'website'>('journal');

  // Protection state
  const [lockPassword, setLockPassword] = useState('');

  // Spelling state
  const [spellingIssues, setSpellingIssues] = useState<string[]>([]);

  const handleInsertSymbol = (sym: string) => {
    EditorEngine.insertSymbol(sym);
    setIsSymbolsOpen(false);
    toast.success(`Inserted symbol: ${sym}`);
  };

  const handleInsertEquation = () => {
    EditorEngine.insertEquation(customEquation, equationLabel);
    setIsEquationsOpen(false);
    toast.success('Equation inserted');
  };

  const handleInsertChart = () => {
    EditorEngine.insertChart(chartType, chartTitle, chartData);
    setIsChartOpen(false);
    toast.success('Chart inserted');
  };

  const handleApplyWatermark = () => {
    setWatermark({
      enabled: true,
      text: wmText,
      color: wmColor,
      opacity: wmOpacity,
      angle: -45,
    });
    setIsWatermarkOpen(false);
    toast.success('Watermark applied to document');
  };

  const handleRemoveWatermark = () => {
    setWatermark({ enabled: false, text: '' });
    setIsWatermarkOpen(false);
    toast.info('Watermark removed');
  };

  const handleAddCitation = () => {
    if (!citAuthor || !citTitle) {
      toast.error('Please enter citation author and title');
      return;
    }
    const newCit: CitationItem = {
      id: 'cit_' + Date.now(),
      author: citAuthor,
      title: citTitle,
      year: citYear || '2026',
      type: citType,
    };
    addCitation(newCit);

    // Insert in-text citation
    EditorEngine.insertSymbol(`(${citAuthor.split(',')[0].trim()}, ${citYear}) `);
    setCitAuthor('');
    setCitTitle('');
    setIsCitationsOpen(false);
    toast.success('Citation added');
  };

  const handleInsertBibliography = () => {
    if (!currentTab || currentTab.citations.length === 0) {
      toast.error('No citations registered yet.');
      return;
    }
    let bibHtml = `
      <div class="master-docs-bibliography" style="margin-top: 32px; border-top: 2px solid #cbd5e1; padding-top: 16px;">
        <h3 style="color: #1e3a8a; font-size: 16px; margin-bottom: 12px;">REFERENCES & BIBLIOGRAPHY</h3>
        <ul style="list-style: none; padding-left: 0; font-size: 13px; line-height: 1.6;">
    `;
    currentTab.citations.forEach((c) => {
      bibHtml += `<li style="margin-bottom: 8px; text-indent: -24px; padding-left: 24px;">${c.author} (${c.year}). <em>${c.title}</em>. [${c.type.toUpperCase()}].</li>`;
    });
    bibHtml += `</ul></div><p><br></p>`;
    EditorEngine.restoreSelection();
    document.execCommand('insertHTML', false, bibHtml);
    setIsCitationsOpen(false);
    toast.success('Bibliography generated');
  };

  return (
    <>
      {/* 1. SYMBOLS & SPECIAL CHARACTERS MODAL */}
      {isSymbolsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Type className="h-4 w-4 text-blue-500" /> Insert Special Character
              </h3>
              <button onClick={() => setIsSymbolsOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {SYMBOL_GROUPS.map((group) => (
                <div key={group.name} className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase">{group.name}</span>
                  <div className="grid grid-cols-6 gap-1.5">
                    {group.symbols.map((sym) => (
                      <button
                        key={sym}
                        onClick={() => handleInsertSymbol(sym)}
                        className="h-10 rounded-xl bg-secondary/50 border border-border hover:bg-primary hover:text-primary-foreground font-mono text-base font-semibold transition-all hover:scale-105 flex items-center justify-center"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. EQUATIONS MODAL */}
      {isEquationsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm">Insert Mathematical Formula</h3>
              <button onClick={() => setIsEquationsOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* Presets */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">Formula Presets</span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { name: 'Quadratic Formula', f: 'x = (-b ± √(b² - 4ac)) / (2a)' },
                  { name: 'Pythagorean Theorem', f: 'a² + b² = c²' },
                  { name: 'Euler’s Identity', f: 'e^(iπ) + 1 = 0' },
                  { name: 'Area of Circle', f: 'A = πr²' },
                  { name: 'Fourier Transform', f: 'F(ω) = ∫ f(t) e^(-iωt) dt' },
                  { name: 'Einstein Mass-Energy', f: 'E = mc²' },
                ].map((item) => (
                  <button
                    key={item.name}
                    onClick={() => setCustomEquation(item.f)}
                    className="p-2.5 rounded-xl border border-border bg-secondary/40 text-left hover:border-primary/50 hover:bg-secondary transition-colors"
                  >
                    <span className="font-semibold block text-foreground">{item.name}</span>
                    <span className="text-[11px] text-muted-foreground font-mono mt-0.5 truncate block">{item.f}</span>
                  </button>
                ))}
              </div>
            </div>
            {/* Custom Formula Input */}
            <div className="space-y-2 pt-2">
              <label className="text-xs font-semibold text-foreground">Formula Expression</label>
              <Input
                value={customEquation}
                onChange={(e) => setCustomEquation(e.target.value)}
                className="font-mono text-xs"
              />
              <div className="flex items-center gap-2 pt-1">
                <label className="text-xs font-medium text-muted-foreground">Equation Label:</label>
                <Input
                  value={equationLabel}
                  onChange={(e) => setEquationLabel(e.target.value)}
                  className="h-7 text-xs w-28"
                  placeholder="Eq. 1"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
              <Button variant="ghost" size="sm" onClick={() => setIsEquationsOpen(false)} className="text-xs">
                Cancel
              </Button>
              <Button variant="default" size="sm" onClick={handleInsertEquation} className="text-xs bg-blue-600 hover:bg-blue-700 text-white">
                Insert Equation
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 3. CHARTS MODAL */}
      {isChartOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <PieChart className="h-4 w-4 text-emerald-500" /> Insert Data Chart
              </h3>
              <button onClick={() => setIsChartOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Chart Type</label>
                <div className="flex gap-2">
                  <Button
                    variant={chartType === 'bar' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setChartType('bar')}
                    className="flex-1 text-xs"
                  >
                    Bar Chart
                  </Button>
                  <Button
                    variant={chartType === 'pie' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setChartType('pie')}
                    className="flex-1 text-xs"
                  >
                    Donut / Pie
                  </Button>
                  <Button
                    variant={chartType === 'line' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setChartType('line')}
                    className="flex-1 text-xs"
                  >
                    Line Trend
                  </Button>
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Chart Title</label>
                <Input value={chartTitle} onChange={(e) => setChartTitle(e.target.value)} className="text-xs" />
              </div>
              <div className="space-y-1.5">
                <label className="font-semibold block">Series Data (4 items)</label>
                <div className="grid grid-cols-2 gap-2">
                  {chartData.map((d, idx) => (
                    <div key={idx} className="flex gap-1.5">
                      <Input
                        value={d.label}
                        onChange={(e) => {
                          const next = [...chartData];
                          next[idx].label = e.target.value;
                          setChartData(next);
                        }}
                        className="h-7 text-xs w-20"
                      />
                      <Input
                        type="number"
                        value={d.value}
                        onChange={(e) => {
                          const next = [...chartData];
                          next[idx].value = Number(e.target.value) || 0;
                          setChartData(next);
                        }}
                        className="h-7 text-xs flex-1"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
              <Button variant="ghost" size="sm" onClick={() => setIsChartOpen(false)} className="text-xs">
                Cancel
              </Button>
              <Button variant="default" size="sm" onClick={handleInsertChart} className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                Insert Chart
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 4. SHAPES MODAL */}
      {isShapesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Shapes className="h-4 w-4 text-purple-500" /> Insert Vector Shape
              </h3>
              <button onClick={() => setIsShapesOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5 text-xs text-center">
              {[
                { type: 'rectangle', label: 'Rectangle' },
                { type: 'circle', label: 'Circle' },
                { type: 'arrow', label: 'Arrow' },
                { type: 'star', label: 'Star' },
                { type: 'callout', label: 'Callout Bubble' },
              ].map((s) => (
                <button
                  key={s.type}
                  onClick={() => {
                    EditorEngine.insertShape(s.type as any);
                    setIsShapesOpen(false);
                    toast.success(`Inserted ${s.label}`);
                  }}
                  className="p-3 rounded-xl border border-border bg-secondary/30 hover:bg-primary/10 hover:border-primary/50 transition-colors flex flex-col items-center justify-center gap-1.5"
                >
                  <Shapes className="h-5 w-5 text-purple-500" />
                  <span className="font-medium">{s.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. WATERMARK MODAL */}
      {isWatermarkOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm">Document Watermark</h3>
              <button onClick={() => setIsWatermarkOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Presets</label>
                <div className="flex flex-wrap gap-1.5">
                  {['CONFIDENTIAL', 'DRAFT', 'DO NOT COPY', 'URGENT', 'INTERNAL USE'].map((p) => (
                    <button
                      key={p}
                      onClick={() => setWmText(p)}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                        wmText === p ? 'bg-primary text-primary-foreground border-primary' : 'bg-secondary/40 border-border text-muted-foreground'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Custom Watermark Text</label>
                <Input value={wmText} onChange={(e) => setWmText(e.target.value)} className="text-xs" />
              </div>
              <div>
                <label className="font-semibold block mb-1">Opacity: {Math.round(wmOpacity * 100)}%</label>
                <input
                  type="range"
                  min="0.05"
                  max="0.4"
                  step="0.05"
                  value={wmOpacity}
                  onChange={(e) => setWmOpacity(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border/60">
              <Button variant="ghost" size="sm" onClick={handleRemoveWatermark} className="text-xs text-rose-500">
                Remove
              </Button>
              <Button variant="default" size="sm" onClick={handleApplyWatermark} className="text-xs bg-blue-600 hover:bg-blue-700 text-white">
                Apply Watermark
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 6. CITATIONS & BIBLIOGRAPHY MODAL */}
      {isCitationsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <BookMarked className="h-4 w-4 text-blue-500" /> Citations & Bibliography
              </h3>
              <button onClick={() => setIsCitationsOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Author(s)</label>
                <Input placeholder="e.g. Wright, A. &amp; Turing, A." value={citAuthor} onChange={(e) => setCitAuthor(e.target.value)} className="text-xs" />
              </div>
              <div>
                <label className="font-semibold block mb-1">Title</label>
                <Input placeholder="e.g. Scalable Flash Topologies in Enterprise Systems" value={citTitle} onChange={(e) => setCitTitle(e.target.value)} className="text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold block mb-1">Year</label>
                  <Input value={citYear} onChange={(e) => setCitYear(e.target.value)} className="text-xs" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Source Type</label>
                  <select
                    value={citType}
                    onChange={(e: any) => setCitType(e.target.value)}
                    className="w-full h-9 rounded-md border border-border bg-secondary/50 px-2 text-xs"
                  >
                    <option value="journal">Journal Article</option>
                    <option value="book">Book / Monograph</option>
                    <option value="website">Website / Report</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border/60">
              <Button variant="outline" size="sm" onClick={handleInsertBibliography} className="text-xs">
                Insert Bibliography
              </Button>
              <Button variant="default" size="sm" onClick={handleAddCitation} className="text-xs bg-blue-600 hover:bg-blue-700 text-white">
                Add &amp; Cite
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 7. MAIL MERGE MODAL */}
      {isMailMergeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Mail className="h-4 w-4 text-indigo-500" /> Mail Merge Assistant
              </h3>
              <button onClick={() => setIsMailMergeOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase">1. Insert Merge Field at Cursor</span>
              <div className="flex flex-wrap gap-1.5">
                {['FirstName', 'LastName', 'Company', 'Email', 'City'].map((field) => (
                  <Button
                    key={field}
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      EditorEngine.insertSymbol(`{{${field}}}`);
                      toast.success(`Inserted {{${field}}}`);
                    }}
                    className="text-xs h-7 gap-1"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{`{{${field}}}`}</span>
                  </Button>
                ))}
              </div>
              <div className="pt-2">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase block mb-1">
                  2. Active Recipient Records ({mailMerge.recipients.length} Loaded)
                </span>
                <div className="border border-border/80 rounded-xl overflow-hidden max-h-40 overflow-y-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-secondary/60 text-muted-foreground border-b border-border">
                      <tr>
                        <th className="p-2">Name</th>
                        <th className="p-2">Company</th>
                        <th className="p-2">Email</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {mailMerge.recipients.map((r, i) => (
                        <tr key={i} className="hover:bg-secondary/30">
                          <td className="p-2 font-medium">{r.FirstName} {r.LastName}</td>
                          <td className="p-2 text-muted-foreground">{r.Company}</td>
                          <td className="p-2 text-muted-foreground">{r.Email}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border/60">
              <Button
                variant={mailMerge.active ? 'default' : 'outline'}
                size="sm"
                onClick={toggleMailMergePreview}
                className="text-xs"
              >
                {mailMerge.active ? 'Exit Preview' : 'Preview Live Values'}
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  if (!currentTab) return;
                  let batchHtml = '';
                  mailMerge.recipients.forEach((rec, idx) => {
                    let pageContent = currentTab.content;
                    for (const [k, v] of Object.entries(rec)) {
                      pageContent = pageContent.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'gi'), v);
                    }
                    batchHtml += pageContent;
                    if (idx < mailMerge.recipients.length - 1) {
                      batchHtml += '<hr class="master-docs-page-break" /><p><br></p>';
                    }
                  });
                  updateContent(batchHtml);
                  setIsMailMergeOpen(false);
                  toast.success(`Generated ${mailMerge.recipients.length} merged documents!`);
                }}
                className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                Finish &amp; Merge All
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 8. DOCUMENT PROTECTION MODAL */}
      {isProtectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-500" /> Document Protection
              </h3>
              <button onClick={() => setIsProtectOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <p className="text-muted-foreground leading-relaxed">
                Lock this document to prevent accidental modifications, edits, or deletions.
              </p>
              <div>
                <label className="font-semibold block mb-1">Optional Protection Password</label>
                <Input
                  type="password"
                  placeholder="Leave empty for quick lock"
                  value={lockPassword}
                  onChange={(e) => setLockPassword(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border/60">
              {currentTab?.metadata.isProtected ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setProtection(false);
                    setIsProtectOpen(false);
                  }}
                  className="text-xs text-emerald-600 gap-1.5"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  <span>Unlock Document</span>
                </Button>
              ) : (
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    setProtection(true, lockPassword || undefined);
                    setIsProtectOpen(false);
                  }}
                  className="text-xs bg-amber-600 hover:bg-amber-700 text-white gap-1.5 ml-auto"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Lock Document</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 9. SPELLING & GRAMMAR ASSISTANT MODAL */}
      {isSpellingOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-500" /> Spelling &amp; Grammar Assistant
              </h3>
              <button
                type="button"
                onClick={() => setIsSpellingOpen(false)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Content scan */}
            <div className="space-y-3 text-xs">
              {(() => {
                const text = currentTab ? currentTab.content.replace(/<[^>]*>/g, ' ') : '';
                const COMMON_TYPOS: Record<string, string> = {
                  teh: 'the',
                  recieve: 'receive',
                  seperate: 'separate',
                  definately: 'definitely',
                  occured: 'occurred',
                  untill: 'until',
                  truely: 'truly',
                  accomodate: 'accommodate',
                  beleive: 'believe',
                  goverment: 'government',
                  tommorrow: 'tomorrow',
                  adress: 'address',
                  calender: 'calendar',
                  wich: 'which',
                  thier: 'their',
                };

                const words = text.match(/\b[A-Za-z]+\b/g) || [];
                const issues: { word: string; suggestion: string; type: string }[] = [];

                // Check repeated words (e.g. "the the")
                const repeatedMatch = text.match(/\b([A-Za-z]+)\s+\1\b/i);
                if (repeatedMatch) {
                  issues.push({
                    word: `${repeatedMatch[1]} ${repeatedMatch[1]}`,
                    suggestion: repeatedMatch[1],
                    type: 'Repeated word',
                  });
                }

                // Check typos
                words.forEach((w) => {
                  const lower = w.toLowerCase();
                  if (COMMON_TYPOS[lower] && !issues.some((i) => i.word.toLowerCase() === lower)) {
                    issues.push({
                      word: w,
                      suggestion: COMMON_TYPOS[lower],
                      type: 'Spelling suggestion',
                    });
                  }
                });

                if (issues.length === 0) {
                  return (
                    <div className="flex flex-col items-center justify-center py-6 text-center space-y-3">
                      <div className="h-12 w-12 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                        <Check className="h-6 w-6" />
                      </div>
                      <div>
                        <span className="font-bold text-sm block text-foreground">
                          Spelling and Grammar Check Complete
                        </span>
                        <span className="text-muted-foreground text-xs mt-1 block">
                          No spelling or grammatical issues found in this document.
                        </span>
                      </div>
                      <div className="px-3 py-1 bg-secondary/50 rounded-full text-[11px] text-muted-foreground">
                        Scanned {words.length.toLocaleString()} words
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    <div className="text-[11px] font-semibold text-muted-foreground uppercase">
                      Issues Found ({issues.length})
                    </div>
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {issues.map((issue, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl border border-border bg-secondary/30 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-semibold text-amber-600 uppercase">
                              {issue.type}
                            </span>
                            <span className="font-mono text-rose-500 line-through">{issue.word}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-foreground">
                              Suggestion: <span className="text-emerald-600">{issue.suggestion}</span>
                            </span>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                if (!currentTab) return;
                                const updated = currentTab.content.replace(
                                  new RegExp(`\\b${issue.word}\\b`, 'g'),
                                  issue.suggestion
                                );
                                updateContent(updated);
                                toast.success(`Changed "${issue.word}" to "${issue.suggestion}"`);
                              }}
                              className="h-6 px-2 text-[11px] border-emerald-500/40 text-emerald-600 hover:bg-emerald-50"
                            >
                              Change
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="flex justify-end pt-2 border-t border-border/60">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsSpellingOpen(false)}
                className="text-xs"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── 10. ABOUT MASTER DOCS MODAL ── */}
      {isAboutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in-50 duration-150 select-none p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Header Banner */}
            <div className="relative px-6 py-5 bg-gradient-to-r from-blue-600 via-indigo-600 to-sky-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center font-black text-xl tracking-tighter text-white shadow-inner">
                  W
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base text-white">Master Docs</h3>
                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-white/20 text-white border border-white/20">
                      v2.5
                    </span>
                  </div>
                  <p className="text-xs text-white/80">WPS Office & Microsoft Word Compatible Suite</p>
                </div>
              </div>
              <button
                onClick={() => setIsAboutOpen(false)}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/20 transition-colors"
                title="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              {/* Cloud Connection Badge */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                  </span>
                  Master Cloud Ecosystem Connected
                </div>
                <span className="text-[11px] font-mono bg-emerald-500/20 px-2 py-0.5 rounded-md font-bold">
                  10 TB Quota
                </span>
              </div>

              {/* Grid of specs */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-border bg-secondary/30 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <HardDrive className="h-3.5 w-3.5 text-blue-500" />
                    Storage Engine
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    10 TB Ultra-fast Cloud drive with real-time crash recovery & autosave.
                  </p>
                </div>

                <div className="p-3 rounded-xl border border-border bg-secondary/30 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Globe className="h-3.5 w-3.5 text-indigo-500" />
                    Typography System
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    3,000+ fonts across 34 languages (Sinhala, Tamil, Arabic, etc.) + custom upload.
                  </p>
                </div>

                <div className="p-3 rounded-xl border border-border bg-secondary/30 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Cpu className="h-3.5 w-3.5 text-purple-500" />
                    Layout Compatibility
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    WPS Simplified & Classic Dual-Ribbon, print margins, multi-column, and rulers.
                  </p>
                </div>

                <div className="p-3 rounded-xl border border-border bg-secondary/30 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    Format Interop
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Native DOCX, PDF, Markdown, TXT, HTML, RTF, JSON export & import.
                  </p>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="pt-2 border-t border-border/60">
                <div className="text-[11px] font-semibold text-muted-foreground uppercase mb-2">
                  Quick Utilities
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setIsAboutOpen(false);
                      setIsKeyboardShortcutsOpen(true);
                    }}
                    className="h-7 text-xs gap-1.5"
                  >
                    <Keyboard className="h-3.5 w-3.5 text-blue-500" />
                    Keyboard Shortcuts
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setIsAboutOpen(false);
                      setIsFontModalOpen(true);
                    }}
                    className="h-7 text-xs gap-1.5"
                  >
                    <Type className="h-3.5 w-3.5 text-indigo-500" />
                    Manage 3000+ Fonts
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPaperTheme(paperTheme === 'eye-protection' ? 'light' : 'eye-protection');
                      toast.success(
                        paperTheme === 'eye-protection'
                          ? 'Standard paper restored'
                          : 'WPS Eye Comfort mode enabled'
                      );
                    }}
                    className="h-7 text-xs gap-1.5"
                  >
                    <span>👁️ Toggle Eye Comfort</span>
                  </Button>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-border/60 bg-secondary/30 flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">
                © {new Date().getFullYear()} Master Cloud Corporation. All rights reserved.
              </span>
              <Button
                variant="default"
                size="sm"
                onClick={() => setIsAboutOpen(false)}
                className="h-7 text-xs px-3"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 11. BOOKMARK MANAGER MODAL */}
      {isBookmarkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Bookmark className="h-4 w-4 text-rose-500" /> Bookmark Manager
              </h3>
              <button onClick={() => setIsBookmarkModalOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="flex gap-2">
                <Input
                  placeholder="Bookmark name (e.g. Executive_Summary)"
                  value={bookmarkName}
                  onChange={(e) => setBookmarkName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && bookmarkName.trim()) {
                      EditorEngine.insertBookmark(bookmarkName.trim().replace(/\s+/g, '_'));
                      toast.success(`Inserted bookmark "${bookmarkName.trim()}"`);
                      setBookmarkName('');
                      setIsBookmarkModalOpen(false);
                    }
                  }}
                  autoFocus
                  className="text-xs h-8 flex-1"
                />
                <Button
                  size="sm"
                  onClick={() => {
                    const clean = (bookmarkName.trim() || `Section_${Date.now().toString(36)}`).replace(/\s+/g, '_');
                    EditorEngine.insertBookmark(clean);
                    toast.success(`Inserted bookmark "${clean}"`);
                    setBookmarkName('');
                    setIsBookmarkModalOpen(false);
                  }}
                  className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Add
                </Button>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase">Document Bookmarks</span>
                <div className="border border-border/80 rounded-xl max-h-44 overflow-y-auto divide-y divide-border/40">
                  {(() => {
                    const editor = document.querySelector('.master-docs-page-canvas [contenteditable]');
                    const bms = editor ? Array.from(editor.querySelectorAll('a.master-docs-bookmark')) : [];
                    if (bms.length === 0) {
                      return <div className="p-4 text-center text-muted-foreground italic">No bookmarks in this document yet.</div>;
                    }
                    return bms.map((bm, i) => {
                      const bmId = bm.id || bm.getAttribute('name') || `bm_${i}`;
                      return (
                        <div key={bmId + i} className="flex items-center justify-between px-3 py-2 hover:bg-secondary/40">
                          <span className="font-mono font-semibold text-foreground truncate">⚓ {bmId}</span>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                EditorEngine.jumpToElementById(bmId);
                                setIsBookmarkModalOpen(false);
                              }}
                              className="h-6 px-2 text-[11px] gap-1"
                            >
                              Go To <ArrowRight className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                bm.remove();
                                const ed = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
                                if (ed) updateContent(ed.innerHTML);
                                toast.info(`Removed bookmark "${bmId}"`);
                              }}
                              className="h-6 px-2 text-[11px] text-rose-500 hover:bg-rose-500/10"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 12. FOOTNOTE & ENDNOTE MODAL */}
      {isFootnoteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Footprints className="h-4 w-4 text-emerald-500" /> Insert Footnote / Endnote
              </h3>
              <button onClick={() => setIsFootnoteModalOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="flex gap-2">
                <Button
                  variant={!isEndnoteMode ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setIsEndnoteMode(false)}
                  className="flex-1 text-xs"
                >
                  Footnote (Numeric [1])
                </Button>
                <Button
                  variant={isEndnoteMode ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setIsEndnoteMode(true)}
                  className="flex-1 text-xs"
                >
                  Endnote (Roman [i1])
                </Button>
              </div>
              <div>
                <label className="font-semibold block mb-1">Annotation / Citation Note</label>
                <Input
                  placeholder="Enter footnote explanation or source citation..."
                  value={footnoteText}
                  onChange={(e) => setFootnoteText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && footnoteText.trim()) {
                      const existing = (currentTab?.content.match(/class="master-docs-fn-ref"/g) || []).length;
                      const nextIdx = existing + 1;
                      EditorEngine.insertFootnote(footnoteText.trim(), nextIdx, isEndnoteMode);
                      const ed = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
                      if (ed) updateContent(ed.innerHTML);
                      toast.success(`${isEndnoteMode ? 'Endnote' : 'Footnote'} [${nextIdx}] inserted`);
                      setFootnoteText('');
                      setIsFootnoteModalOpen(false);
                    }
                  }}
                  autoFocus
                  className="text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
              <Button variant="ghost" size="sm" onClick={() => setIsFootnoteModalOpen(false)} className="text-xs">Cancel</Button>
              <Button
                variant="default"
                size="sm"
                disabled={!footnoteText.trim()}
                onClick={() => {
                  const existing = (currentTab?.content.match(/class="master-docs-fn-ref"/g) || []).length;
                  const nextIdx = existing + 1;
                  EditorEngine.insertFootnote(footnoteText.trim(), nextIdx, isEndnoteMode);
                  const ed = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
                  if (ed) updateContent(ed.innerHTML);
                  toast.success(`${isEndnoteMode ? 'Endnote' : 'Footnote'} [${nextIdx}] inserted`);
                  setFootnoteText('');
                  setIsFootnoteModalOpen(false);
                }}
                className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                Insert Note
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 13. PAGE BORDERS MODAL */}
      {isPageBorderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Frame className="h-4 w-4 text-blue-500" /> Page Borders
              </h3>
              <button onClick={() => setIsPageBorderOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="font-semibold block">Border Setting</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'none' as const, label: 'None' },
                  { id: 'thin' as const, label: 'Clean Box' },
                  { id: 'double' as const, label: 'Classic Double' },
                  { id: 'dashed' as const, label: 'Dashed Frame' },
                  { id: 'accent' as const, label: 'Executive Shadow' },
                ].map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBorderStyle(b.id)}
                    className={`p-2.5 rounded-xl border text-left font-medium transition-colors cursor-pointer ${
                      borderStyle === b.id ? 'border-blue-600 bg-blue-600/10 text-blue-600 dark:text-blue-400' : 'border-border bg-secondary/40 hover:bg-secondary'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <div>
                <label className="font-semibold block mb-1.5">Border Color</label>
                <div className="flex items-center gap-2">
                  {['#2563eb', '#0f172a', '#059669', '#b45309', '#991b1b', '#64748b'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBorderColor(c)}
                      className={`h-6 w-6 rounded-full border cursor-pointer ${borderColor === c ? 'ring-2 ring-blue-500 scale-110' : 'border-border'}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
              <Button variant="ghost" size="sm" onClick={() => setIsPageBorderOpen(false)} className="text-xs">Cancel</Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  setPageBorder({ style: borderStyle, color: borderColor, width: 2 });
                  setIsPageBorderOpen(false);
                  toast.success(borderStyle === 'none' ? 'Page border removed' : 'Page border applied');
                }}
                className="text-xs bg-blue-600 hover:bg-blue-700 text-white"
              >
                Apply Border
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 14. COVER PAGE PRESETS MODAL */}
      {isCoverPageOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <FilePlus className="h-4 w-4 text-blue-600" /> Insert Cover Page
              </h3>
              <button onClick={() => setIsCoverPageOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 text-xs">
              {[
                { id: 'executive' as const, title: 'Executive Corporate', desc: 'Blue left accent gradient band with title, subtitle & metadata block' },
                { id: 'academic' as const, title: 'Academic & Research Paper', desc: 'Centered classic double-framed scholarly title page' },
                { id: 'minimal' as const, title: 'Modern Minimal Clean', desc: 'Crisp typography with horizontal baseline divider' },
              ].map((cp) => (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => {
                    if (!currentTab) return;
                    setIsCoverPageOpen(false);
                    EditorEngine.insertCoverPage(cp.id, currentTab.title, currentTab.metadata.author);
                    const ed = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
                    if (ed) updateContent(ed.innerHTML);
                    const canvas = document.querySelector('.master-docs-page-canvas') as HTMLElement | null;
                    canvas?.scrollTo({ top: 0, behavior: 'smooth' });
                    toast.success(`Inserted "${cp.title}" cover page`);
                  }}
                  className="p-3.5 rounded-xl border border-border bg-secondary/30 hover:border-blue-500 hover:bg-blue-500/5 text-left transition-all cursor-pointer"
                >
                  <div className="font-bold text-foreground text-sm">{cp.title}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{cp.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 15. CONVERT TEXT TO TABLE MODAL */}
      {isTextToTableOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <TableIcon className="h-4 w-4 text-blue-600" /> Convert Text to Table
              </h3>
              <button onClick={() => setIsTextToTableOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Delimiter Character</label>
                <div className="flex gap-1.5">
                  {[
                    { val: ',', label: 'Comma (,)' },
                    { val: '\t', label: 'Tab' },
                    { val: '|', label: 'Pipe (|)' },
                    { val: ';', label: 'Semicolon (;)' },
                  ].map((d) => (
                    <Button
                      key={d.label}
                      variant={tableDelimiter === d.val ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setTableDelimiter(d.val)}
                      className="text-[11px] h-7 flex-1"
                    >
                      {d.label}
                    </Button>
                  ))}
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Text Rows</label>
                <textarea
                  value={rawTableText}
                  onChange={(e) => setRawTableText(e.target.value)}
                  rows={5}
                  className="w-full rounded-lg border border-border bg-secondary/40 p-2.5 text-xs font-mono focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
              <Button variant="ghost" size="sm" onClick={() => setIsTextToTableOpen(false)} className="text-xs">Cancel</Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  EditorEngine.convertTextToTable(rawTableText, tableDelimiter);
                  const ed = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
                  if (ed) updateContent(ed.innerHTML);
                  setIsTextToTableOpen(false);
                  toast.success('Converted text to formatted table');
                }}
                className="text-xs bg-blue-600 hover:bg-blue-700 text-white"
              >
                Create Table
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 16. PARAGRAPH SPACING & INDENTATION DIALOG */}
      {isParagraphModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-sm rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Sliders className="h-4 w-4 text-blue-600" /> Paragraph Settings
              </h3>
              <button onClick={() => setIsParagraphModalOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Alignment</label>
                  <select
                    value={paraAlign}
                    onChange={(e: any) => setParaAlign(e.target.value)}
                    className="w-full h-8 rounded-md border border-border bg-secondary/50 px-2 text-xs"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                    <option value="justify">Justified</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Line Spacing</label>
                  <select
                    value={paraLineHeight}
                    onChange={(e) => setParaLineHeight(e.target.value)}
                    className="w-full h-8 rounded-md border border-border bg-secondary/50 px-2 text-xs"
                  >
                    <option value="1.0">Single (1.0)</option>
                    <option value="1.15">1.15</option>
                    <option value="1.5">1.5 Lines</option>
                    <option value="2.0">Double (2.0)</option>
                    <option value="2.5">2.5</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Left Indent (mm)</label>
                  <Input type="number" min={0} max={80} value={paraLeftIndent} onChange={(e) => setParaLeftIndent(Number(e.target.value))} className="h-8 text-xs" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">First Line (mm)</label>
                  <Input type="number" min={-20} max={50} value={paraFirstLine} onChange={(e) => setParaFirstLine(Number(e.target.value))} className="h-8 text-xs" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Space Before (pt)</label>
                  <Input type="number" min={0} max={72} value={paraBeforePt} onChange={(e) => setParaBeforePt(Number(e.target.value))} className="h-8 text-xs" />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Space After (pt)</label>
                  <Input type="number" min={0} max={72} value={paraAfterPt} onChange={(e) => setParaAfterPt(Number(e.target.value))} className="h-8 text-xs" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
              <Button variant="ghost" size="sm" onClick={() => setIsParagraphModalOpen(false)} className="text-xs">Cancel</Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => {
                  EditorEngine.setParagraphOptions({
                    align: paraAlign,
                    lineHeight: paraLineHeight,
                    leftIndentMm: paraLeftIndent,
                    firstLineMm: paraFirstLine,
                    marginTopPt: paraBeforePt,
                    marginBottomPt: paraAfterPt,
                  });
                  const ed = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
                  if (ed) updateContent(ed.innerHTML);
                  setIsParagraphModalOpen(false);
                  toast.success('Updated paragraph formatting');
                }}
                className="text-xs bg-blue-600 hover:bg-blue-700 text-white"
              >
                OK
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 17. WPS DOCUMENT TRANSLATION ASSISTANT MODAL */}
      {isTranslateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl p-5 text-foreground space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Languages className="h-4 w-4 text-blue-600" /> WPS Smart Translator
              </h3>
              <button onClick={() => setIsTranslateOpen(false)} className="p-1 rounded-lg text-muted-foreground hover:bg-secondary cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Source Text (Selection or Custom)</label>
                <textarea
                  value={translateSrc}
                  onChange={(e) => setTranslateSrc(e.target.value)}
                  rows={3}
                  placeholder="Enter or select text in document to translate..."
                  className="w-full rounded-lg border border-border bg-secondary/40 p-2.5 text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-muted-foreground">Translate To:</span>
                <select
                  value={translateTargetLang}
                  onChange={(e) => setTranslateTargetLang(e.target.value)}
                  className="h-8 rounded-md border border-border bg-secondary/50 px-2 text-xs flex-1"
                >
                  <option value="si">Sinhala (සිංහල)</option>
                  <option value="ta">Tamil (தமிழ்)</option>
                  <option value="en">English</option>
                  <option value="es">Spanish (Español)</option>
                  <option value="fr">French (Français)</option>
                  <option value="de">German (Deutsch)</option>
                  <option value="ja">Japanese (日本語)</option>
                  <option value="zh-CN">Chinese (中文)</option>
                </select>
                <Button
                  size="sm"
                  disabled={!translateSrc.trim() || isTranslating}
                  onClick={async () => {
                    setIsTranslating(true);
                    try {
                      const srcLang = translateTargetLang === 'en' ? 'si' : 'en';
                      const res = await fetch(
                        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(translateSrc.trim())}&langpair=${srcLang}|${translateTargetLang}`
                      );
                      const data = await res.json();
                      if (data?.responseData?.translatedText) {
                        setTranslateResult(data.responseData.translatedText);
                      } else {
                        toast.error('Translation service unavailable for this phrase.');
                      }
                    } catch {
                      toast.error('Could not reach translation endpoint.');
                    } finally {
                      setIsTranslating(false);
                    }
                  }}
                  className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {isTranslating ? 'Translating...' : 'Translate'}
                </Button>
              </div>
              {translateResult && (
                <div>
                  <label className="font-semibold block mb-1 text-emerald-600 dark:text-emerald-400">Translation Result</label>
                  <textarea
                    value={translateResult}
                    onChange={(e) => setTranslateResult(e.target.value)}
                    rows={3}
                    className="w-full rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-2.5 text-xs focus:outline-hidden"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
              <Button variant="ghost" size="sm" onClick={() => setIsTranslateOpen(false)} className="text-xs">Close</Button>
              {translateResult && (
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    EditorEngine.insertSymbol(translateResult);
                    const ed = document.querySelector('.master-docs-page-canvas [contenteditable]') as HTMLElement | null;
                    if (ed) updateContent(ed.innerHTML);
                    setIsTranslateOpen(false);
                    toast.success('Inserted translation at cursor');
                  }}
                  className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  Insert into Document
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
