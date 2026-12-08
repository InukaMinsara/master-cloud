import {
  SitePage,
  SiteSection,
  SiteSectionType,
  SiteTemplateDefinition,
  SiteThemePreset,
} from './types';

let siteIdCounter = 1;
export function genSiteId(prefix: string = 'site'): string {
  siteIdCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${siteIdCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

export const SITE_THEMES: SiteThemePreset[] = [
  {
    id: 'ocean-modern',
    name: 'Ocean Modern Studio',
    isDark: false,
    bgColor: '#ffffff',
    surfaceColor: '#ffffff',
    subtleColor: '#f0f9ff',
    textColor: '#0f172a',
    mutedColor: '#475569',
    primaryColor: '#0891b2',
    accentColor: '#2563eb',
    borderColor: '#e2e8f0',
    fontHeading: 'Inter, system-ui, sans-serif',
    fontBody: 'Inter, system-ui, sans-serif',
    borderRadius: 14,
  },
  {
    id: 'framer-midnight',
    name: 'Framer Midnight Carbon',
    isDark: true,
    bgColor: '#090d16',
    surfaceColor: '#111827',
    subtleColor: '#162032',
    textColor: '#f8fafc',
    mutedColor: '#94a3b8',
    primaryColor: '#06b6d4',
    accentColor: '#8b5cf6',
    borderColor: '#1e293b',
    fontHeading: 'Inter, system-ui, sans-serif',
    fontBody: 'Inter, system-ui, sans-serif',
    borderRadius: 16,
  },
  {
    id: 'notion-paper',
    name: 'Editorial Paper & Ink',
    isDark: false,
    bgColor: '#fdfcf8',
    surfaceColor: '#ffffff',
    subtleColor: '#f5f2eb',
    textColor: '#1c1917',
    mutedColor: '#57534e',
    primaryColor: '#0f766e',
    accentColor: '#d97706',
    borderColor: '#e7e5e4',
    fontHeading: 'Georgia, "Times New Roman", serif',
    fontBody: 'Inter, system-ui, sans-serif',
    borderRadius: 10,
  },
  {
    id: 'google-emerald',
    name: 'Cloud Corporate Emerald',
    isDark: false,
    bgColor: '#ffffff',
    surfaceColor: '#ffffff',
    subtleColor: '#ecfdf5',
    textColor: '#064e3b',
    mutedColor: '#475569',
    primaryColor: '#059669',
    accentColor: '#0284c7',
    borderColor: '#d1fae5',
    fontHeading: 'Inter, system-ui, sans-serif',
    fontBody: 'Inter, system-ui, sans-serif',
    borderRadius: 12,
  },
  {
    id: 'sunset-coral',
    name: 'Aurora Coral Gradient',
    isDark: false,
    bgColor: '#fffdfb',
    surfaceColor: '#ffffff',
    subtleColor: '#fff1f2',
    textColor: '#1e1b4b',
    mutedColor: '#64748b',
    primaryColor: '#e11d48',
    accentColor: '#f97316',
    borderColor: '#ffe4e6',
    fontHeading: 'Inter, system-ui, sans-serif',
    fontBody: 'Inter, system-ui, sans-serif',
    borderRadius: 18,
  },
  {
    id: 'minimal-mono',
    name: 'Swiss Mono Typographic',
    isDark: false,
    bgColor: '#f8fafc',
    surfaceColor: '#ffffff',
    subtleColor: '#f1f5f9',
    textColor: '#09090b',
    mutedColor: '#52525b',
    primaryColor: '#18181b',
    accentColor: '#0284c7',
    borderColor: '#e4e4e7',
    fontHeading: 'Inter, system-ui, sans-serif',
    fontBody: 'Inter, system-ui, sans-serif',
    borderRadius: 8,
  },
];

export function getSiteThemeById(id?: string): SiteThemePreset {
  return SITE_THEMES.find((t) => t.id === id) || SITE_THEMES[0];
}

export function createSectionPreset(type: SiteSectionType): SiteSection {
  const id = genSiteId('sec');
  switch (type) {
    case 'hero':
      return {
        id,
        type,
        label: 'Hero Banner',
        props: {
          eyebrow: 'Introducing Master Platform v3.8',
          heading: 'Build, Publish & Scale Cloud Websites in Minutes',
          subheading:
            'Combine responsive landing sections, live Master Forms, interactive diagrams, and instant global delivery — zero code required.',
          primaryCtaLabel: 'Get Started Free',
          primaryCtaTarget: 'pricing',
          secondaryCtaLabel: 'Explore Architecture',
          secondaryCtaTarget: 'contact',
          align: 'center',
          tone: 'accent',
          padding: 'spacious',
        },
      };
    case 'features':
      return {
        id,
        type,
        label: 'Feature Grid',
        props: {
          eyebrow: 'CORE CAPABILITIES',
          heading: 'Everything Teams Need to Ship Faster',
          subheading: 'Modular building blocks natively connected to your Master Cloud Drive.',
          columns: 3,
          tone: 'surface',
          padding: 'normal',
          items: [
            {
              id: genSiteId('card'),
              badge: 'Speed',
              title: 'Zero-Config Edge Hosting',
              description: 'Publish responsive pages globally with automatic TLS certificates and instant rollbacks.',
            },
            {
              id: genSiteId('card'),
              badge: 'Connected',
              title: 'Live Suite Embeds',
              description: 'Drop interactive Master Forms surveys and live Master Draw diagrams right inside any page.',
            },
            {
              id: genSiteId('card'),
              badge: 'Responsive',
              title: 'Fluid Breakpoints',
              description: 'Every section adapts seamlessly across desktop monitors, tablets, and smartphones.',
            },
          ],
        },
      };
    case 'metrics':
      return {
        id,
        type,
        label: 'KPI Metrics Bar',
        props: {
          heading: 'Trusted by Engineering & Product Teams Worldwide',
          columns: 4,
          tone: 'subtle',
          padding: 'compact',
          items: [
            { id: genSiteId('m'), title: '99.99%', description: 'Multi-region uptime SLA' },
            { id: genSiteId('m'), title: '10 TB', description: 'Zero-knowledge asset vault' },
            { id: genSiteId('m'), title: '38 ms', description: 'Median edge TTFB globally' },
            { id: genSiteId('m'), title: '42K+', description: 'Sites published this quarter' },
          ],
        },
      };
    case 'rich-text':
      return {
        id,
        type,
        label: 'Editorial Text Block',
        props: {
          eyebrow: 'ANNOUNCEMENT & OVERVIEW',
          heading: 'Unified Cloud Workspaces Without Tool Sprawl',
          body:
            'Instead of juggling disconnected CMS logins, static hosts, and third-party form widgets, Master Sites keeps your pages, design tokens, feedback forms, and vector schematics inside one encrypted workspace.\n\nSwitch themes globally in one click, preview mobile breakpoints live, or export standard responsive HTML & ZIP archives anytime with zero vendor lock-in.',
          align: 'left',
          tone: 'surface',
          padding: 'normal',
        },
      };
    case 'media-split':
      return {
        id,
        type,
        label: 'Split Showcase',
        props: {
          eyebrow: 'WORKFLOW AUTOMATION',
          heading: 'From Concept to Published Portal in Under Five Minutes',
          subheading:
            'Collaborate across engineering, marketing, and leadership with live responsive previews and shared templates.',
          imageSide: 'right',
          imageCaption: 'Real-time Master Cloud Collaboration & Edge Sync',
          primaryCtaLabel: 'Book Live Demo',
          primaryCtaTarget: 'contact',
          tone: 'subtle',
          padding: 'normal',
          items: [
            { id: genSiteId('b'), title: 'Instant Theme Tokens', description: 'Apply dark midnight, ocean teal, or editorial paper globally.' },
            { id: genSiteId('b'), title: 'One-Click Static ZIP', description: 'Download portable HTML/CSS ready for any CDN or host.' },
          ],
        },
      };
    case 'pricing':
      return {
        id,
        type,
        label: 'Pricing Tiers',
        props: {
          eyebrow: 'TRANSPARENT PRICING',
          heading: 'Plans Built for Creators & Enterprises',
          subheading: 'Start free with 10 TB cloud storage included, upgrade seamlessly as your team grows.',
          columns: 3,
          tone: 'surface',
          padding: 'normal',
          items: [
            {
              id: genSiteId('pr1'),
              title: 'Starter',
              price: '$0',
              period: '/month',
              description: 'Everything needed for personal portfolios and docs sites.',
              bullets: ['Unlimited static pages', 'Desktop & Mobile previews', 'Standalone HTML export'],
              ctaLabel: 'Start Free',
            },
            {
              id: genSiteId('pr2'),
              badge: 'MOST POPULAR',
              title: 'Pro Studio',
              price: '$19',
              period: '/month',
              highlighted: true,
              description: 'For startups publishing custom product sites & lead portals.',
              bullets: ['Custom domain slugs', 'Master Forms + Draw embeds', 'Multi-page ZIP deployment'],
              ctaLabel: 'Launch Pro Trial',
            },
            {
              id: genSiteId('pr3'),
              title: 'Enterprise Mesh',
              price: '$79',
              period: '/month',
              description: 'Dedicated SLAs, SSO portals, and automated cloud sync.',
              bullets: ['SOC 2 & Zero-Knowledge keys', 'Shared org template library', '24/7 priority engineering'],
              ctaLabel: 'Contact Sales',
            },
          ],
        },
      };
    case 'faq':
      return {
        id,
        type,
        label: 'FAQ Accordion',
        props: {
          eyebrow: 'FREQUENTLY ASKED QUESTIONS',
          heading: 'Everything You Need to Know',
          tone: 'subtle',
          padding: 'normal',
          items: [
            {
              id: genSiteId('fq1'),
              title: 'Can I export my Master Site as standard HTML & CSS?',
              description:
                'Yes. Click Export at any time to download a self-contained single HTML page or a complete multi-page static .zip bundle.',
            },
            {
              id: genSiteId('fq2'),
              title: 'How do embedded Master Forms and Draw diagrams work?',
              description:
                'Native Master Sites sections connect directly to Master Forms validation and Master Draw vector engines — visitors can fill forms interactively right on the published site.',
            },
            {
              id: genSiteId('fq3'),
              title: 'Is mobile responsiveness automatic?',
              description:
                'Every layout section uses fluid CSS grids and adaptive navigation drawers. Toggle Desktop, Tablet, and Mobile views in the top bar anytime.',
            },
          ],
        },
      };
    case 'team':
      return {
        id,
        type,
        label: 'Team Directory',
        props: {
          eyebrow: 'LEADERSHIP & CONTRIBUTORS',
          heading: 'Meet the Team Behind Master Cloud',
          columns: 3,
          tone: 'surface',
          padding: 'normal',
          items: [
            {
              id: genSiteId('tm1'),
              badge: 'Core Infra',
              title: 'Inuka Minsara',
              subtitle: 'Founder & Systems Architect',
              description: 'Leading distributed storage encryption, sync daemons, and canvas runtimes.',
            },
            {
              id: genSiteId('tm2'),
              badge: 'Product Design',
              title: 'Nethmi Perera',
              subtitle: 'Head of Studio Experience',
              description: 'Crafting unified desktop-class web tools across Docs, Slides, Draw & Sites.',
            },
            {
              id: genSiteId('tm3'),
              badge: 'AI Mesh',
              title: 'Kasun Silva',
              subtitle: 'Principal ML Engineer',
              description: 'Building context-aware workflows and real-time intelligent orchestration.',
            },
          ],
        },
      };
    case 'embed-form':
      return {
        id,
        type,
        label: 'Embedded Master Form',
        props: {
          eyebrow: 'MASTER FORMS BRIDGE',
          heading: 'Request a Personalized Walkthrough',
          subheading: 'Submit your details below — responses route cleanly into Master Forms & Sheets analytics.',
          primaryCtaLabel: 'Submit Request',
          embedSuccessMessage: 'Thanks! Your inquiry was recorded via Master Forms.',
          tone: 'subtle',
          padding: 'normal',
          items: [
            { id: genSiteId('ef1'), title: 'Full Name', subtitle: 'text', description: 'Nethmi Perera' },
            { id: genSiteId('ef2'), title: 'Work Email', subtitle: 'email', description: 'team@company.io' },
            { id: genSiteId('ef3'), title: 'Team Size / Notes', subtitle: 'textarea', description: 'Tell us about your portal goals...' },
          ],
        },
      };
    case 'embed-diagram':
      return {
        id,
        type,
        label: 'Master Draw Diagram Embed',
        props: {
          eyebrow: 'MASTER DRAW BLUEPRINT',
          heading: 'Live System Topology Diagram',
          subheading: 'Sharp vector architecture rendered natively inside your site documentation.',
          embedTemplateId: 'cloud-architecture',
          tone: 'surface',
          padding: 'normal',
        },
      };
    case 'cta-banner':
      return {
        id,
        type,
        label: 'Call to Action Banner',
        props: {
          heading: 'Ready to Launch Your Next Portal on Master Sites?',
          subheading: 'Publish cleanly across all devices or export portable static HTML in seconds.',
          primaryCtaLabel: 'Publish Site Now',
          primaryCtaTarget: 'home',
          tone: 'contrast',
          padding: 'normal',
        },
      };
    case 'divider':
    default:
      return {
        id,
        type: 'divider',
        label: 'Section Divider',
        props: { tone: 'surface', padding: 'compact' },
      };
  }
}

export const SITE_TEMPLATES: SiteTemplateDefinition[] = [
  {
    id: 'saas-launch',
    name: 'Cloud SaaS Product Launch',
    category: 'SaaS',
    description: 'High-converting multi-page SaaS portal with Hero, KPIs, live System Diagram embed, Pricing & Contact Form.',
    accent: '#0891b2',
    themeId: 'ocean-modern',
    navLayout: 'top',
    buildPages: (customTitle) => {
      const hero = createSectionPreset('hero');
      if (customTitle) hero.props.heading = `${customTitle} — Cloud Workspace Reimagined`;
      return [
        {
          id: genSiteId('pg'),
          slug: 'home',
          title: 'Home',
          showInNav: true,
          seoDescription: 'Overview, key features, live metrics, and architecture showcase.',
          sections: [
            hero,
            createSectionPreset('metrics'),
            createSectionPreset('features'),
            createSectionPreset('embed-diagram'),
            createSectionPreset('cta-banner'),
          ],
        },
        {
          id: genSiteId('pg'),
          slug: 'pricing',
          title: 'Pricing',
          showInNav: true,
          seoDescription: 'Flexible creator, startup, and enterprise plans.',
          sections: [createSectionPreset('pricing'), createSectionPreset('faq')],
        },
        {
          id: genSiteId('pg'),
          slug: 'contact',
          title: 'Contact',
          showInNav: true,
          seoDescription: 'Book a live walkthrough via Master Forms.',
          sections: [createSectionPreset('embed-form'), createSectionPreset('team')],
        },
      ];
    },
  },
  {
    id: 'portfolio',
    name: 'Creator & Design Portfolio',
    category: 'Portfolio',
    description: 'Crisp dark editorial showcase with project split stories, client testimonials, and booking form.',
    accent: '#06b6d4',
    themeId: 'framer-midnight',
    navLayout: 'minimal',
    buildPages: (customTitle) => {
      const hero = createSectionPreset('hero');
      hero.props.eyebrow = 'DIGITAL PRODUCT STUDIO';
      hero.props.heading = customTitle || 'Designing Interfaces That Move Fast';
      hero.props.subheading = 'Selected systems architecture, brand engineering, and interactive web builds.';
      hero.props.primaryCtaLabel = 'View Case Studies';
      return [
        {
          id: genSiteId('pg'),
          slug: 'home',
          title: 'Selected Work',
          showInNav: true,
          seoDescription: 'Featured design & engineering portfolio projects.',
          sections: [hero, createSectionPreset('media-split'), createSectionPreset('features')],
        },
        {
          id: genSiteId('pg'),
          slug: 'contact',
          title: 'Hire Me',
          showInNav: true,
          seoDescription: 'Project inquiry form.',
          sections: [createSectionPreset('embed-form')],
        },
      ];
    },
  },
  {
    id: 'team-wiki',
    name: 'Team Intranet & Docs Wiki',
    category: 'Wiki',
    description: 'Google Sites + GitBook style internal portal with left sidebar navigation, architecture map & FAQ.',
    accent: '#0f766e',
    themeId: 'notion-paper',
    navLayout: 'sidebar',
    buildPages: (customTitle) => {
      const intro = createSectionPreset('rich-text');
      intro.props.heading = customTitle || 'Engineering & Operations Playbook';
      return [
        {
          id: genSiteId('pg'),
          slug: 'home',
          title: 'Handbook Overview',
          showInNav: true,
          seoDescription: 'Central internal team handbook and onboarding portal.',
          sections: [intro, createSectionPreset('embed-diagram'), createSectionPreset('team')],
        },
        {
          id: genSiteId('pg'),
          slug: 'faq',
          title: 'FAQ & Policies',
          showInNav: true,
          seoDescription: 'Frequently asked questions and support channels.',
          sections: [createSectionPreset('faq'), createSectionPreset('embed-form')],
        },
      ];
    },
  },
  {
    id: 'event-hub',
    name: 'Conference & Keynote Hub',
    category: 'Event',
    description: 'Event microsite featuring keynote speakers, live schedule metrics, and attendee registration form.',
    accent: '#e11d48',
    themeId: 'sunset-coral',
    navLayout: 'top',
    buildPages: (customTitle) => {
      const hero = createSectionPreset('hero');
      hero.props.eyebrow = 'ANNUAL CLOUD SUMMIT · COLOMBO & GLOBAL STREAM';
      hero.props.heading = customTitle || 'Master Summit 2027';
      hero.props.primaryCtaLabel = 'Reserve Seat';
      hero.props.primaryCtaTarget = 'register';
      return [
        {
          id: genSiteId('pg'),
          slug: 'home',
          title: 'Summit Home',
          showInNav: true,
          seoDescription: 'Speakers, sessions, and live registration.',
          sections: [hero, createSectionPreset('team'), createSectionPreset('faq')],
        },
        {
          id: genSiteId('pg'),
          slug: 'register',
          title: 'Register',
          showInNav: true,
          seoDescription: 'Quick attendee pass RSVP.',
          sections: [createSectionPreset('embed-form')],
        },
      ];
    },
  },
  {
    id: 'blank-site',
    name: 'Blank Canvas Website',
    category: 'Minimal',
    description: 'Clean minimal single-page starting point ready for custom layout composition.',
    accent: '#64748b',
    themeId: 'minimal-mono',
    navLayout: 'top',
    buildPages: (customTitle) => {
      const hero = createSectionPreset('hero');
      hero.props.eyebrow = 'NEW MASTER SITE';
      hero.props.heading = customTitle || 'Your New Website Starts Here';
      hero.props.subheading = 'Add feature cards, pricing, diagrams, and interactive forms from the left panel.';
      return [
        {
          id: genSiteId('pg'),
          slug: 'home',
          title: 'Home',
          showInNav: true,
          seoDescription: 'Starter home page.',
          sections: [hero],
        },
      ];
    },
  },
];
