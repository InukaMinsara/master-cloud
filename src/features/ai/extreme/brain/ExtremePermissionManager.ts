/**
 * src/features/ai/extreme/brain/ExtremePermissionManager.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — PERMISSION & CONFIRMATION MANAGEMENT SYSTEM
 * Enforces strict 3-tier action security:
 * Level 1: Read-only (Auto-executable within user session)
 * Level 2: Reversible write (Requires explicit interactive preview & confirmation)
 * Level 3: Destructive / sensitive (Requires high-priority confirmation + warning)
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { ApplicationToolDefinition, ToolPermissionLevel } from './ExtremeToolRegistry';

export interface ActionPreview {
  id: string;
  toolId: string;
  toolName: string;
  module: string;
  level: ToolPermissionLevel;
  summary: string;
  affectedItems: Array<{ id?: string; name: string; details?: string }>;
  proposedChanges: Record<string, any>;
  args: Record<string, any>;
  status: 'pending' | 'approved' | 'rejected' | 'completed' | 'failed';
  result?: any;
  error?: string;
  createdAt: number;
}

export class ExtremePermissionManager {
  /**
   * Generates a user-facing action preview before executing any Level 2 or Level 3 tool.
   */
  public static createActionPreview(
    tool: ApplicationToolDefinition,
    args: Record<string, any>
  ): ActionPreview {
    let summary = `Execute ${tool.name}`;
    const affectedItems: Array<{ id?: string; name: string; details?: string }> = [];
    const proposedChanges: Record<string, any> = { ...args };

    switch (tool.id) {
      case 'drive_create_folder':
        summary = `Create new folder "${args.name}"`;
        affectedItems.push({ name: args.name, details: args.parentFolderId ? `Inside folder ${args.parentFolderId}` : 'Root Cloud Drive' });
        break;

      case 'drive_move_file':
        summary = `Move file to target folder`;
        affectedItems.push({ id: args.fileId, name: args.fileName || args.fileId, details: `Target: ${args.targetFolderId || 'Root'}` });
        break;

      case 'drive_rename_file':
        summary = `Rename file to "${args.newName}"`;
        affectedItems.push({ id: args.fileId, name: args.fileId, details: `New Name: ${args.newName}` });
        break;

      case 'drive_soft_delete_file':
        summary = `Move file to Cloud Trash`;
        affectedItems.push({ id: args.fileId, name: args.fileId, details: 'Can be restored from Trash' });
        break;

      case 'docs_create_draft':
        summary = `Save new draft document "${args.name}"`;
        affectedItems.push({ name: args.name, details: `${args.content?.length || 0} characters` });
        break;

      case 'docs_update_document':
        summary = `Overwrite document content`;
        affectedItems.push({ id: args.fileId, name: args.fileId, details: 'Will replace document text' });
        break;

      case 'settings_update_preference':
        summary = `Update setting "${args.key}" to "${args.value}"`;
        affectedItems.push({ name: args.key, details: `New Value: ${args.value}` });
        break;

      default:
        summary = `Perform ${tool.name}`;
        break;
    }

    return {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      toolId: tool.id,
      toolName: tool.name,
      module: tool.module,
      level: tool.level,
      summary,
      affectedItems,
      proposedChanges,
      args,
      status: 'pending',
      createdAt: Date.now(),
    };
  }

  /**
   * Verifies if an action is safe to run automatically or requires human confirmation.
   */
  public static canAutoExecute(tool: ApplicationToolDefinition): boolean {
    return tool.level === 1 && !tool.requiresConfirmation;
  }
}
