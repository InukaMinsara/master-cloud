import ts from 'typescript';
import path from 'node:path';

const root = process.cwd();
const configPath = ts.findConfigFile(root, ts.sys.fileExists, 'tsconfig.json');
if (!configPath) throw new Error('tsconfig.json not found');
const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(configFile.config, ts.sys, root);

const targets = [
  'src/features/studio3d/types.ts',
  'src/features/studio3d/meshEngine.ts',
  'src/features/studio3d/stores/useMaster3dStore.ts',
  'src/features/studio3d/components/Master3dHeader.tsx',
  'src/features/studio3d/components/Master3dOutliner.tsx',
  'src/features/studio3d/components/Master3dProperties.tsx',
  'src/features/studio3d/components/Master3dTimeline.tsx',
  'src/features/studio3d/components/Master3dRenderModal.tsx',
  'src/features/studio3d/components/Master3dViewport.tsx',
  'src/pages/Master3dPage.tsx',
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

const targetSet = new Set(targets.map((t) => t.toLowerCase()));
const diags = ts
  .getPreEmitDiagnostics(program)
  .filter((d) => !d.file || targetSet.has(path.resolve(d.file.fileName).toLowerCase()));

for (const d of diags) {
  const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
  if (d.file && d.start !== undefined) {
    const { line, character } = d.file.getLineAndCharacterOfPosition(d.start);
    console.error(`${d.file.fileName}:${line + 1}:${character + 1} - TS${d.code}: ${msg}`);
  } else {
    console.error(`TS${d.code}: ${msg}`);
  }
}

console.log(`DIAGS: ${diags.length}`);
if (diags.length > 0) process.exit(1);
