import {
  SlideThemePreset,
  SlideLayoutId,
  SlideItem,
  SlideElement,
  SlidesTemplatePreset,
} from './types';

export const SLIDE_CANVAS_WIDTH = 960;
export const SLIDE_CANVAS_HEIGHT_16_9 = 540;
export const SLIDE_CANVAS_HEIGHT_4_3 = 720;

export const genSlideId = (prefix: string = 'sl') =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export const SLIDE_THEMES: SlideThemePreset[] = [
  {
    id: 'swiss-light',
    name: 'Minimal Swiss Light',
    isDark: false,
    bgColor: '#ffffff',
    bgGradient: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
    surfaceColor: '#f1f5f9',
    titleColor: '#0f172a',
    bodyColor: '#334155',
    mutedColor: '#64748b',
    accentColor: '#2563eb',
    accentSecondary: '#4f46e5',
    fontHeading: 'Inter, system-ui, sans-serif',
    fontBody: 'Inter, system-ui, sans-serif',
  },
  {
    id: 'wps-coral',
    name: 'WPS Coral Keynote',
    isDark: false,
    bgColor: '#fffbf7',
    bgGradient: 'linear-gradient(135deg, #fffbf7 0%, #fff1eb 100%)',
    surfaceColor: '#feeae2',
    titleColor: '#1f2937',
    bodyColor: '#4b5563',
    mutedColor: '#9a3412',
    accentColor: '#d24726',
    accentSecondary: '#f97316',
    fontHeading: 'Poppins, Inter, sans-serif',
    fontBody: 'Inter, system-ui, sans-serif',
  },
  {
    id: 'executive-midnight',
    name: 'Executive Midnight',
    isDark: true,
    bgColor: '#0f172a',
    bgGradient: 'linear-gradient(135deg, #0b1120 0%, #1e293b 100%)',
    surfaceColor: '#1e293b',
    titleColor: '#f8fafc',
    bodyColor: '#cbd5e1',
    mutedColor: '#94a3b8',
    accentColor: '#38bdf8',
    accentSecondary: '#6366f1',
    fontHeading: 'Montserrat, Inter, sans-serif',
    fontBody: 'Inter, system-ui, sans-serif',
  },
  {
    id: 'obsidian-violet',
    name: 'Obsidian AI Glow',
    isDark: true,
    bgColor: '#09090b',
    bgGradient: 'linear-gradient(135deg, #09090b 0%, #1e1b4b 55%, #09090b 100%)',
    surfaceColor: '#18181b',
    titleColor: '#fafafa',
    bodyColor: '#d4d4d8',
    mutedColor: '#a1a1aa',
    accentColor: '#a855f7',
    accentSecondary: '#06b6d4',
    fontHeading: 'Poppins, Inter, sans-serif',
    fontBody: 'Inter, system-ui, sans-serif',
  },
  {
    id: 'emerald-ventures',
    name: 'Emerald Ventures',
    isDark: true,
    bgColor: '#052e2b',
    bgGradient: 'linear-gradient(135deg, #042f2e 0%, #064e3b 100%)',
    surfaceColor: '#065f46',
    titleColor: '#ecfdf5',
    bodyColor: '#d1fae5',
    mutedColor: '#6ee7b7',
    accentColor: '#34d399',
    accentSecondary: '#f59e0b',
    fontHeading: 'Inter, system-ui, sans-serif',
    fontBody: 'Inter, system-ui, sans-serif',
  },
  {
    id: 'warm-parchment',
    name: 'Warm Parchment Academic',
    isDark: false,
    bgColor: '#faf6ee',
    bgGradient: 'linear-gradient(135deg, #faf6ee 0%, #f3eadb 100%)',
    surfaceColor: '#eee2ce',
    titleColor: '#292524',
    bodyColor: '#44403c',
    mutedColor: '#78716c',
    accentColor: '#b45309',
    accentSecondary: '#1d4ed8',
    fontHeading: 'Georgia, Cambria, serif',
    fontBody: 'Inter, system-ui, sans-serif',
  },
];

export const getSlideThemeById = (themeId?: string): SlideThemePreset =>
  SLIDE_THEMES.find((t) => t.id === themeId) || SLIDE_THEMES[0];

export const SLIDE_LAYOUT_CATALOG: Array<{
  id: SlideLayoutId;
  label: string;
  description: string;
}> = [
  { id: 'title', label: 'Title Slide', description: 'Hero presentation title and subtitle' },
  { id: 'title-content', label: 'Title & Content', description: 'Header title with structured content area' },
  { id: 'section-header', label: 'Section Header', description: 'Clean chapter divider with accent bar' },
  { id: 'two-content', label: 'Two Content', description: 'Side-by-side dual text/media columns' },
  { id: 'comparison', label: 'Comparison', description: 'Dual titled cards for feature contrast' },
  { id: 'kpi-showcase', label: 'KPI Metrics', description: 'Three bold impact cards with summary' },
  { id: 'title-only', label: 'Title Only', description: 'Top heading with open stage' },
  { id: 'quote', label: 'Quote / Statement', description: 'Centered high-impact quotation' },
  { id: 'blank', label: 'Blank', description: 'Empty canvas ready for freeform design' },
];

export function createSlideFromLayout(
  layout: SlideLayoutId,
  theme: SlideThemePreset = SLIDE_THEMES[0],
  slideIndex: number = 1
): SlideItem {
  const slideId = genSlideId('slide');
  const bg = {
    mode: 'theme' as const,
    color: theme.bgColor,
    gradient: theme.bgGradient,
    pattern: 'none' as const,
  };

  const makeEl = (partial: Partial<SlideElement> & Pick<SlideElement, 'type' | 'x' | 'y' | 'width' | 'height'>): SlideElement => ({
    id: genSlideId('el'),
    rotation: 0,
    zIndex: 1,
    style: {
      fontFamily: theme.fontBody,
      color: theme.bodyColor,
      fontSize: 18,
      textAlign: 'left',
      verticalAlign: 'top',
      lineHeight: 1.4,
      padding: 10,
      opacity: 1,
    },
    animation: 'none',
    animationDuration: 0.5,
    ...partial,
  });

  let elements: SlideElement[] = [];
  let title = `Slide ${slideIndex}`;

  switch (layout) {
    case 'title': {
      title = 'Presentation Title';
      elements = [
        makeEl({
          type: 'shape',
          shapeKind: 'pill',
          x: 340,
          y: 120,
          width: 280,
          height: 36,
          zIndex: 1,
          text: 'MASTER CLOUD PRESENTATION',
          style: {
            backgroundColor: theme.accentColor,
            color: '#ffffff',
            fontSize: 12,
            fontWeight: 'bold',
            textAlign: 'center',
            verticalAlign: 'middle',
            borderRadius: 999,
            padding: 6,
          },
        }),
        makeEl({
          type: 'text',
          x: 90,
          y: 180,
          width: 780,
          height: 110,
          zIndex: 2,
          text: 'Click to add presentation title',
          style: {
            fontFamily: theme.fontHeading,
            fontSize: 48,
            fontWeight: 'extrabold',
            color: theme.titleColor,
            textAlign: 'center',
            verticalAlign: 'middle',
            lineHeight: 1.15,
            padding: 8,
          },
        }),
        makeEl({
          type: 'text',
          x: 160,
          y: 306,
          width: 640,
          height: 70,
          zIndex: 3,
          text: 'Click to add subtitle, presenter name, and key date',
          style: {
            fontFamily: theme.fontBody,
            fontSize: 20,
            color: theme.mutedColor,
            textAlign: 'center',
            verticalAlign: 'top',
            lineHeight: 1.4,
          },
        }),
        makeEl({
          type: 'shape',
          shapeKind: 'rectangle',
          x: 410,
          y: 394,
          width: 140,
          height: 5,
          zIndex: 4,
          style: {
            backgroundColor: theme.accentColor,
            borderRadius: 4,
            padding: 0,
          },
        }),
      ];
      break;
    }

    case 'title-content': {
      title = 'Key Discussion Points';
      elements = [
        makeEl({
          type: 'text',
          x: 60,
          y: 42,
          width: 840,
          height: 64,
          zIndex: 1,
          text: 'Click to add slide title',
          style: {
            fontFamily: theme.fontHeading,
            fontSize: 34,
            fontWeight: 'bold',
            color: theme.titleColor,
            textAlign: 'left',
            verticalAlign: 'middle',
          },
        }),
        makeEl({
          type: 'shape',
          shapeKind: 'rectangle',
          x: 60,
          y: 110,
          width: 110,
          height: 4,
          zIndex: 2,
          style: { backgroundColor: theme.accentColor, borderRadius: 2, padding: 0 },
        }),
        makeEl({
          type: 'text',
          x: 60,
          y: 136,
          width: 840,
          height: 340,
          zIndex: 3,
          text: '• First primary point or strategic insight\n• Second supporting objective with measurable outcome\n• Key milestone, resource plan, or customer highlight\n• Summary takeaway and immediate next action',
          style: {
            fontFamily: theme.fontBody,
            fontSize: 21,
            color: theme.bodyColor,
            textAlign: 'left',
            verticalAlign: 'top',
            lineHeight: 1.65,
            backgroundColor: theme.surfaceColor,
            borderRadius: 12,
            padding: 24,
          },
        }),
      ];
      break;
    }

    case 'section-header': {
      title = 'Section Divider';
      elements = [
        makeEl({
          type: 'shape',
          shapeKind: 'rectangle',
          x: 80,
          y: 175,
          width: 10,
          height: 190,
          zIndex: 1,
          style: { backgroundColor: theme.accentColor, borderRadius: 6, padding: 0 },
        }),
        makeEl({
          type: 'text',
          x: 112,
          y: 175,
          width: 740,
          height: 44,
          zIndex: 2,
          text: `SECTION 0${slideIndex}`,
          style: {
            fontFamily: theme.fontBody,
            fontSize: 15,
            fontWeight: 'bold',
            color: theme.accentColor,
            textAlign: 'left',
            verticalAlign: 'middle',
          },
        }),
        makeEl({
          type: 'text',
          x: 112,
          y: 222,
          width: 740,
          height: 90,
          zIndex: 3,
          text: 'Section Headline',
          style: {
            fontFamily: theme.fontHeading,
            fontSize: 44,
            fontWeight: 'extrabold',
            color: theme.titleColor,
            textAlign: 'left',
            verticalAlign: 'middle',
          },
        }),
        makeEl({
          type: 'text',
          x: 112,
          y: 314,
          width: 700,
          height: 55,
          zIndex: 4,
          text: 'Concise subtitle summarizing what the audience will explore next.',
          style: {
            fontFamily: theme.fontBody,
            fontSize: 19,
            color: theme.mutedColor,
            textAlign: 'left',
          },
        }),
      ];
      break;
    }

    case 'two-content': {
      title = 'Dual Column Layout';
      elements = [
        makeEl({
          type: 'text',
          x: 60,
          y: 40,
          width: 840,
          height: 60,
          zIndex: 1,
          text: 'Two-Column Strategic Overview',
          style: {
            fontFamily: theme.fontHeading,
            fontSize: 32,
            fontWeight: 'bold',
            color: theme.titleColor,
            verticalAlign: 'middle',
          },
        }),
        makeEl({
          type: 'text',
          x: 60,
          y: 122,
          width: 405,
          height: 356,
          zIndex: 2,
          text: 'Left Column Focus\n\n• Core workflow architecture\n• Customer pain point solved\n• Operational cost savings',
          style: {
            fontFamily: theme.fontBody,
            fontSize: 19,
            color: theme.bodyColor,
            backgroundColor: theme.surfaceColor,
            borderRadius: 12,
            padding: 22,
            lineHeight: 1.55,
          },
        }),
        makeEl({
          type: 'text',
          x: 495,
          y: 122,
          width: 405,
          height: 356,
          zIndex: 3,
          text: 'Right Column Focus\n\n• Execution roadmap & KPIs\n• Technical differentiation\n• Launch timeline & owners',
          style: {
            fontFamily: theme.fontBody,
            fontSize: 19,
            color: theme.bodyColor,
            backgroundColor: theme.surfaceColor,
            borderRadius: 12,
            padding: 22,
            lineHeight: 1.55,
          },
        }),
      ];
      break;
    }

    case 'comparison': {
      title = 'Solution Comparison';
      elements = [
        makeEl({
          type: 'text',
          x: 60,
          y: 36,
          width: 840,
          height: 58,
          zIndex: 1,
          text: 'Comparison Matrix',
          style: {
            fontFamily: theme.fontHeading,
            fontSize: 32,
            fontWeight: 'bold',
            color: theme.titleColor,
            verticalAlign: 'middle',
          },
        }),
        makeEl({
          type: 'shape',
          shapeKind: 'rounded-rect',
          x: 60,
          y: 112,
          width: 405,
          height: 46,
          zIndex: 2,
          text: 'Legacy Approach',
          style: {
            backgroundColor: theme.surfaceColor,
            borderColor: theme.mutedColor,
            borderWidth: 1,
            borderRadius: 10,
            color: theme.titleColor,
            fontWeight: 'bold',
            fontSize: 17,
            textAlign: 'center',
            verticalAlign: 'middle',
          },
        }),
        makeEl({
          type: 'shape',
          shapeKind: 'rounded-rect',
          x: 495,
          y: 112,
          width: 405,
          height: 46,
          zIndex: 3,
          text: 'Master Cloud Platform',
          style: {
            backgroundColor: theme.accentColor,
            borderRadius: 10,
            color: '#ffffff',
            fontWeight: 'bold',
            fontSize: 17,
            textAlign: 'center',
            verticalAlign: 'middle',
          },
        }),
        makeEl({
          type: 'text',
          x: 60,
          y: 170,
          width: 405,
          height: 310,
          zIndex: 4,
          text: '• Fragmented desktop tooling\n• Slow manual file handoffs\n• Limited cloud backup coverage',
          style: {
            fontSize: 18,
            color: theme.bodyColor,
            backgroundColor: theme.surfaceColor,
            borderRadius: 10,
            padding: 20,
            lineHeight: 1.6,
          },
        }),
        makeEl({
          type: 'text',
          x: 495,
          y: 170,
          width: 405,
          height: 310,
          zIndex: 5,
          text: '• Unified native Web & Desktop studio\n• Instant AI synthesis & sync\n• Zero-loss OpenXML compatibility',
          style: {
            fontSize: 18,
            color: theme.bodyColor,
            backgroundColor: theme.surfaceColor,
            borderColor: theme.accentColor,
            borderWidth: 2,
            borderRadius: 10,
            padding: 20,
            lineHeight: 1.6,
          },
        }),
      ];
      break;
    }

    case 'kpi-showcase': {
      title = 'Key Metrics';
      elements = [
        makeEl({
          type: 'text',
          x: 60,
          y: 38,
          width: 840,
          height: 58,
          zIndex: 1,
          text: 'Traction & Key Performance Indicators',
          style: {
            fontFamily: theme.fontHeading,
            fontSize: 32,
            fontWeight: 'bold',
            color: theme.titleColor,
            verticalAlign: 'middle',
          },
        }),
        makeEl({
          type: 'shape',
          shapeKind: 'rounded-rect',
          x: 60,
          y: 126,
          width: 260,
          height: 200,
          zIndex: 2,
          text: '99.99%\nPlatform Uptime\nAcross 18 Global Regions',
          style: {
            backgroundColor: theme.surfaceColor,
            borderColor: theme.accentColor,
            borderWidth: 2,
            borderRadius: 16,
            color: theme.titleColor,
            fontSize: 24,
            fontWeight: 'bold',
            textAlign: 'center',
            verticalAlign: 'middle',
            lineHeight: 1.5,
            padding: 18,
          },
        }),
        makeEl({
          type: 'shape',
          shapeKind: 'rounded-rect',
          x: 350,
          y: 126,
          width: 260,
          height: 200,
          zIndex: 3,
          text: '3.4x\nWorkflow Speedup\nAI-Assisted Authoring',
          style: {
            backgroundColor: theme.surfaceColor,
            borderColor: theme.accentSecondary,
            borderWidth: 2,
            borderRadius: 16,
            color: theme.titleColor,
            fontSize: 24,
            fontWeight: 'bold',
            textAlign: 'center',
            verticalAlign: 'middle',
            lineHeight: 1.5,
            padding: 18,
          },
        }),
        makeEl({
          type: 'shape',
          shapeKind: 'rounded-rect',
          x: 640,
          y: 126,
          width: 260,
          height: 200,
          zIndex: 4,
          text: '420K+\nActive Workspaces\nEnterprise Adoption',
          style: {
            backgroundColor: theme.surfaceColor,
            borderColor: theme.accentColor,
            borderWidth: 2,
            borderRadius: 16,
            color: theme.titleColor,
            fontSize: 24,
            fontWeight: 'bold',
            textAlign: 'center',
            verticalAlign: 'middle',
            lineHeight: 1.5,
            padding: 18,
          },
        }),
        makeEl({
          type: 'text',
          x: 60,
          y: 354,
          width: 840,
          height: 110,
          zIndex: 5,
          text: 'Executive Takeaway: Sustained QoQ growth driven by unified desktop-class authoring and sub-second synchronization.',
          style: {
            fontSize: 17,
            color: theme.bodyColor,
            backgroundColor: theme.surfaceColor,
            borderRadius: 10,
            padding: 18,
            verticalAlign: 'middle',
          },
        }),
      ];
      break;
    }

    case 'title-only': {
      title = 'Title Slide';
      elements = [
        makeEl({
          type: 'text',
          x: 60,
          y: 38,
          width: 840,
          height: 64,
          zIndex: 1,
          text: 'Click to add slide title',
          style: {
            fontFamily: theme.fontHeading,
            fontSize: 34,
            fontWeight: 'bold',
            color: theme.titleColor,
            verticalAlign: 'middle',
          },
        }),
      ];
      break;
    }

    case 'quote': {
      title = 'Executive Quote';
      elements = [
        makeEl({
          type: 'text',
          x: 110,
          y: 135,
          width: 740,
          height: 190,
          zIndex: 1,
          text: '“Simplicity is about subtracting the obvious and adding the meaningful.”',
          style: {
            fontFamily: theme.fontHeading,
            fontSize: 34,
            fontWeight: 'bold',
            fontStyle: 'italic',
            color: theme.titleColor,
            textAlign: 'center',
            verticalAlign: 'middle',
            lineHeight: 1.35,
          },
        }),
        makeEl({
          type: 'text',
          x: 240,
          y: 344,
          width: 480,
          height: 44,
          zIndex: 2,
          text: '— Design Principle • Master Studio',
          style: {
            fontSize: 16,
            fontWeight: 'semibold',
            color: theme.accentColor,
            textAlign: 'center',
            verticalAlign: 'middle',
          },
        }),
      ];
      break;
    }

    case 'blank':
    default:
      title = `Blank Slide ${slideIndex}`;
      elements = [];
      break;
  }

  return {
    id: slideId,
    title,
    layout,
    background: bg,
    elements,
    notes: '',
    hidden: false,
    transition: { type: 'fade', durationSec: 0.4 },
  };
}

export const SLIDE_TEMPLATES: SlidesTemplatePreset[] = [
  {
    id: 'series-a-pitch',
    name: 'Venture Pitch Deck (WPS Coral)',
    category: 'Startup',
    description: 'High-conviction 5-slide investor pitch with Hero, Problem, KPIs, Bar Chart, and Closing.',
    themeId: 'wps-coral',
    accent: '#d24726',
    buildSlides: (title = 'Master Cloud: Future of Work', author = 'Founder & CEO') => {
      const theme = getSlideThemeById('wps-coral');
      const s1 = createSlideFromLayout('title', theme, 1);
      s1.elements[1].text = title;
      s1.elements[2].text = `Series A Executive Deck  •  Presented by ${author}`;
      s1.notes = 'Open with our core thesis: desktop-class creative suites rebuilt natively for cloud collaboration.';

      const s2 = createSlideFromLayout('kpi-showcase', theme, 2);
      s2.title = 'Market Traction';
      s2.transition = { type: 'push-left', durationSec: 0.5 };
      s2.notes = 'Highlight the 3.4x productivity lift measured across pilot enterprise teams.';

      const s3 = createSlideFromLayout('title-only', theme, 3);
      s3.title = 'Annual ARR Growth';
      s3.elements[0].text = 'Projected ARR Growth Trajectory ($M)';
      s3.elements.push({
        id: genSlideId('chart'),
        type: 'chart',
        chartKind: 'bar',
        chartTitle: 'Quarterly Recurring Revenue ($M)',
        chartData: [
          { label: 'Q1', value: 2.4, color: '#f97316' },
          { label: 'Q2', value: 4.1, color: '#ea580c' },
          { label: 'Q3', value: 6.8, color: '#d24726' },
          { label: 'Q4', value: 11.2, color: '#9a3412' },
        ],
        x: 75,
        y: 120,
        width: 520,
        height: 365,
        zIndex: 2,
        style: {
          backgroundColor: '#ffffff',
          borderColor: '#fed7aa',
          borderWidth: 1,
          borderRadius: 14,
          padding: 16,
          shadow: 'md',
        },
        animation: 'fly-up',
        animationDuration: 0.6,
        animationOrder: 1,
      });
      s3.elements.push({
        id: genSlideId('el'),
        type: 'text',
        x: 620,
        y: 120,
        width: 280,
        height: 365,
        zIndex: 3,
        text: 'Growth Drivers\n\n• 148% Net Dollar Retention\n• Zero-friction PPTX & DOCX fidelity\n• Built-in Master AI orchestration',
        style: {
          backgroundColor: theme.surfaceColor,
          color: theme.titleColor,
          fontSize: 17,
          borderRadius: 14,
          padding: 20,
          lineHeight: 1.55,
        },
        animation: 'fade-in',
        animationDuration: 0.5,
        animationOrder: 2,
      });

      const s4 = createSlideFromLayout('comparison', theme, 4);
      s4.transition = { type: 'slide-up', durationSec: 0.5 };

      const s5 = createSlideFromLayout('quote', theme, 5);
      s5.title = 'Closing Vision';
      s5.elements[0].text = '“Thank You — Let’s Build the Next Decade of Intelligent Productivity Together.”';
      s5.elements[1].text = `${author}  •  contact@mastercloud.io`;
      s5.transition = { type: 'zoom-in', durationSec: 0.5 };

      return [s1, s2, s3, s4, s5];
    },
  },
  {
    id: 'ai-keynote',
    name: 'AI Keynote (Obsidian Dark)',
    category: 'Keynote',
    description: 'Dramatic dark-mode product launch deck with live Donut share chart and feature cards.',
    themeId: 'obsidian-violet',
    accent: '#a855f7',
    buildSlides: (title = 'Master Extreme AI Suite', author = 'Product Engineering') => {
      const theme = getSlideThemeById('obsidian-violet');
      const s1 = createSlideFromLayout('title', theme, 1);
      s1.elements[0].text = 'PRODUCT KEYNOTE 2026';
      s1.elements[1].text = title;
      s1.elements[2].text = `Next-Generation Autonomous Cloud  •  ${author}`;

      const s2 = createSlideFromLayout('title-only', theme, 2);
      s2.title = 'Workload Distribution';
      s2.elements[0].text = 'Compute & Inference Allocation';
      s2.elements.push({
        id: genSlideId('chart'),
        type: 'chart',
        chartKind: 'donut',
        chartTitle: 'Cluster Share (%)',
        chartData: [
          { label: 'Reasoning', value: 44, color: '#a855f7' },
          { label: 'Vision', value: 26, color: '#06b6d4' },
          { label: 'Audio', value: 18, color: '#ec4899' },
          { label: 'Storage', value: 12, color: '#10b981' },
        ],
        x: 65,
        y: 120,
        width: 440,
        height: 365,
        zIndex: 2,
        style: {
          backgroundColor: '#18181b',
          borderColor: '#3f3f46',
          borderWidth: 1,
          borderRadius: 16,
          padding: 16,
          color: '#fafafa',
        },
        animation: 'zoom-pop',
        animationOrder: 1,
      });
      s2.elements.push({
        id: genSlideId('tbl'),
        type: 'table',
        tableData: [
          ['Engine Module', 'Latency P99', 'Throughput'],
          ['Quantum Edge', '14 ms', '98k req/s'],
          ['Context Core', '22 ms', '64k req/s'],
          ['Slide Render', '8 ms', '120 FPS'],
        ],
        tableHeaderBg: '#6d28d9',
        x: 530,
        y: 120,
        width: 370,
        height: 220,
        zIndex: 3,
        style: {
          backgroundColor: '#18181b',
          color: '#f4f4f5',
          borderColor: '#3f3f46',
          borderWidth: 1,
          borderRadius: 12,
          fontSize: 13,
        },
      });

      const s3 = createSlideFromLayout('section-header', theme, 3);
      s3.elements[2].text = 'Live Architecture Demo';
      return [s1, s2, s3];
    },
  },
  {
    id: 'executive-qbr',
    name: 'Quarterly Business Review',
    category: 'Business',
    description: 'Clean Swiss corporate QBR deck with executive KPI summary and action plan.',
    themeId: 'swiss-light',
    accent: '#2563eb',
    buildSlides: (title = 'Q4 Business Review', author = 'Executive Operations') => {
      const theme = getSlideThemeById('swiss-light');
      const s1 = createSlideFromLayout('title', theme, 1);
      s1.elements[1].text = title;
      s1.elements[2].text = `Strategic Performance & 2027 Outlook  •  ${author}`;
      const s2 = createSlideFromLayout('kpi-showcase', theme, 2);
      const s3 = createSlideFromLayout('two-content', theme, 3);
      return [s1, s2, s3];
    },
  },
  {
    id: 'blank-deck',
    name: 'Blank Presentation',
    category: 'Minimal',
    description: 'Start cleanly with a crisp Swiss Light title slide ready for custom layout.',
    themeId: 'swiss-light',
    accent: '#2563eb',
    buildSlides: (title = 'Untitled Presentation', author = 'Master Cloud User') => {
      const theme = getSlideThemeById('swiss-light');
      const s1 = createSlideFromLayout('title', theme, 1);
      s1.elements[1].text = title;
      s1.elements[2].text = `Created with Master Slides  •  ${author}`;
      return [s1];
    },
  },
];
