import type { Plugin } from 'vite';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawn } from 'child_process';
import {
  masterNetworkShield,
  masterApiShield,
  masterStorageShield,
  masterThreatDetection,
  masterSecurityAudit,
} from './server/security/index.mjs';
import {
  relayMultipartToTelegramPool,
  downloadFromTelegramPool,
  getTelegramPoolSummary,
} from './server/telegramPool.mjs';

function loadServerTelegramEnv(rootDir: string): { botToken: string; chatId: string } {
  const map: Record<string, string> = {};
  for (const fname of ['.env', '.env.local']) {
    const p = path.resolve(rootDir, fname);
    if (!fs.existsSync(p)) continue;
    try {
      for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
        const t = line.trim();
        if (!t || t.startsWith('#')) continue;
        const eq = t.indexOf('=');
        if (eq <= 0) continue;
        const k = t.slice(0, eq).trim();
        let v = t.slice(eq + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
        if (v) map[k] = v;
      }
    } catch {}
  }
  return {
    botToken: (process.env.TELEGRAM_BOT_TOKEN || map.TELEGRAM_BOT_TOKEN || '').trim(),
    chatId: (process.env.TELEGRAM_CHAT_ID || map.TELEGRAM_CHAT_ID || '').trim(),
  };
}

const ongoingGenerations = new Map<string, Promise<boolean>>();

function generateThumbAsync(inputSource: string, outputPath: string): Promise<boolean> {
  if (ongoingGenerations.has(outputPath)) {
    return ongoingGenerations.get(outputPath)!;
  }

  const p = new Promise<boolean>((resolve) => {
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
    ongoingGenerations.delete(outputPath);
  });

  ongoingGenerations.set(outputPath, p);
  return p;
}

const DRIVE_PATHS = ['Z:\\', 'D:\\MasterCloudDrive'];

function getDriveRoot(): string {
  for (const p of DRIVE_PATHS) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return 'D:\\MasterCloudDrive';
}

function guessMimeType(ext: string): string {
  const map: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    webp: 'image/webp',
    ico: 'image/x-icon',
    mp4: 'video/mp4',
    mkv: 'video/x-matroska',
    webm: 'video/webm',
    mov: 'video/quicktime',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    txt: 'text/plain; charset=utf-8',
    md: 'text/markdown; charset=utf-8',
    json: 'application/json; charset=utf-8',
    js: 'text/javascript; charset=utf-8',
    jsx: 'text/javascript; charset=utf-8',
    ts: 'text/typescript; charset=utf-8',
    tsx: 'text/typescript; charset=utf-8',
    html: 'text/html; charset=utf-8',
    css: 'text/css; charset=utf-8',
    yaml: 'text/yaml; charset=utf-8',
    yml: 'text/yaml; charset=utf-8',
    xml: 'text/xml; charset=utf-8',
    csv: 'text/csv; charset=utf-8',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    zip: 'application/zip',
    fig: 'application/octet-stream',
    msheet: 'application/json; charset=utf-8',
  };
  return map[ext.toLowerCase()] || 'application/octet-stream';
}

let cachedItems: any[] = [];
let isScanning = false;
let lastScanTime = 0;
const SCAN_INTERVAL_MS = 10000;

async function scanDriveAsync(dir: string, baseDir: string = dir, maxDepth = 4, depth = 0): Promise<any[]> {
  if (depth > maxDepth) return [];
  const results: any[] = [];
  try {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (
        entry.name.startsWith('.') ||
        entry.name === 'node_modules' ||
        entry.name === '.git' ||
        entry.name === '$RECYCLE.BIN' ||
        entry.name === 'System Volume Information'
      ) {
        continue;
      }

      const fullPath = path.join(dir, entry.name);
      const isDir = entry.isDirectory();
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      const parentRel = path.dirname(relPath).replace(/\\/g, '/');

      let size = 0;
      let mtime = new Date().toISOString();
      let birthtime = mtime;

      if (!isDir) {
        try {
          const st = await fs.promises.stat(fullPath);
          size = st.size;
          mtime = st.mtime.toISOString();
          birthtime = st.birthtime.toISOString();
        } catch {
          // ignore stat errors
        }
      }

      results.push({
        relPath,
        name: entry.name,
        isDir,
        parentRelPath: parentRel === '.' ? null : parentRel,
        size,
        mtime,
        birthtime,
      });

      if (isDir) {
        const sub = await scanDriveAsync(fullPath, baseDir, maxDepth, depth + 1);
        results.push(...sub);
      }
    }
  } catch {
    // ignore directory read errors
  }
  return results;
}

function triggerBackgroundScan() {
  if (isScanning) return;
  const driveRoot = getDriveRoot();
  isScanning = true;
  scanDriveAsync(driveRoot)
    .then((items) => {
      cachedItems = items;
      lastScanTime = Date.now();
    })
    .catch(() => {})
    .finally(() => {
      isScanning = false;
    });
}

// Initial scan trigger on dev server configureServer only

export function localDrivePlugin(): Plugin {
  return {
    name: 'vite-plugin-local-drive',
    configureServer(server) {
      // Trigger background scan on server startup
      triggerBackgroundScan();

      // Active web session sync endpoint (stores non-secret UI context only, never raw tokens)
      server.middlewares.use('/api/auth/active-session', async (req, res) => {
        const cors = masterNetworkShield.enforceCorsAndPreflight(req, res, { methods: 'GET, POST, DELETE, OPTIONS' });
        if (cors.handled) return;

        const auth = await masterApiShield.verifyRequestAuth(req);
        if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          return masterApiShield.sendJson(res, 401, { ok: false, error: 'Unauthorized session access' });
        }

        const sessionFile = path.join(process.env.USERPROFILE || process.env.HOME || '', '.mastercloud', 'active-web-session.json');
        if (req.method === 'POST') {
          try {
            const payload = await masterApiShield.readJsonBody(req, 64 * 1024);
            const sanitized = {
              id: payload.id || null,
              email: payload.email ? String(payload.email).trim().toLowerCase() : null,
              displayName: payload.displayName ? String(payload.displayName).slice(0, 120) : null,
              role: payload.role === 'admin' ? 'admin' : 'user',
              timestamp: Date.now(),
            };
            const sessionDir = path.dirname(sessionFile);
            if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true, mode: 0o700 });
            fs.writeFileSync(sessionFile, JSON.stringify(sanitized, null, 2), { encoding: 'utf8', mode: 0o600 });
            return masterApiShield.sendJson(res, 200, { ok: true });
          } catch (err) {
            return masterApiShield.sendSecureError(res, err, 400, 'ActiveSession');
          }
        }
        if (req.method === 'DELETE') {
          try {
            if (fs.existsSync(sessionFile)) fs.unlinkSync(sessionFile);
          } catch {}
          return masterApiShield.sendJson(res, 200, { ok: true });
        }
        if (req.method === 'GET') {
          if (fs.existsSync(sessionFile)) {
            try {
              const parsed = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
              return masterApiShield.sendJson(res, 200, {
                email: parsed.email || null,
                displayName: parsed.displayName || null,
                role: parsed.role || 'user',
                id: parsed.id || null,
              });
            } catch {}
          }
          return masterApiShield.sendJson(res, 200, { email: null });
        }
        res.statusCode = 405;
        res.end();
      });

      // Authenticated server-side Owner Telegram Bot endpoints (keeps bot token strictly off client)
      server.middlewares.use('/api/local-drive/telegram/send', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
        const auth = await masterApiShield.verifyRequestAuth(req);
        if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          return masterApiShield.sendJson(res, 401, { ok: false, error: 'Unauthorized' });
        }
        try {
          const urlObj = new URL(req.url || '', 'http://localhost');
          const chunkHint = Number.parseInt(urlObj.searchParams.get('chunk') || '0', 10) || 0;
          const rawBuf = await masterApiShield.readBoundedBuffer(req, 25 * 1024 * 1024);
          const contentType = String(req.headers['content-type'] || '');
          const relay = await relayMultipartToTelegramPool(rawBuf, contentType, chunkHint, [process.cwd()]);
          res.statusCode = relay.status;
          res.setHeader('Content-Type', 'application/json');
          return res.end(relay.body);
        } catch (err) {
          return masterApiShield.sendSecureError(res, err, 502, 'TelegramSend');
        }
      });

      server.middlewares.use('/api/local-drive/telegram/file', async (req, res) => {
        if (req.method !== 'GET') { res.statusCode = 405; return res.end(); }
        const urlObj = new URL(req.url || '', 'http://localhost');
        const shareToken = (urlObj.searchParams.get('shareToken') || '').trim();
        const hasValidShare = Boolean(shareToken && masterStorageShield.getSharePublic(shareToken));
        const auth = await masterApiShield.verifyRequestAuth(req);
        if (!hasValidShare && !auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          return masterApiShield.sendJson(res, 401, { ok: false, error: 'Unauthorized' });
        }
        try {
          const fileId = (urlObj.searchParams.get('fileId') || '').trim();
          const botIndexRaw = urlObj.searchParams.get('botIndex');
          const botIndex = botIndexRaw !== null ? Number.parseInt(botIndexRaw, 10) : null;
          if (!fileId) return masterApiShield.sendJson(res, 400, { ok: false, error: 'Missing fileId' });
          const dl = await downloadFromTelegramPool(fileId, Number.isInteger(botIndex) ? botIndex : null, [process.cwd()]);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          return res.end(dl.buffer);
        } catch (err) {
          return masterApiShield.sendSecureError(res, err, 502, 'TelegramFile');
        }
      });

      server.middlewares.use('/api/local-drive/telegram/bots', async (req, res) => {
        const auth = await masterApiShield.verifyRequestAuth(req);
        if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          return masterApiShield.sendJson(res, 401, { ok: false, error: 'Unauthorized' });
        }
        if (req.method === 'GET') {
          return masterApiShield.sendJson(res, 200, { ok: true, ...getTelegramPoolSummary([process.cwd()]) });
        }
        res.statusCode = 405;
        res.end();
      });

      // 0.1 Public Shares Registry & Sync (Salted PBKDF2 hashing via MasterStorageShield)
      server.middlewares.use('/api/shares/create', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
        const auth = await masterApiShield.verifyRequestAuth(req);
        if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          return masterApiShield.sendJson(res, 401, { ok: false, error: 'Authentication required to create share links' });
        }
        try {
          const payload = await masterApiShield.readJsonBody(req, 256 * 1024);
          const ownerId = String(payload?.link?.creator_id || auth.userId || 'local-user');
          const share = masterStorageShield.createShare(ownerId, {
            resource_type: payload?.link?.resource_type,
            resource_id: payload?.link?.resource_id,
            permission: payload?.link?.permission,
            allow_download: payload?.link?.allow_download,
            password: payload?.link?.password,
            expires_at: payload?.link?.expires_at,
            item_metadata: payload?.item,
            storage_path: payload?.item?.storage_path,
          });
          return masterApiShield.sendJson(res, 200, { ok: true, share });
        } catch (err) {
          return masterApiShield.sendSecureError(res, err, 400, 'SharesCreate');
        }
      });

      server.middlewares.use('/api/shares/unlock', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
        try {
          const ip = masterNetworkShield.getClientIp(req);
          const body = await masterApiShield.readJsonBody(req, 16 * 1024, { requireJsonContentType: false });
          const result = masterStorageShield.verifyAndUnlockShare(String(body.token || ''), String(body.password || ''), ip);
          if (!result.ok) {
            return masterApiShield.sendJson(res, result.lockedOut ? 429 : 403, result);
          }
          return masterApiShield.sendJson(res, 200, result);
        } catch (err) {
          return masterApiShield.sendSecureError(res, err, 400, 'SharesUnlock');
        }
      });

      server.middlewares.use('/api/shares/get', (req, res) => {
        if (req.method !== 'GET') { res.statusCode = 405; return res.end(); }
        try {
          const urlObj = new URL(req.url || '', 'http://localhost');
          const token = (urlObj.searchParams.get('token') || '').trim();
          const publicShare = masterStorageShield.getSharePublic(token);
          if (publicShare) {
            return masterApiShield.sendJson(res, 200, { ok: true, data: { link: publicShare, item: publicShare.item_metadata || null } });
          }
          // Fallback to legacy JSON store ONLY without leaking password_hash or unlocked paths
          const sharesFile = path.join(process.env.USERPROFILE || process.env.HOME || '', '.mastercloud', 'public-shares.json');
          if (fs.existsSync(sharesFile) && token) {
            const shares = JSON.parse(fs.readFileSync(sharesFile, 'utf8'));
            if (Object.prototype.hasOwnProperty.call(shares, token)) {
              const hit = shares[token];
              if (hit?.link?.is_active !== false) {
                const safeLink = { ...hit.link, password_hash: undefined };
                return masterApiShield.sendJson(res, 200, {
                  ok: true,
                  data: {
                    link: safeLink,
                    item: hit.link?.has_password ? { id: hit.item?.id, name: hit.item?.name } : hit.item,
                  },
                });
              }
            }
          }
          return masterApiShield.sendJson(res, 404, { ok: false, error: 'Share link not found' });
        } catch (err) {
          return masterApiShield.sendSecureError(res, err, 500, 'SharesGet');
        }
      });

      server.middlewares.use('/api/shares/revoke', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; return res.end(); }
        const auth = await masterApiShield.verifyRequestAuth(req);
        if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          return masterApiShield.sendJson(res, 401, { ok: false, error: 'Authentication required' });
        }
        try {
          const { token } = await masterApiShield.readJsonBody(req, 32 * 1024);
          if (token) masterStorageShield.revokeShare(String(token), auth.userId || 'local', true);
          return masterApiShield.sendJson(res, 200, { ok: true });
        } catch (err) {
          return masterApiShield.sendSecureError(res, err, 400, 'SharesRevoke');
        }
      });

      // 1. List files & folders from local drive with strict auth & explicit account scoping
      server.middlewares.use('/api/local-drive/list', async (req, res) => {
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const auth = await masterApiShield.verifyRequestAuth(req);
        if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          return masterApiShield.sendJson(res, 401, { ok: false, error: 'Authentication required' });
        }

        const urlObj = new URL(req.url || '', 'http://localhost');
        let requestedUser = urlObj.searchParams.get('user')?.trim().toLowerCase();
        const sessionFile = path.join(process.env.USERPROFILE || process.env.HOME || '', '.mastercloud', 'active-web-session.json');
        if (!requestedUser && fs.existsSync(sessionFile)) {
          try {
            const s = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
            if (s && s.email) requestedUser = s.email.trim().toLowerCase();
          } catch {}
        }
        if (!requestedUser) {
          return masterApiShield.sendJson(res, 200, { ok: true, isMounted: false, user: null, items: [] });
        }

        const isMounted = fs.existsSync('Z:\\');
        if (!isMounted) {
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              ok: true,
              isMounted: false,
              driveLetter: null,
              user: requestedUser,
              items: [],
            })
          );
          return;
        }

        // Non-admin user isolation: Do not leak admin files from Z: or D:\MasterCloudDrive
        if (requestedUser !== 'immaster2024@gmail.com') {
          const safeKey = requestedUser.replace(/[^a-zA-Z0-9_-]/g, '_');
          const userManifestPath = path.join(process.env.USERPROFILE || process.env.HOME || '', '.mastercloud', `cloud-manifest-${safeKey}.json`);
          let userItems: any[] = [];
          if (fs.existsSync(userManifestPath)) {
            try {
              const uManifest = JSON.parse(fs.readFileSync(userManifestPath, 'utf8'));
              for (const [rel, f] of Object.entries((uManifest.files || {}) as Record<string, any>)) {
                userItems.push({
                  relPath: f.relPath || rel,
                  name: f.name || rel,
                  isDir: false,
                  parentRelPath: f.parentRelPath || null,
                  size: f.size || 0,
                  mtime: f.mtime || new Date().toISOString(),
                  birthtime: f.birthtime || new Date().toISOString(),
                  cloudUrls: f.cloudUrls || [],
                  storagePath: (f.cloudUrls && f.cloudUrls[0]) || f.storagePath || null,
                });
              }
              for (const [rel, fd] of Object.entries((uManifest.folders || {}) as Record<string, any>)) {
                userItems.push({
                  relPath: fd.relPath || rel,
                  name: fd.name || rel,
                  isDir: true,
                  parentRelPath: fd.parentRelPath || null,
                  size: 0,
                  mtime: fd.mtime || new Date().toISOString(),
                  birthtime: fd.birthtime || new Date().toISOString(),
                });
              }
            } catch {}
          }

          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              ok: true,
              isMounted: true,
              driveLetter: 'Z:',
              drivePath: 'Z:\\',
              user: requestedUser,
              items: userItems,
            })
          );
          return;
        }

        const driveRoot = 'Z:\\';
        const now = Date.now();
        if (now - lastScanTime > SCAN_INTERVAL_MS) {
          triggerBackgroundScan();
        }

        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            ok: true,
            isMounted: true,
            driveLetter: 'Z:',
            drivePath: driveRoot,
            user: requestedUser,
            items: cachedItems,
          })
        );
      });

function resolveLocalPath(cleanRelPath: string): string | null {
  if (!cleanRelPath || cleanRelPath.includes('..') || cleanRelPath.includes('\0')) return null;
  const norm = cleanRelPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm) return null;
  const sub = norm.startsWith('Mg/') ? norm.slice(3) : norm;
  const allowedRoots = ['E:\\Mg', 'E:\\', getDriveRoot(), 'D:\\MasterCloudDrive'];
  for (const root of allowedRoots) {
    try {
      const candidate = root === 'E:\\Mg' && sub !== norm ? path.join(root, sub) : path.join(root, norm);
      const { fullPath } = masterApiShield.resolveContainedPath(root, path.relative(root, candidate), { allowRoot: false });
      if (fs.existsSync(fullPath)) {
        const st = fs.statSync(fullPath);
        if (!st.isDirectory() && st.size > 0) return fullPath;
      }
    } catch {}
  }
  return null;
}

      // 2. Ultra-Fast Video / Image Thumbnail Endpoint (SSRF + Traversal Hardened)
      server.middlewares.use('/api/local-drive/thumbnail', async (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const auth = await masterApiShield.verifyRequestAuth(req);
        if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          res.statusCode = 401;
          res.end('Unauthorized');
          return;
        }

        try {
          const urlObj = new URL(req.url || '', 'http://localhost');
          const rawRelPath = urlObj.searchParams.get('path') || '';
          const rawName = urlObj.searchParams.get('name') || '';
          const fileName = rawName ? path.basename(rawName) : (rawRelPath ? path.basename(rawRelPath) : '');
          const isRemote = rawRelPath.startsWith('http://') || rawRelPath.startsWith('https://');
          const cleanRelPath = isRemote ? '' : rawRelPath.replace(/^[/\\]+/, '').replace(/\\/g, '/');

          if (!cleanRelPath && !fileName && !isRemote) {
            res.statusCode = 400;
            res.end('Invalid path');
            return;
          }
          if (cleanRelPath && cleanRelPath.includes('..')) {
            res.statusCode = 400;
            res.end('Path traversal rejected');
            return;
          }
          if (isRemote) {
            try {
              await masterNetworkShield.assertSafeExternalUrl(rawRelPath);
            } catch {
              res.statusCode = 403;
              res.end('Blocked SSRF remote thumbnail URL');
              return;
            }
          }

          const thumbDir = path.join(process.env.USERPROFILE || process.env.HOME || '', '.mastercloud', 'thumbnails');
          if (!fs.existsSync(thumbDir)) {
            try { fs.mkdirSync(thumbDir, { recursive: true, mode: 0o700 }); } catch {}
          }

          const hashKey = (cleanRelPath || rawRelPath || fileName).toLowerCase().trim();
          const hash = crypto.createHash('sha256').update(hashKey).digest('hex').slice(0, 32);
          const cachedThumbPath = path.join(thumbDir, `${hash}.jpg`);

          // 1. If already cached, serve instantly in 0.00001s!
          if (fs.existsSync(cachedThumbPath)) {
            const stat = fs.statSync(cachedThumbPath);
            if (stat.size > 0) {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'image/jpeg');
              res.setHeader('Content-Length', stat.size);
              res.setHeader('Cache-Control', 'public, max-age=604800');
              if (req.method === 'HEAD') { res.end(); return; }
              const stream = fs.createReadStream(cachedThumbPath);
              stream.on('error', () => { if (!res.headersSent) res.statusCode = 500; res.end(); });
              stream.pipe(res);
              return;
            }
          }

          // 2. Locate target file on disk (search Z:\VIDEO, Z:\Media & Videos, Z:\Mg, Z:\capcu v, Z:\)
          let targetPath: string | null = null;

          // Check file index cache first for instant O(1) lookup
          if (fileName) {
            try {
              const indexPath = path.join(process.env.USERPROFILE || process.env.HOME || '', '.mastercloud', 'file_index.json');
              if (fs.existsSync(indexPath)) {
                const idx = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
                const hit = idx[fileName.toLowerCase().trim()];
                if (hit && fs.existsSync(hit)) {
                  targetPath = hit;
                }
              }
            } catch {}
          }

          if (!targetPath) {
            const searchRoots = [
              'Z:\\capcu v',
              'Z:\\VIDEO',
              'Z:\\Media & Videos',
              'Z:\\Mg',
              'Z:\\Avengers all',
              'Z:\\',
              getDriveRoot(),
              'E:\\Mg',
            ];

            if (fileName) {
              for (const root of searchRoots) {
                const cand = path.join(root, fileName);
                if (fs.existsSync(cand) && !fs.statSync(cand).isDirectory()) {
                  targetPath = cand;
                  break;
                }
              }
            }
          }

          if (!targetPath && cleanRelPath && !cleanRelPath.startsWith('http')) {
            try {
              const contained = masterApiShield.resolveContainedPath(getDriveRoot(), cleanRelPath, { allowRoot: false }).fullPath;
              targetPath = resolveLocalPath(cleanRelPath) || contained;
              if (!fs.existsSync(targetPath)) targetPath = null;
            } catch {
              targetPath = null;
            }
          }

          // If not on local disk, but is an HTTP/HTTPS URL (already SSRF-validated above)
          const useRemote = !targetPath && isRemote;
          const inputSource = targetPath || (useRemote ? rawRelPath : null);

          if (!inputSource) {
            res.statusCode = 404;
            res.end('File not found');
            return;
          }

          const ext = path.extname(fileName || cleanRelPath).toLowerCase().replace(/^\./, '');
          const isVideo = ['mp4', 'mkv', 'webm', 'mov', 'avi', 'wmv', 'flv', '3gp'].includes(ext) || useRemote;
          const isImage = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext);

          if (targetPath && isImage) {
            const stat = fs.statSync(targetPath);
            res.statusCode = 200;
            res.setHeader('Content-Type', ext === 'svg' ? 'application/octet-stream' : guessMimeType(ext));
            res.setHeader('X-Content-Type-Options', 'nosniff');
            if (ext === 'svg') {
              res.setHeader('Content-Disposition', `attachment; filename="${path.basename(targetPath)}"`);
              res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
            }
            res.setHeader('Content-Length', stat.size);
            res.setHeader('Cache-Control', 'public, max-age=604800');
            if (req.method === 'HEAD') { res.end(); return; }
            const stream = fs.createReadStream(targetPath);
            stream.on('error', () => { if (!res.headersSent) res.statusCode = 500; res.end(); });
            stream.pipe(res);
            return;
          }

          if (isVideo) {
            try {
              let ok = await generateThumbAsync(inputSource, cachedThumbPath);
              if (!ok || !fs.existsSync(cachedThumbPath) || fs.statSync(cachedThumbPath).size === 0) {
                // Generate a sleek cinematic gradient poster so thumbnail NEVER fails!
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
                  res.statusCode = 200;
                  res.setHeader('Content-Type', 'image/jpeg');
                  res.setHeader('Content-Length', stat.size);
                  res.setHeader('Cache-Control', 'public, max-age=604800');
                  if (req.method === 'HEAD') { res.end(); return; }
                  const stream = fs.createReadStream(cachedThumbPath);
                  stream.on('error', () => { if (!res.headersSent) res.statusCode = 500; res.end(); });
                  stream.pipe(res);
                  return;
                }
              }
            } catch (e) {
              console.warn('FFmpeg thumbnail generation failed:', e);
            }
          }

          res.statusCode = 404;
          res.end('Thumbnail unavailable');
        } catch (err: any) {
          res.statusCode = 500;
          res.end('Failed: ' + err.message);
        }
      });

      // 2. Read & stream file bytes for preview & download (Traversal, Header & Exfiltration Hardened)
      server.middlewares.use('/api/local-drive/read', async (req, res) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const auth = await masterApiShield.verifyRequestAuth(req);
        if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          res.statusCode = 401;
          res.end('Unauthorized');
          return;
        }

        try {
          const driveRoot = getDriveRoot();
          const urlObj = new URL(req.url || '', 'http://localhost');
          const rawRelPath = urlObj.searchParams.get('path') || '';
          const { fullPath: containedDrivePath, cleanRel: cleanRelPath } = masterApiShield.resolveContainedPath(driveRoot, rawRelPath, { allowRoot: false });

          const resolvedTarget = resolveLocalPath(cleanRelPath);
          const targetPath = resolvedTarget || containedDrivePath;
          if (fs.existsSync(targetPath)) {
            const stat = fs.statSync(targetPath);
            if (stat.isDirectory()) {
              res.statusCode = 400;
              res.end('Path is a directory');
              return;
            }

            masterThreatDetection.trackDownloadActivity({
              actor: auth.userId || 'local',
              sessionId: auth.sessionId || null,
              ip: masterNetworkShield.getClientIp(req),
              bytesDownloaded: stat.size,
            });

            const ext = cleanRelPath.split('.').pop() || '';
            const mime = guessMimeType(ext);
            const safeHeaders = masterStorageShield.getSafeDownloadHeaders(cleanRelPath, mime);
            for (const [hk, hv] of Object.entries(safeHeaders)) {
              res.setHeader(hk, hv);
            }

            const range = req.headers.range;
            if (range) {
              const parts = range.replace(/bytes=/, '').split('-');
              const start = Number.parseInt(parts[0], 10);
              const rawEnd = parts[1] ? Number.parseInt(parts[1], 10) : stat.size - 1;
              const end = Math.min(stat.size - 1, rawEnd);
              if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= stat.size) {
                res.statusCode = 416;
                res.setHeader('Content-Range', `bytes */${stat.size}`);
                return res.end();
              }
              const chunkSize = end - start + 1;

              res.statusCode = 206;
              res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
              res.setHeader('Accept-Ranges', 'bytes');
              res.setHeader('Content-Length', chunkSize);

              if (req.method === 'HEAD') {
                res.end();
                return;
              }

              const stream = fs.createReadStream(targetPath, { start, end });
              stream.on('error', () => {
                if (!res.headersSent) res.statusCode = 500;
                res.end();
              });
              stream.pipe(res);
              return;
            }

            res.statusCode = 200;
            res.setHeader('Content-Length', stat.size);
            res.setHeader('Accept-Ranges', 'bytes');

            if (req.method === 'HEAD') {
              res.end();
              return;
            }

            const stream = fs.createReadStream(targetPath);
            stream.on('error', () => {
              if (!res.headersSent) res.statusCode = 500;
              res.end();
            });
            stream.pipe(res);
            return;
          }

          // Fallback: Check cloud-manifest.json
          const manifestPath = path.resolve(process.cwd(), 'scripts', 'cloud-manifest.json');
          if (fs.existsSync(manifestPath)) {
            try {
              const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
              let fileRecord = manifest.files?.[cleanRelPath];
              if (!fileRecord) {
                const lower = cleanRelPath.toLowerCase();
                for (const [k, v] of Object.entries(manifest.files || {})) {
                  if (k.toLowerCase() === lower) {
                    fileRecord = v as any;
                    break;
                  }
                }
              }
              if (!fileRecord) {
                const clean = cleanRelPath.replace(/ \(\d+\)(\.[^.]+)$/, '$1');
                const lowerClean = clean.toLowerCase();
                for (const [k, v] of Object.entries(manifest.files || {})) {
                  if (k.toLowerCase() === lowerClean) {
                    fileRecord = v as any;
                    break;
                  }
                }
              }
              if (fileRecord?.cloudUrls?.[0]) {
                res.writeHead(302, { Location: fileRecord.cloudUrls[0] });
                res.end();
                return;
              }
            } catch {
              // ignore
            }
          }

          res.statusCode = 404;
          res.end('File not found on Z: drive');
        } catch (err: any) {
          return masterApiShield.sendSecureError(res, err, 400, 'LocalDriveRead');
        }
      });

      // 3. Write / upload files to drive (Bounded, Malware-Scanned, Contained)
      server.middlewares.use('/api/local-drive/upload', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const auth = await masterApiShield.verifyRequestAuth(req);
        if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          return masterApiShield.sendJson(res, 401, { ok: false, error: 'Unauthorized upload attempt' });
        }

        try {
          const driveRoot = getDriveRoot();
          const encodedRel = String(req.headers['x-file-path'] || '');
          const { fullPath: targetPath, cleanRel: relPath } = masterApiShield.resolveContainedPath(driveRoot, encodedRel, { allowRoot: false });
          const rawBuf = await masterApiShield.readBoundedBuffer(req, 50 * 1024 * 1024);

          const scan = masterStorageShield.scanBufferForThreats(rawBuf, relPath, String(req.headers['content-type'] || ''));
          if (!scan.clean) {
            masterSecurityAudit.recordEvent({
              actor: auth.userId || 'local',
              module: 'storage_shield',
              action: 'upload_rejected_threat',
              severity: 'high',
              outcome: 'blocked',
              details: { relPath, findings: scan.findings },
            });
            return masterApiShield.sendJson(res, 400, { ok: false, error: `Security scan blocked upload: ${scan.findings.join(', ')}` });
          }

          const targetDir = path.dirname(targetPath);
          if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true });
          }
          fs.writeFileSync(targetPath, rawBuf);
          triggerBackgroundScan();
          return masterApiShield.sendJson(res, 200, { ok: true, relPath, sha256: scan.sha256 });
        } catch (err) {
          return masterApiShield.sendSecureError(res, err, 400, 'LocalUpload');
        }
      });

      // 4. File system operations (mkdir, rename, delete — strict containment prevents root wipe!)
      server.middlewares.use('/api/local-drive/fs-op', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const auth = await masterApiShield.verifyRequestAuth(req);
        if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
          return masterApiShield.sendJson(res, 401, { ok: false, error: 'Unauthorized filesystem operation' });
        }

        try {
          const driveRoot = getDriveRoot();
          const { op, relPath, newRelPath } = await masterApiShield.readJsonBody(req, 64 * 1024, { requireJsonContentType: false });
          const { fullPath: target, cleanRel } = masterApiShield.resolveContainedPath(driveRoot, String(relPath || ''), { allowRoot: false });

          const trashDir = path.join(process.env.USERPROFILE || process.env.HOME || '', '.mastercloud', 'trash');
          if (!fs.existsSync(trashDir)) {
            try { fs.mkdirSync(trashDir, { recursive: true }); } catch {}
          }
          const trashTarget = path.join(trashDir, encodeURIComponent(cleanRel));

            if (op === 'mkdir') {
              if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true });
            } else if (op === 'trash') {
              // Soft delete: move file or directory to .mastercloud/trash
              if (fs.existsSync(target)) {
                if (fs.existsSync(trashTarget)) {
                  try { fs.rmSync(trashTarget, { recursive: true, force: true }); } catch {}
                }
                try {
                  fs.renameSync(target, trashTarget);
                } catch {
                  // Fallback for cross-device or permission locks: copy and delete
                  try {
                    const st = fs.statSync(target);
                    if (st.isDirectory()) {
                      fs.cpSync(target, trashTarget, { recursive: true });
                    } else {
                      fs.copyFileSync(target, trashTarget);
                    }
                    fs.rmSync(target, { recursive: true, force: true });
                  } catch {}
                }
              }
            } else if (op === 'restore') {
              // Restore file or directory from .mastercloud/trash back to driveRoot
              if (fs.existsSync(trashTarget)) {
                const parentDir = path.dirname(target);
                if (!fs.existsSync(parentDir)) {
                  try { fs.mkdirSync(parentDir, { recursive: true }); } catch {}
                }
                try {
                  fs.renameSync(trashTarget, target);
                } catch {
                  try {
                    const st = fs.statSync(trashTarget);
                    if (st.isDirectory()) {
                      fs.cpSync(trashTarget, target, { recursive: true });
                    } else {
                      fs.copyFileSync(trashTarget, target);
                    }
                    fs.rmSync(trashTarget, { recursive: true, force: true });
                  } catch {}
                }
              }
            } else if (op === 'delete' || op === 'permanent_delete') {
              // Permanent delete: remove from trash and driveRoot
              if (fs.existsSync(trashTarget)) {
                try { fs.rmSync(trashTarget, { recursive: true, force: true }); } catch {}
              }
              if (fs.existsSync(target)) {
                try { fs.rmSync(target, { recursive: true, force: true }); } catch {}
              }
            } else if (op === 'rename') {
              if (newRelPath) {
                const { fullPath: newTarget } = masterApiShield.resolveContainedPath(driveRoot, String(newRelPath), { allowRoot: false });
                if (fs.existsSync(target)) {
                  const newDir = path.dirname(newTarget);
                  if (!fs.existsSync(newDir)) fs.mkdirSync(newDir, { recursive: true });
                  fs.renameSync(target, newTarget);
                }
              }
            }

            triggerBackgroundScan();
            return masterApiShield.sendJson(res, 200, { ok: true });
          } catch (err) {
            return masterApiShield.sendSecureError(res, err, 400, 'LocalFsOp');
          }
      });
    },
  };
}
