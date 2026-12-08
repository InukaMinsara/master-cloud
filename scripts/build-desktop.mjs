import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDesktop = path.join(rootDir, 'dist-desktop');

console.log('🧹 Cleaning dist-desktop directory...');
try {
  if (fs.existsSync(distDesktop)) {
    fs.rmSync(distDesktop, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
} catch (e) {
  console.warn('Cleanup warning:', e.message);
}

console.log('🚀 Building fresh Vite frontend production bundle in dist/...');
if (!process.argv.includes('--skip-vite') || !fs.existsSync(path.join(rootDir, 'dist', 'index.html'))) {
  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });
}

console.log('🔍 Ensuring fresh native Win32 helper binary...');
const nativeExe = path.join(rootDir, 'scripts', 'bin', 'master-ram-win32.exe');
const nativeSrc = path.join(rootDir, 'scripts', 'native-ram-win32.rs');
const shouldRebuildWin32 =
  !fs.existsSync(nativeExe) ||
  (fs.existsSync(nativeSrc) && fs.statSync(nativeSrc).mtimeMs > fs.statSync(nativeExe).mtimeMs);
if (shouldRebuildWin32) {
  console.log('⚙️ Compiling native Win32 binary...');
  execSync('rustc -O -C strip=symbols scripts/native-ram-win32.rs -o scripts/bin/master-ram-win32.exe', { cwd: rootDir, stdio: 'inherit' });
}

console.log('🔨 Compiling Master Cloud Desktop with electron-builder...');
execSync('npx electron-builder --win --x64', { cwd: rootDir, stdio: 'inherit' });

console.log('📦 Finalizing installer artifacts in dist-desktop and public/releases/...');
const candidates = [
  path.join(distDesktop, 'MASTER CLOUD Setup.exe'),
  path.join(distDesktop, 'Master Cloud Setup 1.0.0.exe'),
  path.join(distDesktop, 'MasterCloudSetup.exe'),
];

const foundExe = candidates.find(p => fs.existsSync(p));
if (foundExe) {
  const masterCloudSetup = path.join(distDesktop, 'MASTER CLOUD Setup.exe');
  if (foundExe !== masterCloudSetup) {
    fs.copyFileSync(foundExe, masterCloudSetup);
  }

  const releasesDir = path.join(rootDir, 'public', 'releases');
  fs.mkdirSync(releasesDir, { recursive: true });

  const targetRelease = path.join(releasesDir, 'MasterCloudSetup.exe');
  fs.copyFileSync(masterCloudSetup, targetRelease);

  const fileBuffer = fs.readFileSync(masterCloudSetup);
  const hash = crypto.createHash('sha256').update(fileBuffer).digest('hex').toUpperCase();
  const sizeMb = (fileBuffer.length / (1024 * 1024)).toFixed(2);
  const sizeBytes = fileBuffer.length;

  console.log(`\n================================================================================`);
  console.log(`✅ MASTER CLOUD SETUP READY FOR COMMERCIAL DISTRIBUTION!`);
  console.log(`================================================================================`);
  console.log(`📁 Primary Installer: ${masterCloudSetup}`);
  console.log(`📁 Release Copy:      ${targetRelease}`);
  console.log(`⚖️ File Size:         ${sizeMb} MB (${sizeBytes} bytes)`);
  console.log(`🔒 SHA256 Checksum:   ${hash}`);
  console.log(`================================================================================\n`);

  // Update DownloadPage.tsx
  const dlPagePath = path.join(rootDir, 'src', 'pages', 'public', 'DownloadPage.tsx');
  if (fs.existsSync(dlPagePath)) {
    let content = fs.readFileSync(dlPagePath, 'utf8');
    content = content.replace(/const WINDOWS_SHA256\s*=\s*'[^']*';/, `const WINDOWS_SHA256    = '${hash}';`);
    content = content.replace(/const WINDOWS_SIZE\s*=\s*'[^']*';/, `const WINDOWS_SIZE      = '${sizeMb} MB';`);
    fs.writeFileSync(dlPagePath, content, 'utf8');
    console.log('✅ DownloadPage.tsx updated with new SHA256 & size!');
  }
} else {
  console.error('❌ Could not locate generated setup executable in dist-desktop!');
  process.exit(1);
}
