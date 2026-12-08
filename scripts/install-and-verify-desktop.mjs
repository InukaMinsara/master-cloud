import fs from 'fs';
import path from 'path';
import http from 'http';
import { execSync, spawnSync, spawn } from 'child_process';

const ROOT = process.cwd();
const DESKTOP_DIR = 'C:\\Users\\HP\\Desktop';
const SETUP_SRC = path.join(ROOT, 'dist-desktop', 'MASTER CLOUD Setup.exe');
const SETUP_DESKTOP = path.join(DESKTOP_DIR, 'MASTER CLOUD Setup.exe');
const INSTALL_DIR = 'C:\\Users\\HP\\AppData\\Local\\Programs\\Master Cloud';
const INSTALLED_EXE = path.join(INSTALL_DIR, 'Master Cloud.exe');
const UNINSTALL_EXE = path.join(INSTALL_DIR, 'Uninstall Master Cloud.exe');

function runPs(psCode) {
  const b64 = Buffer.from(psCode, 'utf16le').toString('base64');
  return execSync(`powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${b64}`, {
    encoding: 'utf8',
    stdio: 'pipe',
  });
}

function httpRequest(url, method = 'GET', body = null, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method,
        timeout: timeoutMs,
        headers: payload
          ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
          : undefined,
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => resolve({ status: res.statusCode, body: raw }));
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Timeout calling ${url}`));
    });
    if (payload) req.write(payload);
    req.end();
  });
}

console.log('=== STEP 1: Stopping any prior Master Cloud & port 9060 processes ===');
runPs(`
  Stop-Process -Name 'Master Cloud' -Force -ErrorAction SilentlyContinue
  Stop-Process -Name 'master-ram-win32' -Force -ErrorAction SilentlyContinue
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*master-ram-engine*' -or $_.CommandLine -like '*master-50x-vgpu*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
`);

await new Promise((r) => setTimeout(r, 1200));

console.log('=== STEP 2: Copying fresh installer to Desktop ===');
if (!fs.existsSync(SETUP_SRC)) {
  throw new Error(`Missing built installer: ${SETUP_SRC}`);
}
fs.copyFileSync(SETUP_SRC, SETUP_DESKTOP);
console.log(`Copied (${(fs.statSync(SETUP_DESKTOP).size / (1024 * 1024)).toFixed(2)} MB) -> ${SETUP_DESKTOP}`);

console.log('=== STEP 3: Cleaning old installation & running NSIS installer silently ===');
if (fs.existsSync(UNINSTALL_EXE)) {
  console.log('Running old uninstaller silently...');
  try {
    runPs(`Start-Process -FilePath '${UNINSTALL_EXE}' -ArgumentList '/S' -Wait`);
  } catch (e) {
    console.warn('Uninstaller note:', e.message);
  }
  await new Promise((r) => setTimeout(r, 1500));
}

if (fs.existsSync(INSTALL_DIR)) {
  try {
    fs.rmSync(INSTALL_DIR, { recursive: true, force: true, maxRetries: 3, retryDelay: 500 });
  } catch (e) {
    console.warn('Cleanup note:', e.message);
  }
}

console.log('Installing new MASTER CLOUD Setup.exe silently (/S)...');
runPs(`Start-Process -FilePath '${SETUP_DESKTOP}' -ArgumentList '/S' -Wait`);
await new Promise((r) => setTimeout(r, 2000));

if (!fs.existsSync(INSTALLED_EXE)) {
  throw new Error(`Installation failed: ${INSTALLED_EXE} not found after running installer!`);
}
const installedStat = fs.statSync(INSTALLED_EXE);
console.log(`✔ Installed: ${INSTALLED_EXE} (${(installedStat.size / (1024 * 1024)).toFixed(2)} MB, mtime: ${installedStat.mtime.toISOString()})`);

const ramScriptInstalled = path.join(INSTALL_DIR, 'resources', 'app.asar.unpacked', 'scripts', 'master-ram-engine.mjs');
const win32Installed = path.join(INSTALL_DIR, 'resources', 'app.asar.unpacked', 'scripts', 'bin', 'master-ram-win32.exe');
console.log('✔ Unpacked master-ram-engine.mjs exists:', fs.existsSync(ramScriptInstalled));
console.log('✔ Unpacked master-ram-win32.exe exists:', fs.existsSync(win32Installed));

// Ensure Desktop shortcut exists cleanly
const lnkPath = path.join(DESKTOP_DIR, 'Master Cloud.lnk');
if (!fs.existsSync(lnkPath)) {
  runPs(`
    $ws = New-Object -ComObject WScript.Shell
    $s = $ws.CreateShortcut('${lnkPath}')
    $s.TargetPath = '${INSTALLED_EXE}'
    $s.WorkingDirectory = '${INSTALL_DIR}'
    $s.IconLocation = '${INSTALLED_EXE},0'
    $s.Save()
  `);
}
console.log('✔ Desktop shortcut present:', fs.existsSync(lnkPath));

console.log('=== STEP 4: Launching freshly installed Master Cloud.exe via Desktop Shortcut ===');
runPs(`Start-Process -FilePath 'explorer.exe' -ArgumentList '"${lnkPath}"'`);

let appOnline = false;
let ramOnline = false;
for (let i = 0; i < 30; i++) {
  await new Promise((r) => setTimeout(r, 500));
  if (!appOnline) {
    try {
      const r = await httpRequest('http://127.0.0.1:48190/master-ram');
      if (r.status === 200) appOnline = true;
    } catch {}
  }
  if (!ramOnline) {
    try {
      const r = await httpRequest('http://127.0.0.1:9060/health');
      if (r.status === 200) ramOnline = true;
    } catch {}
  }
  if (appOnline && ramOnline) break;
}

console.log(`✔ Installed App Server (127.0.0.1:48190): ${appOnline ? 'ONLINE' : 'OFFLINE'}`);
console.log(`✔ Auto-Spawned Master RAM Engine (127.0.0.1:9060): ${ramOnline ? 'ONLINE' : 'OFFLINE'}`);

if (!appOnline || !ramOnline) {
  throw new Error(`Startup check failed: appOnline=${appOnline}, ramOnline=${ramOnline}`);
}

console.log('=== STEP 5: Verifying API & Proxy Endpoints on Live Installed App ===');
const statsRes = await httpRequest('http://127.0.0.1:48190/stats');
const statsJson = JSON.parse(statsRes.body);
console.log(`✔ Proxy /stats HTTP ${statsRes.status}: status=${statsJson.status}, quotaTB=${statsJson.user?.quotaTB}, quotaGB=${statsJson.user?.quotaGB}, cloudVault=${statsJson.cloudVaultMode}, cloudDriveZ=${statsJson.cloudDriveMounted}, autoCloseBloat=${statsJson.autoCloseBloat}, win32Native=${statsJson.win32NativeAvailable}, zeroAI=${statsJson.zeroAiConfirmed}, adminTaskInstalled=${statsJson.adminTaskInstalled}, hostLoad=${statsJson.host?.memory?.memoryLoadPercent}%`);

const mcRes = await httpRequest('http://127.0.0.1:48190/api/ram/master-extreme', 'POST', { targetPct: 20 }, 30000);
const mcJson = JSON.parse(mcRes.body);
console.log(`✔ Proxy POST /api/ram/master-extreme HTTP ${mcRes.status}: status=${mcJson.status}, zeroAI=${mcJson.zeroAiConfirmed}, duration=${mcJson.durationMs}ms`);
console.log(`   Before: ${mcJson.measurements.initial.loadPct}% (Avail ${mcJson.measurements.initial.availGB} GB) -> After: ${mcJson.measurements.final.loadPct}% (Avail ${mcJson.measurements.final.availGB} GB)`);
console.log(`   Physical Reclaimed: +${mcJson.measurements.reclaimed.physicalReclaimedMB} MB | WS Trimmed: ${mcJson.measurements.reclaimed.totalWorkingSetTrimmedMB} MB | Closed: ${mcJson.processesClosed} | Frozen: ${mcJson.suspendedCount}`);
console.log(`   Shielded AI Apps: ${JSON.stringify(mcJson.shieldedAiApps)} | Boosted Apps: ${JSON.stringify(mcJson.boostedApps)}`);
for (const stg of mcJson.stages) {
  console.log(`   [${stg.status}] ${stg.name}: ${stg.description}`);
}
if ((mcJson.totalSuspendedTracked || 0) > 0) {
  const resRes = await httpRequest('http://127.0.0.1:48190/api/ram/resume-all', 'POST', {}, 15000);
  const resJson = JSON.parse(resRes.body);
  console.log(`✔ Proxy POST /api/ram/resume-all HTTP ${resRes.status}: resumed=${resJson.resumedCount}, remaining=${resJson.remainingSuspended}`);
}
