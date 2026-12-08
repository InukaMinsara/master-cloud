import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import { execSync } from 'child_process';
import puppeteer from 'puppeteer';

console.log('=== 1. VERIFYING LIVE INSTALLED PROCESSES ===');
const procs = execSync('powershell -NoProfile -Command "Get-Process -Name \'Master Cloud\' -ErrorAction SilentlyContinue | Select-Object Id, ProcessName, WorkingSet64, MainWindowTitle | ConvertTo-Json"', { encoding: 'utf8' });
console.log('Master Cloud processes:\n', procs);

const logPath = path.join(os.homedir(), '.mastercloud', 'master-ram-engine.log');
if (fs.existsSync(logPath)) {
  console.log('=== 2. ENGINE LOG TAIL ===\n', fs.readFileSync(logPath, 'utf8').slice(-500));
}

const sessionPath = path.join(os.homedir(), '.mastercloud', 'user-session.json');
console.log('Session file exists:', fs.existsSync(sessionPath), fs.existsSync(sessionPath) ? fs.readFileSync(sessionPath, 'utf8') : '');

console.log('=== 3. LIVE UI CHECK VIA PUPPETEER AGAINST http://127.0.0.1:48190 ===');
const msedgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await puppeteer.launch({ executablePath: msedgePath, headless: true, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const ramResponses = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', async (res) => {
    if (res.url().includes('/api/ram/master-extreme') || res.url().includes('/api/ram/resume-all')) {
      let body = '';
      try { body = await res.text(); } catch {}
      ramResponses.push({ url: res.url(), status: res.status(), body: body.slice(0, 350) });
    }
  });

  await page.goto('http://127.0.0.1:48190/master-ram', { waitUntil: 'domcontentloaded', timeout: 15000 });
  await new Promise((r) => setTimeout(r, 1200));
  const currentUrl = page.url();
  console.log('Loaded URL:', currentUrl);

  // If redirected to /login, log in cleanly via localDb key to verify authenticated /master-ram workspace
  if (currentUrl.includes('/login')) {
    console.log('App redirected to /login (no browser localStorage session in Puppeteer). Signing in via localDb key...');
    await page.evaluate(() => {
      localStorage.setItem('master_cloud_v3_current_user', JSON.stringify({
        id: 'master-admin',
        email: 'immaster2024@gmail.com',
        display_name: 'Inuka Minsara',
        avatar_url: null,
        role: 'admin',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }));
    });
    await page.goto('http://127.0.0.1:48190/master-ram', { waitUntil: 'domcontentloaded', timeout: 15000 });
    console.log('URL after session:', page.url());
  }

  // Wait for Master Extreme Hero Card & Port 9060 Online Badge
  await page.waitForFunction(() => document.body.innerText.includes('MASTER EXTREME'), { timeout: 15000 });
  await page.waitForFunction(() => document.body.innerText.includes('PORT 9060 ONLINE'), { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 800));

  const bodyText = await page.evaluate(() => document.body.innerText);
  const hasPortOnline = bodyText.includes('PORT 9060 ONLINE');
  const hasWin32 = bodyText.includes('WIN32 FFI ACTIVE');
  const hasMasterExtremeBtn = bodyText.includes('MASTER EXTREME (20% DROP)');
  const hasZeroAiBadge = bodyText.includes('Zero AI Inside App') || bodyText.includes('ZERO AI');
  const hasFourTbCloud = bodyText.includes('4 TB Cloud RAM') || bodyText.includes('4.0 TB');
  const hasAutoCleanToggle = bodyText.includes('Auto-Clean BG Bloat: ON');
  console.log({ hasPortOnline, hasWin32, hasMasterExtremeBtn, hasZeroAiBadge, hasFourTbCloud, hasAutoCleanToggle });

  // Click the MASTER EXTREME hero button in the real UI and wait for the POST /api/ram/master-extreme 200 response!
  const postPromise = page.waitForResponse(
    (res) => res.url().includes('/api/ram/master-extreme') && res.request().method() === 'POST',
    { timeout: 30000 }
  );

  const clicked = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const heroBtn = btns.find((b) => b.textContent && b.textContent.includes('MASTER EXTREME (20% DROP)'));
    if (heroBtn) {
      heroBtn.click();
      return true;
    }
    return false;
  });
  console.log('Clicked Hero Button:', clicked);

  if (clicked) {
    const postRes = await postPromise;
    const postJson = await postRes.json();
    console.log(`Live UI POST HTTP ${postRes.status()}: mode=${postJson.mode}, zeroAI=${postJson.zeroAiConfirmed}, status=${postJson.status}, duration=${postJson.durationMs}ms, reclaimed=${postJson.measurements?.reclaimed?.physicalReclaimedMB} MB, closed=${postJson.processesClosed}, frozen=${postJson.suspendedCount}, load=${postJson.measurements?.initial?.loadPct}%->${postJson.measurements?.final?.loadPct}%`);
    console.log('AI Apps Shielded:', postJson.shieldedAiApps, '| High-Speed Boosted:', postJson.boostedApps);
    await new Promise((r) => setTimeout(r, 800));
    const resultText = await page.evaluate(() => {
      const t = document.body.innerText || '';
      const idx = t.toUpperCase().indexOf('LATEST MASTER EXTREME RESULT:');
      return idx >= 0 ? t.slice(idx, idx + 500) : '';
    });
    console.log('=== LIVE UI MASTER EXTREME RESULT ===\n' + resultText);

    // Also test Resume All Frozen button if frozen count > 0
    if ((postJson.suspendedCount || 0) > 0) {
      const resumeRes = await page.evaluate(async () => {
        const btns = Array.from(document.querySelectorAll('button'));
        const rBtn = btns.find((b) => b.textContent && b.textContent.includes('Resume Frozen'));
        if (!rBtn) return null;
        rBtn.click();
        return true;
      });
      if (resumeRes) {
        await new Promise((r) => setTimeout(r, 1200));
        console.log('Clicked Resume Frozen button:', resumeRes);
      }
    }
  }

  console.log('Master Extreme network responses:', ramResponses);
  console.log('Console errors:', consoleErrors.length, consoleErrors);
  console.log('Page errors:', pageErrors.length, pageErrors);
} finally {
  try { await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]); } catch {}
  process.exit(0);
}
