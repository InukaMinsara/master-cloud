/**
 * src/security/MasterStorageShield.ts
 * -----------------------------------------------------------------------------
 * Browser Component 5: MASTER STORAGE & COMPARTMENT SHIELD
 *  - Pre-upload validation: executable blocklist, size limits, allowed_extensions,
 *    magic-byte mismatch detection, and EICAR AV test signature check.
 *  - Strict Compartment Isolation across all Master Cloud modules:
 *    Drive, Docs, Sheets, Slides, Canvas, Maps, Play, AI, RAM, Compute, Forms,
 *    Draw, Sites, Vids, Pics, Whiteboard, Notes, Tasks, Calendar, PDF, Security.
 *    Compromise of one module cannot grant cross-module data or credential access.
 * -----------------------------------------------------------------------------
 */

import type { MasterModuleId } from './types';

const BLOCKED_EXTENSIONS = new Set([
  'exe', 'dll', 'bat', 'cmd', 'ps1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh',
  'scr', 'pif', 'com', 'cpl', 'msi', 'msp', 'hta', 'jar', 'php', 'phtml', 'jsp', 'aspx', 'sh',
]);

const EICAR_A = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}';
const EICAR_B = '$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

export interface UploadValidationResult {
  valid: boolean;
  reasons: string[];
  extension: string;
}

export async function validateUploadFile(
  file: File,
  opts: {
    maxBytes?: number | null;
    allowedExtensions?: string[] | null;
    allowExecutables?: boolean;
  } = {}
): Promise<UploadValidationResult> {
  const reasons: string[] = [];
  const name = String(file?.name || '');
  const ext = (name.includes('.') ? name.split('.').pop() || '' : '').toLowerCase();

  if (!name || /[\0<>:"|?*]/.test(name)) {
    reasons.push('Invalid or unsafe filename characters');
  }
  if (opts.maxBytes && file.size > opts.maxBytes) {
    reasons.push(`File size (${file.size} bytes) exceeds limit (${opts.maxBytes} bytes)`);
  }
  if (BLOCKED_EXTENSIONS.has(ext) && opts.allowExecutables !== true) {
    reasons.push(`Executable/script extension .${ext} is blocked by security policy`);
  }
  if (Array.isArray(opts.allowedExtensions) && opts.allowedExtensions.length > 0) {
    const cleanAllowed = opts.allowedExtensions.map((e) => e.replace(/^\./, '').toLowerCase());
    if (!cleanAllowed.includes(ext)) {
      reasons.push(`Extension .${ext || 'none'} is not in allowed list (${cleanAllowed.join(', ')})`);
    }
  }

  // Inspect header bytes (PE MZ / ELF / EICAR / SVG scripts)
  try {
    const headBuf = new Uint8Array(await file.slice(0, 8192).arrayBuffer());
    const text = new TextDecoder('utf-8', { fatal: false }).decode(headBuf);
    if (text.includes(EICAR_A + EICAR_B)) {
      reasons.push('Malware test signature (EICAR) detected');
    }
    const expectsSafeDoc = ['png', 'jpg', 'jpeg', 'webp', 'pdf', 'txt', 'md', 'csv', 'json', 'mp4', 'mp3'].includes(ext);
    if (expectsSafeDoc && headBuf.length >= 4) {
      if (headBuf[0] === 0x4d && headBuf[1] === 0x5a) reasons.push('Disguised PE executable (MZ header) rejected');
      if (headBuf[0] === 0x7f && headBuf[1] === 0x45 && headBuf[2] === 0x4c && headBuf[3] === 0x46) {
        reasons.push('Disguised ELF executable rejected');
      }
    }
    if (ext === 'svg' && /(<\s*script\b|on(?:error|load)\s*=|javascript:)/i.test(text)) {
      reasons.push('Active script content detected inside SVG upload');
    }
  } catch {
    reasons.push('Could not inspect file header bytes cleanly');
  }

  return { valid: reasons.length === 0, reasons, extension: ext };
}

export interface ModuleCompartmentDescriptor {
  moduleId: MasterModuleId;
  allowedScopes: string[];
  isolatedNamespacePrefix: string;
}

const MODULE_SCOPES: Record<MasterModuleId, string[]> = {
  drive: ['files:rw', 'folders:rw', 'shares:rw'],
  docs: ['docs:rw', 'drive:export_file'],
  sheets: ['sheets:rw', 'drive:export_file'],
  slides: ['slides:rw', 'drive:export_file'],
  canvas: ['canvas:rw'],
  maps: ['maps:read', 'maps:plan', 'drive:export_file'],
  play: ['play:stream', 'play:playlists'],
  ai: ['ai:chat', 'ai:history_own'],
  ram: ['ram:telemetry_own'],
  compute: ['compute:jobs_own'],
  forms: ['forms:rw'],
  draw: ['draw:rw'],
  sites: ['sites:rw'],
  vids: ['vids:rw'],
  pics: ['pics:rw'],
  whiteboard: ['whiteboard:rw'],
  notes: ['notes:rw'],
  tasks: ['tasks:rw'],
  calendar: ['calendar:rw'],
  pdf: ['pdf:rw'],
  security: ['security:audit_read', 'security:dashboard'],
  admin: ['admin:panel', 'security:manage'],
};

class CompartmentRegistry {
  getCompartmentPolicy(moduleId: MasterModuleId, userId: string): ModuleCompartmentDescriptor {
    const cleanUser = String(userId || 'anon').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    return {
      moduleId,
      allowedScopes: MODULE_SCOPES[moduleId] || [],
      isolatedNamespacePrefix: `mc_comp__${cleanUser}__${moduleId}__`,
    };
  }

  scopedStorageKey(moduleId: MasterModuleId, userId: string, key: string): string {
    const policy = this.getCompartmentPolicy(moduleId, userId);
    const cleanKey = String(key).replace(/[^a-zA-Z0-9_.-]/g, '_');
    return `${policy.isolatedNamespacePrefix}${cleanKey}`;
  }

  assertAccess(
    callerModule: MasterModuleId,
    targetModule: MasterModuleId,
    targetOwnerId: string,
    activeUserId: string,
    requiredScope?: string
  ): boolean {
    if (!activeUserId || targetOwnerId !== activeUserId) {
      throw new Error(`Compartment isolation violation: cross-user access denied (${callerModule} -> ${targetOwnerId})`);
    }
    if (callerModule !== targetModule && callerModule !== 'security') {
      // Non-security modules cannot directly mutate/read another module's isolated store
      throw new Error(`Compartment isolation violation: module "${callerModule}" cannot access "${targetModule}" storage`);
    }
    if (requiredScope && !MODULE_SCOPES[callerModule]?.includes(requiredScope)) {
      throw new Error(`Least-privilege violation: module "${callerModule}" lacks scope "${requiredScope}"`);
    }
    return true;
  }

  listProtectedModules(): MasterModuleId[] {
    return Object.keys(MODULE_SCOPES) as MasterModuleId[];
  }
}

export const compartmentRegistry = new CompartmentRegistry();
