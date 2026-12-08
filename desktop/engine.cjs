/**
 * desktop/engine.cjs
 * ─────────────────────────────────────────────────────────────
 * Master Cloud Desktop - Virtual Local Drive Engine Controller
 * Manages WebDAV server process, Rclone WinFsp mount, and status telemetry.
 * ─────────────────────────────────────────────────────────────
 */

const { spawn, spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');

class VirtualDriveEngine {
  constructor() {
    this.driveLetter = 'Z';
    this.port = 8766;
    this.isMounted = false;
    this.currentUser = '';
    this.projectRoot = path.resolve(__dirname, '..');
    this._startingPromise = null;
  }

  getDrivePath() {
    return `${this.driveLetter}:\\`;
  }

  isDriveActive() {
    try {
      return fs.existsSync(this.getDrivePath());
    } catch {
      return false;
    }
  }

  async fetchServerStatus() {
    return new Promise((resolve) => {
      const req = http.get(`http://127.0.0.1:${this.port}/api/status`, { timeout: 1500 }, (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch {
            resolve(null);
          }
        });
      });
      req.on('error', () => resolve(null));
      req.on('timeout', () => {
        req.destroy();
        resolve(null);
      });
    });
  }

  getScriptPath() {
    const candidates = [
      path.join(process.resourcesPath || '', 'app.asar.unpacked', 'scripts', 'webdav-server.mjs'),
      path.join(this.projectRoot, 'scripts', 'webdav-server.mjs'),
      path.join(process.resourcesPath || '', 'scripts', 'webdav-server.mjs'),
      path.join(__dirname, 'scripts', 'webdav-server.mjs'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    return candidates[0];
  }

  async start(driveLetter = 'Z', userEmail = '') {
    const cleanLetter = String(driveLetter || 'Z').toUpperCase().replace(':', '');
    if (!/^[A-Z]$/.test(cleanLetter)) {
      throw new Error('Invalid drive letter');
    }
    const cleanEmail = String(userEmail || this.currentUser || '').trim().toLowerCase();

    if (this._startingPromise) {
      await this._startingPromise.catch(() => {});
      if (this.currentUser === cleanEmail && this.driveLetter === cleanLetter && this.isMounted) {
        return true;
      }
    }

    this._startingPromise = this._startInternal(cleanLetter, cleanEmail);
    try {
      return await this._startingPromise;
    } finally {
      this._startingPromise = null;
    }
  }

  async _startInternal(cleanLetter, cleanEmail) {
    this.driveLetter = cleanLetter;
    this.currentUser = cleanEmail;

    const scriptPath = this.getScriptPath();
    const serverStatus = await this.fetchServerStatus();

    if (serverStatus && serverStatus.ok) {
      // Server is already alive: switch user context dynamically!
      await new Promise((resolve) => {
        const payload = JSON.stringify({ user: this.currentUser, drive: this.driveLetter });
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port: this.port,
            path: '/api/user/switch',
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(payload),
            },
            timeout: 2500,
          },
          (res) => {
            res.on('data', () => {});
            res.on('end', () => resolve());
          }
        );
        req.on('error', () => resolve());
        req.on('timeout', () => {
          req.destroy();
          resolve();
        });
        req.write(payload);
        req.end();
      });
    } else if (fs.existsSync(scriptPath)) {
      // Spawn fresh server process
      try {
        const nodeBinary = process.execPath;
        const child = spawn(
          nodeBinary,
          [scriptPath, `--port=${this.port}`, `--drive=${this.driveLetter}`, `--user=${this.currentUser}`],
          {
            stdio: 'ignore',
            windowsHide: true,
            detached: true,
            env: {
              ...process.env,
              ELECTRON_RUN_AS_NODE: '1',
              PORT: String(this.port),
              DRIVE: this.driveLetter,
              USER_EMAIL: this.currentUser,
              MASTER_DESKTOP_MANAGED: '1',
            },
          }
        );
        child.unref();
      } catch (spawnErr) {
        console.warn('Process spawn fallback error:', spawnErr.message);
      }

      // Wait for server HTTP readiness
      for (let i = 0; i < 8; i++) {
        const alive = await this.fetchServerStatus();
        if (alive && alive.ok) break;
        await new Promise((r) => setTimeout(r, 400));
      }
    }

    // Poll for mount up to 5 seconds
    for (let i = 0; i < 10; i++) {
      if (this.isDriveActive()) {
        this.isMounted = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    this.isMounted = this.isDriveActive();
    return this.isMounted;
  }

  async stop() {
    try {
      await new Promise((resolve) => {
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port: this.port,
            path: '/api/server/shutdown',
            method: 'POST',
            timeout: 1000,
          },
          (res) => {
            res.on('data', () => {});
            res.on('end', () => resolve());
          }
        );
        req.on('error', () => resolve());
        req.on('timeout', () => {
          req.destroy();
          resolve();
        });
        req.end();
      });
    } catch {
      // ignore
    }

    try {
      await new Promise((resolve) => {
        const req = http.request(
          { hostname: '127.0.0.1', port: 5572, path: '/core/quit', method: 'POST', timeout: 800 },
          (res) => { res.on('data', () => {}); res.on('end', () => resolve()); }
        );
        req.on('error', () => resolve());
        req.on('timeout', () => { req.destroy(); resolve(); });
        req.end();
      });
    } catch {}

    try {
      spawnSync('subst', [`${this.driveLetter}:`, '/D'], { stdio: 'ignore' });
      spawnSync('net', ['use', `${this.driveLetter}:`, '/delete', '/y'], { stdio: 'ignore' });
      // Only stop the rclone instance actively LISTENING on :5572 (Z:) so I: (90 TB) remains mounted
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
    } catch {
      // ignore
    }
    this.isMounted = false;
  }

  openInExplorer() {
    try {
      spawn('explorer.exe', [this.getDrivePath()], { detached: true, stdio: 'ignore' });
      return true;
    } catch (e) {
      console.error('Failed to open explorer:', e);
      return false;
    }
  }

  async getStatus() {
    const isDriveFound = this.isDriveActive();
    const serverTelemetry = await this.fetchServerStatus();
    const usedBytes = Number.isFinite(serverTelemetry?.usedBytes) ? serverTelemetry.usedBytes : 0;
    const fileCount = Number.isFinite(serverTelemetry?.fileCount) ? serverTelemetry.fileCount : 0;

    return {
      isMounted: isDriveFound,
      driveLetter: `${this.driveLetter}:`,
      totalQuotaBytes: 10 * 1024 * 1024 * 1024 * 1024, // 10 TB
      usedQuotaBytes: usedBytes,
      fileCount: fileCount,
      user: this.currentUser,
      isMasterAdmin: false,
      storageMode: serverTelemetry ? 'Stream Mode (0-Byte Disk Footprint)' : 'Offline (Telemetry Unavailable)',
      serverUrl: `http://127.0.0.1:${this.port}`,
    };
  }
}

module.exports = { VirtualDriveEngine };
