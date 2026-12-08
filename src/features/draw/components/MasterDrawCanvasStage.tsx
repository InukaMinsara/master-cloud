import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MousePointer2,
  Hand,
  Square,
  Diamond,
  Circle,
  Database,
  Cloud,
  ArrowUpRight,
  Pencil,
  Highlighter,
  StickyNote,
  Type,
  BoxSelect,
  Eraser,
  Lock,
  Unlock,
  Sparkles,
  Copy,
  Trash2,
  ArrowUpToLine,
  ArrowDownToLine,
  Edit3,
} from 'lucide-react';
import { useMasterDrawStore } from '../stores/useMasterDrawStore';
import {
  buildConnectorPath,
  computeSnapPosition,
  getElementBounds,
  getShapeAnchors,
  pointToSegmentDist,
  resolveConnectorEndpoints,
  smoothFreehandPath,
} from '../drawGeometry';
import { genDrawId } from '../drawTemplates';
import {
  AlignmentGuide,
  AnchorSide,
  DrawElement,
  DrawPageTab,
  DrawPoint,
  DrawToolType,
} from '../types';
import { MasterDrawElementView } from './MasterDrawElementView';

type DragInteraction =
  | { kind: 'pan'; startClientX: number; startClientY: number; initPanX: number; initPanY: number }
  | {
      kind: 'move';
      startWorldX: number;
      startWorldY: number;
      initialSnapshot: DrawPageTab[];
      initialPositions: Map<
        string,
        { x: number; y: number; x2?: number; y2?: number; points?: DrawPoint[] }
      >;
    }
  | {
      kind: 'resize';
      elementId: string;
      handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
      startWorldX: number;
      startWorldY: number;
      initBox: { x: number; y: number; width: number; height: number };
      initialSnapshot: DrawPageTab[];
    }
  | {
      kind: 'rotate';
      elementId: string;
      cx: number;
      cy: number;
      initialSnapshot: DrawPageTab[];
    }
  | { kind: 'marquee'; startX: number; startY: number; currentX: number; currentY: number }
  | {
      kind: 'create-shape';
      shapeType: DrawElement['type'];
      startX: number;
      startY: number;
      currentX: number;
      currentY: number;
    }
  | {
      kind: 'connector-new';
      fromId: string | null;
      fromAnchor: AnchorSide;
      startX: number;
      startY: number;
      currentX: number;
      currentY: number;
      hoverTargetId: string | null;
      hoverAnchor: AnchorSide;
    }
  | {
      kind: 'connector-reattach';
      connectorId: string;
      endSide: 'from' | 'to';
      currentX: number;
      currentY: number;
      hoverTargetId: string | null;
      hoverAnchor: AnchorSide;
      initialSnapshot: DrawPageTab[];
    }
  | { kind: 'freehand'; points: DrawPoint[]; isHighlighter: boolean };

const DOCK_TOOLS: Array<{ id: DrawToolType; label: string; keyHint: string; icon: React.ReactNode }> = [
  { id: 'select', label: 'Select / Move', keyHint: 'V', icon: <MousePointer2 className="h-4 w-4" /> },
  { id: 'hand', label: 'Pan Canvas (or Hold Space)', keyHint: 'H', icon: <Hand className="h-4 w-4" /> },
  { id: 'rect', label: 'Rectangle', keyHint: 'R', icon: <Square className="h-4 w-4" /> },
  { id: 'rounded-rect', label: 'Rounded Card', keyHint: 'U', icon: <Square className="h-4 w-4 rounded-sm" /> },
  { id: 'diamond', label: 'Decision Diamond', keyHint: 'D', icon: <Diamond className="h-4 w-4" /> },
  { id: 'ellipse', label: 'Circle / Oval', keyHint: 'O', icon: <Circle className="h-4 w-4" /> },
  { id: 'cylinder', label: 'Database Cylinder', keyHint: 'B', icon: <Database className="h-4 w-4" /> },
  { id: 'cloud', label: 'Cloud Boundary', keyHint: 'L', icon: <Cloud className="h-4 w-4" /> },
  { id: 'connector', label: 'Smart Connector', keyHint: 'C', icon: <ArrowUpRight className="h-4 w-4" /> },
  { id: 'freehand', label: 'Sketch Ink Pen', keyHint: 'P', icon: <Pencil className="h-4 w-4" /> },
  { id: 'highlighter', label: 'Highlighter', keyHint: '', icon: <Highlighter className="h-4 w-4" /> },
  { id: 'sticky', label: 'Sticky Note', keyHint: 'N', icon: <StickyNote className="h-4 w-4" /> },
  { id: 'text', label: 'Text Label', keyHint: 'T', icon: <Type className="h-4 w-4" /> },
  { id: 'frame', label: 'Section Frame', keyHint: 'F', icon: <BoxSelect className="h-4 w-4" /> },
  { id: 'eraser', label: 'Eraser', keyHint: 'E', icon: <Eraser className="h-4 w-4" /> },
];

export const MasterDrawCanvasStage: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const {
    tabs,
    activeTabId,
    selectedIds,
    setSelectedIds,
    editingElementId,
    setEditingElementId,
    activeTool,
    setActiveTool,
    panX,
    panY,
    zoom,
    setViewport,
    defaultStyle,
    defaultRouting,
    defaultEndMarker,
    showMinimap,
    addElement,
    createShapeAt,
    updateElement,
    updatePageSettings,
    commitHistorySnapshot,
    deleteElementById,
    deleteSelected,
    duplicateSelected,
    bringToFront,
    sendToBack,
    toggleLockSelected,
  } = useMasterDrawStore();

  const [drag, setDrag] = useState<DragInteraction | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [toolLock, setToolLock] = useState(false);
  const [isSpaceDown, setIsSpaceDown] = useState(false);
  const [guides, setGuides] = useState<AlignmentGuide[]>([]);
  const [inlineDraft, setInlineDraft] = useState('');
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; elementId: string } | null>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = activeTab?.pages.find((p) => p.id === activeTab.activePageId) || activeTab?.pages[0];

  const sortedElements = useMemo(() => {
    if (!activePage) return [];
    return [...activePage.elements].sort((a, b) => a.zIndex - b.zIndex);
  }, [activePage]);

  const elementMap = useMemo(() => new Map(sortedElements.map((e) => [e.id, e])), [sortedElements]);

  // Distinct marker combos for arrowheads on stage SVG
  const connectorMarkers = useMemo(() => {
    const map = new Map<string, { color: string; type: string; end: 'start' | 'end' }>();
    const add = (type: string | undefined, color: string, end: 'start' | 'end') => {
      if (!type || type === 'none') return;
      const key = `${type}_${end}_${color.replace(/[^a-zA-Z0-9]/g, '')}`;
      if (!map.has(key)) map.set(key, { color, type, end });
    };
    sortedElements.forEach((el) => {
      if (el.type === 'connector') {
        add(el.startMarker, el.style.stroke || '#475569', 'start');
        add(el.endMarker || 'arrow', el.style.stroke || '#475569', 'end');
      }
    });
    add(defaultEndMarker, '#ec4899', 'end');
    add(defaultEndMarker, defaultStyle.stroke, 'end');
    return Array.from(map.entries());
  }, [sortedElements, defaultEndMarker, defaultStyle.stroke]);

  // Spacebar momentary hand pan
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (e.code === 'Space' && !inInput && !e.repeat) {
        e.preventDefault();
        setIsSpaceDown(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setIsSpaceDown(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  if (!activeTab || !activePage) return null;

  const toWorld = (clientX: number, clientY: number): DrawPoint => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - panX) / zoom,
      y: (clientY - rect.top - panY) / zoom,
    };
  };

  const findNearestShapeAnchor = (
    wx: number,
    wy: number,
    excludeId?: string | null
  ): { targetId: string | null; anchor: AnchorSide; snapPt: DrawPoint } => {
    let bestDist = 42;
    let targetId: string | null = null;
    let anchor: AnchorSide = 'auto';
    let snapPt: DrawPoint = { x: wx, y: wy };

    for (const el of sortedElements) {
      if (el.visible === false || el.type === 'connector' || el.type === 'freehand' || el.type === 'frame') continue;
      if (excludeId && el.id === excludeId) continue;

      const anchors = getShapeAnchors(el);
      (['top', 'right', 'bottom', 'left'] as const).forEach((side) => {
        const pt = anchors[side];
        const d = Math.hypot(wx - pt.x, wy - pt.y);
        if (d < bestDist) {
          bestDist = d;
          targetId = el.id;
          anchor = side;
          snapPt = { x: pt.x, y: pt.y };
        }
      });

      if (wx >= el.x && wx <= el.x + el.width && wy >= el.y && wy <= el.y + el.height && !targetId) {
        targetId = el.id;
        anchor = 'auto';
        snapPt = { x: el.x + el.width / 2, y: el.y + el.height / 2 };
      }
    }

    return { targetId, anchor, snapPt };
  };

  const startInlineEdit = (el: DrawElement) => {
    setSelectedIds([el.id]);
    setEditingElementId(el.id);
    setInlineDraft(el.text || '');
  };

  const commitInlineEdit = () => {
    if (editingElementId) {
      updateElement(editingElementId, { text: inlineDraft, name: inlineDraft || undefined });
      setEditingElementId(null);
    }
  };

  const handleStageWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (e.ctrlKey || e.metaKey) {
      const delta = e.deltaY < 0 ? 1.09 : 0.91;
      const nextZoom = Math.max(0.2, Math.min(3.5, zoom * delta));
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const nextPanX = mx - ((mx - panX) / zoom) * nextZoom;
      const nextPanY = my - ((my - panY) / zoom) * nextZoom;
      setViewport(nextPanX, nextPanY, nextZoom);
    } else {
      const dx = e.shiftKey ? e.deltaY : e.deltaX;
      const dy = e.shiftKey ? 0 : e.deltaY;
      setViewport(panX - dx, panY - dy, zoom);
    }
  };

  const beginMoveDrag = (e: React.PointerEvent, targetIds: string[]) => {
    const world = toWorld(e.clientX, e.clientY);
    const snapshot = JSON.parse(JSON.stringify(activeTab.pages)) as DrawPageTab[];
    const initPos = new Map<
      string,
      { x: number; y: number; x2?: number; y2?: number; points?: DrawPoint[] }
    >();
    activePage.elements.forEach((el) => {
      if (targetIds.includes(el.id)) {
        initPos.set(el.id, {
          x: el.x,
          y: el.y,
          x2: el.x2,
          y2: el.y2,
          points: el.points ? el.points.map((p) => ({ ...p })) : undefined,
        });
      }
    });
    setDrag({
      kind: 'move',
      startWorldX: world.x,
      startWorldY: world.y,
      initialSnapshot: snapshot,
      initialPositions: initPos,
    });
  };

  const handlePointerDownCanvas = (e: React.PointerEvent) => {
    setCtxMenu(null);
    if (editingElementId) commitInlineEdit();

    // Middle mouse or hand/space pans anywhere
    if (e.button === 1 || activeTool === 'hand' || isSpaceDown) {
      e.preventDefault();
      setDrag({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        initPanX: panX,
        initPanY: panY,
      });
      return;
    }

    if (e.button !== 0) return;
    const world = toWorld(e.clientX, e.clientY);

    if (activeTool === 'eraser') {
      return;
    }

    if (activeTool === 'freehand' || activeTool === 'highlighter') {
      setDrag({
        kind: 'freehand',
        points: [world],
        isHighlighter: activeTool === 'highlighter',
      });
      return;
    }

    if (activeTool === 'connector') {
      const hit = findNearestShapeAnchor(world.x, world.y);
      setDrag({
        kind: 'connector-new',
        fromId: hit.targetId,
        fromAnchor: hit.anchor,
        startX: hit.snapPt.x,
        startY: hit.snapPt.y,
        currentX: hit.snapPt.x,
        currentY: hit.snapPt.y,
        hoverTargetId: null,
        hoverAnchor: 'auto',
      });
      return;
    }

    if (activeTool !== 'select') {
      setDrag({
        kind: 'create-shape',
        shapeType: activeTool,
        startX: world.x,
        startY: world.y,
        currentX: world.x,
        currentY: world.y,
      });
      return;
    }

    // Blank canvas marquee selection
    if (!e.shiftKey) setSelectedIds([]);
    setDrag({
      kind: 'marquee',
      startX: world.x,
      startY: world.y,
      currentX: world.x,
      currentY: world.y,
    });
  };

  const handlePointerDownElement = (e: React.PointerEvent, el: DrawElement) => {
    setCtxMenu(null);
    if (e.button === 1 || activeTool === 'hand' || isSpaceDown) {
      return; // allow canvas handler to pan
    }
    if (e.button !== 0) return;

    e.stopPropagation();
    if (editingElementId && editingElementId !== el.id) commitInlineEdit();

    if (activeTool === 'eraser') {
      deleteElementById(el.id);
      return;
    }

    if (activeTool === 'connector') {
      const world = toWorld(e.clientX, e.clientY);
      const hit = findNearestShapeAnchor(world.x, world.y);
      setDrag({
        kind: 'connector-new',
        fromId: hit.targetId || (el.type !== 'connector' && el.type !== 'freehand' ? el.id : null),
        fromAnchor: hit.anchor,
        startX: hit.snapPt.x,
        startY: hit.snapPt.y,
        currentX: hit.snapPt.x,
        currentY: hit.snapPt.y,
        hoverTargetId: null,
        hoverAnchor: 'auto',
      });
      return;
    }

    if (activeTool === 'freehand' || activeTool === 'highlighter') {
      const world = toWorld(e.clientX, e.clientY);
      setDrag({ kind: 'freehand', points: [world], isHighlighter: activeTool === 'highlighter' });
      return;
    }

    // Select + group resolution
    const groupSiblings = el.groupId
      ? sortedElements.filter((x) => x.groupId === el.groupId).map((x) => x.id)
      : [el.id];

    let nextSelected: string[];
    if (e.shiftKey) {
      const hasAll = groupSiblings.every((id) => selectedIds.includes(id));
      nextSelected = hasAll
        ? selectedIds.filter((id) => !groupSiblings.includes(id))
        : Array.from(new Set([...selectedIds, ...groupSiblings]));
      setSelectedIds(nextSelected);
    } else if (selectedIds.includes(el.id)) {
      nextSelected = selectedIds;
    } else {
      nextSelected = groupSiblings;
      setSelectedIds(nextSelected);
    }

    if (!el.locked) {
      beginMoveDrag(e, nextSelected);
    }
  };

  const handleStartConnectorFromPort = (
    e: React.PointerEvent,
    el: DrawElement,
    side: Exclude<AnchorSide, 'auto'>
  ) => {
    const anchors = getShapeAnchors(el);
    const pt = anchors[side];
    setDrag({
      kind: 'connector-new',
      fromId: el.id,
      fromAnchor: side,
      startX: pt.x,
      startY: pt.y,
      currentX: pt.x,
      currentY: pt.y,
      hoverTargetId: null,
      hoverAnchor: 'auto',
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const world = toWorld(e.clientX, e.clientY);

    if (drag.kind === 'pan') {
      setViewport(
        drag.initPanX + (e.clientX - drag.startClientX),
        drag.initPanY + (e.clientY - drag.startClientY),
        zoom
      );
      return;
    }

    if (drag.kind === 'marquee') {
      setDrag({ ...drag, currentX: world.x, currentY: world.y });
      return;
    }

    if (drag.kind === 'create-shape') {
      setDrag({ ...drag, currentX: world.x, currentY: world.y });
      return;
    }

    if (drag.kind === 'freehand') {
      const last = drag.points[drag.points.length - 1];
      if (!last || Math.hypot(world.x - last.x, world.y - last.y) >= 2.5) {
        setDrag({ ...drag, points: [...drag.points, world] });
      }
      return;
    }

    if (drag.kind === 'connector-new') {
      const hit = findNearestShapeAnchor(world.x, world.y, drag.fromId);
      setDrag({
        ...drag,
        currentX: hit.targetId ? hit.snapPt.x : world.x,
        currentY: hit.targetId ? hit.snapPt.y : world.y,
        hoverTargetId: hit.targetId,
        hoverAnchor: hit.anchor,
      });
      return;
    }

    if (drag.kind === 'connector-reattach') {
      const hit = findNearestShapeAnchor(world.x, world.y);
      setDrag({
        ...drag,
        currentX: hit.targetId ? hit.snapPt.x : world.x,
        currentY: hit.targetId ? hit.snapPt.y : world.y,
        hoverTargetId: hit.targetId,
        hoverAnchor: hit.anchor,
      });
      const patch =
        drag.endSide === 'from'
          ? {
              fromId: hit.targetId,
              fromAnchor: hit.anchor,
              x: hit.targetId ? hit.snapPt.x : world.x,
              y: hit.targetId ? hit.snapPt.y : world.y,
            }
          : {
              toId: hit.targetId,
              toAnchor: hit.anchor,
              x2: hit.targetId ? hit.snapPt.x : world.x,
              y2: hit.targetId ? hit.snapPt.y : world.y,
            };
      updateElement(drag.connectorId, patch, true);
      return;
    }

    if (drag.kind === 'move') {
      const dx = world.x - drag.startWorldX;
      const dy = world.y - drag.startWorldY;
      const movingIds = Array.from(drag.initialPositions.keys());

      let snapDx = dx;
      let snapDy = dy;
      let nextGuides: AlignmentGuide[] = [];

      if (movingIds.length === 1) {
        const onlyEl = activePage.elements.find((x) => x.id === movingIds[0]);
        const init = drag.initialPositions.get(movingIds[0]);
        if (onlyEl && init && onlyEl.type !== 'connector' && onlyEl.type !== 'freehand') {
          const siblingBoxes = activePage.elements
            .filter(
              (x) =>
                x.id !== onlyEl.id &&
                x.visible !== false &&
                x.type !== 'connector' &&
                x.type !== 'freehand'
            )
            .map((x) => ({ x: x.x, y: x.y, width: x.width, height: x.height }));

          const snapped = computeSnapPosition(
            { x: init.x + dx, y: init.y + dy, width: onlyEl.width, height: onlyEl.height },
            siblingBoxes,
            activePage.gridSize,
            activePage.snapToGrid,
            activePage.snapToObjects
          );
          snapDx = snapped.x - init.x;
          snapDy = snapped.y - init.y;
          nextGuides = snapped.guides;
        }
      } else if (activePage.snapToGrid && activePage.gridSize > 2) {
        snapDx = Math.round(dx / activePage.gridSize) * activePage.gridSize;
        snapDy = Math.round(dy / activePage.gridSize) * activePage.gridSize;
      }

      setGuides(nextGuides);
      drag.initialPositions.forEach((init, id) => {
        if (init.points) {
          updateElement(
            id,
            {
              x: init.x + snapDx,
              y: init.y + snapDy,
              points: init.points.map((pt) => ({ x: pt.x + snapDx, y: pt.y + snapDy })),
            },
            true
          );
        } else if (typeof init.x2 === 'number' && typeof init.y2 === 'number') {
          updateElement(
            id,
            {
              x: init.x + snapDx,
              y: init.y + snapDy,
              x2: init.x2 + snapDx,
              y2: init.y2 + snapDy,
            },
            true
          );
        } else {
          updateElement(id, { x: init.x + snapDx, y: init.y + snapDy }, true);
        }
      });
      return;
    }

    if (drag.kind === 'resize') {
      const dx = world.x - drag.startWorldX;
      const dy = world.y - drag.startWorldY;
      let { x, y, width, height } = drag.initBox;
      const minS = 24;

      if (drag.handle.includes('e')) width = Math.max(minS, width + dx);
      if (drag.handle.includes('s')) height = Math.max(minS, height + dy);
      if (drag.handle.includes('w')) {
        const nextW = Math.max(minS, width - dx);
        x += width - nextW;
        width = nextW;
      }
      if (drag.handle.includes('n')) {
        const nextH = Math.max(minS, height - dy);
        y += height - nextH;
        height = nextH;
      }
      updateElement(
        drag.elementId,
        {
          x: Math.round(x),
          y: Math.round(y),
          width: Math.round(width),
          height: Math.round(height),
        },
        true
      );
      return;
    }

    if (drag.kind === 'rotate') {
      const angle = (Math.atan2(world.y - drag.cy, world.x - drag.cx) * 180) / Math.PI + 90;
      const normalized = Math.round(((angle % 360) + 360) % 360);
      const snapped = e.shiftKey ? Math.round(normalized / 15) * 15 : normalized;
      updateElement(drag.elementId, { rotation: snapped }, true);
    }
  };

  const handlePointerUp = () => {
    if (!drag) return;
    setGuides([]);

    if (drag.kind === 'move' || drag.kind === 'resize' || drag.kind === 'rotate' || drag.kind === 'connector-reattach') {
      commitHistorySnapshot(drag.initialSnapshot);
    } else if (drag.kind === 'marquee') {
      const bx = Math.min(drag.startX, drag.currentX);
      const by = Math.min(drag.startY, drag.currentY);
      const bw = Math.abs(drag.currentX - drag.startX);
      const bh = Math.abs(drag.currentY - drag.startY);
      if (bw > 6 || bh > 6) {
        const hits = sortedElements
          .filter((el) => {
            if (el.visible === false) return false;
            const b = getElementBounds(el, elementMap);
            return b.x < bx + bw && b.x + b.width > bx && b.y < by + bh && b.y + b.height > by;
          })
          .map((e) => e.id);
        setSelectedIds(hits);
      }
    } else if (drag.kind === 'create-shape') {
      const bw = Math.abs(drag.currentX - drag.startX);
      const bh = Math.abs(drag.currentY - drag.startY);
      if (bw < 14 && bh < 14) {
        createShapeAt(drag.shapeType, drag.startX, drag.startY);
      } else {
        const x = Math.min(drag.startX, drag.currentX);
        const y = Math.min(drag.startY, drag.currentY);
        const isSketch = activePage.renderStyle === 'sketch';
        addElement({
          type: drag.shapeType,
          name: drag.shapeType === 'sticky' ? 'Note' : drag.shapeType,
          x: Math.round(x),
          y: Math.round(y),
          width: Math.max(40, Math.round(bw)),
          height: Math.max(32, Math.round(bh)),
          rotation: 0,
          text: drag.shapeType === 'frame' ? 'Container Group' : drag.shapeType === 'text' ? 'Double-click to edit' : '',
          style: {
            ...defaultStyle,
            fill:
              drag.shapeType === 'sticky'
                ? '#fef08a'
                : drag.shapeType === 'text'
                ? 'transparent'
                : defaultStyle.fill,
            stroke:
              drag.shapeType === 'sticky'
                ? '#eab308'
                : drag.shapeType === 'text'
                ? 'transparent'
                : defaultStyle.stroke,
            strokeStyle: drag.shapeType === 'frame' ? 'dashed' : defaultStyle.strokeStyle,
            roughness: isSketch ? 1.35 : defaultStyle.roughness,
            shadow: drag.shapeType === 'text' || drag.shapeType === 'frame' ? false : defaultStyle.shadow,
          },
        });
      }
      if (!toolLock) setActiveTool('select');
    } else if (drag.kind === 'freehand') {
      if (drag.points.length > 0) {
        const minX = Math.min(...drag.points.map((p) => p.x));
        const minY = Math.min(...drag.points.map((p) => p.y));
        const maxX = Math.max(...drag.points.map((p) => p.x));
        const maxY = Math.max(...drag.points.map((p) => p.y));
        addElement(
          {
            type: 'freehand',
            name: drag.isHighlighter ? 'Highlighter Stroke' : 'Sketch Ink',
            x: minX,
            y: minY,
            width: Math.max(8, maxX - minX),
            height: Math.max(8, maxY - minY),
            rotation: 0,
            text: '',
            isHighlighter: drag.isHighlighter,
            points: drag.points,
            style: {
              ...defaultStyle,
              fill: 'transparent',
              stroke: drag.isHighlighter ? '#fde047' : defaultStyle.stroke,
              strokeWidth: drag.isHighlighter ? 14 : Math.max(2.5, defaultStyle.strokeWidth),
              opacity: drag.isHighlighter ? 0.42 : 1,
              shadow: false,
            },
          },
          false
        );
      }
    } else if (drag.kind === 'connector-new') {
      const dist = Math.hypot(drag.currentX - drag.startX, drag.currentY - drag.startY);
      if (dist > 14 || (drag.fromId && drag.hoverTargetId && drag.fromId !== drag.hoverTargetId)) {
        addElement({
          type: 'connector',
          name: 'Connector',
          x: drag.startX,
          y: drag.startY,
          x2: drag.currentX,
          y2: drag.currentY,
          width: 0,
          height: 0,
          rotation: 0,
          text: '',
          fromId: drag.fromId,
          fromAnchor: drag.fromAnchor,
          toId: drag.hoverTargetId,
          toAnchor: drag.hoverAnchor,
          routing: defaultRouting,
          startMarker: 'none',
          endMarker: defaultEndMarker,
          style: {
            ...defaultStyle,
            fill: 'transparent',
            stroke: defaultStyle.stroke === 'transparent' ? '#475569' : defaultStyle.stroke,
            shadow: false,
            fontSize: 11,
          },
        });
      }
      if (!toolLock) setActiveTool('select');
    }

    setDrag(null);
  };

  const handleDropShape = (e: React.DragEvent) => {
    e.preventDefault();
    const shapeType = e.dataTransfer.getData('application/x-master-draw-shape') as DrawElement['type'];
    if (!shapeType) return;
    const world = toWorld(e.clientX, e.clientY);
    createShapeAt(shapeType, world.x, world.y);
    setActiveTool('select');
  };

  // Single selected element handles (bounds + rotate OR connector endpoints)
  const singleSelected = selectedIds.length === 1 ? elementMap.get(selectedIds[0]) || null : null;
  const singleConnectorEndpoints =
    singleSelected?.type === 'connector'
      ? resolveConnectorEndpoints(singleSelected, elementMap)
      : null;

  const editingEl = editingElementId ? elementMap.get(editingElementId) || null : null;
  const editingConnectorMid =
    editingEl?.type === 'connector'
      ? (() => {
          const ep = resolveConnectorEndpoints(editingEl, elementMap);
          return buildConnectorPath(ep.start, ep.end, ep.startDir, ep.endDir, editingEl.routing || 'orthogonal')
            .labelPos;
        })()
      : null;

  // Grid SVG pattern size/colors synced to zoom & pan
  const gridStep = Math.max(8, activePage.gridSize * zoom);
  const gridOffsetX = ((panX % gridStep) + gridStep) % gridStep;
  const gridOffsetY = ((panY % gridStep) + gridStep) % gridStep;
  const isDarkBg =
    activePage.backgroundColor === '#0b172a' ||
    activePage.backgroundColor === '#09090b';
  const gridStroke =
    activePage.backgroundStyle === 'blueprint'
      ? isDarkBg
        ? 'rgba(96, 165, 250, 0.22)'
        : 'rgba(37, 99, 235, 0.14)'
      : isDarkBg
      ? 'rgba(148, 163, 184, 0.18)'
      : 'rgba(100, 116, 139, 0.22)';

  const cursorClass =
    activeTool === 'hand' || isSpaceDown || drag?.kind === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'eraser'
      ? 'cursor-crosshair'
      : activeTool === 'select'
      ? 'cursor-default'
      : 'cursor-crosshair';

  // Live drag-to-connect preview path
  const connectorPreview =
    drag?.kind === 'connector-new'
      ? buildConnectorPath(
          { x: drag.startX, y: drag.startY },
          { x: drag.currentX, y: drag.currentY },
          { x: 1, y: 0 },
          { x: -1, y: 0 },
          defaultRouting
        ).path
      : null;

  return (
    <div
      ref={containerRef}
      data-testid="master-draw-stage"
      onWheel={handleStageWheel}
      onPointerDown={handlePointerDownCanvas}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropShape}
      onContextMenu={(e) => {
        const target = (e.target as HTMLElement | null)?.closest('[data-draw-el]');
        if (target) {
          e.preventDefault();
          const elId = target.getAttribute('data-draw-el');
          if (elId) {
            if (!selectedIds.includes(elId)) setSelectedIds([elId]);
            setCtxMenu({ x: e.clientX, y: e.clientY, elementId: elId });
          }
        }
      }}
      className={`flex-1 relative overflow-hidden select-none ${cursorClass}`}
      style={{ backgroundColor: activePage.backgroundColor || '#ffffff' }}
    >
      {/* Background Vector Grid / Dots / Blueprint / Lined */}
      {activePage.backgroundStyle !== 'blank' && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          <defs>
            <pattern
              id="draw_bg_pattern"
              width={gridStep}
              height={gridStep}
              x={gridOffsetX}
              y={gridOffsetY}
              patternUnits="userSpaceOnUse"
            >
              {activePage.backgroundStyle === 'dots' ? (
                <circle cx={1.5} cy={1.5} r={Math.max(1, zoom * 1.15)} fill={gridStroke} />
              ) : activePage.backgroundStyle === 'lined' ? (
                <line x1={0} y1={gridStep} x2={gridStep} y2={gridStep} stroke={gridStroke} strokeWidth={1} />
              ) : (
                <path
                  d={`M ${gridStep} 0 L 0 0 0 ${gridStep}`}
                  fill="none"
                  stroke={gridStroke}
                  strokeWidth={activePage.backgroundStyle === 'blueprint' ? 1 : 0.75}
                />
              )}
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#draw_bg_pattern)" />
        </svg>
      )}

      {/* Floating Excalidraw-Style Center Top Tool Dock */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 px-2 py-1.5 rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md shadow-xl max-w-[95%] overflow-x-auto no-scrollbar"
      >
        <button
          type="button"
          onClick={() => setToolLock((v) => !v)}
          className={`p-1.5 rounded-xl transition-colors cursor-pointer mr-0.5 ${
            toolLock ? 'bg-pink-500/15 text-[#ec4899]' : 'text-muted-foreground hover:bg-secondary'
          }`}
          title={toolLock ? 'Tool Lock ON (stays active after drawing)' : 'Keep Selected Tool Active'}
        >
          {toolLock ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
        </button>
        <div className="h-5 w-px bg-border/60 mx-0.5" />
        {DOCK_TOOLS.map((tool) => {
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setActiveTool(tool.id)}
              title={tool.keyHint ? `${tool.label} (${tool.keyHint})` : tool.label}
              className={`relative p-1.5 rounded-xl transition-all cursor-pointer shrink-0 ${
                active
                  ? 'bg-[#ec4899] text-white shadow-sm'
                  : 'text-foreground/80 hover:bg-secondary hover:text-foreground'
              }`}
            >
              {tool.icon}
              {tool.keyHint && (
                <span
                  className={`absolute bottom-0.5 right-0.5 text-[7px] font-mono leading-none ${
                    active ? 'text-white/85' : 'text-muted-foreground'
                  }`}
                >
                  {tool.keyHint}
                </span>
              )}
            </button>
          );
        })}
        <div className="h-5 w-px bg-border/60 mx-0.5" />
        <button
          type="button"
          onClick={() =>
            updatePageSettings({
              renderStyle: activePage.renderStyle === 'crisp' ? 'sketch' : 'crisp',
            })
          }
          title="Toggle Excalidraw Hand-Drawn Sketch Style"
          className={`flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
            activePage.renderStyle === 'sketch'
              ? 'bg-pink-500/15 text-[#db2777] border border-pink-500/30'
              : 'hover:bg-secondary text-muted-foreground'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Sketch</span>
        </button>
      </div>

      {/* Main Infinite SVG World Layer */}
      <svg className="absolute inset-0 w-full h-full overflow-visible">
        <defs>
          <filter id="stage_drop_shadow" x="-15%" y="-15%" width="130%" height="135%">
            <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#0f172a" floodOpacity="0.11" />
          </filter>
          {connectorMarkers.map(([key, spec]) => {
            const id = `stage_${key}`;
            const orient = spec.end === 'start' ? 'auto-start-reverse' : 'auto';
            if (spec.type === 'arrow') {
              return (
                <marker key={id} id={id} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient={orient}>
                  <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill={spec.color} />
                </marker>
              );
            }
            if (spec.type === 'open-arrow') {
              return (
                <marker key={id} id={id} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient={orient}>
                  <path d="M 1.5 1.5 L 8.5 5 L 1.5 8.5" fill="none" stroke={spec.color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </marker>
              );
            }
            if (spec.type === 'diamond') {
              return (
                <marker key={id} id={id} viewBox="0 0 12 12" refX="10" refY="6" markerWidth="8" markerHeight="8" orient={orient}>
                  <path d="M 1 6 L 6 2 L 11 6 L 6 10 z" fill={spec.color} />
                </marker>
              );
            }
            return (
              <marker key={id} id={id} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6">
                <circle cx="5" cy="5" r="3.5" fill={spec.color} />
              </marker>
            );
          })}
        </defs>

        <g transform={`translate(${panX}, ${panY}) scale(${zoom})`}>
          {/* Render All Elements Sorted by zIndex */}
          {sortedElements.map((el) => {
            const isSel = selectedIds.includes(el.id);
            const showPorts =
              el.type !== 'connector' &&
              el.type !== 'freehand' &&
              (activeTool === 'connector' ||
                (activeTool === 'select' && (hoveredId === el.id || (selectedIds.length === 1 && isSel))));

            return (
              <MasterDrawElementView
                key={el.id}
                element={el}
                elementMap={elementMap}
                pageRenderStyle={activePage.renderStyle}
                pageBgColor={activePage.backgroundColor}
                isSelected={isSel}
                isEditing={editingElementId === el.id}
                showPorts={showPorts}
                onPointerDownElement={handlePointerDownElement}
                onDoubleClickElement={(e, targetEl) => {
                  e.stopPropagation();
                  if (targetEl.type !== 'freehand') startInlineEdit(targetEl);
                }}
                onStartConnectorFromPort={handleStartConnectorFromPort}
                onPointerEnterElement={(targetEl) => setHoveredId(targetEl.id)}
                onPointerLeaveElement={(targetEl) => {
                  if (hoveredId === targetEl.id) setHoveredId(null);
                }}
              />
            );
          })}

          {/* Hover Target Snap Highlight during Connector Draw */}
          {(drag?.kind === 'connector-new' || drag?.kind === 'connector-reattach') && drag.hoverTargetId && (
            (() => {
              const targetEl = elementMap.get(drag.hoverTargetId);
              if (!targetEl) return null;
              return (
                <rect
                  x={targetEl.x - 4}
                  y={targetEl.y - 4}
                  width={targetEl.width + 8}
                  height={targetEl.height + 8}
                  rx={10}
                  fill="none"
                  stroke="#ec4899"
                  strokeWidth={2}
                  strokeDasharray="5 3"
                  className="pointer-events-none"
                />
              );
            })()
          )}

          {/* Alignment Guides */}
          {guides.map((g, i) =>
            g.orientation === 'vertical' ? (
              <line
                key={i}
                x1={g.position}
                y1={g.start}
                x2={g.position}
                y2={g.end}
                stroke="#ec4899"
                strokeWidth={1.2 / zoom}
                strokeDasharray={`${4 / zoom} ${3 / zoom}`}
              />
            ) : (
              <line
                key={i}
                x1={g.start}
                y1={g.position}
                x2={g.end}
                y2={g.position}
                stroke="#ec4899"
                strokeWidth={1.2 / zoom}
                strokeDasharray={`${4 / zoom} ${3 / zoom}`}
              />
            )
          )}

          {/* Live Create-Shape Ghost Preview */}
          {drag?.kind === 'create-shape' && (
            <rect
              x={Math.min(drag.startX, drag.currentX)}
              y={Math.min(drag.startY, drag.currentY)}
              width={Math.abs(drag.currentX - drag.startX)}
              height={Math.abs(drag.currentY - drag.startY)}
              rx={drag.shapeType === 'rounded-rect' ? 12 : 4}
              fill="rgba(236, 72, 153, 0.12)"
              stroke="#ec4899"
              strokeWidth={1.8 / zoom}
              strokeDasharray={`${5 / zoom} ${3 / zoom}`}
            />
          )}

          {/* Live Freehand Stroke Preview */}
          {drag?.kind === 'freehand' && drag.points.length > 0 && (
            <path
              d={smoothFreehandPath(drag.points)}
              fill="none"
              stroke={drag.isHighlighter ? '#fde047' : defaultStyle.stroke}
              strokeWidth={drag.isHighlighter ? 14 : Math.max(2.5, defaultStyle.strokeWidth)}
              opacity={drag.isHighlighter ? 0.42 : 1}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Live Connector Preview */}
          {connectorPreview && (
            <path
              d={connectorPreview}
              fill="none"
              stroke="#ec4899"
              strokeWidth={2}
              strokeDasharray="6 3"
              markerEnd={`url(#stage_${defaultEndMarker}_end_ec4899)`}
            />
          )}

          {/* Marquee Selection Box */}
          {drag?.kind === 'marquee' && (
            <rect
              x={Math.min(drag.startX, drag.currentX)}
              y={Math.min(drag.startY, drag.currentY)}
              width={Math.abs(drag.currentX - drag.startX)}
              height={Math.abs(drag.currentY - drag.startY)}
              fill="rgba(236, 72, 153, 0.10)"
              stroke="#ec4899"
              strokeWidth={1.5 / zoom}
            />
          )}

          {/* Multi-Selection Outline Boxes */}
          {selectedIds.length > 1 &&
            selectedIds.map((id) => {
              const el = elementMap.get(id);
              if (!el || el.type === 'connector') return null;
              const b = getElementBounds(el, elementMap);
              return (
                <rect
                  key={`msel-${id}`}
                  x={b.x - 3}
                  y={b.y - 3}
                  width={b.width + 6}
                  height={b.height + 6}
                  fill="none"
                  stroke="#ec4899"
                  strokeWidth={1.5 / zoom}
                  strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                  className="pointer-events-none"
                />
              );
            })}

          {/* Single Selection Transform Box + 8 Resize Handles + Rotate Handle */}
          {singleSelected && singleSelected.type !== 'connector' && !singleSelected.locked && (
            (() => {
              const b = getElementBounds(singleSelected, elementMap);
              const hs = 8 / zoom;
              const half = hs / 2;
              const handles: Array<{
                h: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
                hx: number;
                hy: number;
                cur: string;
              }> = [
                { h: 'nw', hx: b.x, hy: b.y, cur: 'nwse-resize' },
                { h: 'n', hx: b.x + b.width / 2, hy: b.y, cur: 'ns-resize' },
                { h: 'ne', hx: b.x + b.width, hy: b.y, cur: 'nesw-resize' },
                { h: 'e', hx: b.x + b.width, hy: b.y + b.height / 2, cur: 'ew-resize' },
                { h: 'se', hx: b.x + b.width, hy: b.y + b.height, cur: 'nwse-resize' },
                { h: 's', hx: b.x + b.width / 2, hy: b.y + b.height, cur: 'ns-resize' },
                { h: 'sw', hx: b.x, hy: b.y + b.height, cur: 'nesw-resize' },
                { h: 'w', hx: b.x, hy: b.y + b.height / 2, cur: 'ew-resize' },
              ];
              return (
                <g>
                  <rect
                    x={b.x - 2}
                    y={b.y - 2}
                    width={b.width + 4}
                    height={b.height + 4}
                    fill="none"
                    stroke="#ec4899"
                    strokeWidth={1.6 / zoom}
                    className="pointer-events-none"
                  />
                  {singleSelected.type !== 'freehand' && (
                    <>
                      {/* Rotation stem */}
                      <line
                        x1={b.x + b.width / 2}
                        y1={b.y}
                        x2={b.x + b.width / 2}
                        y2={b.y - 24 / zoom}
                        stroke="#ec4899"
                        strokeWidth={1.2 / zoom}
                      />
                      <circle
                        cx={b.x + b.width / 2}
                        cy={b.y - 24 / zoom}
                        r={5 / zoom}
                        fill="#ffffff"
                        stroke="#ec4899"
                        strokeWidth={1.8 / zoom}
                        className="cursor-grab"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setDrag({
                            kind: 'rotate',
                            elementId: singleSelected.id,
                            cx: singleSelected.x + singleSelected.width / 2,
                            cy: singleSelected.y + singleSelected.height / 2,
                            initialSnapshot: JSON.parse(JSON.stringify(activeTab.pages)),
                          });
                        }}
                      />
                      {/* Resize handles */}
                      {handles.map((item) => (
                        <rect
                          key={item.h}
                          x={item.hx - half}
                          y={item.hy - half}
                          width={hs}
                          height={hs}
                          rx={1.5 / zoom}
                          fill="#ffffff"
                          stroke="#ec4899"
                          strokeWidth={1.6 / zoom}
                          style={{ cursor: item.cur }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setDrag({
                              kind: 'resize',
                              elementId: singleSelected.id,
                              handle: item.h,
                              startWorldX: toWorld(e.clientX, e.clientY).x,
                              startWorldY: toWorld(e.clientX, e.clientY).y,
                              initBox: {
                                x: singleSelected.x,
                                y: singleSelected.y,
                                width: singleSelected.width,
                                height: singleSelected.height,
                              },
                              initialSnapshot: JSON.parse(JSON.stringify(activeTab.pages)),
                            });
                          }}
                        />
                      ))}
                    </>
                  )}
                </g>
              );
            })()
          )}

          {/* Connector Endpoint Re-Attach Handles */}
          {singleSelected?.type === 'connector' && singleConnectorEndpoints && !singleSelected.locked && (
            <g>
              {(
                [
                  { side: 'from' as const, pt: singleConnectorEndpoints.start },
                  { side: 'to' as const, pt: singleConnectorEndpoints.end },
                ]
              ).map((ep) => (
                <circle
                  key={ep.side}
                  cx={ep.pt.x}
                  cy={ep.pt.y}
                  r={6 / zoom}
                  fill="#ffffff"
                  stroke="#ec4899"
                  strokeWidth={2 / zoom}
                  className="cursor-crosshair"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDrag({
                      kind: 'connector-reattach',
                      connectorId: singleSelected.id,
                      endSide: ep.side,
                      currentX: ep.pt.x,
                      currentY: ep.pt.y,
                      hoverTargetId: null,
                      hoverAnchor: 'auto',
                      initialSnapshot: JSON.parse(JSON.stringify(activeTab.pages)),
                    });
                  }}
                />
              ))}
            </g>
          )}
        </g>
      </svg>

      {/* Inline Text Editing Overlay Positioned Right Over Shape or Connector Label */}
      {editingEl && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            left:
              editingEl.type === 'connector' && editingConnectorMid
                ? panX + (editingConnectorMid.x - 80) * zoom
                : panX + editingEl.x * zoom,
            top:
              editingEl.type === 'connector' && editingConnectorMid
                ? panY + (editingConnectorMid.y - 22) * zoom
                : panY + editingEl.y * zoom,
            width: editingEl.type === 'connector' ? 160 * zoom : Math.max(120, editingEl.width) * zoom,
            height: editingEl.type === 'connector' ? 44 * zoom : Math.max(44, editingEl.height) * zoom,
          }}
          className="z-30 flex items-center justify-center p-1.5"
        >
          <textarea
            autoFocus
            value={inlineDraft}
            onChange={(e) => setInlineDraft(e.target.value)}
            onBlur={commitInlineEdit}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setEditingElementId(null);
              } else if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                commitInlineEdit();
              }
            }}
            style={{
              fontSize: `${Math.max(11, editingEl.style.fontSize * zoom)}px`,
              textAlign: editingEl.style.textAlign,
              color: editingEl.style.textColor || '#0f172a',
            }}
            className="w-full h-full resize-none rounded-lg border-2 border-[#ec4899] bg-background/95 p-1.5 font-semibold shadow-lg focus:outline-none"
          />
        </div>
      )}

      {/* Floating Minimap (Bottom-Right) */}
      {showMinimap && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            const normX = (e.clientX - rect.left) / rect.width;
            const normY = (e.clientY - rect.top) / rect.height;
            const worldCenterX = -200 + normX * 1800;
            const worldCenterY = -120 + normY * 1200;
            const stageW = containerRef.current?.clientWidth || 900;
            const stageH = containerRef.current?.clientHeight || 600;
            setViewport(stageW / 2 - worldCenterX * zoom, stageH / 2 - worldCenterY * zoom, zoom);
          }}
          className="hidden sm:block absolute bottom-16 right-3 w-40 h-[104px] rounded-xl border border-border bg-card/90 backdrop-blur-md shadow-lg overflow-hidden z-20 cursor-pointer"
          title="Click Minimap to Jump Viewport"
        >
          <svg viewBox="-200 -120 1800 1200" className="w-full h-full">
            {sortedElements.map((el) => {
              if (el.visible === false || el.type === 'connector') return null;
              return (
                <rect
                  key={`mm-${el.id}`}
                  x={el.x}
                  y={el.y}
                  width={Math.max(20, el.width)}
                  height={Math.max(14, el.height)}
                  rx={6}
                  fill={el.style.stroke === 'transparent' ? '#94a3b8' : el.style.stroke}
                  fillOpacity={0.55}
                />
              );
            })}
            <rect
              x={-panX / zoom}
              y={-panY / zoom}
              width={(containerRef.current?.clientWidth || 900) / zoom}
              height={(containerRef.current?.clientHeight || 600) / zoom}
              fill="rgba(236, 72, 153, 0.1)"
              stroke="#ec4899"
              strokeWidth={18}
            />
          </svg>
        </div>
      )}

      {/* Right-Click Context Menu */}
      {ctxMenu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          className="fixed z-50 w-44 rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl p-1 text-xs"
        >
          <button
            type="button"
            onClick={() => {
              const targetEl = elementMap.get(ctxMenu.elementId);
              setCtxMenu(null);
              if (targetEl) startInlineEdit(targetEl);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-secondary cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" /> Edit Label
          </button>
          <button
            type="button"
            onClick={() => {
              setCtxMenu(null);
              duplicateSelected();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-secondary cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" /> Duplicate
          </button>
          <button
            type="button"
            onClick={() => {
              setCtxMenu(null);
              bringToFront();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-secondary cursor-pointer"
          >
            <ArrowUpToLine className="h-3.5 w-3.5" /> Bring to Front
          </button>
          <button
            type="button"
            onClick={() => {
              setCtxMenu(null);
              sendToBack();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-secondary cursor-pointer"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" /> Send to Back
          </button>
          <button
            type="button"
            onClick={() => {
              setCtxMenu(null);
              toggleLockSelected();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-secondary cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" /> Toggle Lock
          </button>
          <div className="my-1 border-t border-border/60" />
          <button
            type="button"
            onClick={() => {
              setCtxMenu(null);
              deleteSelected();
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-rose-500/15 text-rose-500 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>
      )}
    </div>
  );
};
