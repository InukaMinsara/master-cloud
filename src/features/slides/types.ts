export type SlidesUiSkin = 'wps-presentation' | 'wps-light' | 'wps-dark' | 'app';

export type SlideAspectRatio = '16:9' | '4:3';

export type SlideLayoutId =
  | 'title'
  | 'title-content'
  | 'section-header'
  | 'two-content'
  | 'comparison'
  | 'kpi-showcase'
  | 'title-only'
  | 'blank'
  | 'quote';

export type SlideTransitionType =
  | 'none'
  | 'fade'
  | 'push-left'
  | 'slide-up'
  | 'zoom-in'
  | 'flip';

export type ElementAnimationType =
  | 'none'
  | 'appear'
  | 'fade-in'
  | 'fly-left'
  | 'fly-up'
  | 'zoom-pop'
  | 'bounce';

export type SlideElementType =
  | 'text'
  | 'shape'
  | 'image'
  | 'table'
  | 'chart'
  | 'code';

export type SlideShapeKind =
  | 'rectangle'
  | 'rounded-rect'
  | 'circle'
  | 'triangle'
  | 'arrow-right'
  | 'star'
  | 'callout'
  | 'line'
  | 'pill';

export type SlideChartKind = 'bar' | 'line' | 'donut';

export interface SlideChartSeriesItem {
  label: string;
  value: number;
  color: string;
}

export interface SlideElementStyle {
  backgroundColor?: string;
  backgroundGradient?: string;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: 'solid' | 'dashed' | 'dotted' | 'none';
  borderRadius?: number;
  opacity?: number;
  shadow?: 'none' | 'sm' | 'md' | 'lg';
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'medium' | 'semibold' | 'bold' | 'extrabold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline' | 'line-through';
  color?: string;
  textAlign?: 'left' | 'center' | 'right' | 'justify';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  lineHeight?: number;
  padding?: number;
}

export interface SlideElement {
  id: string;
  type: SlideElementType;
  x: number; // Logical px in 960px canvas coordinate width
  y: number; // Logical px in 540px (16:9) or 720px (4:3) height
  width: number;
  height: number;
  rotation?: number;
  zIndex: number;
  locked?: boolean;
  shapeKind?: SlideShapeKind;
  text?: string;
  html?: string;
  imageSrc?: string;
  imageAlt?: string;
  tableData?: string[][];
  tableHeaderBg?: string;
  chartKind?: SlideChartKind;
  chartTitle?: string;
  chartData?: SlideChartSeriesItem[];
  codeLanguage?: string;
  style: SlideElementStyle;
  animation?: ElementAnimationType;
  animationDuration?: number;
  animationOrder?: number;
}

export interface SlideBackground {
  mode: 'solid' | 'gradient' | 'theme';
  color: string;
  gradient?: string;
  pattern?: 'none' | 'dots' | 'grid';
}

export interface SlideTransitionConfig {
  type: SlideTransitionType;
  durationSec: number;
  autoAdvanceSec?: number;
}

export interface SlideComment {
  id: string;
  slideId: string;
  author: string;
  text: string;
  createdAt: string;
  resolved: boolean;
}

export interface SlideItem {
  id: string;
  title: string;
  layout: SlideLayoutId;
  background: SlideBackground;
  elements: SlideElement[];
  notes: string;
  hidden?: boolean;
  transition: SlideTransitionConfig;
}

export interface SlideThemePreset {
  id: string;
  name: string;
  isDark: boolean;
  bgColor: string;
  bgGradient?: string;
  surfaceColor: string;
  titleColor: string;
  bodyColor: string;
  mutedColor: string;
  accentColor: string;
  accentSecondary: string;
  fontHeading: string;
  fontBody: string;
}

export type SlidesRibbonTab =
  | 'menu'
  | 'home'
  | 'insert'
  | 'design'
  | 'transitions'
  | 'animations'
  | 'slideshow'
  | 'review'
  | 'view'
  | 'shape-format';

export type SlidesViewMode = 'normal' | 'sorter' | 'reading';

export type SlidesInspectorTab = 'none' | 'format' | 'design' | 'animations' | 'comments';

export interface PresentationDeckTab {
  id: string;
  fileId: string | null;
  title: string;
  themeId: string;
  aspectRatio: SlideAspectRatio;
  slides: SlideItem[];
  activeSlideId: string;
  comments: SlideComment[];
  historyPast: SlideItem[][];
  historyFuture: SlideItem[][];
  isDirty: boolean;
  lastSavedAt: string | null;
  author: string;
}

export interface SlidesTemplatePreset {
  id: string;
  name: string;
  category: 'Startup' | 'Business' | 'Keynote' | 'Academic' | 'Minimal';
  description: string;
  themeId: string;
  accent: string;
  buildSlides: (title?: string, author?: string) => SlideItem[];
}
