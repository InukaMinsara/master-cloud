export type SitesUiSkin = 'wps-teal' | 'wps-light' | 'wps-dark' | 'app';

export type SitesRibbonTab = 'file' | 'home' | 'insert' | 'design' | 'pages' | 'publish';

export type SiteViewportMode = 'desktop' | 'tablet' | 'mobile';

export type SiteModeView = 'editor' | 'preview';

export type SiteNavLayout = 'top' | 'sidebar' | 'minimal';

export type SiteSectionTone = 'surface' | 'subtle' | 'accent' | 'contrast';

export type SiteSectionType =
  | 'hero'
  | 'features'
  | 'rich-text'
  | 'media-split'
  | 'metrics'
  | 'pricing'
  | 'faq'
  | 'team'
  | 'embed-form'
  | 'embed-diagram'
  | 'cta-banner'
  | 'divider';

export interface SiteCardItem {
  id: string;
  badge?: string;
  title: string;
  subtitle?: string;
  description: string;
  price?: string;
  period?: string;
  highlighted?: boolean;
  bullets?: string[];
  ctaLabel?: string;
}

export interface SiteSectionProps {
  eyebrow?: string;
  heading?: string;
  subheading?: string;
  body?: string;
  primaryCtaLabel?: string;
  primaryCtaTarget?: string;
  secondaryCtaLabel?: string;
  secondaryCtaTarget?: string;
  align?: 'left' | 'center';
  columns?: 2 | 3 | 4;
  imageSide?: 'left' | 'right';
  imageUrl?: string;
  imageCaption?: string;
  tone?: SiteSectionTone;
  padding?: 'compact' | 'normal' | 'spacious';
  items?: SiteCardItem[];
  // Native Master Cloud Suite Embed IDs / presets
  embedTemplateId?: string;
  embedSuccessMessage?: string;
}

export interface SiteSection {
  id: string;
  type: SiteSectionType;
  label: string;
  visible?: boolean;
  props: SiteSectionProps;
}

export interface SitePage {
  id: string;
  slug: string;
  title: string;
  showInNav: boolean;
  seoDescription: string;
  sections: SiteSection[];
}

export interface SiteThemePreset {
  id: string;
  name: string;
  isDark: boolean;
  bgColor: string;
  surfaceColor: string;
  subtleColor: string;
  textColor: string;
  mutedColor: string;
  primaryColor: string;
  accentColor: string;
  borderColor: string;
  fontHeading: string;
  fontBody: string;
  borderRadius: number;
}

export interface SiteTemplateDefinition {
  id: string;
  name: string;
  category: 'SaaS' | 'Portfolio' | 'Wiki' | 'Event' | 'Minimal';
  description: string;
  accent: string;
  themeId: string;
  navLayout: SiteNavLayout;
  buildPages: (customTitle?: string) => SitePage[];
}

export interface MasterSiteDocumentTab {
  id: string;
  fileId: string | null;
  title: string;
  slug: string;
  faviconEmoji: string;
  navLayout: SiteNavLayout;
  themeId: string;
  seoTitle: string;
  seoDescription: string;
  footerText: string;
  showFooter: boolean;
  pages: SitePage[];
  activePageId: string;
  isPublished: boolean;
  publishedAt: string | null;
  historyPast: SitePage[][];
  historyFuture: SitePage[][];
  isDirty: boolean;
  lastSavedAt: string | null;
  author: string;
}
