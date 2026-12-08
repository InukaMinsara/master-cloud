export type PageSize = 'A4' | 'Letter' | 'Legal' | 'Executive' | 'Custom';
export type PageOrientation = 'portrait' | 'landscape';
export type DocumentViewMode = 'print' | 'read' | 'web';
export type DocumentColumnCount = 1 | 2 | 3;
export type WpsUiSkin = 'wps-light' | 'wps-blue' | 'wps-dark' | 'app';
export type TabStopAlignment = 'left' | 'center' | 'right' | 'decimal';

export interface PageBorderConfig {
  style: 'none' | 'thin' | 'double' | 'dashed' | 'accent';
  color: string;
  width: number;
}

export interface InkStroke {
  id: string;
  tool: 'pen' | 'highlighter';
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

export interface ActiveImageContext {
  figureElement: HTMLElement | null;
  imgElement: HTMLImageElement | null;
  widthPct: number;
  align: 'left' | 'center' | 'right';
  rotation: number;
  flipH: boolean;
  frameStyle: 'none' | 'rounded' | 'shadow' | 'border';
}

export interface ActiveFormattingState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  subscript: boolean;
  superscript: boolean;
  align: 'left' | 'center' | 'right' | 'justify';
  unorderedList: boolean;
  orderedList: boolean;
  blockTag: string;
}

export interface PageMargins {
  top: number;    // in mm
  right: number;
  bottom: number;
  left: number;
  name: 'normal' | 'narrow' | 'moderate' | 'wide' | 'custom';
}

export interface DocumentHeaderFooter {
  headerText: string;
  footerText: string;
  showPageNumbers: boolean;
  pageNumberPosition: 'bottom-right' | 'bottom-center' | 'bottom-left' | 'top-right';
  pageNumberFormat: 'page-x' | 'page-x-of-y' | 'x-slash-y' | 'number-only';
  differentFirstPage: boolean;
}

export interface DocumentWatermark {
  enabled: boolean;
  type: 'text' | 'image';
  text: string;
  color: string;
  opacity: number;
  angle: number; // e.g. -45 degrees
}

export interface DocumentTheme {
  id: string;
  name: string;
  headingFont: string;
  bodyFont: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
}

export interface DocumentComment {
  id: string;
  author: string;
  authorAvatar?: string;
  createdAt: string;
  selectedText: string;
  comment: string;
  resolved: boolean;
  replies: {
    id: string;
    author: string;
    text: string;
    createdAt: string;
  }[];
}

export interface TrackedChange {
  id: string;
  type: 'insertion' | 'deletion';
  author: string;
  timestamp: string;
  text: string;
  beforeContent?: string;
  afterContent?: string;
}

export interface CitationItem {
  id: string;
  type: 'book' | 'journal' | 'website' | 'conference';
  author: string;
  title: string;
  year: string;
  publisher?: string;
  url?: string;
  journal?: string;
  volume?: string;
}

export interface MailMergeField {
  name: string;
  defaultValue: string;
}

export interface MailMergeRecipient {
  [field: string]: string;
}

export interface DocumentMetadata {
  id: string;
  fileId?: string; // Links to Master Cloud FileItem
  title: string;
  author: string;
  createdAt: string;
  updatedAt: string;
  pageSize: PageSize;
  orientation: PageOrientation;
  margins: PageMargins;
  columns: DocumentColumnCount;
  headerFooter: DocumentHeaderFooter;
  watermark: DocumentWatermark;
  pageBorder?: PageBorderConfig;
  theme: DocumentTheme;
  version: number;
  tags: string[];
  isProtected: boolean;
  protectionPassword?: string;
}

export interface MasterDocTab {
  id: string;
  fileId?: string;
  title: string;
  content: string; // HTML string representation
  metadata: DocumentMetadata;
  isDirty: boolean;
  lastSavedAt: string | null;
  history: {
    past: string[];
    future: string[];
  };
  comments: DocumentComment[];
  trackedChanges: TrackedChange[];
  citations: CitationItem[];
  inkStrokes?: InkStroke[];
}

export interface EditorStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  paragraphs: number;
  lines: number;
  readingTimeMinutes: number;
  speakingTimeMinutes: number;
  pagesEstimated: number;
}

export interface FindReplaceState {
  isOpen: boolean;
  searchQuery: string;
  replaceText: string;
  matchCase: boolean;
  matchWholeWord: boolean;
  currentIndex: number;
  totalMatches: number;
}

export interface ActiveTableContext {
  tableElement: HTMLTableElement | null;
  selectedCell: HTMLTableCellElement | null;
  rowIndex: number;
  colIndex: number;
  totalRows: number;
  totalCols: number;
}

export type RibbonTab =
  | 'home'
  | 'insert'
  | 'draw'
  | 'design'
  | 'layout'
  | 'references'
  | 'mailings'
  | 'review'
  | 'view'
  | 'developer'
  | 'help'
  | 'table-design'
  | 'table-layout'
  | 'picture-tools'
  | 'header-footer'
  | 'file';

export type BackstageTab =
  | 'home'
  | 'new'
  | 'open'
  | 'info'
  | 'save'
  | 'save-as'
  | 'print'
  | 'share'
  | 'export'
  | 'account';

export interface DrawToolState {
  active: boolean;
  tool: 'select' | 'pen' | 'highlighter' | 'eraser';
  color: string;
  size: number;
}

export const PAGE_DIMENSIONS: Record<PageSize, { widthMm: number; heightMm: number; name: string }> = {
  A4: { widthMm: 210, heightMm: 297, name: 'A4 (210 × 297 mm)' },
  Letter: { widthMm: 215.9, heightMm: 279.4, name: 'Letter (8.5 × 11 in)' },
  Legal: { widthMm: 215.9, heightMm: 355.6, name: 'Legal (8.5 × 14 in)' },
  Executive: { widthMm: 184.1, heightMm: 266.7, name: 'Executive (7.25 × 10.5 in)' },
  Custom: { widthMm: 210, heightMm: 297, name: 'Custom Size' },
};

export const MARGIN_PRESETS: Record<string, PageMargins> = {
  normal: { top: 25.4, right: 25.4, bottom: 25.4, left: 25.4, name: 'normal' },
  narrow: { top: 12.7, right: 12.7, bottom: 12.7, left: 12.7, name: 'narrow' },
  moderate: { top: 25.4, right: 19.1, bottom: 25.4, left: 19.1, name: 'moderate' },
  wide: { top: 25.4, right: 50.8, bottom: 25.4, left: 50.8, name: 'wide' },
};

export const DOCUMENT_THEMES: DocumentTheme[] = [
  {
    id: 'executive',
    name: 'Executive Classic',
    headingFont: 'Playfair Display, Georgia, serif',
    bodyFont: 'Inter, system-ui, sans-serif',
    primaryColor: '#1e3a8a',
    accentColor: '#3b82f6',
    backgroundColor: '#ffffff',
  },
  {
    id: 'modern',
    name: 'Modern Minimal',
    headingFont: 'Inter, system-ui, sans-serif',
    bodyFont: 'Inter, system-ui, sans-serif',
    primaryColor: '#0f172a',
    accentColor: '#10b981',
    backgroundColor: '#ffffff',
  },
  {
    id: 'oceanic',
    name: 'Oceanic Azure',
    headingFont: 'Montserrat, sans-serif',
    bodyFont: 'Roboto, sans-serif',
    primaryColor: '#0369a1',
    accentColor: '#0ea5e9',
    backgroundColor: '#f8fafc',
  },
  {
    id: 'crimson',
    name: 'Crimson Elegance',
    headingFont: 'Merriweather, serif',
    bodyFont: 'Georgia, serif',
    primaryColor: '#991b1b',
    accentColor: '#ef4444',
    backgroundColor: '#fffbeb',
  },
  {
    id: 'carbon',
    name: 'Carbon High-Tech',
    headingFont: 'Roboto, monospace',
    bodyFont: 'system-ui, sans-serif',
    primaryColor: '#18181b',
    accentColor: '#8b5cf6',
    backgroundColor: '#fafafa',
  },
];

export const FONT_FAMILIES = [
  { label: 'System Default', value: 'system-ui, -apple-system, sans-serif' },
  { label: 'Inter', value: 'Inter, sans-serif' },
  { label: 'Roboto', value: 'Roboto, sans-serif' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Courier New', value: '"Courier New", Courier, monospace' },
  { label: 'Merriweather', value: 'Merriweather, serif' },
  { label: 'Montserrat', value: 'Montserrat, sans-serif' },
  { label: 'Playfair Display', value: '"Playfair Display", serif' },
];

export const FONT_SIZES = [
  { label: '8 pt', value: '1' },
  { label: '9 pt', value: '1' },
  { label: '10 pt', value: '2' },
  { label: '11 pt', value: '2' },
  { label: '12 pt', value: '3' },
  { label: '14 pt', value: '4' },
  { label: '16 pt', value: '4' },
  { label: '18 pt', value: '5' },
  { label: '20 pt', value: '5' },
  { label: '24 pt', value: '6' },
  { label: '30 pt', value: '6' },
  { label: '36 pt', value: '7' },
  { label: '48 pt', value: '7' },
  { label: '72 pt', value: '7' },
];
