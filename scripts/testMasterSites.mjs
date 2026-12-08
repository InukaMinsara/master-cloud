// Comprehensive test suite for Master Sites Visual Web Builder, Responsive Themes & Static ZIP Exporter
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('====================================================');
console.log(' MASTER CLOUD: MASTER SITES PORTAL TEST SUITE');
console.log('====================================================');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`✅ [PASS] ${message}`);
  } else {
    failed++;
    console.error(`❌ [FAIL] ${message}`);
  }
}

const vite = await createServer({
  root: rootDir,
  configFile: false,
  logLevel: 'silent',
  server: { middlewareMode: true, ws: false },
  appType: 'custom',
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'src'),
    },
  },
});

try {
  const themes = await vite.ssrLoadModule('/src/features/sites/sitesThemes.ts');
  const conv = await vite.ssrLoadModule('/src/features/sites/sitesConverters.ts');

  // 1. Themes & Templates Verification
  assert(themes.SITE_THEMES.length === 6, 'All 6 Master Sites design themes configured cleanly');
  assert(themes.SITE_TEMPLATES.length === 5, 'All 5 Master Sites templates configured cleanly');

  const saasPages = themes.SITE_TEMPLATES[0].buildPages('Quantum <Cloud> & Co');
  assert(saasPages.length === 3, 'SaaS Launch template creates 3 pages (Home, Pricing, Contact)');
  assert(
    saasPages.some((p) => p.sections.some((s) => s.type === 'embed-form')) &&
      saasPages.some((p) => p.sections.some((s) => s.type === 'embed-diagram')),
    'Site templates include live Master Form & Master Draw SVG suite embeds'
  );

  // 2. Standalone Responsive HTML5 Export & Escaping
  const sampleSite = {
    id: 'site_1',
    fileId: null,
    title: 'Quantum <Cloud> Portal',
    slug: 'quantum-cloud',
    faviconEmoji: '🚀',
    navLayout: 'top',
    themeId: 'ocean-modern',
    seoTitle: 'Quantum Cloud',
    seoDescription: 'Unified cloud platform',
    footerText: '© 2027 Quantum Cloud',
    showFooter: true,
    pages: saasPages,
    activePageId: saasPages[0].id,
    isPublished: true,
    publishedAt: new Date().toISOString(),
    historyPast: [],
    historyFuture: [],
    isDirty: false,
    lastSavedAt: null,
    author: 'Tester',
  };

  const singleHtml = conv.SitesConverters.exportStandaloneHtml(sampleSite);
  assert(
    singleHtml.startsWith('<!DOCTYPE html>') &&
      singleHtml.includes('<meta name="viewport"') &&
      singleHtml.includes('Quantum &lt;Cloud&gt; Portal'),
    'Standalone HTML exporter emits responsive viewport meta tag and escapes title HTML'
  );
  assert(
    singleHtml.includes('<svg xmlns="http://www.w3.org/2000/svg"') && singleHtml.includes('<form'),
    'Exported standalone HTML embeds live Master Draw vector SVG and interactive Form markup'
  );

  // 3. Static Multi-Page Deployable ZIP Archive Check
  const zipBlob = await conv.SitesConverters.exportStaticZipBlob(sampleSite);
  const loadedZip = await JSZip.loadAsync(await zipBlob.arrayBuffer());
  assert(Boolean(loadedZip.file('index.html')), 'Static bundle ZIP contains root index.html');
  assert(
    Boolean(loadedZip.file('pricing.html')) && Boolean(loadedZip.file('contact.html')),
    'Static bundle ZIP includes all secondary pages (pricing.html, contact.html)'
  );
  assert(Boolean(loadedZip.file('styles.css')), 'Static bundle ZIP includes external styles.css');
  assert(Boolean(loadedZip.file('sitemap.xml')), 'Static bundle ZIP includes sitemap.xml');
  assert(Boolean(loadedZip.file('site.msite.json')), 'Static bundle ZIP includes .msite source manifest');

  const pricingHtml = await loadedZip.file('pricing.html').async('string');
  assert(
    pricingHtml.includes('<link rel="stylesheet" href="styles.css"') && pricingHtml.includes('<details'),
    'Multi-page HTML links shared stylesheet and emits interactive <details> FAQ accordions'
  );

  // 4. Master Docs Bridge HTML Check
  const briefHtml = conv.SitesConverters.buildDocsBriefHtml(sampleSite);
  assert(briefHtml.includes('<h1>') && briefHtml.includes('/pricing'), 'Master Docs bridge generates structured website brief HTML');
} finally {
  await vite.close();
}

console.log('====================================================');
console.log(`MASTER SITES TESTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
}
