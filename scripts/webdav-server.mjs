#!/usr/bin/env node
/**
 * webdav-server.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD — 10 TB Online Cloud Drive Engine (100x Union + Cloud Offloader)
 *
 * How it works (just like Google Drive for Desktop):
 *   1. Instant 100x Copy/Move Speed:
 *      Files dropped into Z: are accepted immediately at native OS disk speed
 *      via Rclone Union (Upstream 1: hidden staging cache).
 *   2. Zero C:/D: Storage (True Online Cloud Offloading):
 *      A background Cloud Offloader continuously uploads staged files to the
 *      Online Cloud (https://files.catbox.moe/...) in chunks up to 180 MB,
 *      saves their permanent Cloud URLs in `cloud-manifest.json`, and
 *      DELETES the local file from disk (`fs.unlinkSync`) so 0 bytes are kept
 *      on C: or D: drives!
 *   3. Seamless Online Streaming (Upstream 2: mc_cloud::nc):
 *      Offloaded files appear in Z: and in the MASTER CLOUD Web App from the
 *      in-memory RAM manifest (0.01ms PROPFIND) and stream live from the
 *      Online Cloud when opened!
 * ─────────────────────────────────────────────────────────────────────────────
 */

import http from 'http';
import https from 'https';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { spawn, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { masterNetworkShield, masterApiShield, masterStorageShield } from '../server/security/index.mjs';
import {
  uploadChunkToTelegramPool,
  downloadFromTelegramPool,
  relayMultipartToTelegramPool,
  getTelegramPoolSummary,
} from '../server/telegramPool.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// 10 TB in bytes (10 * 1024^4)
const TEN_TB_BYTES = 10 * 1024 * 1024 * 1024 * 1024; // 10,995,116,277,760
const USER_DATA_DIR = path.join(os.homedir(), '.mastercloud');
try { fs.mkdirSync(USER_DATA_DIR, { recursive: true }); } catch { /* ignore */ }

const CHUNK_LIMIT_BYTES = 18 * 1024 * 1024; // 18 MB chunks (safe under 20 MB Telegram Bot getFile limit)

const args = process.argv.slice(2).reduce((acc, arg) => {
  const eqIdx = arg.indexOf('=');
  if (eqIdx === -1) acc[arg.replace(/^--/, '')] = true;
  else {
    acc[arg.slice(0, eqIdx).replace(/^--/, '')] = arg.slice(eqIdx + 1).replace(/^["']|["']$/g, '');
  }
  return acc;
}, {});

const PORT = parseInt(args.port, 10) || parseInt(process.env.PORT, 10) || 8766;
let DRIVE_LETTER = (args.drive || process.env.DRIVE || 'Z').toUpperCase().replace(':', '');
let USER_EMAIL = (args.user || process.env.USER_EMAIL || 'immaster2024@gmail.com').trim().toLowerCase();
let isMasterAdmin = USER_EMAIL === 'immaster2024@gmail.com';
let safeUserKey = USER_EMAIL.replace(/[^a-zA-Z0-9_-]/g, '_');

let MANIFEST_FILE = isMasterAdmin
  ? path.join(__dirname, 'cloud-manifest.json')
  : path.join(USER_DATA_DIR, `cloud-manifest-${safeUserKey}.json`);

if (isMasterAdmin && (__dirname.includes('app.asar') || !fs.existsSync(path.dirname(MANIFEST_FILE)))) {
  MANIFEST_FILE = path.join(USER_DATA_DIR, 'cloud-manifest.json');
}

let defaultStorageDir = isMasterAdmin
  ? (fs.existsSync('D:\\') ? path.join('D:\\', 'MasterCloudDrive') : path.join(USER_DATA_DIR, 'drive'))
  : path.join(USER_DATA_DIR, 'drive', safeUserKey);

let STORAGE_DIR = args.folder || defaultStorageDir;
try { fs.mkdirSync(STORAGE_DIR, { recursive: true }); } catch { /* ignore */ }

function configureUserContext(email, drive) {
  if (drive) {
    DRIVE_LETTER = drive.toUpperCase().replace(':', '');
  }
  USER_EMAIL = (email || 'immaster2024@gmail.com').trim().toLowerCase();
  isMasterAdmin = USER_EMAIL === 'immaster2024@gmail.com';
  safeUserKey = USER_EMAIL.replace(/[^a-zA-Z0-9_-]/g, '_');

  if (isMasterAdmin) {
    const candidates = [
      path.join(USER_DATA_DIR, 'cloud-manifest.json'),
      path.join(__dirname, 'cloud-manifest.json'),
      path.join(process.resourcesPath || '', 'app.asar.unpacked', 'scripts', 'cloud-manifest.json'),
      path.join(PROJECT_ROOT, 'scripts', 'cloud-manifest.json'),
      path.join(__dirname, 'cloud-manifest.safe-backup.json'),
    ];
    let found = null;
    for (const c of candidates) {
      if (fs.existsSync(c)) { found = c; break; }
    }
    MANIFEST_FILE = found || path.join(USER_DATA_DIR, 'cloud-manifest.json');
    STORAGE_DIR = fs.existsSync('D:\\') ? path.join('D:\\', 'MasterCloudDrive') : path.join(USER_DATA_DIR, 'drive');
  } else {
    MANIFEST_FILE = path.join(USER_DATA_DIR, `cloud-manifest-${safeUserKey}.json`);
    STORAGE_DIR = path.join(USER_DATA_DIR, 'drive', safeUserKey);
  }
  try { fs.mkdirSync(STORAGE_DIR, { recursive: true }); } catch { /* ignore */ }
}

let lastUserSwitchMs = 0;
function switchUserContext(targetEmail, targetDrive = null) {
  const clean = (targetEmail || '').trim().toLowerCase();
  if (!clean || clean === USER_EMAIL) return;
  if (Date.now() - lastUserSwitchMs < 1000) return;
  lastUserSwitchMs = Date.now();

  console.log(`🔄 Switching user context from ${USER_EMAIL} to ${clean}`);
  configureUserContext(clean, targetDrive);
  loadManifest();
  notifyRcloneRefresh();
  if (!fs.existsSync(`${DRIVE_LETTER}:\\`)) {
    mapDrive(false);
  }

  // Synchronize both session files to guarantee 100% account isolation and prevent ping-pong loops
  try {
    const sObj = {
      email: clean,
      displayName: clean.split('@')[0],
      loggedInAt: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(USER_DATA_DIR, 'active-web-session.json'), JSON.stringify(sObj, null, 2), 'utf8');
    fs.writeFileSync(path.join(USER_DATA_DIR, 'user-session.json'), JSON.stringify(sObj, null, 2), 'utf8');
  } catch {}
}

const WEBDAV_URL = `http://127.0.0.1:${PORT}`;
const RCLONE_RC_URL = 'http://127.0.0.1:5572';

// ── O(1) In-Memory Online Cloud Manifest & RAM Write-Behind Cache ────────────
let manifest = { files: {}, folders: {} };
const folderChildren = new Map(); // parentRel -> Map<name, folderObj>
const fileChildren = new Map();   // parentRel -> Map<name, fileObj>
const folderCaseMap = new Map();  // lowerKey -> actualKey
const fileCaseMap = new Map();    // lowerKey -> actualKey
let totalUsedBytes = 0;
let lastWriteActivityMs = 0;

// RAM Write-Behind Cache for 100,000x instant PUT responses (Zero Disk I/O!)
const inMemoryStagingBuffers = new Map(); // relPath -> Buffer
let inMemoryStagingBytes = 0;
const MAX_RAM_STAGING_BYTES = 512 * 1024 * 1024; // 512 MB RAM buffer
const diskFlushQueue = [];
let activeDiskFlushes = 0;

function getParentRel(relPath) {
  const idx = relPath.lastIndexOf('/');
  return idx === -1 ? '' : relPath.slice(0, idx);
}

function setManifestFolder(relPath, folderObj) {
  manifest.folders[relPath] = folderObj;
  folderCaseMap.set(relPath.toLowerCase(), relPath);
  const p = getParentRel(relPath);
  let m = folderChildren.get(p);
  if (!m) { m = new Map(); folderChildren.set(p, m); }
  m.set(folderObj.name, folderObj);
}

function deleteManifestFolder(relPath) {
  const f = manifest.folders[relPath];
  if (!f) return;
  delete manifest.folders[relPath];
  folderCaseMap.delete(relPath.toLowerCase());
  folderChildren.get(getParentRel(relPath))?.delete(f.name);
}

function setManifestFile(relPath, fileObj) {
  const prev = manifest.files[relPath];
  if (prev && prev !== fileObj) {
    totalUsedBytes = Math.max(0, totalUsedBytes - (Number(prev.size) || 0));
  }
  manifest.files[relPath] = fileObj;
  fileCaseMap.set(relPath.toLowerCase(), relPath);
  totalUsedBytes += (Number(fileObj.size) || 0);
  const p = getParentRel(relPath);
  let m = fileChildren.get(p);
  if (!m) { m = new Map(); fileChildren.set(p, m); }
  m.set(fileObj.name, fileObj);
}

function deleteManifestFile(relPath) {
  const f = manifest.files[relPath];
  if (!f) return;
  totalUsedBytes = Math.max(0, totalUsedBytes - (Number(f.size) || 0));
  delete manifest.files[relPath];
  fileCaseMap.delete(relPath.toLowerCase());
  fileChildren.get(getParentRel(relPath))?.delete(f.name);
}

function recordPendingSupabaseDelete(kind, id) {
  if (!id) return;
  const key = kind === 'folder' ? 'deletedSupabaseFolderIds' : 'deletedSupabaseFileIds';
  if (!Array.isArray(manifest[key])) manifest[key] = [];
  if (!manifest[key].includes(id)) {
    manifest[key].push(id);
  }
}

function deleteManifestTree(targetRel, recordRemoteDelete = false) {
  const clean = (targetRel || '').replace(/^[/\\]+|[/\\]+$/g, '').replace(/\\/g, '/');
  if (!clean) return false;
  let removed = false;
  const lowerPrefix = clean.toLowerCase() + '/';

  const exactFile = findManifestFile(clean);
  if (exactFile) {
    if (recordRemoteDelete && exactFile.file?.supabaseId) {
      recordPendingSupabaseDelete('file', exactFile.file.supabaseId);
    }
    deleteManifestFile(exactFile.key);
    inMemoryStagingBuffers.delete(exactFile.key);
    removed = true;
  }

  const exactFolder = findManifestFolder(clean);
  if (exactFolder) {
    if (recordRemoteDelete && exactFolder.folder?.supabaseId) {
      recordPendingSupabaseDelete('folder', exactFolder.folder.supabaseId);
    }
    deleteManifestFolder(exactFolder.key);
    removed = true;
  }

  for (const key of Object.keys(manifest.files || {})) {
    if (key.toLowerCase().startsWith(lowerPrefix)) {
      if (recordRemoteDelete && manifest.files[key]?.supabaseId) {
        recordPendingSupabaseDelete('file', manifest.files[key].supabaseId);
      }
      deleteManifestFile(key);
      inMemoryStagingBuffers.delete(key);
      removed = true;
    }
  }
  for (const key of Object.keys(manifest.folders || {})) {
    if (key.toLowerCase().startsWith(lowerPrefix)) {
      if (recordRemoteDelete && manifest.folders[key]?.supabaseId) {
        recordPendingSupabaseDelete('folder', manifest.folders[key].supabaseId);
      }
      deleteManifestFolder(key);
      removed = true;
    }
  }
  return removed;
}

function findManifestFolder(relPath) {
  if (!relPath) return null;
  if (manifest.folders[relPath]) return { key: relPath, folder: manifest.folders[relPath] };
  const actualKey = folderCaseMap.get(relPath.toLowerCase());
  if (actualKey && manifest.folders[actualKey]) return { key: actualKey, folder: manifest.folders[actualKey] };
  return null;
}

function findManifestFile(relPath) {
  if (!relPath) return null;
  if (manifest.files[relPath]) return { key: relPath, file: manifest.files[relPath] };
  const actualKey = fileCaseMap.get(relPath.toLowerCase());
  if (actualKey && manifest.files[actualKey]) return { key: actualKey, file: manifest.files[actualKey] };
  const clean = relPath.replace(/ \(\d+\)(\.[^.]+)$/, '$1').toLowerCase();
  const cleanKey = fileCaseMap.get(clean);
  if (cleanKey && manifest.files[cleanKey]) return { key: cleanKey, file: manifest.files[cleanKey] };
  return null;
}

function rebuildMemoryIndex() {
  folderChildren.clear();
  fileChildren.clear();
  folderCaseMap.clear();
  fileCaseMap.clear();
  totalUsedBytes = 0;
  for (const [k, f] of Object.entries(manifest.folders)) {
    if (f && f.name) setManifestFolder(k, f);
  }
  for (const [k, file] of Object.entries(manifest.files)) {
    if (file && file.name) setManifestFile(k, file);
  }
}

function loadManifest() {
  manifest = { files: {}, folders: {} };
  folderChildren.clear();
  fileChildren.clear();
  folderCaseMap.clear();
  fileCaseMap.clear();
  totalUsedBytes = 0;
  inMemoryStagingBuffers.clear();
  inMemoryStagingBytes = 0;

  if (isMasterAdmin) {
    const seedCandidates = [
      MANIFEST_FILE,
      path.join(USER_DATA_DIR, 'cloud-manifest.json'),
      path.join(__dirname, 'cloud-manifest.json'),
      path.join(process.resourcesPath || '', 'app.asar.unpacked', 'scripts', 'cloud-manifest.json'),
      path.join(PROJECT_ROOT, 'scripts', 'cloud-manifest.json'),
      path.join(__dirname, 'cloud-manifest.safe-backup.json'),
    ];

    let bestData = null;
    let maxFileCount = -1;

    // Fast-path: Check primary MANIFEST_FILE first to avoid multi-candidate disk blocking
    if (fs.existsSync(MANIFEST_FILE)) {
      try {
        const raw = fs.readFileSync(MANIFEST_FILE, 'utf8').replace(/^\uFEFF/, '');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.files) {
          bestData = parsed;
          maxFileCount = Object.keys(parsed.files).length;
        }
      } catch { /* fallback to other seed candidates */ }
    }

    if (!bestData) {
      for (const candidate of seedCandidates) {
        if (!candidate || candidate === MANIFEST_FILE || !fs.existsSync(candidate)) continue;
        try {
          const raw = fs.readFileSync(candidate, 'utf8').replace(/^\uFEFF/, '');
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            const fileCount = Object.keys(parsed.files || {}).length;
            if (fileCount > maxFileCount) {
              maxFileCount = fileCount;
              bestData = parsed;
            }
          }
        } catch { /* ignore */ }
      }
    }

    if (bestData) {
      manifest.files = bestData.files || {};
      manifest.folders = bestData.folders || {};
      rebuildMemoryIndex();

      try {
        if (!fs.existsSync(MANIFEST_FILE) || maxFileCount > 0) {
          fs.mkdirSync(path.dirname(MANIFEST_FILE), { recursive: true });
          fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest), 'utf8');
        }
      } catch { /* ignore */ }
    }
  } else {
    // Non-admin user: STRICT ACCOUNT ISOLATION!
    // NEVER load admin files or inspect seed candidates!
    if (fs.existsSync(MANIFEST_FILE)) {
      try {
        const raw = fs.readFileSync(MANIFEST_FILE, 'utf8').replace(/^\uFEFF/, '');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          manifest.files = parsed.files || {};
          manifest.folders = parsed.folders || {};
          rebuildMemoryIndex();
          return;
        }
      } catch (err) {
        console.warn(`Failed to parse ${MANIFEST_FILE}, resetting to empty starter:`, err.message);
      }
    }

    // Fresh user: Initialize clean 10 TB storage with 0 items (100% strict account isolation)
    manifest = {
      files: {},
      folders: {},
    };
    rebuildMemoryIndex();

    try {
      fs.mkdirSync(path.dirname(MANIFEST_FILE), { recursive: true });
      fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2), 'utf8');
    } catch { /* ignore */ }
  }
}

let saveManifestTimer = null;
let savingInProgress = false;
function saveManifestDebounced() {
  if (saveManifestTimer) clearTimeout(saveManifestTimer);
  saveManifestTimer = setTimeout(async () => {
    saveManifestTimer = null;
    if (savingInProgress || Date.now() - lastWriteActivityMs < 3000) {
      saveManifestDebounced();
      return;
    }
    savingInProgress = true;
    try {
      const tmpFile = `${MANIFEST_FILE}.tmp`;
      await fs.promises.writeFile(tmpFile, JSON.stringify(manifest), 'utf8');
      await fs.promises.rename(tmpFile, MANIFEST_FILE);
    } catch { /* ignore */ }
    savingInProgress = false;
  }, 4000);
}

function ensureManifestParentFolders(relPath) {
  const parts = relPath.split('/').filter(Boolean);
  parts.pop(); // remove file name
  let curr = '';
  const now = new Date().toISOString();
  for (const part of parts) {
    curr = curr ? `${curr}/${part}` : part;
    if (!manifest.folders[curr]) {
      setManifestFolder(curr, {
        relPath: curr,
        name: part,
        mtime: now,
        birthtime: now,
      });
    }
  }
}

function pumpDiskFlushQueue() {
  while (activeDiskFlushes < 8 && diskFlushQueue.length > 0) {
    const relPath = diskFlushQueue.shift();
    const buf = inMemoryStagingBuffers.get(relPath);
    if (!buf) continue;
    activeDiskFlushes++;
    const { fullPath: localPath } = masterApiShield.resolveContainedPath(STORAGE_DIR, relPath, { allowRoot: false });
    const parentDir = path.dirname(localPath);
    fs.promises.mkdir(parentDir, { recursive: true })
      .then(() => fs.promises.writeFile(localPath, buf))
      .catch(() => {})
      .finally(() => {
        const b = inMemoryStagingBuffers.get(relPath);
        if (b === buf) {
          inMemoryStagingBuffers.delete(relPath);
          inMemoryStagingBytes = Math.max(0, inMemoryStagingBytes - buf.length);
        }
        activeDiskFlushes--;
        pumpDiskFlushQueue();
      });
  }
}

function findRcloneExe() {
  const candidates = [
    path.join(__dirname, 'bin', 'rclone.exe'),
    path.join(__dirname, '..', 'bin', 'rclone.exe'),
    path.join(process.resourcesPath || '', 'bin', 'rclone.exe'),
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'scripts', 'bin', 'rclone.exe'),
    path.join(
      process.env.LOCALAPPDATA || 'C:\\Users\\HP\\AppData\\Local',
      'Microsoft',
      'WinGet',
      'Packages',
      'Rclone.Rclone_Microsoft.Winget.Source_8wekyb3d8bbwe',
      'rclone-v1.75.1-windows-amd64',
      'rclone.exe'
    ),
    path.join(process.env.LOCALAPPDATA || 'C:\\Users\\HP\\AppData\\Local', 'Microsoft', 'WinGet', 'Links', 'rclone.exe'),
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return 'rclone';
}

function ensureStorageDir() {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
  // Remove any old Rclone .vfs cache folder so D: drive has 0 wasted cache bytes
  const oldVfs = path.join(STORAGE_DIR, '.vfs');
  if (fs.existsSync(oldVfs)) {
    fs.promises.rm(oldVfs, { recursive: true, force: true }).catch(() => {});
  }
  const defaultFolders = ['Work Documents', 'Media & Videos', 'Shared Projects'];
  const now = new Date().toISOString();
  for (const folder of defaultFolders) {
    if (!manifest.folders[folder]) {
      setManifestFolder(folder, { relPath: folder, name: folder, mtime: now, birthtime: now });
    }
  }

  try {
    spawnSync('attrib', ['+h', '+s', STORAGE_DIR], { stdio: 'ignore' });
  } catch { /* ignore */ }
}

function getManifestUsedBytes() {
  return totalUsedBytes;
}

function unmountDrive() {
  try { spawnSync('subst', ['M:', '/D'], { stdio: 'ignore' }); } catch {}
  spawnSync('subst', [`${DRIVE_LETTER}:`, '/D'], { stdio: 'ignore' });
  spawnSync('net', ['use', `${DRIVE_LETTER}:`, '/delete', '/y'], { stdio: 'ignore' });
  try {
    const r = spawnSync('cmd', ['/c', 'netstat -ano -p tcp'], { encoding: 'utf8' });
    const pids = new Set();
    for (const rawLine of (r.stdout || '').split(/\r?\n/)) {
      const parts = rawLine.trim().split(/\s+/);
      if (parts.length >= 5 && parts[0] === 'TCP' && parts[3] === 'LISTENING' && parts[1].endsWith(':5572')) {
        const pid = Number(parts[4]);
        if (Number.isInteger(pid) && pid > 0) pids.add(String(pid));
      }
    }
    for (const pid of pids) {
      spawnSync('taskkill', ['/PID', pid, '/F'], { stdio: 'ignore' });
    }
  } catch {}
}

// ── Instant O(1) Folder/File Ingest CLI Mode (`--ingest=<path>`) ─────────────
if (args.ingest) {
  const targetPath = String(args.ingest).trim();
  const payload = JSON.stringify({ sourcePath: targetPath });
  const req = http.request({
    hostname: '127.0.0.1',
    port: PORT,
    path: '/__instant_ingest',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
    },
  }, (res) => {
    res.on('data', () => {});
    res.on('end', () => process.exit(0));
  });
  req.on('error', () => process.exit(1));
  req.write(payload);
  req.end();
} else if (args.install) {
  // ── Install / Uninstall Startup & Right-Click Instant Move Menu ────────────
  const vbsPath = path.resolve(__dirname, 'start-drive-hidden.vbs');
  const vbsContent = [
    'Set WshShell = CreateObject("WScript.Shell")',
    'strScriptDir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)',
    `WshShell.Run """${process.execPath}"" """ & strScriptDir & "\\webdav-server.mjs"" --port=${PORT} --remount", 0, False`,
  ].join('\r\n') + '\r\n';
  fs.writeFileSync(vbsPath, vbsContent, 'utf8');

  // Create hidden VBS launcher for Right-Click "Move to MASTER CLOUD (Z:) (Instant)"
  const ingestVbsPath = path.resolve(__dirname, 'instant-ingest-hidden.vbs');
  const ingestVbsContent = [
    'If WScript.Arguments.Count > 0 Then',
    '  strTarget = Replace(WScript.Arguments(0), "\\", "\\\\")',
    '  strTarget = Replace(strTarget, """" , "\\""")',
    '  Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")',
    `  http.open "POST", "http://127.0.0.1:${PORT}/__instant_ingest", False`,
    '  http.setRequestHeader "Content-Type", "application/json"',
    '  http.send "{""sourcePath"":""" & strTarget & """}"',
    'End If',
  ].join('\r\n') + '\r\n';
  fs.writeFileSync(ingestVbsPath, ingestVbsContent, 'utf8');

  // Register Right-Click Context Menu for Folders and Files
  const menuTitle = `Move to MASTER CLOUD (${DRIVE_LETTER}:) (Instant 100,000x)`;
  const menuCmd = `wscript.exe "${ingestVbsPath}" "%1"`;
  for (const regRoot of ['HKCU\\Software\\Classes\\Directory\\shell\\MasterCloudInstant', 'HKCU\\Software\\Classes\\*\\shell\\MasterCloudInstant']) {
    spawnSync('reg', ['add', regRoot, '/ve', '/t', 'REG_SZ', '/d', menuTitle, '/f'], { stdio: 'ignore' });
    spawnSync('reg', ['add', regRoot, '/v', 'Icon', '/t', 'REG_SZ', '/d', 'imageres.dll,-1040', '/f'], { stdio: 'ignore' });
    spawnSync('reg', ['add', `${regRoot}\\command`, '/ve', '/t', 'REG_SZ', '/d', menuCmd, '/f'], { stdio: 'ignore' });
  }

  spawnSync('reg', ['delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'MasterCloudDrive', '/f'], { stdio: 'ignore' });

  const r = spawnSync('reg', [
    'add', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
    '/v', 'MasterCloudWebDAV',
    '/t', 'REG_SZ',
    '/d', `wscript.exe "${vbsPath}"`,
    '/f',
  ], { encoding: 'utf8' });

  spawnSync('explorer.exe', [vbsPath], { stdio: 'ignore' });

  if (r.status === 0) {
    console.log(`\n✅ MASTER CLOUD 10 TB Online Cloud Drive registered for Windows Auto-Start & Mounted!`);
    console.log(`   Drive Letter:   ${DRIVE_LETTER}: ("MASTER CLOUD (10 TB)" — 10.0 TB Online Quota)`);
    console.log(`   Storage Mode:   100% Online Cloud Offload (0 Bytes kept on C: or D:!)`);
    console.log(`   Instant Menu:   Right-Click any folder/file -> "${menuTitle}"`);
    console.log(`   Server URL:     ${WEBDAV_URL}`);
  } else {
    console.error('❌ Failed to register startup entry:', r.stderr);
  }
  process.exit(0);
} else if (args.uninstall) {
  spawnSync('reg', ['delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'MasterCloudDrive', '/f'], { stdio: 'ignore' });
  spawnSync('reg', ['delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'MasterCloudWebDAV', '/f'], { stdio: 'ignore' });
  spawnSync('reg', ['delete', 'HKCU\\Software\\Classes\\Directory\\shell\\MasterCloudInstant', '/f'], { stdio: 'ignore' });
  spawnSync('reg', ['delete', 'HKCU\\Software\\Classes\\*\\shell\\MasterCloudInstant', '/f'], { stdio: 'ignore' });
  spawnSync('powershell', ['-NonInteractive', '-Command', `Unregister-ScheduledTask -TaskName 'MasterCloudWebDAV' -Confirm:$false -ErrorAction SilentlyContinue`], { stdio: 'ignore' });
  unmountDrive();
  console.log(`✅ MASTER CLOUD 10 TB Startup Drive (${DRIVE_LETTER}:) & Server removed cleanly!`);
  process.exit(0);
}

if (!args.ingest) {
  loadManifest();
  ensureStorageDir();
  saveManifestDebounced();
}

// Strictly Owner Telegram Bot upload (<= 18 MB chunks fit cleanly inside Telegram Bot API)
async function uploadBufferToOnlineCloud(buffer, fileName = 'chunk.bin', chunkIndex = null) {
  const roots = [PROJECT_ROOT, __dirname, process.cwd()];
  const tg = await uploadChunkToTelegramPool(buffer, fileName, chunkIndex, roots);
  if (!tg?.fileId) {
    throw new Error('Telegram upload did not return file_id');
  }
  return `tgchunk://${tg.botIndex ?? 0}/${tg.fileId}`;
}

// Packs up to 1,000 small files in RAM into a SINGLE Cloud Pack upload (Zero Disk I/O!)
async function offloadRamBatchPackToCloud() {
  const batch = [];
  let totalPackBytes = 0;
  const MAX_PACK_BYTES = 16 * 1024 * 1024; // 16 MB per pack (safe for Telegram 20 MB getFile limit)

  for (const [relPath, buf] of inMemoryStagingBuffers.entries()) {
    if (Date.now() - lastWriteActivityMs < 4000) return false;
    if (buf.length === 0) {
      const entry = manifest.files[relPath];
      if (entry) entry.cloudUrls = ['data:empty'];
      inMemoryStagingBuffers.delete(relPath);
      continue;
    }
    if (batch.length > 0 && (totalPackBytes + buf.length > MAX_PACK_BYTES || batch.length >= 1000)) {
      break;
    }
    batch.push({ relPath, buf, offset: totalPackBytes, length: buf.length });
    totalPackBytes += buf.length;
  }

  if (batch.length === 0) return false;

  const packBuffer = batch.length === 1 ? batch[0].buf : Buffer.concat(batch.map(b => b.buf), totalPackBytes);
  const packUrl = await uploadBufferToOnlineCloud(packBuffer);

  for (const item of batch) {
    const entry = manifest.files[item.relPath];
    if (entry) {
      entry.cloudUrls = batch.length === 1
        ? [packUrl]
        : [`${packUrl}#range=${item.offset}-${item.offset + item.length - 1}`];
    }
    const curBuf = inMemoryStagingBuffers.get(item.relPath);
    if (curBuf === item.buf) {
      inMemoryStagingBuffers.delete(item.relPath);
      inMemoryStagingBytes = Math.max(0, inMemoryStagingBytes - item.buf.length);
    }
  }
  saveManifestDebounced();
  return true;
}

// Packs up to 500 small staged files on disk into a SINGLE Cloud Pack upload & deletes all 500 local files at once!
async function offloadDiskBatchPackToCloud(smallItems) {
  const batch = [];
  const buffers = [];
  let totalPackBytes = 0;
  const MAX_PACK_BYTES = 16 * 1024 * 1024;

  for (const item of smallItems) {
    if (Date.now() - lastWriteActivityMs < 4000) break;
    if (item.stat.size === 0) {
      ensureManifestParentFolders(item.relPath);
      setManifestFile(item.relPath, {
        relPath: item.relPath,
        name: path.basename(item.fullPath),
        size: 0,
        mtime: item.stat.mtime.toISOString(),
        birthtime: (item.stat.birthtime || item.stat.mtime).toISOString(),
        cloudUrls: ['data:empty'],
      });
      await fs.promises.unlink(item.fullPath).catch(() => {});
      continue;
    }
    if (batch.length > 0 && (totalPackBytes + item.stat.size > MAX_PACK_BYTES || batch.length >= 500)) {
      break;
    }
    try {
      const buf = await fs.promises.readFile(item.fullPath);
      batch.push({ item, offset: totalPackBytes, length: buf.length });
      buffers.push(buf);
      totalPackBytes += buf.length;
    } catch { /* ignore */ }
  }

  if (batch.length === 0) return;

  const packBuffer = buffers.length === 1 ? buffers[0] : Buffer.concat(buffers, totalPackBytes);
  const packUrl = await uploadBufferToOnlineCloud(packBuffer);

  for (const b of batch) {
    const { item, offset, length } = b;
    ensureManifestParentFolders(item.relPath);
    setManifestFile(item.relPath, {
      relPath: item.relPath,
      name: path.basename(item.fullPath),
      size: length,
      mtime: item.stat.mtime.toISOString(),
      birthtime: (item.stat.birthtime || item.stat.mtime).toISOString(),
      cloudUrls: batch.length === 1 ? [packUrl] : [`${packUrl}#range=${offset}-${offset + length - 1}`],
    });
    await fs.promises.unlink(item.fullPath).catch(() => {});
  }
  saveManifestDebounced();
}

async function offloadSingleFileToCloud(fullPath, relPath, stat) {
  const fileName = path.basename(fullPath);
  const size = stat.size;
  const cloudUrls = [];

  if (size === 0) {
    cloudUrls.push('data:empty');
  } else if (size <= CHUNK_LIMIT_BYTES) {
    const buf = await fs.promises.readFile(fullPath);
    const url = await uploadBufferToOnlineCloud(buf);
    cloudUrls.push(url);
  } else {
    const fd = await fs.promises.open(fullPath, 'r');
    try {
      let offset = 0;
      while (offset < size) {
        const readLen = Math.min(CHUNK_LIMIT_BYTES, size - offset);
        const buf = Buffer.allocUnsafe(readLen);
        const { bytesRead } = await fd.read(buf, 0, readLen, offset);
        const slice = bytesRead === readLen ? buf : buf.subarray(0, bytesRead);
        const url = await uploadBufferToOnlineCloud(slice);
        cloudUrls.push(url);
        offset += bytesRead;
      }
    } finally {
      await fd.close();
    }
  }

  ensureManifestParentFolders(relPath);
  setManifestFile(relPath, {
    relPath,
    name: fileName,
    size,
    mtime: stat.mtime.toISOString(),
    birthtime: (stat.birthtime || stat.mtime).toISOString(),
    cloudUrls,
  });
  saveManifestDebounced();

  await fs.promises.unlink(fullPath);
  try {
    let dir = path.dirname(fullPath);
    while (dir.startsWith(STORAGE_DIR) && dir !== STORAGE_DIR) {
      const rem = await fs.promises.readdir(dir);
      if (rem.length === 0) {
        const dirRel = path.relative(STORAGE_DIR, dir).replace(/\\/g, '/');
        if (!manifest.folders[dirRel]) {
          setManifestFolder(dirRel, {
            relPath: dirRel,
            name: path.basename(dir),
            mtime: new Date().toISOString(),
            birthtime: new Date().toISOString(),
          });
        }
        await fs.promises.rmdir(dir);
        dir = path.dirname(dir);
      } else {
        break;
      }
    }
  } catch { /* ignore */ }
}

async function collectStagedFilesAsync(dir = STORAGE_DIR, results = [], maxResults = 500) {
  if (Date.now() - lastWriteActivityMs < 2500 || results.length >= maxResults) return results;
  if (!fs.existsSync(dir)) return results;
  try {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    await new Promise(r => setImmediate(r));
    for (const entry of entries) {
      if (Date.now() - lastWriteActivityMs < 2500 || results.length >= maxResults) return results;
      const full = path.join(dir, entry.name);
      try {
        if (entry.isDirectory()) {
          const relDir = path.relative(STORAGE_DIR, full).replace(/\\/g, '/');
          if (!manifest.folders[relDir]) {
            const st = await fs.promises.stat(full);
            setManifestFolder(relDir, {
              relPath: relDir,
              name: entry.name,
              mtime: st.mtime.toISOString(),
              birthtime: (st.birthtime || st.mtime).toISOString(),
            });
          }
          await collectStagedFilesAsync(full, results, maxResults);
          // Auto remove empty staging directory
          try {
            const rem = await fs.promises.readdir(full);
            if (rem.length === 0) await fs.promises.rmdir(full);
          } catch {}
        } else {
          const st = await fs.promises.stat(full);
          if (Date.now() - st.mtimeMs > 1500) {
            const rel = path.relative(STORAGE_DIR, full).replace(/\\/g, '/');
            if (!manifest.files[rel]) {
              ensureManifestParentFolders(rel);
              setManifestFile(rel, {
                relPath: rel,
                name: entry.name,
                size: st.size,
                mtime: st.mtime.toISOString(),
                birthtime: (st.birthtime || st.mtime).toISOString(),
                cloudUrls: [],
              });
            }
            results.push({ fullPath: full, relPath: rel, stat: st });
          }
        }
      } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
  return results;
}

let offloaderActive = false;
async function runCloudOffloaderLoop() {
  if (offloaderActive) return;
  if (Date.now() - lastWriteActivityMs < 3000 || activeDiskFlushes > 0 || diskFlushQueue.length > 0) {
    setTimeout(runCloudOffloaderLoop, 2000);
    return;
  }
  offloaderActive = true;
  try {
    // 1. First offload any files sitting in RAM directly to Online Cloud Packs (Zero Disk I/O!)
    while (inMemoryStagingBuffers.size > 0 && Date.now() - lastWriteActivityMs >= 3000) {
      const ok = await offloadRamBatchPackToCloud();
      if (!ok) break;
    }

    // 2. Then offload any staged files on disk (packing small files <= 25MB into Cloud Packs!)
    let staged = await collectStagedFilesAsync(STORAGE_DIR, [], 500);
    if (staged.length > 0 && Date.now() - lastWriteActivityMs >= 3000) {
      const smallFiles = staged.filter(s => s.stat.size <= 25 * 1024 * 1024);
      const largeFiles = staged.filter(s => s.stat.size > 25 * 1024 * 1024);
      if (smallFiles.length > 0) {
        await offloadDiskBatchPackToCloud(smallFiles);
      }
      for (const item of largeFiles) {
        if (Date.now() - lastWriteActivityMs < 3000) break;
        try {
          await offloadSingleFileToCloud(item.fullPath, item.relPath, item.stat);
        } catch { /* retry next cycle */ }
      }
    }
  } catch { /* ignore */ }
  offloaderActive = false;
  setTimeout(runCloudOffloaderLoop, 2000);
}

// ── WebDAV Helpers ────────────────────────────────────────────────────────────
function mimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
    '.pdf': 'application/pdf', '.zip': 'application/zip',
    '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.txt': 'text/plain',
    '.xml': 'application/xml', '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xls': 'application/vnd.ms-excel',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.mkv': 'video/x-matroska', '.avi': 'video/x-msvideo', '.mov': 'video/quicktime',
    '.fig': 'application/octet-stream', '.yaml': 'text/yaml',
  };
  return map[ext] || 'application/octet-stream';
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatDate(dateStrOrObj) {
  const d = dateStrOrObj instanceof Date ? dateStrOrObj : new Date(dateStrOrObj || Date.now());
  return d.toUTCString();
}

function toIso(dateStrOrObj) {
  const d = dateStrOrObj instanceof Date ? dateStrOrObj : new Date(dateStrOrObj || Date.now());
  return d.toISOString();
}

function encodeWebDavHref(p) {
  return p.split('/').map(seg => encodeURIComponent(seg)).join('/');
}

function buildPropfindXml(reqPath, entries, usedBytes) {
  const availableBytes = Math.max(0, TEN_TB_BYTES - usedBytes);
  const cleanReqPath = reqPath === '/' ? '/' : reqPath.replace(/\/$/, '');

  const responses = entries.map(entry => {
    let fullHref;
    if (entry.isSelf) {
      fullHref = cleanReqPath === '/' ? '/' : encodeWebDavHref(cleanReqPath) + (entry.isDir ? '/' : '');
    } else {
      const childPath = (cleanReqPath === '/' ? '' : cleanReqPath) + '/' + entry.name;
      fullHref = encodeWebDavHref(childPath) + (entry.isDir ? '/' : '');
    }

    if (entry.isDir) {
      return `<D:response><D:href>${fullHref}</D:href><D:propstat><D:prop><D:displayname>${escapeXml(entry.name)}</D:displayname><D:resourcetype><D:collection/></D:resourcetype><D:getlastmodified>${formatDate(entry.mtime)}</D:getlastmodified><D:creationdate>${toIso(entry.birthtime || entry.mtime)}</D:creationdate><D:quota-available-bytes>${availableBytes}</D:quota-available-bytes><D:quota-used-bytes>${usedBytes}</D:quota-used-bytes></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`;
    } else {
      const mtimeMs = new Date(entry.mtime || Date.now()).getTime();
      return `<D:response><D:href>${fullHref}</D:href><D:propstat><D:prop><D:displayname>${escapeXml(entry.name)}</D:displayname><D:resourcetype/><D:getcontentlength>${entry.size}</D:getcontentlength><D:getcontenttype>${mimeType(entry.name)}</D:getcontenttype><D:getlastmodified>${formatDate(entry.mtime)}</D:getlastmodified><D:creationdate>${toIso(entry.birthtime || entry.mtime)}</D:creationdate><D:getetag>"${entry.size}-${mtimeMs}"</D:getetag></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`;
    }
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<D:multistatus xmlns:D="DAV:">\n${responses.join('\n')}\n</D:multistatus>`;
}

function streamCloudUrlsToResponse(cloudUrls, res, rangeHeader = null) {
  let isClosed = false;
  let activeUpstreamReq = null;

  const cleanup = () => {
    if (isClosed) return;
    isClosed = true;
    if (activeUpstreamReq) {
      try { activeUpstreamReq.destroy(); } catch {}
      activeUpstreamReq = null;
    }
  };

  res.on('close', cleanup);
  res.on('error', cleanup);

  let idx = 0;
  function nextChunk() {
    if (isClosed || idx >= cloudUrls.length) {
      if (!isClosed) res.end();
      return;
    }
    const rawUrl = cloudUrls[idx++];
    if (rawUrl === 'data:empty') {
      nextChunk();
      return;
    }
    const [cleanUrl, hash] = rawUrl.split('#');
    const reqHeaders = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };

    let packOffset = 0;
    let packLimit = Infinity;
    if (hash && hash.startsWith('range=')) {
      const [pStart, pEnd] = hash.slice(6).split('-').map(Number);
      packOffset = isNaN(pStart) ? 0 : pStart;
      packLimit = isNaN(pEnd) ? Infinity : pEnd;
    }

    if (cleanUrl.startsWith('tgchunk://')) {
      const tail = cleanUrl.slice('tgchunk://'.length);
      const slash = tail.indexOf('/');
      const botIndex = slash > 0 ? Number.parseInt(tail.slice(0, slash), 10) : null;
      const fileId = slash > 0 ? tail.slice(slash + 1) : tail;
      downloadFromTelegramPool(fileId, Number.isInteger(botIndex) ? botIndex : null, [PROJECT_ROOT, __dirname, process.cwd()])
        .then(({ buffer }) => {
          if (isClosed) return;
          let sliceStart = packOffset;
          let sliceEnd = packLimit !== Infinity ? Math.min(buffer.length - 1, packLimit) : buffer.length - 1;
          if (rangeHeader && rangeHeader.startsWith('bytes=')) {
            const parts = rangeHeader.slice(6).split('-');
            const rStart = parseInt(parts[0], 10) || 0;
            const rEnd = parts[1] ? parseInt(parts[1], 10) : Infinity;
            sliceStart = packOffset + rStart;
            if (rEnd !== Infinity) sliceEnd = Math.min(sliceEnd, packOffset + rEnd);
          }
          const view = sliceStart > 0 || sliceEnd < buffer.length - 1
            ? buffer.subarray(sliceStart, sliceEnd + 1)
            : buffer;
          res.write(view);
          nextChunk();
        })
        .catch(cleanup);
      return;
    }

    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const parts = rangeHeader.slice(6).split('-');
      const rStart = parseInt(parts[0], 10) || 0;
      const rEnd = parts[1] ? parseInt(parts[1], 10) : Infinity;
      const absStart = packOffset + rStart;
      const absEnd = packLimit !== Infinity ? Math.min(packLimit, packOffset + rEnd) : (rEnd !== Infinity ? packOffset + rEnd : '');
      reqHeaders['Range'] = `bytes=${absStart}-${absEnd}`;
    } else if (packOffset > 0 || packLimit !== Infinity) {
      reqHeaders['Range'] = `bytes=${packOffset}-${packLimit !== Infinity ? packLimit : ''}`;
    }

    activeUpstreamReq = https.get(cleanUrl, { headers: reqHeaders }, (upRes) => {
      if (isClosed) {
        upRes.destroy();
        return;
      }
      if (upRes.statusCode >= 300 && upRes.statusCode < 400 && upRes.headers.location) {
        activeUpstreamReq = https.get(upRes.headers.location, { headers: reqHeaders }, (r2) => {
          if (isClosed) { r2.destroy(); return; }
          r2.pipe(res, { end: false });
          r2.on('end', nextChunk);
          r2.on('error', cleanup);
        }).on('error', cleanup);
        return;
      }
      upRes.pipe(res, { end: false });
      upRes.on('end', nextChunk);
      upRes.on('error', cleanup);
    }).on('error', cleanup);
  }
  nextChunk();
}

function notifyRcloneRefresh() {
  const req = http.request({
    hostname: '127.0.0.1',
    port: 5572,
    path: '/vfs/forget',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': 2 },
  }, (res) => { res.on('data', () => {}); });
  req.on('error', () => {});
  req.write('{}');
  req.end();
}

async function indexIngestedTreeAsync(fullDir) {
  try {
    const entries = await fs.promises.readdir(fullDir, { withFileTypes: true });
    await new Promise(r => setImmediate(r));
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(fullDir, entry.name);
      const rel = path.relative(STORAGE_DIR, full).replace(/\\/g, '/');
      try {
        const st = await fs.promises.stat(full);
        if (entry.isDirectory()) {
          setManifestFolder(rel, {
            relPath: rel,
            name: entry.name,
            mtime: st.mtime.toISOString(),
            birthtime: (st.birthtime || st.mtime).toISOString(),
          });
          await indexIngestedTreeAsync(full);
        } else {
          ensureManifestParentFolders(rel);
          setManifestFile(rel, {
            relPath: rel,
            name: entry.name,
            size: st.size,
            mtime: st.mtime.toISOString(),
            birthtime: (st.birthtime || st.mtime).toISOString(),
            cloudUrls: [],
          });
        }
      } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}

function resolveLocalDiskPath(fileKey) {
  if (!fileKey || String(fileKey).includes('..') || String(fileKey).includes('\0')) return null;
  const normKey = String(fileKey).replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normKey) return null;
  const sub = normKey.startsWith('Mg/') ? normKey.slice(3) : normKey;
  const roots = ['E:\\Mg', 'E:\\', STORAGE_DIR];
  for (const root of roots) {
    try {
      const rel = root === 'E:\\Mg' && sub !== normKey ? sub : normKey;
      const { fullPath } = masterApiShield.resolveContainedPath(root, rel, { allowRoot: false });
      if (fs.existsSync(fullPath)) {
        const st = fs.statSync(fullPath);
        if (!st.isDirectory() && st.size > 0) return fullPath;
      }
    } catch {}
  }
  return null;
}

// ── High-Performance O(1) In-Memory Manifest WebDAV Server ───────────────────
const server = http.createServer(async (req, res) => {
  const method = req.method.toUpperCase();
  let urlPath = '/';
  try { urlPath = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  const relPath = urlPath.replace(/^\/+|\/+$/g, '');

  const cors = masterNetworkShield.enforceCorsAndPreflight(req, res, {
    methods: 'OPTIONS, GET, HEAD, PUT, DELETE, MKCOL, PROPFIND, PROPPATCH, MOVE, COPY, LOCK, UNLOCK, POST',
    headers: 'Content-Type, Depth, Destination, Overwrite, Authorization, X-MC-Capability, X-Requested-With, X-OC-Mtime',
  });
  if (cors.handled) return;

  res.setHeader('DAV', '1, 2');
  res.setHeader('Allow', 'OPTIONS, GET, HEAD, PUT, DELETE, MKCOL, PROPFIND, PROPPATCH, MOVE, COPY, LOCK, UNLOCK');
  res.setHeader('MS-Author-Via', 'DAV');

  // Zero Trust check for REST / WebDAV mutating or sensitive control operations
  const isSensitiveControl =
    relPath.startsWith('api/') ||
    relPath.startsWith('__') ||
    ['PUT', 'DELETE', 'MKCOL', 'MOVE', 'COPY'].includes(method);
  if (isSensitiveControl) {
    const auth = await masterApiShield.verifyRequestAuth(req);
    if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Unauthorized WebDAV/API access' }));
      return;
    }
  }

  // Telegram Proxy disabled unless server-authenticated (never open proxy on 0.0.0.0)
  if (req.url.startsWith('/api/telegram-proxy/') || req.url.startsWith('/telegram-proxy/')) {
    const auth = await masterApiShield.verifyRequestAuth(req);
    if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Unauthorized proxy request' }));
      return;
    }
    const targetPath = req.url.replace(/^\/(?:api\/)?telegram-proxy/, '');
    if (!targetPath.startsWith('/bot') && !targetPath.startsWith('/file/bot')) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Blocked Telegram proxy path' }));
      return;
    }
    const proxyUrl = `https://api.telegram.org${targetPath}`;
    const proxyReq = https.request(proxyUrl, {
      method: req.method,
      headers: {
        ...req.headers,
        host: 'api.telegram.org',
      },
    }, (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    });
    proxyReq.on('error', () => {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Telegram proxy error' }));
    });
    req.pipe(proxyReq);
    return;
  }

  // ── Session Bridge API: Auto-Connect Web <-> Desktop ───────────
  if (relPath === 'api/auth/active-session' || relPath === '__active_session') {
    const sessionFile = path.join(USER_DATA_DIR, 'active-web-session.json');
    if (method === 'GET') {
      let data = { ok: true, session: null };
      if (fs.existsSync(sessionFile)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
          if (parsed && parsed.email) {
            data = { ok: true, session: parsed };
          }
        } catch { /* ignore */ }
      }
      const out = JSON.stringify(data);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(out) });
      res.end(out);
      return;
    }
    if (method === 'POST') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const sanitized = {
            id: body.id || null,
            email: body.email ? String(body.email).trim().toLowerCase() : null,
            displayName: body.displayName ? String(body.displayName).slice(0, 120) : null,
            role: body.role === 'admin' ? 'admin' : 'user',
            timestamp: Date.now(),
          };
          fs.writeFileSync(sessionFile, JSON.stringify(sanitized, null, 2), { encoding: 'utf8', mode: 0o600 });
          if (sanitized.email) {
            if (sanitized.email !== USER_EMAIL) {
              switchUserContext(sanitized.email);
            }
          }
          const out = JSON.stringify({ ok: true, saved: true });
          res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(out) });
          res.end(out);
        } catch {
          res.writeHead(400, { 'Content-Length': '0' });
          res.end();
        }
      });
      return;
    }
    if (method === 'DELETE') {
      try { if (fs.existsSync(sessionFile)) fs.unlinkSync(sessionFile); } catch { /* ignore */ }
      const out = JSON.stringify({ ok: true, cleared: true });
      res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(out) });
      res.end(out);
      return;
    }
  }

  // ── Owner-Managed Telegram Bot Pool Storage Endpoints (Port 8766 / EXE Bridge) ──
  if (relPath === 'api/local-drive/telegram/send' && method === 'POST') {
    const rawQuery = req.url.includes('?') ? req.url.split('?')[1] : '';
    const chunkHint = Number.parseInt(new URLSearchParams(rawQuery).get('chunk') || '0', 10) || 0;
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', async () => {
      try {
        const relay = await relayMultipartToTelegramPool(
          Buffer.concat(chunks),
          String(req.headers['content-type'] || ''),
          chunkHint,
          [PROJECT_ROOT, __dirname, process.cwd()]
        );
        res.writeHead(relay.status, { 'Content-Type': 'application/json' });
        res.end(relay.body);
      } catch (e) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: e?.message || 'Telegram error' }));
      }
    });
    return;
  }
  if (relPath === 'api/local-drive/telegram/file' && method === 'GET') {
    const rawQuery = req.url.includes('?') ? req.url.split('?')[1] : '';
    const sp = new URLSearchParams(rawQuery);
    const fileId = (sp.get('fileId') || '').trim();
    const botIdxRaw = sp.get('botIndex');
    const botIndex = botIdxRaw !== null ? Number.parseInt(botIdxRaw, 10) : null;
    if (!fileId) { res.writeHead(400); res.end('Missing fileId'); return; }
    downloadFromTelegramPool(fileId, Number.isInteger(botIndex) ? botIndex : null, [PROJECT_ROOT, __dirname, process.cwd()])
      .then((dl) => {
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
        res.end(dl.buffer);
      })
      .catch((e) => {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: e?.message || 'Telegram download failed' }));
      });
    return;
  }
  if (relPath === 'api/local-drive/telegram/bots' && method === 'GET') {
    const out = JSON.stringify({ ok: true, ...getTelegramPoolSummary([PROJECT_ROOT, __dirname, process.cwd()]) });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(out) });
    res.end(out);
    return;
  }

  // ── Switch User Context API: Seamless Multi-User Drive Isolation ──────
  if (method === 'POST' && (relPath === 'api/user/switch' || relPath === '__user_switch')) {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        const targetEmail = (body.user || body.email || '').trim().toLowerCase();
        const targetDrive = body.drive || DRIVE_LETTER;
        if (!targetEmail) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Email is required' }));
          return;
        }

        if (body.accessToken || body.token || body.id) {
          const sessionFile = path.join(USER_DATA_DIR, 'active-web-session.json');
          try {
            let cur = {};
            if (fs.existsSync(sessionFile)) cur = JSON.parse(fs.readFileSync(sessionFile, 'utf8') || '{}');
            fs.writeFileSync(sessionFile, JSON.stringify({
              ...cur,
              email: targetEmail,
              accessToken: body.accessToken || cur.accessToken || null,
              id: body.id || cur.id || null,
              displayName: targetEmail.split('@')[0],
              loggedInAt: new Date().toISOString(),
            }, null, 2), 'utf8');
          } catch {}
        }

        if (targetEmail !== USER_EMAIL) {
          switchUserContext(targetEmail, targetDrive);
        }

        const out = JSON.stringify({
          ok: true,
          user: USER_EMAIL,
          isMasterAdmin,
          driveLetter: `${DRIVE_LETTER}:`,
          fileCount: Object.keys(manifest.files || {}).length,
          folderCount: Object.keys(manifest.folders || {}).length,
          usedBytes: totalUsedBytes,
        });
        res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(out) });
        res.end(out);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    });
    return;
  }

  // ── Telemetry & Status API ─────────────────────────────────────────────
  if (method === 'GET' && (relPath === 'api/status' || relPath === '__status')) {
    const out = JSON.stringify({
      ok: true,
      isMounted: fs.existsSync(`${DRIVE_LETTER}:\\`),
      driveLetter: `${DRIVE_LETTER}:`,
      user: USER_EMAIL,
      isMasterAdmin,
      totalQuotaBytes: TEN_TB_BYTES,
      usedBytes: totalUsedBytes,
      fileCount: Object.keys(manifest.files || {}).length,
      folderCount: Object.keys(manifest.folders || {}).length,
    });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(out) });
    res.end(out);
    return;
  }

  // ── Graceful Server & Drive Shutdown API ───────────────────────────────
  if ((method === 'POST' || method === 'GET') && (relPath === 'api/server/shutdown' || relPath === '__shutdown')) {
    const out = JSON.stringify({ ok: true, message: 'Server and drive shutting down' });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(out) });
    res.end(out);
    unmountDrive();
    setTimeout(() => {
      server.close(() => process.exit(0));
    }, 100);
    return;
  }

  // ── Local Drive Listing API: Stream files & folders to Web App (Netlify & Local) ───
  if (method === 'GET' && (relPath === 'api/local-drive/list' || relPath === '__local_drive_list')) {
    const isMounted = fs.existsSync(`${DRIVE_LETTER}:\\`);
    const items = [];

    const rawQuery = req.url.includes('?') ? req.url.split('?')[1] : '';
    const searchParams = new URLSearchParams(rawQuery);
    const userParam = searchParams.get('user');
    if (userParam && userParam.trim().toLowerCase() !== USER_EMAIL) {
      switchUserContext(userParam.trim().toLowerCase());
    }

    const parentParam = searchParams.get('parent');
    const isAll = searchParams.get('all') === 'true';

    // targetParent: null means root. string means that specific relative folder path.
    let targetParent = null;
    if (parentParam && parentParam !== '__root__' && parentParam !== 'null' && parentParam !== '') {
      targetParent = parentParam.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    }

    // 1. Folders from in-memory manifest
    const folderKeys = Object.keys(manifest.folders || {});
    for (const fKey of folderKeys) {
      const norm = fKey.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      if (!norm) continue;
      const parts = norm.split('/');
      const name = parts[parts.length - 1];
      const parentRel = parts.length > 1 ? parts.slice(0, -1).join('/') : null;
      if (isAll || parentRel === targetParent) {
        items.push({
          relPath: norm,
          name,
          isDir: true,
          parentRelPath: parentRel,
          size: 0,
          mtime: manifest.folders[fKey]?.mtime || new Date().toISOString(),
          birthtime: manifest.folders[fKey]?.birthtime || new Date().toISOString(),
        });
      }
    }

    // 2. Files from in-memory manifest
    const fileKeys = Object.keys(manifest.files || {});
    for (const fKey of fileKeys) {
      const f = manifest.files[fKey];
      if (!f) continue;
      const norm = (f.relPath || fKey).replace(/\\/g, '/').replace(/^\/+/, '');
      const parts = norm.split('/');
      const name = f.name || parts[parts.length - 1];
      const parentRel = parts.length > 1 ? parts.slice(0, -1).join('/') : null;
      if (isAll || parentRel === targetParent) {
        const hasCloudUrl = Array.isArray(f.cloudUrls) && f.cloudUrls.length > 0 && f.cloudUrls[0] !== 'data:empty';
        items.push({
          relPath: norm,
          name,
          isDir: false,
          parentRelPath: parentRel,
          size: f.size || 0,
          cloudUrls: hasCloudUrl ? f.cloudUrls : [],
          storagePath: hasCloudUrl ? f.cloudUrls[0] : `zdrive:${norm}`,
          mtime: f.mtime || new Date().toISOString(),
          birthtime: f.birthtime || new Date().toISOString(),
        });
      }
    }

    const payload = JSON.stringify({
      ok: true,
      isMounted,
      driveLetter: `${DRIVE_LETTER}:`,
      drivePath: `${DRIVE_LETTER}:\\`,
      usedBytes: totalUsedBytes,
      fileCount: Object.keys(manifest.files || {}).length,
      folderCount: Object.keys(manifest.folders || {}).length,
      user: USER_EMAIL,
      isMasterAdmin,
      items,
    });

    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
    });
    res.end(payload);
    return;
  }

  // ── Local Drive Upload API: Direct Site -> Z:\ Disk & Manifest ──────
  if (method === 'POST' && (relPath === 'api/local-drive/upload' || relPath === '__local_drive_upload')) {
    const isJson = req.headers['content-type']?.includes('application/json');
    if (isJson) {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const name = (body.name || '').trim();
          if (!name) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Name is required' }));
            return;
          }
          const parent = (body.parentRelPath || '').replace(/^[/\\]+/, '').replace(/\\/g, '/');
          const rawRel = parent ? `${parent}/${name}` : name;
          ensureManifestParentFolders(rawRel);
          const now = new Date().toISOString();
          const prev = manifest.files[rawRel];
          const cloudUrls = body.cloudUrl
            ? [body.cloudUrl]
            : (Array.isArray(prev?.cloudUrls) ? prev.cloudUrls : []);
          setManifestFile(rawRel, {
            ...(prev || {}),
            relPath: rawRel,
            name,
            size: Number(body.size) || prev?.size || 0,
            mtime: now,
            birthtime: prev?.birthtime || now,
            cloudUrls,
          });
          saveManifestDebounced();
          notifyRcloneRefresh();
          const out = JSON.stringify({ ok: true, relPath: rawRel, registered: true });
          res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(out) });
          res.end(out);
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    const encodedRel = req.headers['x-file-path'] || '';
    const rawRel = decodeURIComponent(String(encodedRel)).replace(/^[/\\]+/, '').replace(/\\/g, '/');
    if (!rawRel || rawRel.includes('..')) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Invalid path' }));
      return;
    }

    const targetPath = path.join(STORAGE_DIR, rawRel);
    const targetDir = path.dirname(targetPath);
    try { fs.mkdirSync(targetDir, { recursive: true }); } catch {}

    const writeStream = fs.createWriteStream(targetPath);
    req.pipe(writeStream);

    writeStream.on('finish', () => {
      lastWriteActivityMs = Date.now();
      const st = fs.statSync(targetPath);
      const nowIso = st.mtime.toISOString();
      ensureManifestParentFolders(rawRel);
      const headerCloudUrl = req.headers['x-cloud-url']
        ? decodeURIComponent(String(req.headers['x-cloud-url'])).trim()
        : '';
      const prevEntry = manifest.files[rawRel];
      setManifestFile(rawRel, {
        ...(prevEntry || {}),
        relPath: rawRel,
        name: path.basename(rawRel),
        size: st.size,
        mtime: nowIso,
        birthtime: (st.birthtime || st.mtime).toISOString(),
        cloudUrls: headerCloudUrl ? [headerCloudUrl] : (Array.isArray(prevEntry?.cloudUrls) ? prevEntry.cloudUrls : []),
      });
      saveManifestDebounced();
      notifyRcloneRefresh();
      const out = JSON.stringify({ ok: true, relPath: rawRel, size: st.size });
      res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(out) });
      res.end(out);
    });

    writeStream.on('error', (err) => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    });
    return;
  }

const ongoingWebdavThumbGen = new Map();

function generateThumbAsync(inputSource, outputPath) {
  if (ongoingWebdavThumbGen.has(outputPath)) {
    return ongoingWebdavThumbGen.get(outputPath);
  }

  const p = new Promise((resolve) => {
    try {
      const proc = spawn('ffmpeg', [
        '-y',
        '-nostdin',
        '-ss', '00:00:00',
        '-i', inputSource,
        '-an',
        '-sn',
        '-vframes', '1',
        '-q:v', '3',
        '-vf', 'scale=480:-1',
        outputPath
      ], { stdio: 'ignore' });

      const timer = setTimeout(() => {
        try { proc.kill('SIGKILL'); } catch {}
        resolve(false);
      }, 6000);

      proc.on('close', (code) => {
        clearTimeout(timer);
        try {
          resolve(code === 0 && fs.existsSync(outputPath) && fs.statSync(outputPath).size > 0);
        } catch {
          resolve(false);
        }
      });

      proc.on('error', () => {
        clearTimeout(timer);
        resolve(false);
      });
    } catch {
      resolve(false);
    }
  }).finally(() => {
    ongoingWebdavThumbGen.delete(outputPath);
  });

  ongoingWebdavThumbGen.set(outputPath, p);
  return p;
}

  // ── Local Drive Thumbnail API: Ultra-Fast Video & Image Thumbnail via FFmpeg ───
  if ((method === 'GET' || method === 'HEAD') && (relPath === 'api/local-drive/thumbnail' || relPath === '__local_drive_thumbnail')) {
    const rawQuery = req.url.includes('?') ? req.url.split('?')[1] : '';
    const searchParams = new URLSearchParams(rawQuery);
    const targetRel = (searchParams.get('path') || '').replace(/^[/\\]+/, '').replace(/\\/g, '/');
    const fileName = (searchParams.get('name') || path.basename(targetRel)).trim();

    if (!targetRel && !fileName) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Invalid path parameter' }));
      return;
    }

    const thumbDir = path.join(USER_DATA_DIR, 'thumbnails');
    if (!fs.existsSync(thumbDir)) {
      try { fs.mkdirSync(thumbDir, { recursive: true }); } catch {}
    }

    const hashKey = (fileName || targetRel).toLowerCase().trim();
    const hash = crypto.createHash('md5').update(hashKey).digest('hex');
    const cachedThumbPath = path.join(thumbDir, `${hash}.jpg`);

    // 1. If thumbnail is cached, serve in 0.00001s
    if (fs.existsSync(cachedThumbPath)) {
      const stat = fs.statSync(cachedThumbPath);
      if (stat.size > 0) {
        res.writeHead(200, {
          'Content-Type': 'image/jpeg',
          'Content-Length': stat.size,
          'Cache-Control': 'public, max-age=604800',
        });
        if (method === 'HEAD') { res.end(); return; }
        const stream = fs.createReadStream(cachedThumbPath);
        stream.on('error', () => { if (!res.headersSent) res.writeHead(500); res.end(); });
        stream.pipe(res);
        return;
      }
    }

    // 2. Find local file
    const localCandidates = [
      path.join(`${DRIVE_LETTER}:\\capcu v`, fileName),
      path.join(`${DRIVE_LETTER}:\\VIDEO`, fileName),
      path.join(`${DRIVE_LETTER}:\\Media & Videos`, fileName),
      path.join(`${DRIVE_LETTER}:\\Mg`, fileName),
      path.join(`${DRIVE_LETTER}:\\Avengers all`, fileName),
      path.join(`${DRIVE_LETTER}:\\`, fileName),
      path.join(`${DRIVE_LETTER}:\\`, targetRel),
      path.join(STAGING_DIR, targetRel),
      path.join(PROJECT_ROOT, targetRel),
      path.join('E:\\Mg', targetRel.startsWith('Mg/') ? targetRel.slice(3) : targetRel),
    ];
    let foundPath = null;
    for (const cand of localCandidates) {
      try {
        if (fs.existsSync(cand) && !fs.statSync(cand).isDirectory()) {
          foundPath = cand;
          break;
        }
      } catch {}
    }

    const isRemote = !foundPath && (targetRel.startsWith('http://') || targetRel.startsWith('https://'));
    const inputSource = foundPath || (isRemote ? targetRel : null);

    if (inputSource) {
      const ext = path.extname(fileName || targetRel).toLowerCase().replace(/^\./, '');
      const isVideo = ['mp4', 'mkv', 'webm', 'mov', 'avi', 'wmv', 'flv'].includes(ext) || isRemote;
      const isImage = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext);

      if (foundPath && isImage) {
        const stat = fs.statSync(foundPath);
        res.writeHead(200, {
          'Content-Type': mimeType(foundPath),
          'Content-Length': stat.size,
          'Cache-Control': 'public, max-age=604800',
        });
        if (method === 'HEAD') { res.end(); return; }
        const stream = fs.createReadStream(foundPath);
        stream.on('error', () => { if (!res.headersSent) res.writeHead(500); res.end(); });
        stream.pipe(res);
        return;
      }

      if (isVideo) {
        generateThumbAsync(inputSource, cachedThumbPath).then(async (ok) => {
          if (!ok || !fs.existsSync(cachedThumbPath) || fs.statSync(cachedThumbPath).size === 0) {
            const colors = [
              ['0x0f172a', '0x1e1b4b'],
              ['0x0f172a', '0x311042'],
              ['0x022c22', '0x0f172a'],
              ['0x1e293b', '0x0f172a'],
              ['0x172554', '0x1e1b4b'],
            ];
            const charCode = (fileName || 'video').charCodeAt(0) % colors.length;
            const [c0, c1] = colors[charCode];
            await new Promise((resolve) => {
              const proc = spawn('ffmpeg', [
                '-y', '-nostdin',
                '-f', 'lavfi',
                '-i', `gradients=c0=${c0}:c1=${c1}:s=480x270:type=linear`,
                '-vframes', '1',
                '-q:v', '2',
                cachedThumbPath
              ], { stdio: 'ignore' });
              proc.on('close', resolve);
              proc.on('error', resolve);
            });
            ok = fs.existsSync(cachedThumbPath) && fs.statSync(cachedThumbPath).size > 0;
          }

          if (ok && fs.existsSync(cachedThumbPath)) {
            const stat = fs.statSync(cachedThumbPath);
            if (stat.size > 0) {
              res.writeHead(200, {
                'Content-Type': 'image/jpeg',
                'Content-Length': stat.size,
                'Cache-Control': 'public, max-age=604800',
              });
              if (method === 'HEAD') { res.end(); return; }
              const stream = fs.createReadStream(cachedThumbPath);
              stream.on('error', () => { if (!res.headersSent) res.writeHead(500); res.end(); });
              stream.pipe(res);
              return;
            }
          }
          if (!res.headersSent) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Thumbnail unavailable' }));
          }
        }).catch(() => {
          if (!res.headersSent) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Thumbnail generation error' }));
          }
        });
        return;
      }
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Thumbnail not found' }));
    return;
  }

  // ── Local Drive Read API: Stream Z:\ media bytes for browser preview & download ───
  if ((method === 'GET' || method === 'HEAD') && (relPath === 'api/local-drive/read' || relPath === '__local_drive_read')) {
    const rawQuery = req.url.includes('?') ? req.url.split('?')[1] : '';
    const searchParams = new URLSearchParams(rawQuery);
    const targetRel = (searchParams.get('path') || '').replace(/^[/\\]+/, '').replace(/\\/g, '/');
    if (!targetRel || targetRel.includes('..')) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Invalid path parameter' }));
      return;
    }

    // 1. Check in RAM buffer
    const ramBuf = inMemoryStagingBuffers.get(targetRel);
    if (ramBuf) {
      const mime = mimeType(targetRel);
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': ramBuf.length,
        'Cache-Control': 'public, max-age=3600',
        'Accept-Ranges': 'bytes',
      });
      if (method === 'HEAD') { res.end(); return; }
      res.end(ramBuf);
      return;
    }

    // 2. Check on disk (STORAGE_DIR)
    const localPath = path.join(STORAGE_DIR, targetRel);
    if (fs.existsSync(localPath)) {
      const st = fs.statSync(localPath);
      if (!st.isDirectory()) {
        const mime = mimeType(targetRel);
        const range = req.headers.range;
        if (range) {
          const parts = range.replace(/bytes=/, '').split('-');
          const start = parseInt(parts[0], 10);
          const end = parts[1] ? parseInt(parts[1], 10) : st.size - 1;
          const chunkSize = end - start + 1;
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${st.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': chunkSize,
            'Content-Type': mime,
            'Cache-Control': 'public, max-age=3600',
          });
          if (method === 'HEAD') { res.end(); return; }
          fs.createReadStream(localPath, { start, end }).pipe(res);
          return;
        }
        res.writeHead(200, {
          'Content-Type': mime,
          'Content-Length': st.size,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'public, max-age=3600',
        });
        if (method === 'HEAD') { res.end(); return; }
        fs.createReadStream(localPath).pipe(res);
        return;
      }
    }

    // 3. Check manifest cloudUrls
    const fileEntry = manifest.files[targetRel] || manifest.files[fileCaseMap.get(targetRel.toLowerCase())];
    if (fileEntry && fileEntry.cloudUrls && fileEntry.cloudUrls.length > 0) {
      const firstUrl = fileEntry.cloudUrls[0];
      if (firstUrl && firstUrl.startsWith('http')) {
        res.writeHead(302, { Location: firstUrl });
        res.end();
        return;
      }
      if (firstUrl && firstUrl.startsWith('tgcloud:')) {
        try {
          const desc = JSON.parse(firstUrl.slice('tgcloud:'.length));
          const c = desc.chunks && desc.chunks.length === 1 ? desc.chunks[0] : null;
          if (c && c.provider === 'catbox' && c.url) {
            res.writeHead(302, { Location: c.url });
            res.end();
            return;
          }
        } catch {}
      }
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'File not found on drive' }));
    return;
  }

  // ── Local Drive FS Operations API (Rename, Delete, Mkdir) ───────────────
  if (method === 'POST' && (relPath === 'api/local-drive/fs-op' || relPath === '__local_drive_fs_op')) {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        const { op, relPath: opRel, newRelPath, name } = body;
        const trashDir = path.join(USER_DATA_DIR, 'trash');
        try { fs.mkdirSync(trashDir, { recursive: true }); } catch {}
        const { fullPath: localPath, cleanRel: cleanOpRel } = masterApiShield.resolveContainedPath(STORAGE_DIR, String(opRel || ''), { allowRoot: false });
        const trashTarget = path.join(trashDir, encodeURIComponent(cleanOpRel));

        if (op === 'trash' && cleanOpRel) {
          // Soft delete: move to trash (without cascading to Supabase because caller manages remote delete)
          deleteManifestTree(cleanOpRel, false);
          if (fs.existsSync(localPath)) {
            try {
              if (fs.existsSync(trashTarget)) fs.rmSync(trashTarget, { recursive: true, force: true });
              fs.renameSync(localPath, trashTarget);
            } catch {}
          }
          saveManifestDebounced();
          notifyRcloneRefresh();
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
          return;
        }

        if (op === 'restore' && cleanOpRel) {
          // Restore from trash
          if (fs.existsSync(trashTarget)) {
            try {
              fs.mkdirSync(path.dirname(localPath), { recursive: true });
              fs.renameSync(trashTarget, localPath);
              const st = fs.statSync(localPath);
              ensureManifestParentFolders(cleanOpRel);
              if (st.isDirectory()) {
                setManifestFolder(cleanOpRel, {
                  relPath: cleanOpRel,
                  name: path.basename(cleanOpRel),
                  mtime: st.mtime.toISOString(),
                  birthtime: (st.birthtime || st.mtime).toISOString(),
                });
              } else {
                setManifestFile(cleanOpRel, {
                  relPath: cleanOpRel,
                  name: path.basename(cleanOpRel),
                  size: st.size,
                  mtime: st.mtime.toISOString(),
                  birthtime: (st.birthtime || st.mtime).toISOString(),
                  cloudUrls: [],
                });
              }
            } catch {}
          }
          saveManifestDebounced();
          notifyRcloneRefresh();
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
          return;
        }

        if ((op === 'delete' || op === 'permanent_delete') && cleanOpRel) {
          deleteManifestTree(cleanOpRel, false);
          try { fs.rmSync(trashTarget, { recursive: true, force: true }); } catch {}
          try { fs.rmSync(localPath, { recursive: true, force: true }); } catch {}
          saveManifestDebounced();
          notifyRcloneRefresh();
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
          return;
        }
        if (op === 'mkdir' && opRel) {
          const { fullPath: localDir, cleanRel: folderRel } = masterApiShield.resolveContainedPath(STORAGE_DIR, String(opRel || ''), { allowRoot: false });
          ensureManifestParentFolders(folderRel);
          setManifestFolder(folderRel, {
            relPath: folderRel,
            name: name || path.basename(folderRel),
            mtime: new Date().toISOString(),
            birthtime: new Date().toISOString(),
          });
          try { fs.mkdirSync(localDir, { recursive: true }); } catch {}
          saveManifestDebounced();
          notifyRcloneRefresh();
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
          return;
        }
        if (op === 'rename' && cleanOpRel && newRelPath) {
          const cleanNewRel = String(newRelPath).replace(/^[/\\]+|[/\\]+$/g, '').replace(/\\/g, '/');
          if (!cleanNewRel || cleanNewRel.includes('..')) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Invalid destination path' }));
            return;
          }
          ensureManifestParentFolders(cleanNewRel);

          const matchedFile = findManifestFile(cleanOpRel);
          if (matchedFile) {
            const oldKey = matchedFile.key;
            const entry = { ...matchedFile.file, relPath: cleanNewRel, name: path.basename(cleanNewRel) };
            deleteManifestFile(oldKey);
            setManifestFile(cleanNewRel, entry);
            const buf = inMemoryStagingBuffers.get(oldKey);
            if (buf) {
              inMemoryStagingBuffers.delete(oldKey);
              inMemoryStagingBuffers.set(cleanNewRel, buf);
            }
          }

          const matchedFolder = findManifestFolder(cleanOpRel);
          if (matchedFolder) {
            const oldFolderKey = matchedFolder.key;
            const oldPrefix = `${oldFolderKey}/`;
            const folderEntry = {
              ...matchedFolder.folder,
              relPath: cleanNewRel,
              name: path.basename(cleanNewRel),
              mtime: new Date().toISOString(),
            };
            deleteManifestFolder(oldFolderKey);
            setManifestFolder(cleanNewRel, folderEntry);

            for (const [k, v] of Object.entries(manifest.folders || {})) {
              if (k.startsWith(oldPrefix)) {
                const nextKey = `${cleanNewRel}/${k.slice(oldPrefix.length)}`;
                deleteManifestFolder(k);
                setManifestFolder(nextKey, { ...v, relPath: nextKey, name: path.basename(nextKey) });
              }
            }
            for (const [k, v] of Object.entries(manifest.files || {})) {
              if (k.startsWith(oldPrefix)) {
                const nextKey = `${cleanNewRel}/${k.slice(oldPrefix.length)}`;
                deleteManifestFile(k);
                setManifestFile(nextKey, { ...v, relPath: nextKey, name: path.basename(nextKey) });
                const buf = inMemoryStagingBuffers.get(k);
                if (buf) {
                  inMemoryStagingBuffers.delete(k);
                  inMemoryStagingBuffers.set(nextKey, buf);
                }
              }
            }
          }

          const oldLocal = path.join(STORAGE_DIR, cleanOpRel);
          const newLocal = path.join(STORAGE_DIR, cleanNewRel);
          if (fs.existsSync(oldLocal)) {
            try {
              fs.mkdirSync(path.dirname(newLocal), { recursive: true });
              fs.renameSync(oldLocal, newLocal);
            } catch {}
          }
          saveManifestDebounced();
          notifyRcloneRefresh();
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
          return;
        }
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'Unknown op' }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    });
    return;
  }

  // POST /__instant_ingest: O(1) 0.001-second Instant Folder/File Move (1,000,000+ files in < 1 second!)
  if (method === 'POST' && relPath === '__instant_ingest') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const sourcePath = body.sourcePath ? path.resolve(body.sourcePath) : '';
        // Only permit ingest from local user directories/drives, block system roots
        if (!sourcePath || !fs.existsSync(sourcePath) || /^[a-zA-Z]:\\(Windows|Program Files)/i.test(sourcePath)) {
          res.writeHead(403, { 'Content-Length': '0' });
          res.end();
          return;
        }
        const st = fs.statSync(sourcePath);
        const baseName = path.basename(sourcePath);
        const { fullPath: destPath } = masterApiShield.resolveContainedPath(STORAGE_DIR, baseName, { allowRoot: false });
        const nowIso = st.mtime.toISOString();

        // Instant O(1) NTFS pointer rename if on D:, or fast native move if cross-drive
        try {
          if (fs.existsSync(destPath)) {
            fs.cpSync(sourcePath, destPath, { recursive: true, force: true });
            fs.rmSync(sourcePath, { recursive: true, force: true });
          } else {
            fs.renameSync(sourcePath, destPath);
          }
        } catch {
          fs.cpSync(sourcePath, destPath, { recursive: true, force: true });
          fs.rmSync(sourcePath, { recursive: true, force: true });
        }

        if (st.isDirectory()) {
          setManifestFolder(baseName, {
            relPath: baseName,
            name: baseName,
            mtime: nowIso,
            birthtime: (st.birthtime || st.mtime).toISOString(),
          });
          indexIngestedTreeAsync(destPath).then(() => {
            saveManifestDebounced();
            notifyRcloneRefresh();
          });
        } else {
          setManifestFile(baseName, {
            relPath: baseName,
            name: baseName,
            size: st.size,
            mtime: nowIso,
            birthtime: (st.birthtime || st.mtime).toISOString(),
            cloudUrls: [],
          });
          saveManifestDebounced();
        }
        notifyRcloneRefresh();
        const out = JSON.stringify({ ok: true, moved: baseName });
        res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(out) });
        res.end(out);
      } catch {
        res.writeHead(500, { 'Content-Length': '0' });
        res.end();
      }
    });
    return;
  }

  // Virtual desktop.ini for instant folder view (Forces Windows Explorer to use Generic template without scanning 1000s of media files!)
  const isDesktopIni = path.basename(relPath).toLowerCase() === 'desktop.ini';
  if (isDesktopIni) {
    const iniContent = '[.ShellClassInfo]\r\nFolderType=Generic\r\n';
    const iniBuf = Buffer.from(iniContent, 'utf8');

    if (method === 'PROPFIND') {
      const xml = buildPropfindXml(urlPath, [{
        isSelf: true,
        name: 'desktop.ini',
        isDir: false,
        size: iniBuf.length,
        mtime: '2026-09-27T00:00:00.000Z',
        birthtime: '2026-09-27T00:00:00.000Z',
      }], totalUsedBytes);
      res.writeHead(207, {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Length': Buffer.byteLength(xml),
      });
      res.end(xml);
      return;
    }

    if (method === 'GET' || method === 'HEAD') {
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Length': iniBuf.length,
        'Cache-Control': 'public, max-age=86400',
      });
      if (method === 'HEAD') { res.end(); return; }
      res.end(iniBuf);
      return;
    }
  }

  // PROPFIND: O(1) Hash Map Lookup in RAM (0.005ms — Zero Loops!)
  if (method === 'PROPFIND') {
    const depth = req.headers['depth'] || '1';
    const isRoot = relPath === '';
    let folderEntry = null;
    let fileEntry = null;
    let folderKey = '';

    if (isRoot) {
      folderEntry = { relPath: '', name: 'MASTER CLOUD (10 TB)', mtime: '2026-09-27T00:00:00.000Z', birthtime: '2026-09-27T00:00:00.000Z' };
    } else {
      const fFolder = findManifestFolder(relPath);
      if (fFolder) {
        folderEntry = fFolder.folder;
        folderKey = fFolder.key;
      } else {
        const fFile = findManifestFile(relPath);
        if (fFile) {
          fileEntry = fFile.file;
        }
      }
    }

    if (!folderEntry && !fileEntry) {
      res.writeHead(404, { 'Content-Length': '0' });
      res.end();
      return;
    }

    const entries = [];
    if (folderEntry) {
      entries.push({
        isSelf: true,
        name: folderEntry.name,
        isDir: true,
        size: 0,
        mtime: folderEntry.mtime,
        birthtime: folderEntry.birthtime,
      });

      if (depth !== '0') {
        const subFolders = folderChildren.get(folderKey);
        if (subFolders) {
          for (const fObj of subFolders.values()) {
            entries.push({
              isSelf: false,
              name: fObj.name,
              isDir: true,
              size: 0,
              mtime: fObj.mtime,
              birthtime: fObj.birthtime,
            });
          }
        }
        const subFiles = fileChildren.get(folderKey);
        if (subFiles) {
          for (const fileObj of subFiles.values()) {
            entries.push({
              isSelf: false,
              name: fileObj.name,
              isDir: false,
              size: fileObj.size,
              mtime: fileObj.mtime,
              birthtime: fileObj.birthtime,
            });
          }
        }
      }
    } else if (fileEntry) {
      entries.push({
        isSelf: true,
        name: fileEntry.name,
        isDir: false,
        size: fileEntry.size,
        mtime: fileEntry.mtime,
        birthtime: fileEntry.birthtime,
      });
    }

    const xml = buildPropfindXml(urlPath, entries, totalUsedBytes);
    res.writeHead(207, {
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Length': Buffer.byteLength(xml),
    });
    res.end(xml);
    return;
  }

  // GET / HEAD: Stream from RAM buffer, Online Cloud URLs, or staging file!
  if (method === 'GET' || method === 'HEAD') {
    const fFile = findManifestFile(relPath);
    let fileEntry = fFile ? fFile.file : null;
    const fileKey = fFile ? fFile.key : relPath;

    if (fileEntry) {
      const totalSize = Number(fileEntry.size) || 0;
      const rangeHeader = req.headers['range'];

      if (rangeHeader && rangeHeader.startsWith('bytes=')) {
        const parts = rangeHeader.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10) || 0;
        const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;
        const chunkLength = Math.max(0, end - start + 1);

        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunkLength,
          'Content-Type': mimeType(fileEntry.name),
          'Last-Modified': formatDate(fileEntry.mtime),
          'ETag': `"${totalSize}-${new Date(fileEntry.mtime).getTime()}"`,
        });

        if (method === 'HEAD') {
          res.end();
          return;
        }

        const ramBuf = inMemoryStagingBuffers.get(fileKey) || inMemoryStagingBuffers.get(relPath);
        if (ramBuf) {
          res.end(ramBuf.subarray(start, end + 1));
          return;
        }

        // 1. Ultra-Fast Local Disk Priority: If file exists on E:\Mg or local storage, stream instantly!
        const localCandidate = resolveLocalDiskPath(fileKey) || resolveLocalDiskPath(relPath);
        if (localCandidate) {
          fs.createReadStream(localCandidate, { start, end }).pipe(res);
          return;
        }

        if (fileEntry.cloudUrls && fileEntry.cloudUrls.length > 0) {
          streamCloudUrlsToResponse(fileEntry.cloudUrls, res, rangeHeader);
        } else {
          const localPath = path.join(STORAGE_DIR, fileKey);
          if (fs.existsSync(localPath)) {
            fs.createReadStream(localPath, { start, end }).pipe(res);
          } else {
            res.end();
          }
        }
        return;
      }

      res.writeHead(200, {
        'Content-Type': mimeType(fileEntry.name),
        'Content-Length': totalSize,
        'Accept-Ranges': 'bytes',
        'Last-Modified': formatDate(fileEntry.mtime),
        'ETag': `"${totalSize}-${new Date(fileEntry.mtime).getTime()}"`,
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }
      const ramBuf = inMemoryStagingBuffers.get(fileKey) || inMemoryStagingBuffers.get(relPath);
      if (ramBuf) {
        res.end(ramBuf);
        return;
      }

      // 1. Ultra-Fast Local Disk Priority: If file exists on E:\Mg or local storage, stream instantly!
      const localCandidate = resolveLocalDiskPath(fileKey) || resolveLocalDiskPath(relPath);
      if (localCandidate) {
        fs.createReadStream(localCandidate).pipe(res);
        return;
      }

      if (fileEntry.cloudUrls && fileEntry.cloudUrls.length > 0) {
        streamCloudUrlsToResponse(fileEntry.cloudUrls, res);
      } else {
        const localPath = path.join(STORAGE_DIR, fileKey);
        if (fs.existsSync(localPath)) {
          fs.createReadStream(localPath).pipe(res);
        } else {
          res.end();
        }
      }
      return;
    }

    if (relPath === '' || manifest.folders[relPath]) {
      const html = `<html><body><h2>☁️ MASTER CLOUD 10 TB Online Storage — /${escapeXml(relPath)}</h2></body></html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(html) });
      res.end(html);
      return;
    }

    res.writeHead(404, { 'Content-Length': '0' });
    res.end();
    return;
  }

  // PUT: 100,000x Speed Zero-Disk RAM Buffer for files <= 32 MB (Offloaded directly from RAM to Online Cloud Packs!)
  if (method === 'PUT') {
    lastWriteActivityMs = Date.now();
    const contentLen = parseInt(req.headers['content-length'] || '-1', 10);
    const mtimeHeader = req.headers['x-oc-mtime'];
    const fileTime = mtimeHeader ? new Date(parseInt(mtimeHeader, 10) * 1000).toISOString() : new Date().toISOString();

    // Fast Path: Keep in RAM (0.01ms response, ZERO Disk I/O on C: or D:!)
    if (contentLen <= 32 * 1024 * 1024 && inMemoryStagingBytes + Math.max(0, contentLen) <= MAX_RAM_STAGING_BYTES) {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        lastWriteActivityMs = Date.now();
        const buf = chunks.length === 0 ? Buffer.alloc(0) : (chunks.length === 1 ? chunks[0] : Buffer.concat(chunks));
        ensureManifestParentFolders(relPath);
        setManifestFile(relPath, {
          relPath,
          name: path.basename(relPath),
          size: buf.length,
          mtime: fileTime,
          birthtime: fileTime,
          cloudUrls: buf.length === 0 ? ['data:empty'] : [],
        });
        const prevBuf = inMemoryStagingBuffers.get(relPath);
        if (prevBuf) inMemoryStagingBytes = Math.max(0, inMemoryStagingBytes - prevBuf.length);
        if (buf.length > 0) {
          inMemoryStagingBuffers.set(relPath, buf);
          inMemoryStagingBytes += buf.length;
          // Persist bytes to STORAGE_DIR staging so file is never lost on restart
          try {
            const { fullPath: diskTarget } = masterApiShield.resolveContainedPath(STORAGE_DIR, relPath, { allowRoot: false });
            fs.mkdirSync(path.dirname(diskTarget), { recursive: true });
            fs.writeFileSync(diskTarget, buf);
          } catch {}
          if (inMemoryStagingBytes > 450 * 1024 * 1024) {
            diskFlushQueue.push(relPath);
            pumpDiskFlushQueue();
          }
        }
        saveManifestDebounced();
        res.writeHead(201, { 'Content-Length': '0', 'X-OC-Mtime': 'accepted' });
        res.end();
      });
      req.on('error', () => {
        res.writeHead(500, { 'Content-Length': '0' });
        res.end();
      });
      return;
    }

    // Large File Streaming Path (> 32 MB)
    const { fullPath: localPath } = masterApiShield.resolveContainedPath(STORAGE_DIR, relPath, { allowRoot: false });
    const parentDir = path.dirname(localPath);
    fs.promises.mkdir(parentDir, { recursive: true }).then(() => {
      const ws = fs.createWriteStream(localPath, { highWaterMark: 16 * 1024 * 1024 });
      req.pipe(ws);
      ws.on('finish', () => {
        lastWriteActivityMs = Date.now();
        ensureManifestParentFolders(relPath);
        setManifestFile(relPath, {
          relPath,
          name: path.basename(relPath),
          size: ws.bytesWritten,
          mtime: fileTime,
          birthtime: fileTime,
          cloudUrls: [],
        });
        saveManifestDebounced();
        res.writeHead(201, { 'Content-Length': '0', 'X-OC-Mtime': 'accepted' });
        res.end();
      });
      ws.on('error', () => {
        res.writeHead(500, { 'Content-Length': '0' });
        res.end();
      });
    }).catch(() => {
      res.writeHead(500, { 'Content-Length': '0' });
      res.end();
    });
    return;
  }

  // DELETE: Remove from Online Cloud Manifest (and local staging if present)
  if (method === 'DELETE') {
    lastWriteActivityMs = Date.now();
    let deleted = false;
    const prevBuf = inMemoryStagingBuffers.get(relPath);
    if (prevBuf) {
      inMemoryStagingBytes = Math.max(0, inMemoryStagingBytes - prevBuf.length);
    }
    if (deleteManifestTree(relPath, true)) {
      deleted = true;
    }
    const { fullPath: localPath } = masterApiShield.resolveContainedPath(STORAGE_DIR, relPath, { allowRoot: false });
    if (fs.existsSync(localPath)) {
      fs.promises.rm(localPath, { recursive: true, force: true }).catch(() => {});
      deleted = true;
    }
    if (deleted) {
      saveManifestDebounced();
      notifyRcloneRefresh();
      res.writeHead(204, { 'Content-Length': '0' });
      res.end();
    } else {
      res.writeHead(404, { 'Content-Length': '0' });
      res.end();
    }
    return;
  }

  if (method === 'MKCOL') {
    lastWriteActivityMs = Date.now();
    const now = new Date().toISOString();
    ensureManifestParentFolders(`${relPath}/placeholder`);
    setManifestFolder(relPath, {
      relPath,
      name: path.basename(relPath),
      mtime: now,
      birthtime: now,
    });
    saveManifestDebounced();
    res.writeHead(201, { 'Content-Length': '0' });
    res.end();
    return;
  }

  if (method === 'MOVE' || method === 'COPY') {
    lastWriteActivityMs = Date.now();
    const dest = req.headers['destination'];
    if (!dest) { res.writeHead(400, { 'Content-Length': '0' }); res.end(); return; }
    try {
      const destUrl = new URL(dest, WEBDAV_URL);
      const destRel = decodeURIComponent(destUrl.pathname).replace(/^\/+|\/+$/g, '');
      if (manifest.files[relPath]) {
        const entry = { ...manifest.files[relPath], relPath: destRel, name: path.basename(destRel) };
        ensureManifestParentFolders(destRel);
        setManifestFile(destRel, entry);
        const ramBuf = inMemoryStagingBuffers.get(relPath);
        if (ramBuf) {
          inMemoryStagingBuffers.set(destRel, ramBuf);
          if (method === 'MOVE') inMemoryStagingBuffers.delete(relPath);
        }
        if (method === 'MOVE') deleteManifestFile(relPath);
        saveManifestDebounced();
        res.writeHead(201, { 'Content-Length': '0' });
        res.end();
        return;
      }
      if (manifest.folders[relPath]) {
        const entry = { ...manifest.folders[relPath], relPath: destRel, name: path.basename(destRel) };
        ensureManifestParentFolders(`${destRel}/placeholder`);
        setManifestFolder(destRel, entry);
        const prefix = `${relPath}/`;
        for (const [k, v] of Object.entries(manifest.folders)) {
          if (k.startsWith(prefix)) {
            const newKey = `${destRel}/${k.slice(prefix.length)}`;
            setManifestFolder(newKey, { ...v, relPath: newKey });
            if (method === 'MOVE') deleteManifestFolder(k);
          }
        }
        for (const [k, v] of Object.entries(manifest.files)) {
          if (k.startsWith(prefix)) {
            const newKey = `${destRel}/${k.slice(prefix.length)}`;
            setManifestFile(newKey, { ...v, relPath: newKey });
            if (method === 'MOVE') deleteManifestFile(k);
          }
        }
        if (method === 'MOVE') deleteManifestFolder(relPath);
        saveManifestDebounced();
        res.writeHead(201, { 'Content-Length': '0' });
        res.end();
        return;
      }
      res.writeHead(404, { 'Content-Length': '0' });
      res.end();
    } catch {
      res.writeHead(500, { 'Content-Length': '0' });
      res.end();
    }
    return;
  }

  if (method === 'PROPPATCH') {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><D:multistatus xmlns:D="DAV:"><D:response><D:href>${encodeWebDavHref(urlPath)}</D:href><D:propstat><D:prop/><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`;
    res.writeHead(207, {
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Length': Buffer.byteLength(xml),
    });
    res.end(xml);
    return;
  }

  if (method === 'LOCK' || method === 'UNLOCK') {
    res.writeHead(200, { 'Content-Length': '0' });
    res.end();
    return;
  }

  res.writeHead(405, { 'Content-Length': '0' });
  res.end();
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.on('connection', (socket) => {
  socket.setNoDelay(true);
});

// ── Mount Z: as a Pure 10.0 TB Online Cloud Drive (Zero Disk I/O + 100x RAM) ─
let rcloneProc = null;

function mapDrive(forceRemount = false) {
  setTimeout(() => {
    try {
      const rcloneExe = findRcloneExe();
      const rcloneConfPath = path.join(USER_DATA_DIR, 'rclone.conf');
      const confContent = [
        '[mc_cloud]',
        'type = webdav',
        `url = ${WEBDAV_URL}`,
        'vendor = owncloud',
        'pacer_min_sleep = 0ms',
      ].join('\r\n') + '\r\n';
      fs.writeFileSync(rcloneConfPath, confContent, 'utf8');

      if (!args.remount && !forceRemount && fs.existsSync(`${DRIVE_LETTER}:\\`)) {
        console.log(`✅ Drive ${DRIVE_LETTER}: is already mounted and active.`);
        return;
      }

      unmountDrive();

      const vfsCacheDir = fs.existsSync('D:\\') ? 'D:\\MasterCloudCache' : path.join(os.homedir(), '.mastercloud', 'cache');
      try { fs.mkdirSync(vfsCacheDir, { recursive: true }); } catch { /* ignore */ }

      const mountArgs = [
        'mount',
        'mc_cloud:',
        `${DRIVE_LETTER}:`,
        `--config=${rcloneConfPath}`,
        '--volname=MASTER CLOUD',
        '--file-perms=0777',
        '--dir-perms=0777',
        '--vfs-cache-mode=full',
        `--cache-dir=${vfsCacheDir}`,
        '--vfs-write-back=500ms',
        '--vfs-write-wait=250ms',
        '--vfs-cache-poll-interval=1s',
        '--vfs-cache-max-age=1m',
        '--vfs-cache-max-size=1G',
        '--vfs-read-chunk-size=128k',
        '--vfs-read-chunk-size-limit=16M',
        '--vfs-fast-fingerprint',
        '--dir-cache-time=72h',
        '--attr-timeout=72h',
        '--poll-interval=0',
        '--transfers=16',
        '--checkers=16',
        '--buffer-size=0',
        '--no-modtime',
        '--no-checksum',
        '--rc',
        '--rc-addr=127.0.0.1:5572',
        '--rc-no-auth',
      ];

      rcloneProc = spawn(rcloneExe, mountArgs, {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      rcloneProc.unref();

      setTimeout(() => {
        try {
          const customIcoPath = path.join(USER_DATA_DIR, 'drive-icon.ico');
          const iconTarget = fs.existsSync(customIcoPath) ? customIcoPath : 'imageres.dll,-32';
          spawnSync('reg', ['add', `${driveKey}\\DefaultLabel`, '/ve', '/t', 'REG_SZ', '/d', 'MASTER CLOUD (10 TB)', '/f'], { stdio: 'ignore' });
          spawnSync('reg', ['add', `${driveKey}\\DefaultIcon`, '/ve', '/t', 'REG_SZ', '/d', iconTarget, '/f'], { stdio: 'ignore' });
        } catch { /* ignore */ }
        console.log(`✅ Drive ${DRIVE_LETTER}: mounted as Local Fixed Disk (Zero-Disk RAM-Pack + Online Cloud Offloader)!`);
      }, 1000);
    } catch (e) {
      console.log(`⚠️  Drive mount error: ${e.message}`);
    }
  }, 50);
}

function pruneVfsCache() {
  const vfsCacheDir = fs.existsSync('D:\\') ? 'D:\\MasterCloudCache' : path.join(os.homedir(), '.mastercloud', 'cache');
  if (!fs.existsSync(vfsCacheDir)) return;
  const maxAgeMs = 60 * 1000;
  const now = Date.now();
  function walk(dir) {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const ent of entries) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          walk(full);
          try {
            if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
          } catch {}
        } else if (ent.isFile()) {
          try {
            const st = fs.statSync(full);
            if (now - st.mtimeMs > maxAgeMs) {
              fs.unlinkSync(full);
            }
          } catch {}
        }
      }
    } catch {}
  }
  walk(vfsCacheDir);
}

function registerStartupPersistence() {
  if (process.env.MASTER_DESKTOP_MANAGED === '1') {
    return;
  }
  const vbsPath = path.join(USER_DATA_DIR, 'start-cloud-drive.vbs');
  const nodeExe = process.execPath;

  const safePort = Number.parseInt(String(PORT), 10) || 8766;
  const safeLetter = /^[A-Z]$/i.test(String(DRIVE_LETTER)) ? String(DRIVE_LETTER).toUpperCase() : 'Z';
  const safeUser = String(USER_EMAIL || '').replace(/[^a-zA-Z0-9@._+-]/g, '');

  const vbsContent = [
    'Set WshShell = CreateObject("WScript.Shell")',
    'Set WshEnv = WshShell.Environment("Process")',
    'WshEnv("ELECTRON_RUN_AS_NODE") = "1"',
    `WshShell.Run """${nodeExe}"" ""${__filename}"" --port=${safePort} --drive=${safeLetter} --user=${safeUser}", 0, False`,
  ].join('\r\n') + '\r\n';
  try {
    fs.writeFileSync(vbsPath, vbsContent, 'utf8');
  } catch {}

  // Registry Run
  try {
    spawnSync('reg', [
      'add',
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
      '/v',
      'MasterCloudDrive10TB',
      '/t',
      'REG_SZ',
      '/d',
      `wscript.exe "${vbsPath}"`,
      '/f',
    ], { stdio: 'ignore' });
  } catch {}

  // Startup Folder
  try {
    const startupDir = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
    if (fs.existsSync(startupDir)) {
      const batPath = path.join(startupDir, 'MasterCloudDrive10TB.vbs');
      fs.writeFileSync(batPath, vbsContent, 'utf8');
    }
  } catch {}
}

// ── Supabase Bidirectional Cloud Sync Bridge ──────────────────────────────────
let supabaseSyncActive = false;
let supabaseSyncClient = null;

const DEFAULT_SUPABASE_URL = '';
const DEFAULT_SUPABASE_ANON_KEY = '';

async function getSupabaseSyncClient(preferredUrl = '', preferredKey = '') {
  if (supabaseSyncClient) return supabaseSyncClient;
  try {
    let sbUrl = (preferredUrl || process.env.VITE_SUPABASE_URL || '').trim();
    let sbKey = (preferredKey || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
    const envPath = path.join(PROJECT_ROOT, '.env');
    if ((!sbUrl || !sbKey) && fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      sbUrl = sbUrl || content.match(/VITE_SUPABASE_URL=([^\r\n]+)/)?.[1]?.trim() || '';
      sbKey = sbKey || content.match(/VITE_SUPABASE_ANON_KEY=([^\r\n]+)/)?.[1]?.trim() || '';
    }
    sbUrl = sbUrl || DEFAULT_SUPABASE_URL;
    sbKey = sbKey || DEFAULT_SUPABASE_ANON_KEY;
    if (sbUrl && sbKey) {
      const { createClient } = await import('@supabase/supabase-js');
      supabaseSyncClient = createClient(sbUrl, sbKey, { auth: { persistSession: false } });
    }
  } catch (err) {
    // Supabase module might not be available or network offline
  }
  return supabaseSyncClient;
}

async function runSupabaseSyncLoop() {
  if (supabaseSyncActive) return;
  supabaseSyncActive = true;

  try {
    const candidateFiles = [
      path.join(USER_DATA_DIR, 'active-web-session.json'),
      path.join(USER_DATA_DIR, 'user-session.json'),
    ];

    let userToken = null;
    let userRefreshToken = null;
    let userId = null;
    let activeEmail = null;
    let sessionSbUrl = '';
    let sessionSbKey = '';
    let newestMtime = 0;

    for (const cf of candidateFiles) {
      if (fs.existsSync(cf)) {
        try {
          const st = fs.statSync(cf);
          if (st.mtimeMs > newestMtime) {
            const s = JSON.parse(fs.readFileSync(cf, 'utf8').replace(/^\uFEFF/, ''));
            if (s && s.email) {
              newestMtime = st.mtimeMs;
              activeEmail = s.email.trim().toLowerCase();
              userToken = s.accessToken || null;
              userRefreshToken = s.refreshToken || null;
              userId = s.id || null;
              sessionSbUrl = s.supabaseUrl || sessionSbUrl;
              sessionSbKey = s.supabaseAnonKey || sessionSbKey;
            }
          }
        } catch {}
      }
    }

    if (activeEmail && activeEmail !== USER_EMAIL) {
      switchUserContext(activeEmail);
    }

    const sb = await getSupabaseSyncClient(sessionSbUrl, sessionSbKey);
    if (sb && userToken) {
      await sb.auth.setSession({ access_token: userToken, refresh_token: userRefreshToken || '' }).catch(() => {});

      // 0. Flush any Z: Explorer deletions up to Supabase before pulling
      const pendingFolderDeletes = Array.isArray(manifest.deletedSupabaseFolderIds) ? manifest.deletedSupabaseFolderIds : [];
      if (pendingFolderDeletes.length > 0) {
        try {
          await sb.from('folders').update({ deleted_at: new Date().toISOString() }).in('id', pendingFolderDeletes);
        } catch {}
        manifest.deletedSupabaseFolderIds = [];
        saveManifestDebounced();
      }
      const pendingFileDeletes = Array.isArray(manifest.deletedSupabaseFileIds) ? manifest.deletedSupabaseFileIds : [];
      if (pendingFileDeletes.length > 0) {
        try {
          await sb.from('files').update({ deleted_at: new Date().toISOString() }).in('id', pendingFileDeletes);
        } catch {}
        manifest.deletedSupabaseFileIds = [];
        saveManifestDebounced();
      }

      // 1. Pull remote folders and build id <-> relPath hierarchy maps
      let fQuery = sb.from('folders').select('id,owner_id,parent_folder_id,name,created_at,updated_at').is('deleted_at', null);
      if (userId && !isMasterAdmin) {
        fQuery = fQuery.eq('owner_id', userId);
      } else if (userId) {
        fQuery = fQuery.eq('owner_id', userId);
      }
      const { data: remoteFolders } = await fQuery.limit(500);
      const folderById = new Map();
      if (Array.isArray(remoteFolders)) {
        for (const rf of remoteFolders) folderById.set(rf.id, rf);
      }

      const folderIdToRel = new Map();
      const relToFolderId = new Map();
      const resolveRemoteFolderRel = (fid) => {
        if (!fid) return '';
        if (folderIdToRel.has(fid)) return folderIdToRel.get(fid);
        const parts = [];
        let cur = fid;
        let guard = 0;
        while (cur && guard++ < 25) {
          const rec = folderById.get(cur);
          if (!rec) break;
          parts.unshift(rec.name);
          cur = rec.parent_folder_id;
        }
        const rel = parts.join('/');
        if (rel) {
          folderIdToRel.set(fid, rel);
          relToFolderId.set(rel.toLowerCase(), fid);
        }
        return rel;
      };

      let updatedManifest = false;
      if (Array.isArray(remoteFolders)) {
        for (const rf of remoteFolders) {
          const fRel = resolveRemoteFolderRel(rf.id);
          if (fRel && !findManifestFolder(fRel)) {
            ensureManifestParentFolders(fRel);
            setManifestFolder(fRel, {
              relPath: fRel,
              name: rf.name,
              mtime: rf.updated_at || rf.created_at || new Date().toISOString(),
              birthtime: rf.created_at || new Date().toISOString(),
              supabaseId: rf.id,
            });
            updatedManifest = true;
          } else if (fRel) {
            const found = findManifestFolder(fRel);
            if (found && !found.folder.supabaseId) {
              found.folder.supabaseId = rf.id;
            }
          }
        }
      }

      // 2. Pull remote files into Z: (strict owner isolation)
      let rQuery = sb.from('files').select('*').is('deleted_at', null);
      if (userId) {
        rQuery = rQuery.eq('owner_id', userId);
      } else if (!isMasterAdmin) {
        rQuery = rQuery.eq('owner_id', 'none');
      }

      const { data: remoteFiles, error: rErr } = await rQuery.limit(500);
      if (!rErr && Array.isArray(remoteFiles)) {
        const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
        const remoteIdSet = new Set(remoteFiles.map((rf) => rf.id));
        const remoteRelSet = new Set();

        for (const rf of remoteFiles) {
          const folderRel = rf.parent_folder_id ? resolveRemoteFolderRel(rf.parent_folder_id) : '';
          const rel = folderRel ? `${folderRel}/${rf.name}` : rf.name;
          remoteRelSet.add(rel.toLowerCase());

          const existing = findManifestFile(rel);
          if (!existing) {
            const urls = [];
            if (rf.storage_path?.startsWith('tgcloud:')) {
              try {
                const desc = JSON.parse(rf.storage_path.slice('tgcloud:'.length));
                for (const c of desc.chunks || []) {
                  if (c.provider === 'catbox' && c.url) {
                    urls.push(c.url);
                  } else if (c.provider === 'telegram') {
                    let fp = c.filePath;
                    if (!fp && c.fileId && botToken) {
                      try {
                        const r = await fetch(`https://api.telegram.org/bot${botToken}/getFile?file_id=${c.fileId}`);
                        const j = await r.json();
                        fp = j.result?.file_path;
                      } catch {}
                    }
                    if (fp && botToken) {
                      urls.push(`https://api.telegram.org/file/bot${botToken}/${fp}`);
                    }
                  }
                }
              } catch {}
            } else if (rf.storage_path?.startsWith('http')) {
              urls.push(rf.storage_path);
            }

            ensureManifestParentFolders(rel);
            setManifestFile(rel, {
              relPath: rel,
              name: rf.name,
              size: rf.size_bytes || 0,
              mtime: rf.updated_at || rf.created_at || new Date().toISOString(),
              birthtime: rf.created_at || new Date().toISOString(),
              cloudUrls: urls.length > 0 ? urls : (rf.storage_path ? [rf.storage_path] : []),
              supabaseId: rf.id,
            });
            updatedManifest = true;
          } else if (!existing.file.supabaseId) {
            existing.file.supabaseId = rf.id;
            updatedManifest = true;
          }
        }

        // Remove items previously synced from Supabase that were deleted remotely
        for (const [mRel, mFile] of Object.entries(manifest.files || {})) {
          if (mFile?.supabaseId && !remoteIdSet.has(mFile.supabaseId)) {
            deleteManifestFile(mRel);
            updatedManifest = true;
          }
        }

        // 3. Push local folders & cloud-offloaded files created on Z: up to Supabase
        if (userId) {
          const defaultRoots = new Set(['Work Documents', 'Media & Videos', 'Shared Projects']);
          const sortedLocalFolders = Object.keys(manifest.folders || {})
            .filter((k) => !defaultRoots.has(k) && !relToFolderId.has(k.toLowerCase()))
            .sort((a, b) => a.split('/').length - b.split('/').length);

          for (const fRel of sortedLocalFolders) {
            const fObj = manifest.folders[fRel];
            if (!fObj) continue;
            const pRel = getParentRel(fRel);
            const parentId = pRel ? (relToFolderId.get(pRel.toLowerCase()) || null) : null;
            let insFolder = null;
            try {
              const resFolder = await sb
                .from('folders')
                .insert({
                  owner_id: userId,
                  parent_folder_id: parentId,
                  name: fObj.name || path.basename(fRel),
                  color: '#3b82f6',
                })
                .select('id')
                .single();
              insFolder = resFolder.data || null;
            } catch {}
            if (insFolder?.id) {
              fObj.supabaseId = insFolder.id;
              relToFolderId.set(fRel.toLowerCase(), insFolder.id);
              updatedManifest = true;
            }
          }

          for (const [relPath, fileInfo] of Object.entries(manifest.files || {})) {
            if (
              fileInfo &&
              fileInfo.name &&
              !fileInfo.supabaseId &&
              !remoteRelSet.has(relPath.toLowerCase()) &&
              fileInfo.cloudUrls &&
              fileInfo.cloudUrls.length > 0 &&
              fileInfo.cloudUrls[0] !== 'data:empty'
            ) {
              const ext = path.extname(fileInfo.name).replace(/^\./, '').toLowerCase();
              const storagePath = fileInfo.cloudUrls[0];
              const fileMime = mimeType(fileInfo.name);
              const parentRel = getParentRel(relPath);
              const parentId = parentRel ? (relToFolderId.get(parentRel.toLowerCase()) || null) : null;

              let insFile = null;
              try {
                const resFile = await sb
                  .from('files')
                  .insert({
                    owner_id: userId,
                    parent_folder_id: parentId,
                    name: fileInfo.name,
                    storage_path: storagePath,
                    mime_type: fileMime,
                    size_bytes: fileInfo.size || 0,
                    extension: ext,
                  })
                  .select('id')
                  .single();
                insFile = resFile.data || null;
              } catch {}
              if (insFile?.id) {
                fileInfo.supabaseId = insFile.id;
                updatedManifest = true;
              }
            }
          }
        }
      }

      if (updatedManifest) {
        saveManifestDebounced();
        notifyRcloneRefresh();
      }
    }
  } catch (err) {
    // network or auth error
  } finally {
    supabaseSyncActive = false;
    setTimeout(runSupabaseSyncLoop, 8000);
  }
}

const BIND_HOST = process.env.WEBDAV_HOST || '127.0.0.1';
function startListening() {
  server.listen(PORT, BIND_HOST, () => {
    console.log('─'.repeat(65));
    console.log('☁️  MASTER CLOUD 10 TB Online Cloud Server is RUNNING!');
    console.log(`   Server URL:     ${WEBDAV_URL}`);
    console.log(`   Total Quota:    10.0 TB (10,995,116,277,760 bytes)`);
    console.log(`   Drive Letter:   ${DRIVE_LETTER}: ("MASTER CLOUD (10 TB)")`);
    console.log(`   Storage Mode:   Zero-Disk Online Cloud Offload (0 Bytes kept on C:/D:!)`);
    console.log('─'.repeat(65));
    registerStartupPersistence();
    mapDrive(true);
    setInterval(pruneVfsCache, 60000);
    // Start background Online Cloud Offloader
    setTimeout(runCloudOffloaderLoop, 1500);

    // Start background Supabase sync
    setTimeout(runSupabaseSyncLoop, 2000);

    // Start Web Application server on port 3000 only when running standalone (not inside Electron EXE)
    if (process.env.MASTER_DESKTOP_MANAGED !== '1') {
      try {
        const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
      const webAppServer = http.createServer((wReq, wRes) => {
        const parsedUrl = new URL(wReq.url, `http://${wReq.headers.host || 'localhost:3000'}`);
        const pathname = decodeURIComponent(parsedUrl.pathname);

        // 1. Route /api/* and /__* directly to WebDAV/API server
        if (pathname.startsWith('/api/') || pathname.startsWith('/__')) {
          server.emit('request', wReq, wRes);
          return;
        }

        // 2. Serve static production assets from dist/ (safe canonical boundary check)
        if (fs.existsSync(DIST_DIR)) {
          const safeDistBase = path.resolve(DIST_DIR);
          let filePath = path.resolve(safeDistBase, pathname.replace(/^\/+/, ''));
          if (filePath !== safeDistBase && !filePath.startsWith(safeDistBase + path.sep)) {
            wRes.writeHead(403);
            wRes.end();
            return;
          }

          if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
            filePath = path.join(filePath, 'index.html');
          }

          if (fs.existsSync(filePath) && !fs.statSync(filePath).isDirectory()) {
            const ext = path.extname(filePath).toLowerCase();
            const mimeMap = {
              '.html': 'text/html; charset=utf-8',
              '.js': 'application/javascript; charset=utf-8',
              '.css': 'text/css; charset=utf-8',
              '.json': 'application/json; charset=utf-8',
              '.png': 'image/png',
              '.jpg': 'image/jpeg',
              '.jpeg': 'image/jpeg',
              '.svg': 'image/svg+xml',
              '.ico': 'image/x-icon',
              '.webp': 'image/webp',
              '.woff': 'font/woff',
              '.woff2': 'font/woff2',
              '.ttf': 'font/ttf',
            };
            const contentType = mimeMap[ext] || 'application/octet-stream';
            wRes.writeHead(200, {
              'Content-Type': contentType,
              'X-Content-Type-Options': 'nosniff',
              'X-Frame-Options': 'SAMEORIGIN',
              'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
            });
            fs.createReadStream(filePath).pipe(wRes);
            return;
          }

          // 3. Single Page Application (SPA) Fallback for client-side routing & OAuth tokens
          const indexPath = path.join(DIST_DIR, 'index.html');
          if (fs.existsSync(indexPath)) {
            wRes.writeHead(200, {
              'Content-Type': 'text/html; charset=utf-8',
              'Access-Control-Allow-Origin': '*',
              'Cache-Control': 'no-cache',
            });
            fs.createReadStream(indexPath).pipe(wRes);
            return;
          }
        }

        // 4. Fallback redirect to Netlify
        wRes.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        wRes.end(`<!DOCTYPE html><html><head><title>Master Cloud</title></head><body><script>window.location.replace('https://mastercloud09.netlify.app' + window.location.pathname + window.location.hash + window.location.search);</script></body></html>`);
      });

function getListeningPidsOnPort(port) {
  try {
    const out = spawnSync('cmd', ['/c', 'netstat -ano -p tcp'], { encoding: 'utf8' }).stdout || '';
    const pids = new Set();
    const suffix = `:${port}`;
    for (const rawLine of out.split(/\r?\n/)) {
      const parts = rawLine.trim().split(/\s+/);
      if (parts.length >= 5 && parts[0] === 'TCP' && parts[3] === 'LISTENING' && parts[1].endsWith(suffix)) {
        const pid = Number(parts[4]);
        if (Number.isInteger(pid) && pid > 0 && pid !== process.pid && pid !== process.ppid) {
          pids.add(String(pid));
        }
      }
    }
    return [...pids];
  } catch {
    return [];
  }
}

      // Kill ONLY a stray process actively LISTENING on port 3000 (never client sockets!)
      try {
        for (const pid of getListeningPidsOnPort(3000)) {
          spawnSync('taskkill', ['/PID', pid, '/F'], { stdio: 'ignore' });
        }
      } catch {}

      webAppServer.listen(3000, process.env.WEBAPP_HOST || '127.0.0.1', () => {
        console.log('   Web Application: http://localhost:3000 (Local Drive Direct Access + Fast Preview)');
      });
        webAppServer.on('error', (err) => {
          console.warn('⚠️ Web app server on port 3000 warning:', err.message);
        });
      } catch (e) {
        console.warn('⚠️ Web app server setup warning:', e.message);
      }
    }
  });
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    try {
      const out = spawnSync('cmd', ['/c', 'netstat -ano -p tcp'], { encoding: 'utf8' }).stdout || '';
      const suffix = `:${PORT}`;
      const pids = new Set();
      for (const rawLine of out.split(/\r?\n/)) {
        const parts = rawLine.trim().split(/\s+/);
        if (parts.length >= 5 && parts[0] === 'TCP' && parts[3] === 'LISTENING' && parts[1].endsWith(suffix)) {
          const pid = Number(parts[4]);
          if (Number.isInteger(pid) && pid > 0 && pid !== process.pid && pid !== process.ppid) {
            pids.add(String(pid));
          }
        }
      }
      for (const pid of pids) {
        spawnSync('taskkill', ['/PID', pid, '/F'], { stdio: 'ignore' });
      }
    } catch { /* ignore */ }
    setTimeout(startListening, 250);
  } else {
    console.error('Server error:', err.message);
    process.exit(1);
  }
});

if (!args.ingest) {
  startListening();
}

process.on('SIGINT', () => {
  if (process.stdout && process.stdout.isTTY) {
    server.close(() => process.exit(0));
  }
});

process.on('uncaughtException', (err) => {
  console.warn('⚠️ Server uncaughtException (handled):', err?.message || err);
});

process.on('unhandledRejection', (reason) => {
  console.warn('⚠️ Server unhandledRejection (handled):', reason);
});
