import {
  DrawElement,
  DrawElementStyle,
  DrawPageTab,
  DrawTemplateDefinition,
  DrawThemePalette,
} from './types';

let drawIdCounter = 1;
export function genDrawId(prefix: string = 'draw'): string {
  drawIdCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${drawIdCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

export const DRAW_THEMES: DrawThemePalette[] = [
  {
    id: 'rose-studio',
    name: 'Rose & Indigo Studio',
    canvasBg: '#ffffff',
    gridColor: '#e2e8f0',
    primaryFill: '#fdf2f8',
    primaryStroke: '#db2777',
    secondaryFill: '#eff6ff',
    secondaryStroke: '#2563eb',
    accentFill: '#f0fdf4',
    accentStroke: '#16a34a',
    textColor: '#0f172a',
    connectorStroke: '#475569',
    stickyFills: ['#fef08a', '#fed7aa', '#fbcfe8', '#bfdbfe', '#bbf7d0'],
    swatches: ['#fdf2f8', '#eff6ff', '#f0fdf4', '#fef3c7', '#f3e8ff', '#f1f5f9', '#db2777', '#2563eb'],
  },
  {
    id: 'excalidraw-pastel',
    name: 'Excalidraw Sketch Pastel',
    canvasBg: '#fffef9',
    gridColor: '#e7e5e4',
    primaryFill: '#ffe4e6',
    primaryStroke: '#be123c',
    secondaryFill: '#e0f2fe',
    secondaryStroke: '#0369a1',
    accentFill: '#fef9c3',
    accentStroke: '#a16207',
    textColor: '#1c1917',
    connectorStroke: '#292524',
    stickyFills: ['#fef08a', '#bae6fd', '#fecdd3', '#d9f99d'],
    swatches: ['#ffe4e6', '#e0f2fe', '#fef9c3', '#dcfce7', '#ede9fe', '#f5f5f4', '#1c1917', '#be123c'],
  },
  {
    id: 'cloud-blueprint',
    name: 'Cloud Architecture Blueprint',
    canvasBg: '#0b172a',
    gridColor: '#1e3a5f',
    primaryFill: '#172554',
    primaryStroke: '#60a5fa',
    secondaryFill: '#1e1b4b',
    secondaryStroke: '#a78bfa',
    accentFill: '#064e3b',
    accentStroke: '#34d399',
    textColor: '#f8fafc',
    connectorStroke: '#93c5fd',
    stickyFills: ['#fde047', '#fdba74', '#f9a8d4', '#93c5fd'],
    swatches: ['#172554', '#1e1b4b', '#064e3b', '#4c1d95', '#0f172a', '#60a5fa', '#34d399', '#f472b6'],
  },
  {
    id: 'nordic-slate',
    name: 'Nordic Clean CAD',
    canvasBg: '#f8fafc',
    gridColor: '#cbd5e1',
    primaryFill: '#ffffff',
    primaryStroke: '#334155',
    secondaryFill: '#f1f5f9',
    secondaryStroke: '#475569',
    accentFill: '#ecfeff',
    accentStroke: '#0891b2',
    textColor: '#0f172a',
    connectorStroke: '#334155',
    stickyFills: ['#fef08a', '#fed7aa', '#cffafe', '#e2e8f0'],
    swatches: ['#ffffff', '#f1f5f9', '#ecfeff', '#fef2f2', '#eef2ff', '#334155', '#0891b2', '#0f172a'],
  },
  {
    id: 'neon-cyber',
    name: 'Obsidian Neon Wire',
    canvasBg: '#09090b',
    gridColor: '#27272a',
    primaryFill: '#18181b',
    primaryStroke: '#ec4899',
    secondaryFill: '#18181b',
    secondaryStroke: '#22d3ee',
    accentFill: '#18181b',
    accentStroke: '#a855f7',
    textColor: '#fafafa',
    connectorStroke: '#ec4899',
    stickyFills: ['#fde047', '#f472b6', '#67e8f9', '#c084fc'],
    swatches: ['#18181b', '#27272a', '#ec4899', '#22d3ee', '#a855f7', '#10b981', '#f59e0b', '#fafafa'],
  },
];

export function getDrawThemeById(themeId?: string): DrawThemePalette {
  return DRAW_THEMES.find((t) => t.id === themeId) || DRAW_THEMES[0];
}

export function createDefaultStyle(overrides?: Partial<DrawElementStyle>): DrawElementStyle {
  return {
    fill: '#fdf2f8',
    stroke: '#db2777',
    strokeWidth: 2,
    strokeStyle: 'solid',
    opacity: 1,
    roughness: 0,
    shadow: true,
    borderRadius: 12,
    fontSize: 13,
    fontWeight: 'semibold',
    fontFamily: 'sans',
    textAlign: 'center',
    textColor: '#0f172a',
    ...overrides,
  };
}

function node(
  id: string,
  type: DrawElement['type'],
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  zIndex: number,
  style?: Partial<DrawElementStyle>
): DrawElement {
  return {
    id,
    type,
    name: text || type,
    x,
    y,
    width,
    height,
    rotation: 0,
    zIndex,
    text,
    style: createDefaultStyle(style),
  };
}

function link(
  id: string,
  fromId: string,
  toId: string,
  text: string,
  zIndex: number,
  options?: {
    fromAnchor?: DrawElement['fromAnchor'];
    toAnchor?: DrawElement['toAnchor'];
    routing?: DrawElement['routing'];
    dashed?: boolean;
    stroke?: string;
  }
): DrawElement {
  return {
    id,
    type: 'connector',
    name: text || 'Connector',
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    rotation: 0,
    zIndex,
    text,
    fromId,
    fromAnchor: options?.fromAnchor || 'auto',
    toId,
    toAnchor: options?.toAnchor || 'auto',
    routing: options?.routing || 'orthogonal',
    startMarker: 'none',
    endMarker: 'arrow',
    style: createDefaultStyle({
      fill: 'transparent',
      stroke: options?.stroke || '#475569',
      strokeWidth: 2,
      strokeStyle: options?.dashed ? 'dashed' : 'solid',
      shadow: false,
      fontSize: 11,
      textColor: '#334155',
    }),
  };
}

export const DRAW_TEMPLATES: DrawTemplateDefinition[] = [
  {
    id: 'cloud-architecture',
    name: 'Cloud Microservices Architecture',
    category: 'Architecture',
    description: 'Production distributed system blueprint with CDN edge, API Gateway, microservices, DB & cache clusters.',
    accent: '#ec4899',
    themeId: 'rose-studio',
    renderStyle: 'crisp',
    buildPages: (customTitle) => {
      const p1Id = genDrawId('page');
      const frameVpc = node(
        'arch_vpc',
        'frame',
        330,
        75,
        720,
        460,
        'Master Cloud Production VPC (ap-southeast-1)',
        1,
        {
          fill: '#f8fafc',
          stroke: '#94a3b8',
          strokeStyle: 'dashed',
          strokeWidth: 2,
          shadow: false,
          textAlign: 'left',
          textColor: '#475569',
          fontSize: 12,
        }
      );

      const client = node('arch_client', 'actor', 80, 235, 84, 110, 'Web / Mobile\nUsers', 2, {
        fill: 'transparent',
        stroke: '#db2777',
        strokeWidth: 2.2,
        shadow: false,
      });

      const cdn = node('arch_cdn', 'cloud', 195, 240, 118, 92, 'Edge CDN\n& WAF', 3, {
        fill: '#fdf2f8',
        stroke: '#db2777',
      });

      const gateway = node('arch_gw', 'hexagon', 370, 244, 152, 86, 'API Gateway\nRate Limiter', 4, {
        fill: '#f3e8ff',
        stroke: '#7c3aed',
      });

      const authSvc = node('arch_auth', 'rounded-rect', 595, 130, 168, 76, 'Auth & Zero-Trust\nJWT Service', 5, {
        fill: '#eff6ff',
        stroke: '#2563eb',
      });

      const coreSvc = node('arch_core', 'rounded-rect', 595, 250, 168, 78, 'Core Storage Engine\nSync & Streams', 6, {
        fill: '#eff6ff',
        stroke: '#2563eb',
      });

      const aiSvc = node('arch_ai', 'rounded-rect', 595, 372, 168, 78, 'Master AI Mesh\nInference Pool', 7, {
        fill: '#fdf2f8',
        stroke: '#ec4899',
      });

      const postgres = node('arch_pg', 'cylinder', 845, 130, 154, 92, 'PostgreSQL\nPrimary Cluster', 8, {
        fill: '#ecfdf5',
        stroke: '#059669',
      });

      const redis = node('arch_redis', 'cylinder', 845, 252, 154, 86, 'Redis In-Memory\nEdge Cache', 9, {
        fill: '#fef2f2',
        stroke: '#dc2626',
      });

      const objectStore = node('arch_s3', 'cloud', 845, 366, 164, 96, 'Distributed S3\nBlob Storage', 10, {
        fill: '#fffbeb',
        stroke: '#d97706',
      });

      const sticky = node('arch_note', 'sticky', 85, 92, 195, 108, 'SLA Target: 99.99%\nLatency p95 < 42ms\nMulti-AZ Auto Failover', 11, {
        fill: '#fef08a',
        stroke: '#eab308',
        fontFamily: 'hand',
        textAlign: 'left',
        fontSize: 12,
      });

      const heading = node('arch_title', 'text', 340, 22, 520, 36, customTitle || 'Master Cloud Distributed System Architecture', 12, {
        fill: 'transparent',
        stroke: 'transparent',
        shadow: false,
        fontSize: 19,
        fontWeight: 'bold',
        textAlign: 'left',
        textColor: '#0f172a',
      });

      const connectors = [
        link('c_user_cdn', 'arch_client', 'arch_cdn', 'HTTPS', 13, { fromAnchor: 'right', toAnchor: 'left', stroke: '#db2777' }),
        link('c_cdn_gw', 'arch_cdn', 'arch_gw', 'TLS 1.3', 14, { fromAnchor: 'right', toAnchor: 'left', stroke: '#db2777' }),
        link('c_gw_auth', 'arch_gw', 'arch_auth', 'Verify', 15, { fromAnchor: 'top', toAnchor: 'left' }),
        link('c_gw_core', 'arch_gw', 'arch_core', 'gRPC', 16, { fromAnchor: 'right', toAnchor: 'left' }),
        link('c_gw_ai', 'arch_gw', 'arch_ai', 'Stream', 17, { fromAnchor: 'bottom', toAnchor: 'left' }),
        link('c_auth_pg', 'arch_auth', 'arch_pg', 'SQL', 18, { fromAnchor: 'right', toAnchor: 'left' }),
        link('c_core_redis', 'arch_core', 'arch_redis', 'Cache', 19, { fromAnchor: 'right', toAnchor: 'left', dashed: true }),
        link('c_core_s3', 'arch_core', 'arch_s3', 'Chunks', 20, { fromAnchor: 'bottom', toAnchor: 'left' }),
        link('c_ai_redis', 'arch_ai', 'arch_redis', 'Tokens', 21, { fromAnchor: 'right', toAnchor: 'bottom', dashed: true }),
      ];

      const p2Elements: DrawElement[] = [
        node('seq_user', 'rounded-rect', 120, 140, 150, 68, '1. Client App', 1, { fill: '#fdf2f8', stroke: '#db2777' }),
        node('seq_gw', 'rounded-rect', 360, 140, 160, 68, '2. Upload Presigner', 2, { fill: '#eff6ff', stroke: '#2563eb' }),
        node('seq_worker', 'cylinder', 620, 134, 155, 82, '3. Edge Chunk Vault', 3, { fill: '#ecfdf5', stroke: '#059669' }),
        link('seq_c1', 'seq_user', 'seq_gw', 'POST /sign', 4, { fromAnchor: 'right', toAnchor: 'left' }),
        link('seq_c2', 'seq_gw', 'seq_worker', 'SHA-256 Commit', 5, { fromAnchor: 'right', toAnchor: 'left' }),
      ];

      return [
        {
          id: p1Id,
          name: 'System Topology',
          elements: [frameVpc, client, cdn, gateway, authSvc, coreSvc, aiSvc, postgres, redis, objectStore, sticky, heading, ...connectors],
          backgroundStyle: 'dots',
          backgroundColor: '#ffffff',
          gridSize: 20,
          snapToGrid: true,
          snapToObjects: true,
          renderStyle: 'crisp',
        },
        {
          id: genDrawId('page'),
          name: 'Upload Pipeline',
          elements: p2Elements,
          backgroundStyle: 'grid',
          backgroundColor: '#ffffff',
          gridSize: 20,
          snapToGrid: true,
          snapToObjects: true,
          renderStyle: 'crisp',
        },
      ];
    },
  },
  {
    id: 'saas-flowchart',
    name: 'User Onboarding Flowchart',
    category: 'Flowchart',
    description: 'Decision tree flowchart with conditional branches, database persistence, and success/error paths.',
    accent: '#2563eb',
    themeId: 'rose-studio',
    renderStyle: 'crisp',
    buildPages: (customTitle) => [
      {
        id: genDrawId('page'),
        name: 'Flowchart',
        backgroundStyle: 'grid',
        backgroundColor: '#ffffff',
        gridSize: 20,
        snapToGrid: true,
        snapToObjects: true,
        renderStyle: 'crisp',
        elements: [
          node('fl_title', 'text', 80, 32, 460, 36, customTitle || 'User Registration & Activation Flow', 1, {
            fill: 'transparent',
            stroke: 'transparent',
            shadow: false,
            fontSize: 18,
            fontWeight: 'bold',
            textAlign: 'left',
          }),
          node('fl_start', 'ellipse', 340, 88, 160, 64, 'Start Signup', 2, { fill: '#dcfce7', stroke: '#16a34a' }),
          node('fl_form', 'parallelogram', 330, 198, 180, 70, 'Enter Email &\nWorkspace Info', 3, { fill: '#eff6ff', stroke: '#2563eb' }),
          node('fl_valid', 'diamond', 340, 314, 160, 108, 'Email\nVerified?', 4, { fill: '#fef3c7', stroke: '#d97706' }),
          node('fl_retry', 'rounded-rect', 610, 330, 175, 76, 'Send Magic Link\nReminder', 5, { fill: '#fee2e2', stroke: '#dc2626' }),
          node('fl_db', 'cylinder', 342, 474, 156, 86, 'Provision Tenant\nin PostgreSQL', 6, { fill: '#f3e8ff', stroke: '#7c3aed' }),
          node('fl_done', 'ellipse', 610, 485, 175, 64, 'Launch Studio', 7, { fill: '#fdf2f8', stroke: '#db2777' }),
          link('fl_e1', 'fl_start', 'fl_form', '', 8, { fromAnchor: 'bottom', toAnchor: 'top' }),
          link('fl_e2', 'fl_form', 'fl_valid', 'Submit', 9, { fromAnchor: 'bottom', toAnchor: 'top' }),
          link('fl_e3', 'fl_valid', 'fl_retry', 'No', 10, { fromAnchor: 'right', toAnchor: 'left', stroke: '#dc2626' }),
          link('fl_e4', 'fl_valid', 'fl_db', 'Yes', 11, { fromAnchor: 'bottom', toAnchor: 'top', stroke: '#16a34a' }),
          link('fl_e5', 'fl_db', 'fl_done', 'Ready', 12, { fromAnchor: 'right', toAnchor: 'left', stroke: '#db2777' }),
        ],
      },
    ],
  },
  {
    id: 'mind-map',
    name: 'Product Strategy Mind Map',
    category: 'Brainstorm',
    description: 'Hand-drawn Excalidraw-inspired radial mind map with organic curved connectors and sticky notes.',
    accent: '#9333ea',
    themeId: 'excalidraw-pastel',
    renderStyle: 'sketch',
    buildPages: (customTitle) => [
      {
        id: genDrawId('page'),
        name: 'Product Map',
        backgroundStyle: 'dots',
        backgroundColor: '#fffef9',
        gridSize: 20,
        snapToGrid: true,
        snapToObjects: true,
        renderStyle: 'sketch',
        elements: [
          node('mm_center', 'ellipse', 390, 235, 200, 108, customTitle || 'Master Cloud\n2027 Roadmap', 1, {
            fill: '#ffe4e6',
            stroke: '#be123c',
            strokeWidth: 2.5,
            roughness: 1.5,
            fontFamily: 'hand',
            fontSize: 16,
          }),
          node('mm_b1', 'rounded-rect', 100, 105, 178, 72, 'Master Draw Engine\nConnectors + Roughness', 2, {
            fill: '#e0f2fe',
            stroke: '#0369a1',
            roughness: 1.4,
            fontFamily: 'hand',
          }),
          node('mm_b2', 'rounded-rect', 100, 390, 178, 72, 'AI Agent Automation\nContext + Docs Bridge', 3, {
            fill: '#fef9c3',
            stroke: '#a16207',
            roughness: 1.4,
            fontFamily: 'hand',
          }),
          node('mm_b3', 'rounded-rect', 705, 105, 178, 72, 'Zero-Latency Sync\nEdge Cache + WebDAV', 4, {
            fill: '#dcfce7',
            stroke: '#15803d',
            roughness: 1.4,
            fontFamily: 'hand',
          }),
          node('mm_b4', 'sticky', 705, 372, 188, 106, 'Next Sprint Priority:\n- Multi-select align\n- SVG + PNG 2x export\n- Docs/Slides insert', 5, {
            fill: '#fef08a',
            stroke: '#ca8a04',
            fontFamily: 'hand',
            textAlign: 'left',
            fontSize: 12,
          }),
          link('mm_l1', 'mm_center', 'mm_b1', 'Vector', 6, { routing: 'curved', stroke: '#0369a1', fromAnchor: 'left', toAnchor: 'right' }),
          link('mm_l2', 'mm_center', 'mm_b2', 'AI', 7, { routing: 'curved', stroke: '#a16207', fromAnchor: 'left', toAnchor: 'right' }),
          link('mm_l3', 'mm_center', 'mm_b3', 'Infra', 8, { routing: 'curved', stroke: '#15803d', fromAnchor: 'right', toAnchor: 'left' }),
          link('mm_l4', 'mm_center', 'mm_b4', 'Focus', 9, { routing: 'curved', stroke: '#ca8a04', fromAnchor: 'right', toAnchor: 'left', dashed: true }),
        ],
      },
    ],
  },
  {
    id: 'ui-wireframe',
    name: 'Web App UI Wireframe',
    category: 'Wireframe',
    description: 'Low-fidelity desktop interface frame with sidebar, metric cards, and UX callout notes.',
    accent: '#0891b2',
    themeId: 'nordic-slate',
    renderStyle: 'crisp',
    buildPages: (customTitle) => [
      {
        id: genDrawId('page'),
        name: 'Dashboard Wireframe',
        backgroundStyle: 'grid',
        backgroundColor: '#f8fafc',
        gridSize: 20,
        snapToGrid: true,
        snapToObjects: true,
        renderStyle: 'crisp',
        elements: [
          node('wf_browser', 'frame', 140, 70, 680, 440, customTitle || 'Desktop App Shell (1440×900)', 1, {
            fill: '#ffffff',
            stroke: '#334155',
            strokeWidth: 2,
            textAlign: 'left',
            fontSize: 12,
          }),
          node('wf_nav', 'rect', 140, 108, 680, 46, 'Top Navigation Bar   ·   Search Workspace   ·   User Avatar', 2, {
            fill: '#f1f5f9',
            stroke: '#cbd5e1',
            shadow: false,
            fontSize: 12,
          }),
          node('wf_side', 'rect', 140, 154, 150, 356, 'Sidebar Nav\n\n• Home\n• My Drive\n• Canvas\n• Shared\n• Settings', 3, {
            fill: '#f8fafc',
            stroke: '#cbd5e1',
            shadow: false,
            textAlign: 'left',
            fontSize: 12,
          }),
          node('wf_kpi1', 'rounded-rect', 316, 178, 148, 86, 'Storage Used\n42.8 GB', 4, { fill: '#ecfeff', stroke: '#0891b2' }),
          node('wf_kpi2', 'rounded-rect', 484, 178, 148, 86, 'Active Syncs\n12 Devices', 5, { fill: '#eff6ff', stroke: '#2563eb' }),
          node('wf_kpi3', 'rounded-rect', 652, 178, 148, 86, 'Shared Links\n84 Files', 6, { fill: '#fdf2f8', stroke: '#db2777' }),
          node('wf_main', 'rounded-rect', 316, 286, 484, 200, 'Main Content Table / Interactive File Grid', 7, {
            fill: '#ffffff',
            stroke: '#94a3b8',
            strokeStyle: 'dashed',
            shadow: false,
          }),
          node('wf_sticky', 'sticky', 860, 160, 185, 118, 'UX Note:\nCollapse sidebar below 768px and switch to bottom dock.', 8, {
            fill: '#fef08a',
            stroke: '#eab308',
            fontFamily: 'hand',
            textAlign: 'left',
            fontSize: 12,
          }),
          link('wf_conn', 'wf_sticky', 'wf_side', 'Responsive', 9, {
            fromAnchor: 'left',
            toAnchor: 'top',
            routing: 'curved',
            dashed: true,
            stroke: '#ca8a04',
          }),
        ],
      },
    ],
  },
  {
    id: 'blank-canvas',
    name: 'Blank Infinite Whiteboard',
    category: 'Blank',
    description: 'Clean infinite vector canvas with snap grid ready for freehand sketching and diagramming.',
    accent: '#64748b',
    themeId: 'rose-studio',
    renderStyle: 'crisp',
    buildPages: () => [
      {
        id: genDrawId('page'),
        name: 'Page 1',
        elements: [],
        backgroundStyle: 'dots',
        backgroundColor: '#ffffff',
        gridSize: 20,
        snapToGrid: true,
        snapToObjects: true,
        renderStyle: 'crisp',
      },
    ],
  },
];
