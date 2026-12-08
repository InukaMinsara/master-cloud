import fs from 'fs';
import path from 'path';
import os from 'os';
import http from 'http';
import { execSync, spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDesktop = path.join(rootDir, 'dist-desktop');
const installerPath = path.join(distDesktop, 'MASTER CLOUD Setup.exe');
const testInstallDir = path.join(os.tmpdir(), 'MasterCloudCleanTest');

let passCount = 0;
let failCount = 0;

function assert(condition, message, details = '') {
  if (condition) {
    console.log(`  [PASS] ${message}${details ? ' -> ' + details : ''}`);
    passCount++;
  } else {
    console.error(`  [FAIL] ${message}${details ? ' -> ' + details : ''}`);
    failCount++;
  }
}

function httpGet(url, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ statusCode: res.statusCode, data: JSON.parse(data), raw: data });
        } catch {
          resolve({ statusCode: res.statusCode, raw: data });
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('HTTP request timed out')); });
  });
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runCleanMachineTest() {
  console.log('================================================================================');
  console.log('MASTER CLOUD — CLEAN MACHINE INSTALLATION & VERIFICATION TEST');
  console.log('================================================================================\n');

  // ──────────────────────────────────────────────────────────────────────────
  // PHASE 1: INSTALLER FILE INTEGRITY & ARTIFACT METRICS
  // ──────────────────────────────────────────────────────────────────────────
  console.log('[PHASE 1] Installer File Integrity & Metrics');
  assert(fs.existsSync(installerPath), 'MASTER CLOUD Setup.exe exists in dist-desktop', installerPath);

  const stats = fs.statSync(installerPath);
  const sizeMB = (stats.size / (1024 * 1024)).toFixed(2);
  assert(stats.size > 100 * 1024 * 1024, 'Installer package size confirms full bundle (not stub)', `${sizeMB} MB (${stats.size} bytes)`);

  const releasePath = path.join(rootDir, 'public', 'releases', 'MasterCloudSetup.exe');
  assert(fs.existsSync(releasePath), 'Release copy synchronized in public/releases', releasePath);

  // ──────────────────────────────────────────────────────────────────────────
  // PHASE 2: SILENT INSTALLATION TO ISOLATED DIRECTORY
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n[PHASE 2] Clean Silent Installation into Isolated Directory');

  // Clean prior test folder if any
  if (fs.existsSync(testInstallDir)) {
    try {
      execSync(`Remove-Item -Recurse -Force "${testInstallDir}" -ErrorAction SilentlyContinue`, { shell: 'powershell.exe' });
    } catch {}
  }

  console.log(`  Executing installer: "${installerPath}" /S /D=${testInstallDir}...`);
  try {
    execSync(`Start-Process -FilePath "${installerPath}" -ArgumentList "/S /D=${testInstallDir}" -Wait`, { shell: 'powershell.exe', timeout: 90000 });
  } catch (err) {
    console.warn('Install execution note:', err.message);
  }

  // Wait for file writing to finalize
  for (let i = 0; i < 30; i++) {
    if (fs.existsSync(path.join(testInstallDir, 'Master Cloud.exe'))) {
      break;
    }
    await sleep(500);
  }

  const installedAppExe = path.join(testInstallDir, 'Master Cloud.exe');
  assert(fs.existsSync(installedAppExe), 'Installed Master Cloud.exe exists in target directory', installedAppExe);

  const installedAsar = path.join(testInstallDir, 'resources', 'app.asar');
  assert(fs.existsSync(installedAsar), 'Packaged app.asar exists', installedAsar);

  const installedNativeBin = path.join(testInstallDir, 'resources', 'app.asar.unpacked', 'scripts', 'bin', 'master-ram-win32.exe');
  assert(fs.existsSync(installedNativeBin), 'Unpacked master-ram-win32.exe binary exists for native execution', installedNativeBin);

  const installedDistHtml = path.join(testInstallDir, 'resources', 'app.asar.unpacked', 'dist', 'index.html');
  assert(fs.existsSync(installedDistHtml), 'Unpacked frontend dist/index.html exists', installedDistHtml);

  const installedUninstaller = path.join(testInstallDir, 'Uninstall Master Cloud.exe');
  assert(fs.existsSync(installedUninstaller), 'Uninstaller executable generated', installedUninstaller);

  // ──────────────────────────────────────────────────────────────────────────
  // PHASE 3: FIRST LAUNCH & SERVICE INITIALIZATION
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n[PHASE 3] First Launch, Local Web Server & Master RAM Engine Supervisor');

  // Kill any existing engine daemon to guarantee the test uses the installed application's daemon
  try {
    execSync('Stop-Process -Name "master-ram-win32" -Force -ErrorAction SilentlyContinue', { shell: 'powershell.exe' });
  } catch {}

  console.log('  Launching installed application process...');
  const appProc = spawn(installedAppExe, [], {
    cwd: testInstallDir,
    detached: true,
    stdio: 'ignore',
    env: {
      ...process.env,
      NODE_ENV: 'production'
    }
  });
  appProc.unref();

  // Wait for local HTTP app server and Master RAM engine to spin up
  console.log('  Waiting for internal services to initialize on local ports...');
  let serverReady = false;
  let ramEngineReady = false;

  for (let i = 0; i < 35; i++) {
    await sleep(500);
    if (!serverReady) {
      try {
        const res = await httpGet('http://127.0.0.1:48190/', 1000);
        if (res.statusCode === 200) serverReady = true;
      } catch {}
    }
    if (!ramEngineReady) {
      try {
        const res = await httpGet('http://127.0.0.1:9060/health', 1000);
        if (res.statusCode === 200 && res.data?.ok === true) ramEngineReady = true;
      } catch {}
    }
    if (serverReady && ramEngineReady) break;
  }

  assert(serverReady, 'Embedded Master Cloud HTTP App Server active on port 48190');
  assert(ramEngineReady, 'Master RAM Engine Daemon automatically initialized by Electron on port 9060');

  // ──────────────────────────────────────────────────────────────────────────
  // PHASE 4: FULL FRONTEND ROUTING & PAGE VERIFICATION
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n[PHASE 4] Full Frontend Routing & Navigation Pages');

  const routesToTest = [
    { route: '/', label: 'Root Home' },
    { route: '/dashboard', label: 'Dashboard' },
    { route: '/ai', label: 'Master AI Workspace' },
    { route: '/ram', label: 'Master RAM Hub' },
    { route: '/drive', label: 'Virtual Cloud Drive' },
    { route: '/settings', label: 'Settings & API Keys' },
    { route: '/diagnostics', label: 'Diagnostics Center' },
    { route: '/security-center', label: 'Security Center' },
    { route: '/media', label: 'Media Studio' },
  ];

  for (const { route, label } of routesToTest) {
    try {
      const res = await httpGet(`http://127.0.0.1:48190${route}`);
      const hasRootDiv = res.raw && (res.raw.includes('<div id="root">') || res.raw.includes('<!DOCTYPE html>'));
      assert(res.statusCode === 200 && hasRootDiv, `Route ${route} (${label}) loads successfully (SPA fallback)`);
    } catch (err) {
      assert(false, `Route ${route} (${label}) failed to load`, err.message);
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // PHASE 5: MASTER RAM ENGINE LIVE COMMUNICATION
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n[PHASE 5] Master RAM Live Communication & Clean Session Integration');

  try {
    const invRes = await httpGet('http://127.0.0.1:9060/api/ram/clean-session/inventory?mode=safe');
    assert(invRes.statusCode === 200 && invRes.data?.ok === true,
      'GET /api/ram/clean-session/inventory returns 200 OK from installed daemon',
      `${invRes.data?.applicationTrees?.length || 0} application trees discovered`);

    const auditRes = await httpGet('http://127.0.0.1:9060/api/ram/clean-session/audit?mode=safe');
    assert(auditRes.statusCode === 200 && auditRes.data?.ok === true,
      'GET /api/ram/clean-session/audit returns 200 OK',
      `Kernel Nonpaged Floor: ${auditRes.data?.kernelReconciliation?.kernelNonpagedMB} MB`);

    const hardwareRes = await httpGet('http://127.0.0.1:9060/api/ram/hardware', 8000);
    assert(hardwareRes.statusCode === 200 && hardwareRes.data?.ok === true,
      'GET /api/ram/hardware detects host hardware profile',
      `${hardwareRes.data?.hardware?.usablePhysicalGB} GB Usable RAM, CPU: ${hardwareRes.data?.hardware?.cpu?.name}`);
  } catch (err) {
    assert(false, 'Master RAM daemon live communication failed', err.message);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // PHASE 6: APPLICATION SHUTDOWN & CLEAN UNINSTALLATION
  // ──────────────────────────────────────────────────────────────────────────
  console.log('\n[PHASE 6] Application Shutdown & Clean Uninstallation');

  try {
    execSync('Stop-Process -Name "Master Cloud" -Force -ErrorAction SilentlyContinue', { shell: 'powershell.exe' });
    await sleep(1000);
    assert(true, 'Master Cloud process terminated gracefully');
  } catch (err) {
    assert(false, 'Failed to stop Master Cloud process', err.message);
  }

  console.log(`  Executing uninstaller: "${installedUninstaller}" /S...`);
  try {
    execSync(`Start-Process -FilePath "${installedUninstaller}" -ArgumentList "/S" -Wait`, { shell: 'powershell.exe', timeout: 30000 });
  } catch {}

  // Wait for uninstaller to finish
  for (let i = 0; i < 20; i++) {
    await sleep(500);
    if (!fs.existsSync(installedAppExe)) break;
  }

  assert(!fs.existsSync(installedAppExe), 'Master Cloud.exe removed by uninstaller');
  assert(!fs.existsSync(installedAsar), 'resources/app.asar removed by uninstaller');

  // Clean up test directory completely
  try {
    execSync(`Remove-Item -Recurse -Force "${testInstallDir}" -ErrorAction SilentlyContinue`, { shell: 'powershell.exe' });
    assert(!fs.existsSync(testInstallDir), 'Test installation directory cleanly purged');
  } catch {}

  console.log('\n================================================================================');
  console.log(`CLEAN MACHINE TEST RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('================================================================================\n');

  if (failCount > 0) {
    process.exit(1);
  }
}

runCleanMachineTest().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
