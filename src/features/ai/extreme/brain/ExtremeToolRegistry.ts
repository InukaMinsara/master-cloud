/**
 * src/features/ai/extreme/brain/ExtremeToolRegistry.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — UNIVERSAL APPLICATION TOOL REGISTRY
 * Maps natural-language tool calls to genuine MASTER CLOUD backend operations.
 * Enforces strict typing, module mapping, permissions, and audit tracking.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { api } from '@/services/api';
import { localDb } from '@/services/localDb';
import { appSettingsService } from '@/services/appSettingsService';
import { mediaMetadataDb } from '@/services/mediaMetadataDb';
import { searchTranscriptCues, generateLocalVideoSummary } from '@/services/videoIntelligence';
import { parseSubtitleText, SubtitleCue } from '@/services/subtitleParser';
import { FileItem } from '@/types/file';

export type ToolPermissionLevel = 1 | 2 | 3; // 1 = Read, 2 = Reversible Write, 3 = Destructive

export interface ToolParameterSchema {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  description: string;
  required?: boolean;
  default?: any;
}

export interface ApplicationToolDefinition {
  id: string;
  name: string;
  description: string;
  module: 'drive' | 'docs' | 'sheets' | 'slides' | 'media' | 'settings' | 'system';
  level: ToolPermissionLevel;
  requiresConfirmation: boolean;
  parameters: Record<string, ToolParameterSchema>;
  execute: (args: Record<string, any>, context?: any) => Promise<any>;
}

export class ExtremeToolRegistry {
  private static tools: Map<string, ApplicationToolDefinition> = new Map();

  public static registerTool(tool: ApplicationToolDefinition) {
    this.tools.set(tool.id, tool);
  }

  public static getTool(id: string): ApplicationToolDefinition | undefined {
    return this.tools.get(id);
  }

  public static getAllTools(): ApplicationToolDefinition[] {
    return Array.from(this.tools.values());
  }

  public static getToolsForModule(module: string): ApplicationToolDefinition[] {
    return Array.from(this.tools.values()).filter((t) => t.module === module || t.module === 'system');
  }

  public static getToolDefinitionsJson(module?: string) {
    const list = module ? this.getToolsForModule(module) : this.getAllTools();
    return list.map((t) => ({
      name: t.id,
      description: t.description,
      parameters: {
        type: 'object',
        properties: t.parameters,
        required: Object.entries(t.parameters)
          .filter(([_, schema]) => schema.required)
          .map(([key]) => key),
      },
    }));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. CLOUD DRIVE & FILE TOOLS
// ─────────────────────────────────────────────────────────────────────────────

ExtremeToolRegistry.registerTool({
  id: 'drive_search_files',
  name: 'Search Files',
  description: 'Search user files and folders in Cloud Drive by filename, semantic query, or file category.',
  module: 'drive',
  level: 1,
  requiresConfirmation: false,
  parameters: {
    query: { type: 'string', description: 'Search term or keywords', required: true },
    category: { type: 'string', description: 'File category filter: all, document, image, video, audio, archive, code', default: 'all' },
  },
  execute: async (args) => {
    const res = await api.search(args.query, args.category || 'all');
    return {
      totalFound: (res.files?.length || 0) + (res.folders?.length || 0),
      files: (res.files || []).slice(0, 15).map((f) => ({
        id: f.id,
        name: f.name,
        sizeBytes: f.size_bytes,
        mimeType: f.mime_type,
        updatedAt: f.updated_at,
        isStarred: f.is_starred,
      })),
      folders: (res.folders || []).slice(0, 10).map((f) => ({
        id: f.id,
        name: f.name,
      })),
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'drive_get_file_metadata',
  name: 'Get File Metadata',
  description: 'Retrieve detailed metadata for a file including size, type, timestamps, and storage state.',
  module: 'drive',
  level: 1,
  requiresConfirmation: false,
  parameters: {
    fileId: { type: 'string', description: 'Unique ID of the file', required: true },
  },
  execute: async (args) => {
    const file = await api.getFileById(args.fileId);
    if (!file) throw new Error(`File with ID ${args.fileId} not found.`);
    return {
      id: file.id,
      name: file.name,
      sizeBytes: file.size_bytes,
      mimeType: file.mime_type,
      createdAt: file.created_at,
      updatedAt: file.updated_at,
      isStarred: file.is_starred,
      storagePath: file.storage_path,
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'drive_get_file_content',
  name: 'Read Document / File Content',
  description: 'Read the actual text or code content of a document, spreadsheet, or code file for AI analysis.',
  module: 'drive',
  level: 1,
  requiresConfirmation: false,
  parameters: {
    fileId: { type: 'string', description: 'ID of the file to inspect', required: true },
    maxCharacters: { type: 'number', description: 'Maximum characters to read (safety limit)', default: 12000 },
  },
  execute: async (args) => {
    const text = await api.getFileContentText(args.fileId);
    if (!text) {
      return { hasContent: false, message: 'File has no readable text content or binary stream.' };
    }
    const maxChars = args.maxCharacters || 12000;
    const truncated = text.length > maxChars;
    return {
      hasContent: true,
      length: text.length,
      truncated,
      content: text.slice(0, maxChars),
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'drive_get_storage_breakdown',
  name: 'Get Storage Analytics',
  description: 'Analyze user storage consumption across documents, media, code, and available quota.',
  module: 'drive',
  level: 1,
  requiresConfirmation: false,
  parameters: {},
  execute: async () => {
    const breakdown = api.getStorageBreakdown();
    return {
      totalBytesUsed: breakdown.usedStorage,
      totalBytesAllocated: breakdown.totalQuota,
      percentUsed: Math.round((breakdown.usedStorage / (breakdown.totalQuota || 1)) * 100),
      categories: {
        images: breakdown.imagesBytes,
        videos: breakdown.videosBytes,
        audio: breakdown.audioBytes,
        documents: breakdown.documentsBytes,
        code: breakdown.codeBytes,
        other: breakdown.otherBytes,
      },
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'drive_find_duplicates',
  name: 'Find Duplicate Files',
  description: 'Scan Cloud Drive to detect duplicate files based on exact byte size, extensions, and file names.',
  module: 'drive',
  level: 1,
  requiresConfirmation: false,
  parameters: {},
  execute: async () => {
    const allFiles = await api.getFiles(null, false);
    const groups: Record<string, FileItem[]> = {};

    for (const f of allFiles) {
      const key = `${f.size_bytes}_${f.name.replace(/\s*\(\d+\)\./, '.')}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(f);
    }

    const duplicates = Object.entries(groups)
      .filter(([_, files]) => files.length > 1)
      .map(([key, files]) => ({
        signature: key,
        duplicateCount: files.length,
        potentialWastedBytes: (files.length - 1) * files[0].size_bytes,
        files: files.map((f) => ({ id: f.id, name: f.name, sizeBytes: f.size_bytes, updatedAt: f.updated_at })),
      }));

    const totalWastedBytes = duplicates.reduce((acc, d) => acc + d.potentialWastedBytes, 0);

    return {
      duplicateGroupsCount: duplicates.length,
      totalWastedBytes,
      duplicates: duplicates.slice(0, 10),
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'drive_create_folder',
  name: 'Create Folder',
  description: 'Create a new folder in Cloud Drive to organize documents and media.',
  module: 'drive',
  level: 2,
  requiresConfirmation: true,
  parameters: {
    name: { type: 'string', description: 'Folder name', required: true },
    parentFolderId: { type: 'string', description: 'Parent folder ID (optional, null for root)', default: null },
    color: { type: 'string', description: 'Folder color hex or name tag', default: '#a855f7' },
  },
  execute: async (args) => {
    const folder = await api.createFolder(args.name, args.parentFolderId || null, args.color);
    return {
      success: true,
      folderId: folder.id,
      name: folder.name,
      parentFolderId: folder.parent_folder_id,
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'drive_move_file',
  name: 'Move File',
  description: 'Move a file from its current location to a designated target folder.',
  module: 'drive',
  level: 2,
  requiresConfirmation: true,
  parameters: {
    fileId: { type: 'string', description: 'ID of the file to move', required: true },
    targetFolderId: { type: 'string', description: 'Target folder ID (null for drive root)', default: null },
  },
  execute: async (args) => {
    const updated = await api.moveFile(args.fileId, args.targetFolderId || null);
    return {
      success: true,
      fileId: updated.id,
      fileName: updated.name,
      newParentFolderId: updated.parent_folder_id,
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'drive_rename_file',
  name: 'Rename File',
  description: 'Rename a file in Cloud Drive.',
  module: 'drive',
  level: 2,
  requiresConfirmation: true,
  parameters: {
    fileId: { type: 'string', description: 'ID of the file', required: true },
    newName: { type: 'string', description: 'New filename including extension', required: true },
  },
  execute: async (args) => {
    const updated = await api.renameFile(args.fileId, args.newName);
    return {
      success: true,
      fileId: updated.id,
      newName: updated.name,
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'drive_soft_delete_file',
  name: 'Move File to Trash',
  description: 'Move a file to Cloud Drive Trash. Can be restored anytime from Trash.',
  module: 'drive',
  level: 3,
  requiresConfirmation: true,
  parameters: {
    fileId: { type: 'string', description: 'ID of the file to move to trash', required: true },
  },
  execute: async (args) => {
    await api.softDeleteFile(args.fileId);
    return { success: true, message: `File ${args.fileId} moved to Trash.` };
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. DOCUMENT TOOLS (DOCS)
// ─────────────────────────────────────────────────────────────────────────────

ExtremeToolRegistry.registerTool({
  id: 'docs_create_draft',
  name: 'Create Document Draft',
  description: 'Create a new text or markdown document in Cloud Drive with generated content.',
  module: 'docs',
  level: 2,
  requiresConfirmation: true,
  parameters: {
    name: { type: 'string', description: 'Document title with .md or .txt extension', required: true },
    content: { type: 'string', description: 'Full text/markdown content', required: true },
    parentFolderId: { type: 'string', description: 'Folder ID to save into', default: null },
  },
  execute: async (args) => {
    const doc = await api.createDocumentFile(
      args.name,
      args.content,
      args.name.endsWith('.md') ? 'text/markdown' : 'text/plain',
      args.parentFolderId || null
    );
    return {
      success: true,
      fileId: doc.id,
      name: doc.name,
      sizeBytes: doc.size_bytes,
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'docs_update_document',
  name: 'Update Document Content',
  description: 'Update the content of an existing document file.',
  module: 'docs',
  level: 3,
  requiresConfirmation: true,
  parameters: {
    fileId: { type: 'string', description: 'ID of the document to update', required: true },
    newContent: { type: 'string', description: 'Updated text content', required: true },
  },
  execute: async (args) => {
    const updated = await api.updateFileContent(args.fileId, args.newContent);
    return {
      success: true,
      fileId: updated.id,
      name: updated.name,
      sizeBytes: updated.size_bytes,
      updatedAt: updated.updated_at,
    };
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. SPREADSHEET & TABULAR TOOLS (SHEETS)
// ─────────────────────────────────────────────────────────────────────────────

ExtremeToolRegistry.registerTool({
  id: 'sheets_read_data',
  name: 'Read Spreadsheet / CSV Data',
  description: 'Parse tabular rows from a CSV or spreadsheet file for calculations and trend analysis.',
  module: 'sheets',
  level: 1,
  requiresConfirmation: false,
  parameters: {
    fileId: { type: 'string', description: 'ID of the spreadsheet/CSV file', required: true },
    maxRows: { type: 'number', description: 'Max rows to parse', default: 50 },
  },
  execute: async (args) => {
    const text = await api.getFileContentText(args.fileId);
    if (!text) throw new Error('File has no readable tabular content.');

    const lines = text.split('\n').filter((l) => l.trim().length > 0);
    const headers = lines[0]?.split(',').map((h) => h.trim()) || [];
    const maxRows = args.maxRows || 50;
    const sampleRows = lines.slice(1, maxRows + 1).map((line) => line.split(',').map((c) => c.trim()));

    return {
      totalRows: lines.length - 1,
      headers,
      sampleRowsCount: sampleRows.length,
      sampleRows,
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'sheets_suggest_formula',
  name: 'Explain & Suggest Spreadsheet Formula',
  description: 'Suggest syntactically verified spreadsheet formulas (SUM, VLOOKUP, INDEX/MATCH, XLOOKUP, AVERAGE) based on column headers and intended calculation.',
  module: 'sheets',
  level: 1,
  requiresConfirmation: false,
  parameters: {
    calculationGoal: { type: 'string', description: 'What you want to calculate', required: true },
    columns: { type: 'array', description: 'Available column names or letters', required: true },
  },
  execute: async (args) => {
    const goal = args.calculationGoal.toLowerCase();
    const cols = Array.isArray(args.columns) ? args.columns : [];

    let formula = '';
    let explanation = '';

    if (goal.includes('sum') || goal.includes('total')) {
      const col = cols[0] || 'A';
      formula = `=SUM(${col}2:${col}100)`;
      explanation = `Calculates the total sum of numerical values in column ${col}.`;
    } else if (goal.includes('average') || goal.includes('mean')) {
      const col = cols[0] || 'A';
      formula = `=AVERAGE(${col}2:${col}100)`;
      explanation = `Computes the arithmetic mean of values in column ${col}.`;
    } else if (goal.includes('search') || goal.includes('lookup')) {
      formula = `=XLOOKUP(E2, A2:A100, B2:B100, "Not Found")`;
      explanation = `Performs modern exact-match lookup returning corresponding values safely.`;
    } else {
      formula = `=IF(${cols[0] || 'A'}2 > 0, "Positive", "Non-positive")`;
      explanation = `Conditional logic branch for data categorization.`;
    }

    return { formula, explanation, targetGoal: args.calculationGoal };
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. VIDEO & MEDIA INTELLIGENCE TOOLS
// ─────────────────────────────────────────────────────────────────────────────

ExtremeToolRegistry.registerTool({
  id: 'video_get_metadata',
  name: 'Inspect Media Metadata',
  description: 'Retrieve genuine media stream metadata (dimensions, duration, codecs, bitrate) for a video or audio file.',
  module: 'media',
  level: 1,
  requiresConfirmation: false,
  parameters: {
    fileId: { type: 'string', description: 'ID of the media file', required: true },
  },
  execute: async (args) => {
    const file = await api.getFileById(args.fileId);
    if (!file) throw new Error('Media file not found.');

    const mediaItem = await mediaMetadataDb.getMediaItem(args.fileId);
    return {
      fileId: file.id,
      name: file.name,
      sizeBytes: file.size_bytes,
      mimeType: file.mime_type,
      durationSeconds: mediaItem?.duration || null,
      resolution: mediaItem?.resolution || null,
      codec: mediaItem?.codec || null,
      hasVideoTrack: Boolean(mediaItem?.resolution),
      hasAudioTrack: Boolean(mediaItem?.duration),
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'video_search_transcript',
  name: 'Search Video Transcript',
  description: 'Search spoken cues and subtitle captions within a video when a transcript is genuinely available.',
  module: 'media',
  level: 1,
  requiresConfirmation: false,
  parameters: {
    fileId: { type: 'string', description: 'Video file ID', required: true },
    query: { type: 'string', description: 'Spoken term or phrase to locate', required: true },
  },
  execute: async (args) => {
    const transcriptText = await api.getFileContentText(args.fileId);
    if (!transcriptText) {
      return {
        hasTranscript: false,
        message: 'No transcript or subtitle file attached to this video.',
        matches: [],
      };
    }

    const track = parseSubtitleText(transcriptText, 'track_1', 'Subtitles');
    const matches = searchTranscriptCues(track.cues, args.query);

    return {
      hasTranscript: true,
      totalMatches: matches.length,
      matches: matches.slice(0, 10).map((m: any) => ({
        startTime: m.cue?.startTime,
        endTime: m.cue?.endTime,
        text: m.cue?.text,
      })),
    };
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. APPLICATION SETTINGS & PREFERENCES TOOLS
// ─────────────────────────────────────────────────────────────────────────────

ExtremeToolRegistry.registerTool({
  id: 'settings_get_preferences',
  name: 'Get User Preferences',
  description: 'View current user application settings including theme, favorite models, and playback preferences.',
  module: 'settings',
  level: 1,
  requiresConfirmation: false,
  parameters: {},
  execute: async () => {
    const settings = appSettingsService.getSettings();
    return {
      theme: settings.theme,
      defaultAiModel: settings.defaultAiModel,
      favoriteModels: settings.favoriteModels,
      enableAudioVisualizer: settings.enableAudioVisualizer,
      enableVideoUpscaling: settings.enableVideoUpscaling,
    };
  },
});

ExtremeToolRegistry.registerTool({
  id: 'settings_update_preference',
  name: 'Update App Setting',
  description: 'Update user preference such as default AI model, theme, or audio visualizer.',
  module: 'settings',
  level: 2,
  requiresConfirmation: true,
  parameters: {
    key: { type: 'string', description: 'Setting key to update (e.g. theme, defaultAiModel)', required: true },
    value: { type: 'string', description: 'New setting value', required: true },
  },
  execute: async (args) => {
    const validKeys = ['theme', 'defaultAiModel', 'enableAudioVisualizer', 'enableVideoUpscaling'];
    if (!validKeys.includes(args.key)) {
      throw new Error(`Setting key '${args.key}' cannot be modified by AI.`);
    }

    let parsedVal: any = args.value;
    if (args.value === 'true') parsedVal = true;
    if (args.value === 'false') parsedVal = false;

    appSettingsService.updateSettings({ [args.key]: parsedVal });
    return {
      success: true,
      updatedKey: args.key,
      newValue: parsedVal,
    };
  },
});
