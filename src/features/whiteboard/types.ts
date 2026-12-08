export type WhiteboardTool =
  | 'select'
  | 'hand'
  | 'pen'
  | 'highlighter'
  | 'laser'
  | 'eraser'
  | 'sticky'
  | 'shape'
  | 'text'
  | 'connector'
  | 'frame'
  | 'stamp';

export type WhiteboardShapeKind =
  | 'rect'
  | 'rounded'
  | 'circle'
  | 'diamond'
  | 'triangle'
  | 'star'
  | 'cloud'
  | 'callout';

export type WhiteboardSurfaceStyle =
  | 'dots-light'
  | 'grid-light'
  | 'lined-notebook'
  | 'chalkboard-green'
  | 'blackboard-dark'
  | 'plain-white';

export interface InkPoint {
  x: number;
  y: number;
  p?: number; // pressure / velocity factor 0.3..1.4
}

export interface WhiteboardBaseElement {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  locked?: boolean;
  zIndex: number;
  author?: string;
}

export interface StickyElement extends WhiteboardBaseElement {
  kind: 'sticky';
  text: string;
  color: string;
  fontSize?: number;
  votes: number;
  reactions: Record<string, number>;
}

export interface ShapeElement extends WhiteboardBaseElement {
  kind: 'shape';
  shape: WhiteboardShapeKind;
  text: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  fontSize?: number;
}

export interface TextElement extends WhiteboardBaseElement {
  kind: 'text';
  text: string;
  color: string;
  fontSize: number;
  fontWeight?: 'normal' | 'bold';
  fontFamily?: 'sans' | 'hand' | 'mono';
  isFormula?: boolean;
}

export interface InkElement extends WhiteboardBaseElement {
  kind: 'ink';
  points: InkPoint[];
  stroke: string;
  strokeWidth: number;
  isHighlighter?: boolean;
  opacity?: number;
}

export interface ConnectorElement extends WhiteboardBaseElement {
  kind: 'connector';
  fromId?: string | null;
  toId?: string | null;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth: number;
  arrowEnd: boolean;
  curved?: boolean;
  label?: string;
}

export interface FrameElement extends WhiteboardBaseElement {
  kind: 'frame';
  title: string;
  fill: string;
  stroke: string;
  orderIndex: number;
}

export interface ImageElement extends WhiteboardBaseElement {
  kind: 'image';
  src: string;
  title?: string;
}

export interface StampElement extends WhiteboardBaseElement {
  kind: 'stamp';
  emoji: string;
}

export interface AudioNoteElement extends WhiteboardBaseElement {
  kind: 'audio';
  title: string;
  audioDataUrl: string;
  durationSec: number;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface PollElement extends WhiteboardBaseElement {
  kind: 'poll';
  question: string;
  options: PollOption[];
}

export type WhiteboardElement =
  | StickyElement
  | ShapeElement
  | TextElement
  | InkElement
  | ConnectorElement
  | FrameElement
  | ImageElement
  | StampElement
  | AudioNoteElement
  | PollElement;

export interface WhiteboardCollaboratorCursor {
  clientId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  updatedAt: number;
}

export interface MasterWhiteboardDoc {
  version: number;
  id: string;
  fileId: string | null;
  title: string;
  surface: WhiteboardSurfaceStyle;
  panX: number;
  panY: number;
  zoom: number;
  elements: WhiteboardElement[];
  updatedAt: string;
}
