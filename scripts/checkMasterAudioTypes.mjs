import ts from 'typescript';
import path from 'node:path';

const root = process.cwd();
const configPath = ts.findConfigFile(root, ts.sys.fileExists, 'tsconfig.json');
if (!configPath) throw new Error('tsconfig.json not found');
const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, root);

const targets = [
  'src/features/audio/types.ts',
  'src/features/audio/audioEngine.ts',
  'src/features/audio/stores/useMasterAudioStore.ts',
  'src/features/audio/components/MasterAudioHeader.tsx',
  'src/features/audio/components/MasterAudioMixer.tsx',
  'src/features/audio/components/MasterAudioWaveformTimeline.tsx',
  'src/features/audio/components/MasterAudioChordsAndTools.tsx',
  'src/features/audio/components/MasterAudioTransport.tsx',
  'src/features/audio/components/MasterAudioExportModal.tsx',
  'src/pages/MasterAudioPage.tsx',
  'src/features/canvas/types.ts',
  'src/services/moduleRegistry.ts',
  'src/features/canvas/components/MasterCanvasAppSwitcher.tsx',
  'src/features/canvas/components/MasterCanvasDocumentCard.tsx',
  'src/pages/CanvasPage.tsx',
  'src/components/common/Sidebar.tsx',
  'src/components/common/MobileBottomNav.tsx',
  'src/components/context-menu/ContextMenu.tsx',
  'src/App.tsx',
].map((p) => path.resolve(root, p));

const program = ts.createProgram(targets, {
  ...parsed.options,
  noEmit: true,
  skipLibCheck: true,
});

const diags = [];
for (const t of targets) {
  const sf = program.getSourceFile(t);
  if (sf) {
    diags.push(...ts.getPreEmitDiagnostics(program, sf));
  }
}

for (const d of diags) {
  const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
  if (d.file && d.start !== undefined) {
    const { line, character } = d.file.getLineAndCharacterOfPosition(d.start);
    console.error(`${d.file.fileName}:${line + 1}:${character + 1} - TS${d.code}: ${msg}`);
  } else {
    console.error(`TS${d.code}: ${msg}`);
  }
}

console.log(`AUDIO_DIAGS: ${diags.length}`);
if (diags.length > 0) process.exit(1);
