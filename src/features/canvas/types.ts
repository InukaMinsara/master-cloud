import { FileItem } from '@/types/file';

export type CanvasSuiteAppId = 'docs' | 'sheets' | 'slides' | 'forms' | 'draw' | 'whiteboard' | 'sites' | 'vids' | 'pics' | 'maps' | 'notes' | 'tasks' | 'calendar' | 'pdf' | '3d' | 'audio';

export interface CanvasAppMeta {
  id: CanvasSuiteAppId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  iconName: string;
  accentColor: string;
  bgGradient: string;
  route: string;
  extensions: string[];
  isAvailable: boolean;
  statusBadge?: string;
}

export interface DocumentTemplate {
  id: string;
  title: string;
  category: 'business' | 'technical' | 'academic' | 'personal' | 'notes';
  description: string;
  thumbnailGradient: string;
  iconName: string;
  initialTitle: string;
  initialContent: string;
  tags: string[];
}

export interface CanvasDocumentItem {
  id: string;
  name: string;
  title: string;
  extension: string;
  updatedAt: string;
  createdAt: string;
  sizeBytes: number;
  wordCount?: number;
  previewSnippet?: string;
  isStarred?: boolean;
  fileItem?: FileItem;
  isLocalOnly?: boolean;
  sourceApp: CanvasSuiteAppId;
}

export type CanvasDocumentFilter = 'all' | 'recent' | 'starred' | 'templates';
export type CanvasViewLayout = 'grid' | 'list';
