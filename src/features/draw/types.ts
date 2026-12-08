export type DrawUiSkin = 'wps-rose' | 'wps-light' | 'wps-dark' | 'app';

export type DrawRibbonTab =
  | 'file'
  | 'home'
  | 'insert'
  | 'diagram'
  | 'page'
  | 'view';

export type DrawToolType =
  | 'select'
  | 'hand'
  | 'rect'
  | 'rounded-rect'
  | 'diamond'
  | 'ellipse'
  | 'cylinder'
  | 'cloud'
  | 'hexagon'
  | 'parallelogram'
  | 'actor'
  | 'frame'
  | 'sticky'
  | 'text'
  | 'connector'
  | 'freehand'
  | 'highlighter'
  | 'eraser';

export type DrawRenderStyle = 'crisp' | 'sketch';

export type DrawBackgroundStyle = 'dots' | 'grid' | 'blueprint' | 'lined' | 'blank';

export type ConnectorRouting = 'orthogonal' | 'curved' | 'straight';

export type ConnectorMarker = 'none' | 'arrow' | 'open-arrow' | 'diamond' | 'dot';

export type AnchorSide = 'auto' | 'top' | 'right' | 'bottom' | 'left';

export type DrawFontFamily = 'sans' | 'mono' | 'hand';

export interface DrawPoint {
  x: number;
  y: number;
}

export interface DrawElementStyle {
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeStyle: 'solid' | 'dashed' | 'dotted';
  opacity: number;
  roughness: number; // 0 = crisp CAD vector, 1 = subtle sketch, 2 = expressive Excalidraw
  shadow: boolean;
  borderRadius: number;
  fontSize: number;
  fontWeight: 'normal' | 'semibold' | 'bold';
  fontFamily: DrawFontFamily;
  textAlign: 'left' | 'center' | 'right';
  textColor: string;
}

export interface DrawElement {
  id: string;
  type: Exclude<DrawToolType, 'select' | 'hand' | 'eraser' | 'highlighter'> | 'image';
  name?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  zIndex: number;
  text: string;
  style: DrawElementStyle;
  locked?: boolean;
  visible?: boolean;
  groupId?: string;
  // Connector-specific properties
  x2?: number;
  y2?: number;
  fromId?: string | null;
  fromAnchor?: AnchorSide;
  toId?: string | null;
  toAnchor?: AnchorSide;
  routing?: ConnectorRouting;
  startMarker?: ConnectorMarker;
  endMarker?: ConnectorMarker;
  // Freehand / Highlighter stroke points (relative to canvas world coordinates)
  points?: DrawPoint[];
  isHighlighter?: boolean;
  // Embedded raster/SVG image data URL (optional image element)
  imageSrc?: string;
}

export interface DrawPageTab {
  id: string;
  name: string;
  elements: DrawElement[];
  backgroundStyle: DrawBackgroundStyle;
  backgroundColor: string;
  gridSize: number;
  snapToGrid: boolean;
  snapToObjects: boolean;
  renderStyle: DrawRenderStyle;
}

export interface DrawThemePalette {
  id: string;
  name: string;
  canvasBg: string;
  gridColor: string;
  primaryFill: string;
  primaryStroke: string;
  secondaryFill: string;
  secondaryStroke: string;
  accentFill: string;
  accentStroke: string;
  textColor: string;
  connectorStroke: string;
  stickyFills: string[];
  swatches: string[];
}

export interface DrawTemplateDefinition {
  id: string;
  name: string;
  category: 'Architecture' | 'Flowchart' | 'Brainstorm' | 'Wireframe' | 'Blank';
  description: string;
  accent: string;
  themeId: string;
  renderStyle: DrawRenderStyle;
  buildPages: (customTitle?: string) => DrawPageTab[];
}

export interface MasterDrawDocumentTab {
  id: string;
  fileId: string | null;
  title: string;
  activeThemeId: string;
  pages: DrawPageTab[];
  activePageId: string;
  historyPast: DrawPageTab[][];
  historyFuture: DrawPageTab[][];
  isDirty: boolean;
  lastSavedAt: string | null;
  author: string;
}

export interface AlignmentGuide {
  orientation: 'vertical' | 'horizontal';
  position: number;
  start: number;
  end: number;
}
