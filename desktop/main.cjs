/**
 * desktop/main.cjs
 * ─────────────────────────────────────────────────────────────
 * Master Cloud Desktop - Main Electron Process
 * Manages frameless Companion Window, System Tray, and Virtual Drive Lifecycle.
 * ─────────────────────────────────────────────────────────────
 */

const { app, BrowserWindow, Tray, Menu, ipcMain, shell, nativeImage, session: electronSession, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const { spawn, spawnSync, execFile } = require('child_process');
const { VirtualDriveEngine } = require('./engine.cjs');

let handleDesktopAiRequest = null;
try {
  const aiProxyCandidates = [
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'server', 'desktopAiProxy.cjs'),
    path.join(__dirname, '..', 'server', 'desktopAiProxy.cjs'),
  ];
  const aiProxyPath = aiProxyCandidates.find((p) => p && fs.existsSync(p));
  if (aiProxyPath) {
    ({ handleDesktopAiRequest } = require(aiProxyPath));
  }
} catch (err) {
  console.warn('[Desktop AI] Proxy load warning:', err?.message || err);
}

function getMasterRamScriptPath() {
  const candidates = [
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'scripts', 'master-ram-engine.mjs'),
    path.join(path.dirname(process.execPath || ''), 'resources', 'app.asar.unpacked', 'scripts', 'master-ram-engine.mjs'),
    path.join(__dirname, '..', 'scripts', 'master-ram-engine.mjs'),
    path.join(process.resourcesPath || '', 'scripts', 'master-ram-engine.mjs'),
  ];
  return candidates.find((c) => c && fs.existsSync(c)) || null;
}

function isMasterRamAlive() {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:9060/health', { timeout: 900 }, (res) => {
      res.on('data', () => {});
      res.on('end', () => resolve(res.statusCode === 200));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

async function ensureMasterRamEngine(waitUntilReady = false) {
  try {
    if (await isMasterRamAlive()) return { ok: true, alive: true, alreadyRunning: true };
    const ramScript = getMasterRamScriptPath();
    if (!ramScript) return { ok: false, error: 'master-ram-engine.mjs not found' };

    const logDir = path.join(os.homedir(), '.mastercloud');
    try { fs.mkdirSync(logDir, { recursive: true }); } catch {}
    const logPath = path.join(logDir, 'master-ram-engine.log');
    let outFd = 'ignore';
    try {
      outFd = fs.openSync(logPath, 'a');
    } catch {
      outFd = 'ignore';
    }

    const child = spawn(process.execPath, [ramScript], {
      stdio: outFd === 'ignore' ? 'ignore' : ['ignore', outFd, outFd],
      windowsHide: true,
      detached: true,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    });
    child.unref();

    if (waitUntilReady) {
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => setTimeout(r, 250));
        if (await isMasterRamAlive()) {
          return { ok: true, alive: true, alreadyRunning: false };
        }
      }
      return { ok: false, alive: false, error: 'Master RAM engine started but port 9060 timed out' };
    }
    return { ok: true, started: true };
  } catch (err) {
    console.warn('Master RAM background launch skipped:', err.message);
    return { ok: false, error: err.message };
  }
}

function getMasterVgpuScriptPath() {
  const candidates = [
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'scripts', 'master-50x-vgpu.mjs'),
    path.join(__dirname, '..', 'scripts', 'master-50x-vgpu.mjs'),
    path.join(process.resourcesPath || '', 'scripts', 'master-50x-vgpu.mjs'),
  ];
  return candidates.find((c) => c && fs.existsSync(c)) || null;
}

function isMasterVgpuAlive() {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:9050/health', { timeout: 900 }, (res) => {
      res.on('data', () => {});
      res.on('end', () => resolve(res.statusCode === 200));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

function readComputeWorkerToken() {
  try {
    const tokenPath = path.join(os.homedir(), '.mastercloud', 'compute-worker-token');
    if (fs.existsSync(tokenPath)) {
      return fs.readFileSync(tokenPath, 'utf8').trim();
    }
  } catch {}
  return '';
}

async function ensureMasterVgpuEngine(waitUntilReady = false) {
  try {
    if (await isMasterVgpuAlive()) {
      return { ok: true, alive: true, alreadyRunning: true, port: 9050, token: readComputeWorkerToken() };
    }
    const vgpuScript = getMasterVgpuScriptPath();
    if (!vgpuScript) return { ok: false, error: 'master-50x-vgpu.mjs not found' };

    const logDir = path.join(os.homedir(), '.mastercloud');
    try { fs.mkdirSync(logDir, { recursive: true }); } catch {}
    const logPath = path.join(logDir, 'master-compute-daemon.log');
    let outFd = 'ignore';
    try {
      outFd = fs.openSync(logPath, 'a');
    } catch {
      outFd = 'ignore';
    }

    const child = spawn(process.execPath, [vgpuScript], {
      stdio: outFd === 'ignore' ? 'ignore' : ['ignore', outFd, outFd],
      windowsHide: true,
      detached: true,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    });
    child.unref();

    if (waitUntilReady) {
      for (let i = 0; i < 14; i++) {
        await new Promise((r) => setTimeout(r, 250));
        if (await isMasterVgpuAlive()) {
          return { ok: true, alive: true, alreadyRunning: false, port: 9050, token: readComputeWorkerToken() };
        }
      }
      return { ok: false, alive: false, error: 'Compute daemon started but port 9050 timed out' };
    }
    return { ok: true, started: true, port: 9050 };
  } catch (err) {
    console.warn('Master vGPU background launch skipped:', err.message);
    return { ok: false, error: err.message };
  }
}

// Single Instance Lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

// Register custom protocol 'mastercloud://'
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('mastercloud', process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient('mastercloud');
}

let mainWindow = null;
let tray = null;
let trayMenuTimer = null;
let trayRetryCount = 0;
let isQuitting = false;

const engine = new VirtualDriveEngine();

// Primary secure userData session store (tokens sealed with OS DPAPI/Keychain when available)
const SESSION_FILE = path.join(app.getPath('userData'), 'user-session.json');

function getCandidateSessionFiles() {
  return [SESSION_FILE];
}

function loadSession() {
  for (const f of getCandidateSessionFiles()) {
    try {
      if (fs.existsSync(f)) {
        const raw = fs.readFileSync(f, 'utf8');
        const data = JSON.parse(raw);
        if (data && data.email) {
          return {
            email: data.email.trim().toLowerCase(),
            displayName: data.displayName || data.name || data.email.split('@')[0],
            role: data.role === 'admin' ? 'admin' : 'user',
            token: data.token || undefined,
            quotaBytes: data.quotaBytes || 10 * 1024 * 1024 * 1024 * 1024,
            loggedInAt: data.loggedInAt || new Date().toISOString(),
          };
        }
      }
    } catch { /* ignore */ }
  }

  return null;
}

function saveSession(session) {
  for (const f of getCandidateSessionFiles()) {
    try {
      if (session) {
        fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
        const safeSession = {
          id: session.id,
          email: session.email,
          displayName: session.displayName,
          role: session.role === 'admin' ? 'admin' : 'user',
          quotaBytes: session.quotaBytes,
          loggedInAt: session.loggedInAt,
        };
        if (session.accessToken && safeStorage && safeStorage.isEncryptionAvailable()) {
          safeSession.encAccessToken = safeStorage.encryptString(String(session.accessToken)).toString('base64');
        }
        fs.writeFileSync(f, JSON.stringify(safeSession, null, 2), { encoding: 'utf8', mode: 0o600 });
      } else if (fs.existsSync(f)) {
        fs.unlinkSync(f);
      }
    } catch { /* ignore */ }
  }
}

function removePreLoginStartup() {
  try {
    spawnSync('reg', ['delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'MasterCloudDrive10TB', '/f'], { stdio: 'ignore' });
  } catch {}
  try {
    const startupBat = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'MasterCloudDrive10TB.vbs');
    if (fs.existsSync(startupBat)) fs.unlinkSync(startupBat);
  } catch {}
  try {
    const legacyVbs = path.join(os.homedir(), '.mastercloud', 'start-cloud-drive.vbs');
    if (fs.existsSync(legacyVbs)) fs.unlinkSync(legacyVbs);
  } catch {}
}

let masterRamWatchdog = null;
function startMasterRamBackground(waitUntilReady = false) {
  ensureMasterRamEngine(waitUntilReady);
  if (!masterRamWatchdog) {
    masterRamWatchdog = setInterval(() => {
      if (!isQuitting && loadSession()) {
        ensureMasterRamEngine(false);
      }
    }, 60000);
  }
}

function stopMasterRamBackground() {
  if (masterRamWatchdog) {
    clearInterval(masterRamWatchdog);
    masterRamWatchdog = null;
  }
  try {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: 9060,
        path: '/api/ram/resume-all',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': 2 },
        timeout: 800,
      },
      (res) => { res.on('data', () => {}); res.on('end', () => {}); }
    );
    req.on('error', () => {});
    req.write('{}');
    req.end();
  } catch {}
}

async function ensureCleanFirstInstallState() {
  if (!app.isPackaged) return;
  try {
    const exeStat = fs.statSync(process.execPath);
    const currentSig = `${exeStat.size}-${Math.round(exeStat.mtimeMs)}`;
    const sigFile = path.join(app.getPath('userData'), 'install-signature.txt');
    const prevSig = fs.existsSync(sigFile) ? fs.readFileSync(sigFile, 'utf8').trim() : '';
    if (prevSig !== currentSig) {
      saveSession(null);
      removePreLoginStartup();
      try {
        await engine.stop();
      } catch {}
      try {
        if (process.platform === 'win32') {
          app.setLoginItemSettings({ openAtLogin: false });
        }
      } catch {}
      try {
        await electronSession.defaultSession.clearStorageData({ storages: ['localstorage'] });
      } catch {}
      try {
        fs.mkdirSync(path.dirname(sigFile), { recursive: true });
        fs.writeFileSync(sigFile, currentSig, 'utf8');
      } catch {}
    }
  } catch {}
}

function resolveTrayIcon() {
  const icoCandidates = [
    path.join(__dirname, 'icon.ico'),
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'desktop', 'icon.ico'),
    path.join(process.resourcesPath || '', 'icon.ico'),
  ];
  const pngCandidates = [
    path.join(__dirname, 'icon.png'),
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'desktop', 'icon.png'),
    path.join(process.resourcesPath || '', 'icon.png'),
  ];

  // On Windows, multi-size .ico loaded directly works far more reliably with Shell_NotifyIcon than resized large PNGs
  if (process.platform === 'win32') {
    for (const icoPath of icoCandidates) {
      if (icoPath && fs.existsSync(icoPath)) {
        try {
          const img = nativeImage.createFromPath(icoPath);
          if (img && !img.isEmpty()) return img;
        } catch {}
      }
    }
  }

  for (const pngPath of pngCandidates) {
    if (pngPath && fs.existsSync(pngPath)) {
      try {
        const buf = fs.readFileSync(pngPath);
        const img = nativeImage.createFromBuffer(buf).resize({ width: 32, height: 32 });
        if (img && !img.isEmpty()) return img;
      } catch {
        try {
          const img = nativeImage.createFromPath(pngPath).resize({ width: 32, height: 32 });
          if (img && !img.isEmpty()) return img;
        } catch {}
      }
    }
  }

  for (const icoPath of icoCandidates) {
    if (icoPath && fs.existsSync(icoPath)) {
      try {
        const img = nativeImage.createFromPath(icoPath);
        if (img && !img.isEmpty()) return img;
      } catch {}
    }
  }
  return null;
}

function createTray() {
  try {
    if (tray && !tray.isDestroyed()) return;
    const trayIcon = resolveTrayIcon();

    if (!trayIcon || trayIcon.isEmpty()) {
      console.warn('Tray icon empty; skipping tray creation.');
      return;
    }

    tray = new Tray(trayIcon);
    tray.setToolTip('MASTER CLOUD (10 TB Virtual Drive & Master RAM)');

    let isUpdatingTrayMenu = false;
    const updateTrayMenu = async () => {
      if (!tray || tray.isDestroyed() || isUpdatingTrayMenu) return;
      isUpdatingTrayMenu = true;
      try {
        const status = await engine.getStatus();
        const session = loadSession();

        const contextMenu = session
          ? Menu.buildFromTemplate([
              {
                label: `MASTER CLOUD — ${status?.isMounted ? '🟢 Online (10 TB)' : '🟡 Connecting...'}`,
                enabled: false,
              },
              {
                label: `👤 ${session.email}`,
                enabled: false,
              },
              { type: 'separator' },
              {
                label: `📂 Open ${status?.driveLetter || 'Z:'} Drive`,
                click: () => engine.openInExplorer(),
              },
              {
                label: '⚡ Run Master Extreme (B+A • 20% Drop)',
                click: async () => {
                  await ensureMasterRamEngine(true);
                  const payload = JSON.stringify({ targetPct: 20 });
                  const req = http.request(
                    {
                      hostname: '127.0.0.1',
                      port: 9060,
                      path: '/api/ram/master-extreme',
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        'Content-Length': Buffer.byteLength(payload),
                      },
                      timeout: 15000,
                    },
                    (res) => { res.on('data', () => {}); res.on('end', () => {}); }
                  );
                  req.on('error', () => {});
                  req.write(payload);
                  req.end();
                },
              },
              {
                label: '🔓 Resume All Frozen Apps',
                click: () => {
                  const req = http.request(
                    {
                      hostname: '127.0.0.1',
                      port: 9060,
                      path: '/api/ram/resume-all',
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', 'Content-Length': 2 },
                      timeout: 4000,
                    },
                    (res) => { res.on('data', () => {}); res.on('end', () => {}); }
                  );
                  req.on('error', () => {});
                  req.write('{}');
                  req.end();
                },
              },
              {
                label: '🖥️ Open Master Cloud Dashboard',
                click: () => {
                  if (mainWindow) {
                    if (appServerPort) mainWindow.loadURL(`http://127.0.0.1:${appServerPort}/dashboard`);
                    if (mainWindow.isMinimized()) mainWindow.restore();
                    mainWindow.show();
                    mainWindow.focus();
                  }
                },
              },
              {
                label: '🤖 Open Master AI Workspace',
                click: () => {
                  if (mainWindow) {
                    if (appServerPort) mainWindow.loadURL(`http://127.0.0.1:${appServerPort}/ai`);
                    if (mainWindow.isMinimized()) mainWindow.restore();
                    mainWindow.show();
                    mainWindow.focus();
                  }
                },
              },
              {
                label: '⚡ Open Master RAM Hub',
                click: () => {
                  if (mainWindow) {
                    if (appServerPort) mainWindow.loadURL(`http://127.0.0.1:${appServerPort}/master-ram`);
                    if (mainWindow.isMinimized()) mainWindow.restore();
                    mainWindow.show();
                    mainWindow.focus();
                  }
                },
              },
              { type: 'separator' },
              {
                label: '🚪 Exit Master Cloud',
                click: () => {
                  isQuitting = true;
                  app.quit();
                },
              },
            ])
          : Menu.buildFromTemplate([
              {
                label: 'MASTER CLOUD — 🔒 Sign in required',
                enabled: false,
              },
              { type: 'separator' },
              {
                label: '🔑 Open Login Screen',
                click: () => {
                  if (mainWindow) {
                    if (appServerPort) mainWindow.loadURL(`http://127.0.0.1:${appServerPort}/login`);
                    if (mainWindow.isMinimized()) mainWindow.restore();
                    mainWindow.show();
                    mainWindow.focus();
                  }
                },
              },
              { type: 'separator' },
              {
                label: '🚪 Exit Master Cloud',
                click: () => {
                  isQuitting = true;
                  app.quit();
                },
              },
            ]);

        if (tray && !tray.isDestroyed()) {
          tray.setContextMenu(contextMenu);
        }
      } catch {} finally {
        isUpdatingTrayMenu = false;
      }
    };

    updateTrayMenu();
    tray.on('click', () => {
      if (mainWindow) {
        if (mainWindow.isVisible()) {
          mainWindow.hide();
        } else {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
        }
      }
    });

    tray.on('double-click', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    });

    if (trayMenuTimer) clearInterval(trayMenuTimer);
    trayMenuTimer = setInterval(updateTrayMenu, 10000);
  } catch (trayErr) {
    console.warn('Tray creation skipped/failed:', trayErr.message);
    if (trayRetryCount < 3) {
      trayRetryCount++;
      setTimeout(createTray, 2500);
    }
  }
}

function getDistPath() {
  const candidates = [
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'dist'),
    path.join(path.dirname(process.execPath || ''), 'resources', 'app.asar.unpacked', 'dist'),
    path.join(__dirname, '..', 'dist'),
    path.join(app.getAppPath ? app.getAppPath() : '', 'dist'),
    path.join(process.resourcesPath || '', 'dist'),
  ];
  return candidates.find((c) => c && fs.existsSync(path.join(c, 'index.html'))) || null;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

let appServer = null;
let appServerPort = 48190;

function startLocalAppServer(distDir) {
  return new Promise((resolve) => {
    if (!distDir || !fs.existsSync(distDir)) {
      console.warn('Dist directory not found for embedded server');
      return resolve(null);
    }

    appServer = http.createServer((req, res) => {
      try {
        const parsedUrl = new URL(req.url, `http://127.0.0.1:${appServerPort}`);
        let pathname = decodeURIComponent(parsedUrl.pathname);

        // Handle Copilot / AI endpoints (/api/ai/*) directly inside Desktop app server
        if (pathname.startsWith('/api/ai/') && handleDesktopAiRequest) {
          handleDesktopAiRequest(req, res, pathname).catch((err) => {
            if (!res.headersSent) {
              res.writeHead(500, { 'Content-Type': 'application/json' });
            }
            res.end(JSON.stringify({ error: { message: err?.message || 'Desktop AI Proxy Error' } }));
          });
          return;
        }

        // Proxy backend APIs: /api/ram/* -> port 9060, /api/local-drive/* & /api/(auth|user|shares|status) -> port 8766
        const targetPort =
          pathname.startsWith('/api/ram/') || pathname === '/stats' || pathname === '/health'
            ? 9060
            : pathname.startsWith('/api/local-drive/') ||
                pathname.startsWith('/api/user/') ||
                pathname.startsWith('/api/auth/') ||
                pathname.startsWith('/api/shares/') ||
                pathname === '/api/status'
              ? 8766
              : 0;

        if (targetPort) {
          const proxyReq = http.request(
            {
              hostname: '127.0.0.1',
              port: targetPort,
              path: pathname + (parsedUrl.search || ''),
              method: req.method,
              headers: { ...req.headers, host: `127.0.0.1:${targetPort}` },
            },
            (proxyRes) => {
              res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
              proxyRes.pipe(res);
            }
          );
          proxyReq.on('error', () => {
            if (!res.headersSent) {
              res.writeHead(502, { 'Content-Type': 'application/json' });
            }
            res.end(
              JSON.stringify({
                ok: false,
                error: targetPort === 9060 ? 'Master RAM Engine offline' : 'Master Drive Engine offline',
              })
            );
          });
          req.pipe(proxyReq);
          return;
        }

        // Allow GET and HEAD only for static SPA assets
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, { 'Content-Type': 'text/plain' });
          return res.end('Method Not Allowed');
        }

        // Map request to dist files
        let filePath = path.join(distDir, pathname.replace(/^\/+/, ''));
        const rel = path.relative(distDir, filePath);
        if (rel.startsWith('..') || path.isAbsolute(rel)) {
          filePath = path.join(distDir, 'index.html');
        }

        let stat = null;
        try {
          stat = fs.statSync(filePath);
        } catch {}

        if (!stat || !stat.isFile()) {
          const ext = path.extname(pathname);
          if (ext && ext !== '.html') {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            return res.end('Not Found');
          }
          filePath = path.join(distDir, 'index.html');
          try {
            stat = fs.statSync(filePath);
          } catch {
            res.writeHead(500, { 'Content-Type': 'text/plain' });
            return res.end('Index not found');
          }
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': stat.size,
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'SAMEORIGIN',
          'Cross-Origin-Embedder-Policy': 'credentialless',
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
        });

        if (req.method === 'HEAD') return res.end();
        fs.createReadStream(filePath).pipe(res);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end(err.message);
      }
    });

    appServer.listen(appServerPort, '127.0.0.1', () => {
      console.log(`⚡ Master Cloud App Server running on http://127.0.0.1:${appServerPort}`);
      resolve(appServerPort);
    });

    appServer.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        appServerPort = 0;
        appServer.listen(0, '127.0.0.1', () => {
          appServerPort = appServer.address().port;
          console.log(`⚡ Master Cloud App Server fallback on http://127.0.0.1:${appServerPort}`);
          resolve(appServerPort);
        });
      } else {
        console.error('App server listen error:', err);
        resolve(null);
      }
    });
  });
}

async function createWindow() {
  const icoPath = path.join(__dirname, 'icon.ico');
  const pngPath = path.join(__dirname, 'icon.png');
  const appIcon = fs.existsSync(icoPath) ? icoPath : pngPath;

  const distDir = getDistPath();
  if (distDir && !appServer) {
    await startLocalAppServer(distDir);
  }

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1080,
    minHeight: 720,
    resizable: true,
    center: true,
    backgroundColor: '#060913',
    icon: appIcon,
    show: false,
    autoHideMenuBar: true,
    title: 'MASTER CLOUD',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith('http://127.0.0.1:')) {
      shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedPrefix = appServerPort ? `http://127.0.0.1:${appServerPort}` : 'file://';
    if (!targetUrl.startsWith(allowedPrefix) && !targetUrl.startsWith('https://accounts.google.com/') && !targetUrl.includes('.supabase.co/')) {
      event.preventDefault();
      if (/^https?:\/\//i.test(targetUrl)) {
        shell.openExternal(targetUrl).catch(() => {});
      }
    }
  });

  const activeSession = loadSession();
  const initialRoute = activeSession ? '/drive' : '/login';
  if (appServer && appServerPort) {
    mainWindow.loadURL(`http://127.0.0.1:${appServerPort}${initialRoute}`);
  } else if (distDir && fs.existsSync(path.join(distDir, 'index.html'))) {
    mainWindow.loadFile(path.join(distDir, 'index.html'));
  } else {
    mainWindow.loadFile(path.join(__dirname, 'ui', 'index.html'));
  }

  // Always show Login window visibly when unauthenticated even if launched with --minimized
  const startMinimized = Boolean(activeSession) && process.argv.includes('--minimized');
  mainWindow.once('ready-to-show', () => {
    if (!startMinimized) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  // Ensure window is brought to foreground immediately on normal launch
  if (!startMinimized) {
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    }, 300);
  }

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

// IPC Handlers
ipcMain.handle('get-status', async () => {
  const session = loadSession();
  const driveStatus = await engine.getStatus();
  return {
    session,
    drive: driveStatus,
  };
});

ipcMain.handle('login', async (_event, payload = {}) => {
  try {
    const {
      email,
      displayName,
      name,
      id,
      accessToken,
      silent = false,
    } = payload || {};
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, error: 'Email address is required' };
    }

    const session = {
      id: id || undefined,
      email: cleanEmail,
      name: displayName || name || cleanEmail.split('@')[0],
      displayName: displayName || name || cleanEmail.split('@')[0],
      role: 'user',
      accessToken: accessToken || undefined,
      quotaBytes: 10 * 1024 * 1024 * 1024 * 1024,
      loggedInAt: new Date().toISOString(),
    };

    saveSession(session);
    removePreLoginStartup();

    if (app.isPackaged && process.platform === 'win32') {
      try {
        app.setLoginItemSettings({ openAtLogin: true, args: ['--minimized'] });
      } catch { /* ignore */ }
    }

    // Only AFTER login: activate Master RAM Engine & create user-isolated 10 TB Z: drive
    startMasterRamBackground(false);

    const prevStatus = engine.getStatus ? await engine.getStatus() : {};
    const alreadyMountedForUser = prevStatus.isMounted && prevStatus.user === cleanEmail;
    const mounted = alreadyMountedForUser ? true : await engine.start('Z', cleanEmail);
    if (mounted && !silent && !alreadyMountedForUser) {
      setTimeout(() => {
        engine.openInExplorer();
      }, 350);
    }

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('status-update', { ...(engine.getStatus ? await engine.getStatus() : {}), session });
    }

    return { success: true, session, mounted };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('logout', async () => {
  await engine.stop(); // Unmounts Z: virtual drive and stops server on logout!
  removePreLoginStartup();
  stopMasterRamBackground();
  saveSession(null);
  if (app.isPackaged && process.platform === 'win32') {
    try {
      app.setLoginItemSettings({ openAtLogin: false });
    } catch { /* ignore */ }
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('status-update', { ...(engine.getStatus ? await engine.getStatus() : {}), session: null });
  }
  return { success: true };
});

ipcMain.handle('get-web-session', async () => {
  try {
    const list = getCandidateSessionFiles();
    for (const f of list) {
      if (fs.existsSync(f)) {
        const data = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (data && data.email) {
          return { ok: true, session: data };
        }
      }
    }
  } catch { /* ignore */ }
  return { ok: true, session: null };
});

ipcMain.handle('open-drive', async () => {
  return engine.openInExplorer();
});

ipcMain.handle('open-web', async () => {
  return shell.openExternal('https://mastercloud09.netlify.app/dashboard');
});

ipcMain.handle('set-drive-letter', async (_event, letter) => {
  const cleanLetter = String(letter || 'Z').replace(':', '').trim().toUpperCase();
  if (!/^[A-Z]$/.test(cleanLetter)) {
    return { success: false, error: 'Drive letter must be A-Z' };
  }
  await engine.stop();
  const sess = loadSession();
  const mounted = await engine.start(cleanLetter, sess?.email || '');
  return { success: mounted, driveLetter: cleanLetter };
});

ipcMain.handle('ensure-ram-engine', async () => {
  return ensureMasterRamEngine(true);
});

function execFileSafe(bin, args, timeoutMs = 2500) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        stdout: (stdout || '').trim(),
        stderr: (stderr || '').trim(),
      });
    });
  });
}

ipcMain.handle('ai-get-hardware-profile', async () => {
  const cpus = os.cpus() || [];
  const cpuModel = cpus[0]?.model || null;
  const cpuCores = cpus.length || 4;
  const totalRamGb = Number((os.totalmem() / 1073741824).toFixed(2));
  const freeRamGb = Number((os.freemem() / 1073741824).toFixed(2));

  let gpuName = null;
  let gpuVramTotalMb = null;
  let gpuVramFreeMb = null;
  let nvidiaDriverVersion = null;
  let cudaVerified = false;
  let cudaVerificationDetail = 'No NVIDIA GPU detected via nvidia-smi.';

  const smi = await execFileSafe('nvidia-smi', [
    '--query-gpu=name,memory.total,memory.free,driver_version',
    '--format=csv,noheader,nounits',
  ]);
  if (smi.ok && smi.stdout) {
    const firstLine = smi.stdout.split(/\r?\n/)[0] || '';
    const parts = firstLine.split(',').map((s) => s.trim());
    if (parts.length >= 4) {
      gpuName = parts[0] || null;
      gpuVramTotalMb = Number(parts[1]) || null;
      gpuVramFreeMb = Number(parts[2]) || null;
      nvidiaDriverVersion = parts[3] || null;

      // Verify CUDA availability explicitly rather than assuming from GPU name
      const nvcc = await execFileSafe('nvcc', ['--version'], 1500);
      const cudaPath = process.env.CUDA_PATH || '';
      if (nvcc.ok && nvcc.stdout) {
        cudaVerified = true;
        cudaVerificationDetail = `NVIDIA driver ${nvidiaDriverVersion} + NVCC toolkit verified.`;
      } else if (cudaPath && fs.existsSync(cudaPath)) {
        cudaVerified = true;
        cudaVerificationDetail = `NVIDIA driver ${nvidiaDriverVersion} + CUDA_PATH verified (${cudaPath}).`;
      } else {
        cudaVerified = false;
        cudaVerificationDetail = `NVIDIA driver ${nvidiaDriverVersion} (${gpuVramTotalMb} MiB VRAM) detected; local CUDA toolkit/runtime unverified (Ollama Vulkan/CUDA binary probes runtime at load).`;
      }
    }
  }

  const ollamaVer = await execFileSafe('ollama', ['--version'], 1500);
  return {
    cpuModel,
    cpuCores,
    totalRamGb,
    freeRamGb,
    gpuName,
    gpuVramTotalMb,
    gpuVramFreeMb,
    nvidiaDriverVersion,
    cudaVerified,
    cudaVerificationDetail,
    ollamaCliInstalled: ollamaVer.ok,
    ollamaCliVersion: ollamaVer.ok ? ollamaVer.stdout : null,
  };
});

ipcMain.on('window-minimize', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on('window-close', () => {
  if (mainWindow) mainWindow.hide();
});

// Deep Link Processor (e.g. mastercloud://open-drive or mastercloud://auth?token=...)
async function handleDeepLink(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return;
  try {
    const url = new URL(rawUrl);
    const hostOrPath = (url.hostname || url.pathname.replace(/^\/+/, '')).toLowerCase();

    if (hostOrPath === 'ai' || url.pathname.includes('/ai')) {
      if (mainWindow) {
        if (appServerPort) mainWindow.loadURL(`http://127.0.0.1:${appServerPort}/ai`);
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    } else if (hostOrPath === 'ram' || hostOrPath === 'master-ram' || url.pathname.includes('/ram') || url.pathname.includes('/master-ram')) {
      if (mainWindow) {
        if (appServerPort) mainWindow.loadURL(`http://127.0.0.1:${appServerPort}/master-ram`);
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    } else if (hostOrPath === 'storage' || url.pathname.includes('/storage')) {
      if (mainWindow) {
        if (appServerPort) mainWindow.loadURL(`http://127.0.0.1:${appServerPort}/storage`);
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    } else if (hostOrPath === 'dashboard' || url.pathname.includes('/dashboard')) {
      if (mainWindow) {
        if (appServerPort) mainWindow.loadURL(`http://127.0.0.1:${appServerPort}/dashboard`);
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    } else if (hostOrPath === 'open-drive' || url.pathname.includes('open-drive')) {
      engine.openInExplorer();
    } else if (hostOrPath === 'sync' || url.pathname.includes('sync')) {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    } else if (hostOrPath === 'auth' || url.pathname.includes('auth')) {
      if (mainWindow) {
        if (appServerPort) mainWindow.loadURL(`http://127.0.0.1:${appServerPort}/login`);
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    }
  } catch (err) {
    console.error('Error handling deep link:', err);
  }
}

// Second Instance Event (User clicked a mastercloud:// link or launched app again while running)
app.on('second-instance', (_event, commandLine) => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }

  const deepLink = commandLine.find((arg) => typeof arg === 'string' && arg.startsWith('mastercloud://'));
  if (deepLink) {
    handleDeepLink(deepLink);
    return;
  }

  const session = loadSession();
  if (session && session.email && !engine.isDriveActive()) {
    engine.start('Z', session.email).catch((e) => console.error('Drive auto-mount error:', e));
  }
});

// App Lifecycle
app.whenReady().then(async () => {
  await ensureCleanFirstInstallState();
  const activeSession = loadSession();

  if (app.isPackaged && process.platform === 'win32') {
    try {
      app.setLoginItemSettings({ openAtLogin: Boolean(activeSession && activeSession.email), args: ['--minimized'] });
    } catch { /* ignore */ }
  }

  createWindow();
  createTray();

  // Check initial command line args for deep link
  const initialDeepLink = process.argv.find((arg) => typeof arg === 'string' && arg.startsWith('mastercloud://'));
  if (initialDeepLink) {
    handleDeepLink(initialDeepLink);
  } else if (activeSession && activeSession.email) {
    // Only run Master RAM, vGPU & mount 10 TB Z: Drive when user is already authenticated
    startMasterRamBackground(false);
    engine.start('Z', activeSession.email).catch((e) => console.error('Auto-mount error:', e));
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('window-all-closed', (e) => {
  // Stay running in tray / background like Google Drive
  if (e && e.preventDefault) e.preventDefault();
});

let hasResumedOnQuit = false;
app.on('before-quit', (e) => {
  isQuitting = true;
  if (hasResumedOnQuit) return;
  hasResumedOnQuit = true;
  if (e && e.preventDefault) e.preventDefault();
  let settled = false;
  const finishQuit = () => {
    if (settled) return;
    settled = true;
    app.quit();
  };
  const fallbackTimer = setTimeout(finishQuit, 650);
  try {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: 9060,
        path: '/api/ram/resume-all',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': 2 },
        timeout: 550,
      },
      (res) => {
        res.on('data', () => {});
        res.on('end', () => { clearTimeout(fallbackTimer); finishQuit(); });
      }
    );
    req.on('error', () => { clearTimeout(fallbackTimer); finishQuit(); });
    req.on('timeout', () => { req.destroy(); clearTimeout(fallbackTimer); finishQuit(); });
    req.write('{}');
    req.end();
  } catch {
    clearTimeout(fallbackTimer);
    finishQuit();
  }
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  try {
    const f = path.join(os.homedir(), '.mastercloud', 'crash.log');
    fs.writeFileSync(f, `Uncaught Exception: ${err.stack || err}\n`);
  } catch { /* ignore */ }
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
  try {
    const f = path.join(os.homedir(), '.mastercloud', 'crash.log');
    fs.writeFileSync(f, `Unhandled Rejection: ${reason.stack || reason}\n`);
  } catch { /* ignore */ }
});
