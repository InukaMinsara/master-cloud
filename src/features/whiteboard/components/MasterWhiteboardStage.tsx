import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BringToFront,
  Copy,
  Maximize2,
  Mic,
  Minus,
  Plus,
  RotateCw,
  ThumbsUp,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  buildSmoothInkPath,
  computeConnectorGeometry,
  detectInkShape,
} from '../whiteboardEngine';
import { BOARD_SURFACES, REACTION_EMOJIS, STICKY_COLORS } from '../whiteboardTemplates';
import { useMasterWhiteboardStore } from '../stores/useMasterWhiteboardStore';
import {
  AudioNoteElement,
  ConnectorElement,
  FrameElement,
  ImageElement,
  InkElement,
  InkPoint,
  PollElement,
  ShapeElement,
  StampElement,
  StickyElement,
  TextElement,
  WhiteboardElement,
} from '../types';

function renderShapeSvg(el: ShapeElement) {
  const { width: w, height: h, fill, stroke, strokeWidth, shape } = el;
  if (shape === 'circle') {
    return <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - strokeWidth} ry={h / 2 - strokeWidth} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  }
  if (shape === 'diamond') {
    return <polygon points={`${w / 2},${strokeWidth} ${w - strokeWidth},${h / 2} ${w / 2},${h - strokeWidth} ${strokeWidth},${h / 2}`} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />;
  }
  if (shape === 'triangle') {
    return <polygon points={`${w / 2},${strokeWidth} ${w - strokeWidth},${h - strokeWidth} ${strokeWidth},${h - strokeWidth}`} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />;
  }
  if (shape === 'star') {
    const cx = w / 2;
    const cy = h / 2;
    const outerR = Math.min(w, h) * 0.46;
    const innerR = outerR * 0.44;
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
    }
    return <polygon points={pts.join(' ')} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />;
  }
  if (shape === 'callout') {
    const r = 14;
    const tailY = h - 18;
    const path = `M ${r} ${strokeWidth} H ${w - r} Q ${w - strokeWidth} ${strokeWidth} ${w - strokeWidth} ${r} V ${tailY - r} Q ${w - strokeWidth} ${tailY} ${w - r} ${tailY} H 48 L 24 ${h - 2} L 30 ${tailY} H ${r} Q ${strokeWidth} ${tailY} ${strokeWidth} ${tailY - r} V ${r} Q ${strokeWidth} ${strokeWidth} ${r} ${strokeWidth} Z`;
    return <path d={path} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />;
  }
  const rx = shape === 'rounded' ? 16 : 3;
  return <rect x={strokeWidth / 2} y={strokeWidth / 2} width={w - strokeWidth} height={h - strokeWidth} rx={rx} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
}

export const MasterWhiteboardStage: React.FC = () => {
  const navigate = useNavigate();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const {
    doc,
    activeTool,
    activeShape,
    activeStampEmoji,
    penColor,
    penWidth,
    stickyColor,
    inkToShapeEnabled,
    selectedIds,
    laserTrails,
    collaborators,
    showRuler,
    rulerX,
    rulerY,
    rulerAngle,
    spotlightEnabled,
    spotlightY,
    presentingFrameIdx,
    setTool,
    setSelectedIds,
    setPanZoom,
    zoomAtPoint,
    resetView,
    fitToContent,
    addElement,
    updateElement,
    commitElements,
    deleteSelected,
    duplicateSelected,
    bringToFront,
    voteSticky,
    reactSticky,
    votePoll,
    pushLaserTrail,
    pruneLaserTrails,
    updateRuler,
    setSpotlightY,
    nextPresentationFrame,
    prevPresentationFrame,
    stopPresentation,
    broadcastCursor,
    setSaveMessage,
  } = useMasterWhiteboardStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);

  // Active gesture state
  const [draftInk, setDraftInk] = useState<InkPoint[] | null>(null);
  const [draftConn, setDraftConn] = useState<{ x1: number; y1: number; x2: number; y2: number; fromId?: string | null } | null>(null);

  const interactionRef = useRef<{
    mode: 'idle' | 'pan' | 'draw' | 'drag-el' | 'resize-el' | 'connector' | 'erase' | 'ruler' | 'spotlight';
    startScreenX: number;
    startScreenY: number;
    startWorldX: number;
    startWorldY: number;
    initPanX: number;
    initPanY: number;
    targetId?: string;
    initX?: number;
    initY?: number;
    initW?: number;
    initH?: number;
    initAngle?: number;
    hasMoved?: boolean;
  }>({ mode: 'idle', startScreenX: 0, startScreenY: 0, startWorldX: 0, startWorldY: 0, initPanX: 0, initPanY: 0 });

  const surfaceMeta = BOARD_SURFACES.find((s) => s.id === doc.surface) || BOARD_SURFACES[0];
  const isDarkBoard = surfaceMeta.isDark;

  // Laser animation trail pruner
  useEffect(() => {
    if (laserTrails.length === 0) return;
    const t = window.setInterval(() => pruneLaserTrails(), 180);
    return () => window.clearInterval(t);
  }, [laserTrails.length, pruneLaserTrails]);

  // Space key hold for instant panning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        setSpaceDown(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Clipboard image paste (Ctrl+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (!blob) continue;
          const reader = new FileReader();
          reader.onload = () => {
            const src = String(reader.result || '');
            const img = new Image();
            img.onload = () => {
              const cx = (window.innerWidth / 2 - doc.panX) / doc.zoom;
              const cy = (window.innerHeight / 2 - doc.panY) / doc.zoom;
              const scale = Math.min(1, 420 / Math.max(img.width, img.height, 1));
              addElement(
                {
                  id: `paste-img-${Date.now()}`,
                  kind: 'image',
                  x: cx - (img.width * scale) / 2,
                  y: cy - (img.height * scale) / 2,
                  width: Math.max(120, Math.round(img.width * scale)),
                  height: Math.max(90, Math.round(img.height * scale)),
                  src,
                  title: 'Pasted Image',
                  zIndex: doc.elements.length + 5,
                },
                true
              );
            };
            img.src = src;
          };
          reader.readAsDataURL(blob);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [doc.panX, doc.panY, doc.zoom, doc.elements.length, addElement]);

  const toWorld = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    const sx = clientX - (rect?.left || 0);
    const sy = clientY - (rect?.top || 0);
    return {
      sx,
      sy,
      wx: (sx - doc.panX) / doc.zoom,
      wy: (sy - doc.panY) / doc.zoom,
    };
  };

  const findElementAt = (wx: number, wy: number): WhiteboardElement | null => {
    const sorted = [...doc.elements].sort((a, b) => b.zIndex - a.zIndex);
    for (const el of sorted) {
      if (el.kind === 'connector') continue;
      if (wx >= el.x && wx <= el.x + el.width && wy >= el.y && wy <= el.y + el.height) {
        return el;
      }
    }
    return null;
  };

  const eraseAt = (wx: number, wy: number) => {
    const hit = doc.elements.find((el) => {
      if (el.kind === 'ink') {
        return el.points.some((p) => Math.hypot(p.x - wx, p.y - wy) < Math.max(14, el.strokeWidth + 8));
      }
      if (el.kind === 'connector') {
        const g = computeConnectorGeometry(el, doc.elements);
        const mx = (g.x1 + g.x2) / 2;
        const my = (g.y1 + g.y2) / 2;
        return Math.hypot(mx - wx, my - wy) < 28;
      }
      return wx >= el.x && wx <= el.x + el.width && wy >= el.y && wy <= el.y + el.height;
    });
    if (hit) {
      commitElements(doc.elements.filter((e) => e.id !== hit.id));
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || spaceDown || activeTool === 'hand') {
      e.currentTarget.setPointerCapture(e.pointerId);
      interactionRef.current = {
        mode: 'pan',
        startScreenX: e.clientX,
        startScreenY: e.clientY,
        startWorldX: 0,
        startWorldY: 0,
        initPanX: doc.panX,
        initPanY: doc.panY,
      };
      return;
    }

    const { wx, wy } = toWorld(e.clientX, e.clientY);

    if (activeTool === 'eraser') {
      e.currentTarget.setPointerCapture(e.pointerId);
      interactionRef.current.mode = 'erase';
      eraseAt(wx, wy);
      return;
    }

    if (activeTool === 'pen' || activeTool === 'highlighter' || activeTool === 'laser') {
      e.currentTarget.setPointerCapture(e.pointerId);
      interactionRef.current.mode = 'draw';
      setDraftInk([{ x: wx, y: wy, p: 1 }]);
      return;
    }

    if (activeTool === 'connector') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const hit = findElementAt(wx, wy);
      interactionRef.current.mode = 'connector';
      setDraftConn({
        x1: hit ? hit.x + hit.width / 2 : wx,
        y1: hit ? hit.y + hit.height / 2 : wy,
        x2: wx,
        y2: wy,
        fromId: hit?.id || null,
      });
      return;
    }

    // One-click placement tools
    const maxZ = doc.elements.reduce((m, el) => Math.max(m, el.zIndex), 1) + 1;

    if (activeTool === 'sticky') {
      const id = `sticky-${Date.now()}`;
      addElement(
        {
          id,
          kind: 'sticky',
          x: wx - 105,
          y: wy - 70,
          width: 210,
          height: 145,
          text: 'New Idea...',
          color: stickyColor,
          votes: 0,
          reactions: {},
          zIndex: maxZ,
        },
        true
      );
      setEditingId(id);
      setTool('select');
      return;
    }

    if (activeTool === 'shape') {
      const id = `shape-${Date.now()}`;
      addElement(
        {
          id,
          kind: 'shape',
          shape: activeShape,
          x: wx - 85,
          y: wy - 50,
          width: 170,
          height: activeShape === 'circle' || activeShape === 'diamond' || activeShape === 'star' ? 120 : 96,
          text: activeShape === 'diamond' ? 'Decision?' : 'Node',
          fill: isDarkBoard ? '#1e293b' : '#dbeafe',
          stroke: isDarkBoard ? '#60a5fa' : '#2563eb',
          strokeWidth: 2,
          zIndex: maxZ,
        },
        true
      );
      setEditingId(id);
      setTool('select');
      return;
    }

    if (activeTool === 'text') {
      const id = `text-${Date.now()}`;
      addElement(
        {
          id,
          kind: 'text',
          x: wx - 110,
          y: wy - 20,
          width: 240,
          height: 46,
          text: 'Double-click to type',
          color: isDarkBoard ? '#ffffff' : '#0f172a',
          fontSize: 20,
          fontWeight: 'bold',
          fontFamily: 'sans',
          zIndex: maxZ,
        },
        true
      );
      setEditingId(id);
      setTool('select');
      return;
    }

    if (activeTool === 'frame') {
      const frameCount = doc.elements.filter((el) => el.kind === 'frame').length + 1;
      const id = `frame-${Date.now()}`;
      addElement(
        {
          id,
          kind: 'frame',
          x: wx - 220,
          y: wy - 160,
          width: 440,
          height: 320,
          title: `Section ${frameCount}`,
          fill: isDarkBoard ? '#1e293b' : '#f8fafc',
          stroke: '#94a3b8',
          orderIndex: frameCount,
          zIndex: 0,
        },
        true
      );
      setTool('select');
      return;
    }

    if (activeTool === 'stamp') {
      addElement({
        id: `stamp-${Date.now()}`,
        kind: 'stamp',
        x: wx - 26,
        y: wy - 26,
        width: 52,
        height: 52,
        emoji: activeStampEmoji,
        zIndex: maxZ,
      });
      return;
    }

    // Empty stage click in select mode -> deselect or drag-pan
    setSelectedIds([]);
    setEditingId(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    interactionRef.current = {
      mode: 'pan',
      startScreenX: e.clientX,
      startScreenY: e.clientY,
      startWorldX: wx,
      startWorldY: wy,
      initPanX: doc.panX,
      initPanY: doc.panY,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const { wx, wy } = toWorld(e.clientX, e.clientY);
    broadcastCursor(wx, wy);

    const ir = interactionRef.current;
    if (ir.mode === 'idle') return;

    if (ir.mode === 'pan') {
      const dx = e.clientX - ir.startScreenX;
      const dy = e.clientY - ir.startScreenY;
      setPanZoom(ir.initPanX + dx, ir.initPanY + dy, doc.zoom);
      return;
    }

    if (ir.mode === 'draw') {
      setDraftInk((prev) => (prev ? [...prev, { x: wx, y: wy, p: 1 }] : [{ x: wx, y: wy, p: 1 }]));
      return;
    }

    if (ir.mode === 'erase') {
      eraseAt(wx, wy);
      return;
    }

    if (ir.mode === 'connector') {
      setDraftConn((prev) => (prev ? { ...prev, x2: wx, y2: wy } : null));
      return;
    }

    if (ir.mode === 'drag-el' && ir.targetId) {
      const dx = (e.clientX - ir.startScreenX) / doc.zoom;
      const dy = (e.clientY - ir.startScreenY) / doc.zoom;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) ir.hasMoved = true;
      updateElement(
        ir.targetId,
        {
          x: (ir.initX || 0) + dx,
          y: (ir.initY || 0) + dy,
        },
        false
      );
      return;
    }

    if (ir.mode === 'resize-el' && ir.targetId) {
      const dx = (e.clientX - ir.startScreenX) / doc.zoom;
      const dy = (e.clientY - ir.startScreenY) / doc.zoom;
      ir.hasMoved = true;
      updateElement(
        ir.targetId,
        {
          width: Math.max(80, (ir.initW || 160) + dx),
          height: Math.max(48, (ir.initH || 100) + dy),
        },
        false
      );
      return;
    }

    if (ir.mode === 'ruler') {
      const dx = e.clientX - ir.startScreenX;
      const dy = e.clientY - ir.startScreenY;
      updateRuler((ir.initX || 0) + dx, (ir.initY || 0) + dy, rulerAngle);
      return;
    }

    if (ir.mode === 'spotlight') {
      setSpotlightY(Math.max(80, Math.min(window.innerHeight - 60, e.clientY)));
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const ir = interactionRef.current;
    const { wx, wy } = toWorld(e.clientX, e.clientY);

    if (ir.mode === 'draw' && draftInk && draftInk.length > 0) {
      if (activeTool === 'laser') {
        pushLaserTrail(draftInk);
      } else {
        const recognized = activeTool === 'pen' && inkToShapeEnabled ? detectInkShape(draftInk) : null;
        const maxZ = doc.elements.reduce((m, el) => Math.max(m, el.zIndex), 1) + 1;

        if (recognized) {
          if (recognized.kind === 'line') {
            addElement({
              id: `ink-line-${Date.now()}`,
              kind: 'connector',
              x: recognized.x,
              y: recognized.y,
              x2: recognized.x2 || recognized.x + recognized.width,
              y2: recognized.y2 || recognized.y,
              width: recognized.width,
              height: recognized.height,
              stroke: penColor,
              strokeWidth: Math.max(2, penWidth),
              arrowEnd: true,
              curved: false,
              zIndex: maxZ,
            });
          } else {
            addElement({
              id: `ink-shape-${Date.now()}`,
              kind: 'shape',
              shape: recognized.kind,
              x: recognized.x,
              y: recognized.y,
              width: Math.max(60, recognized.width),
              height: Math.max(60, recognized.height),
              text: '',
              fill: 'transparent',
              stroke: penColor,
              strokeWidth: Math.max(2, penWidth),
              zIndex: maxZ,
            });
          }
          setSaveMessage(`Ink-to-Shape ✨ snapped into ${recognized.kind}`);
          setTimeout(() => setSaveMessage(null), 1600);
        } else {
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          draftInk.forEach((p) => {
            if (p.x < minX) minX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.x > maxX) maxX = p.x;
            if (p.y > maxY) maxY = p.y;
          });
          addElement({
            id: `ink-${Date.now()}`,
            kind: 'ink',
            x: minX,
            y: minY,
            width: Math.max(12, maxX - minX),
            height: Math.max(12, maxY - minY),
            points: draftInk,
            stroke: activeTool === 'highlighter' ? '#facc15' : penColor,
            strokeWidth: activeTool === 'highlighter' ? Math.max(18, penWidth * 4) : penWidth,
            isHighlighter: activeTool === 'highlighter',
            opacity: activeTool === 'highlighter' ? 0.42 : 1,
            zIndex: maxZ,
          });
        }
      }
      setDraftInk(null);
    }

    if (ir.mode === 'connector' && draftConn) {
      const hitEnd = findElementAt(wx, wy);
      const dist = Math.hypot(draftConn.x2 - draftConn.x1, draftConn.y2 - draftConn.y1);
      if (dist > 14 || hitEnd) {
        addElement({
          id: `conn-${Date.now()}`,
          kind: 'connector',
          fromId: draftConn.fromId || null,
          toId: hitEnd && hitEnd.id !== draftConn.fromId ? hitEnd.id : null,
          x: draftConn.x1,
          y: draftConn.y1,
          x2: hitEnd ? hitEnd.x + hitEnd.width / 2 : draftConn.x2,
          y2: hitEnd ? hitEnd.y + hitEnd.height / 2 : draftConn.y2,
          width: Math.abs(draftConn.x2 - draftConn.x1) || 20,
          height: Math.abs(draftConn.y2 - draftConn.y1) || 20,
          stroke: isDarkBoard ? '#93c5fd' : '#475569',
          strokeWidth: 2.5,
          arrowEnd: true,
          curved: true,
          zIndex: doc.elements.length + 3,
        });
      }
      setDraftConn(null);
      setTool('select');
    }

    if ((ir.mode === 'drag-el' || ir.mode === 'resize-el') && ir.hasMoved) {
      commitElements(doc.elements);
    }

    interactionRef.current = { mode: 'idle', startScreenX: 0, startScreenY: 0, startWorldX: 0, startWorldY: 0, initPanX: 0, initPanY: 0 };
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = stageRef.current?.getBoundingClientRect();
    const sx = e.clientX - (rect?.left || 0);
    const sy = e.clientY - (rect?.top || 0);
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY > 0 ? 0.92 : 1.09;
      zoomAtPoint(doc.zoom * factor, sx, sy);
    }
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const { wx, wy } = toWorld(e.clientX, e.clientY);
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 420 / Math.max(img.width, img.height, 1));
        addElement(
          {
            id: `drop-img-${Date.now()}`,
            kind: 'image',
            x: wx - (img.width * scale) / 2,
            y: wy - (img.height * scale) / 2,
            width: Math.max(120, Math.round(img.width * scale)),
            height: Math.max(90, Math.round(img.height * scale)),
            src,
            title: file.name,
            zIndex: doc.elements.length + 5,
          },
          true
        );
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  // Surface CSS pattern builder scaled to pan & zoom
  const patternStyle: React.CSSProperties = useMemo(() => {
    const gap = 28 * doc.zoom;
    const pos = `${doc.panX}px ${doc.panY}px`;
    if (doc.surface === 'dots-light') {
      return {
        backgroundColor: '#f8fafc',
        backgroundImage: 'radial-gradient(circle, #cbd5e1 1.4px, transparent 1.4px)',
        backgroundSize: `${gap}px ${gap}px`,
        backgroundPosition: pos,
      };
    }
    if (doc.surface === 'grid-light') {
      return {
        backgroundColor: '#ffffff',
        backgroundImage: 'linear-gradient(to right, #f1f5f9 1px, transparent 1px), linear-gradient(to bottom, #f1f5f9 1px, transparent 1px)',
        backgroundSize: `${gap}px ${gap}px`,
        backgroundPosition: pos,
      };
    }
    if (doc.surface === 'lined-notebook') {
      return {
        backgroundColor: '#fefce8',
        backgroundImage: 'linear-gradient(to bottom, #fde68a 1px, transparent 1px)',
        backgroundSize: `100% ${gap * 1.15}px`,
        backgroundPosition: `0 ${doc.panY}px`,
      };
    }
    if (doc.surface === 'chalkboard-green') {
      return { backgroundColor: '#133e27' };
    }
    if (doc.surface === 'blackboard-dark') {
      return { backgroundColor: '#0f172a' };
    }
    return { backgroundColor: '#ffffff' };
  }, [doc.surface, doc.panX, doc.panY, doc.zoom]);

  const sortedElements = useMemo(
    () => [...doc.elements].sort((a, b) => a.zIndex - b.zIndex),
    [doc.elements]
  );

  const selectedSingle = selectedIds.length === 1 ? doc.elements.find((e) => e.id === selectedIds[0]) : null;
  const framesList = useMemo(
    () => doc.elements.filter((e): e is FrameElement => e.kind === 'frame').sort((a, b) => a.orderIndex - b.orderIndex),
    [doc.elements]
  );

  const cursorClass =
    spaceDown || activeTool === 'hand'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'pen' || activeTool === 'highlighter' || activeTool === 'laser' || activeTool === 'connector'
      ? 'cursor-crosshair'
      : activeTool === 'eraser'
      ? 'cursor-cell'
      : 'cursor-default';

  const startElementDrag = (e: React.PointerEvent, el: WhiteboardElement, mode: 'drag-el' | 'resize-el') => {
    if (activeTool !== 'select' && activeTool !== 'sticky') return;
    e.stopPropagation();
    setSelectedIds([el.id]);
    interactionRef.current = {
      mode,
      startScreenX: e.clientX,
      startScreenY: e.clientY,
      startWorldX: 0,
      startWorldY: 0,
      initPanX: doc.panX,
      initPanY: doc.panY,
      targetId: el.id,
      initX: el.x,
      initY: el.y,
      initW: el.width,
      initH: el.height,
      hasMoved: false,
    };
  };

  return (
    <div
      ref={stageRef}
      style={patternStyle}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onWheel={handleWheel}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleFileDrop}
      className={`relative h-screen w-screen overflow-hidden select-none touch-none ${cursorClass}`}
    >
      {/* Transformed Infinite World Layer */}
      <div
        className="origin-top-left will-change-transform"
        style={{
          transform: `translate(${doc.panX}px, ${doc.panY}px) scale(${doc.zoom})`,
        }}
      >
        {/* SVG Overlay Layer for Connectors, Ink, Highlighter, & Ephemeral Laser Trails */}
        <svg
          className="overflow-visible pointer-events-none absolute top-0 left-0"
          width="1"
          height="1"
        >
          <defs>
            <marker id="wb-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3.5" orient="auto">
              <polygon points="0 0, 9 3.5, 0 7" fill="context-stroke" />
            </marker>
          </defs>

          {/* Saved Connectors */}
          {sortedElements
            .filter((el): el is ConnectorElement => el.kind === 'connector')
            .map((conn) => {
              const g = computeConnectorGeometry(conn, doc.elements);
              const isSel = selectedIds.includes(conn.id);
              return (
                <g
                  key={conn.id}
                  className="pointer-events-auto cursor-pointer"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedIds([conn.id]);
                  }}
                >
                  <path
                    d={g.path}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                  />
                  <path
                    d={g.path}
                    fill="none"
                    stroke={isSel ? '#f59e0b' : conn.stroke}
                    strokeWidth={conn.strokeWidth}
                    strokeLinecap="round"
                    markerEnd={conn.arrowEnd ? 'url(#wb-arrow)' : undefined}
                  />
                </g>
              );
            })}

          {/* Draft Connector Drag Line */}
          {draftConn && (
            <line
              x1={draftConn.x1}
              y1={draftConn.y1}
              x2={draftConn.x2}
              y2={draftConn.y2}
              stroke="#f59e0b"
              strokeWidth={3}
              strokeDasharray="6 4"
            />
          )}

          {/* Ink & Highlighter Strokes */}
          {sortedElements
            .filter((el): el is InkElement => el.kind === 'ink')
            .map((ink) => (
              <path
                key={ink.id}
                d={buildSmoothInkPath(ink.points)}
                fill="none"
                stroke={ink.stroke}
                strokeWidth={ink.strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={ink.isHighlighter ? 0.42 : ink.opacity ?? 1}
              />
            ))}

          {/* Active Freehand Ink Preview */}
          {draftInk && (
            <path
              d={buildSmoothInkPath(draftInk)}
              fill="none"
              stroke={activeTool === 'laser' ? '#ef4444' : activeTool === 'highlighter' ? '#facc15' : penColor}
              strokeWidth={activeTool === 'highlighter' ? Math.max(18, penWidth * 4) : activeTool === 'laser' ? 6 : penWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={activeTool === 'highlighter' ? 0.45 : 1}
            />
          )}

          {/* Fading Laser Pointer Trails */}
          {laserTrails.map((trail) => (
            <path
              key={trail.id}
              d={buildSmoothInkPath(trail.points)}
              fill="none"
              stroke="#ef4444"
              strokeWidth={5}
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                filter: 'drop-shadow(0 0 8px #ef4444)',
                opacity: Math.max(0.1, 1 - (Date.now() - trail.createdAt) / 1800),
              }}
            />
          ))}
        </svg>

        {/* Interactive Board Card / Object Layer */}
        {sortedElements.map((el) => {
          if (el.kind === 'ink' || el.kind === 'connector') return null;
          const isSelected = selectedIds.includes(el.id);

          if (el.kind === 'frame') {
            const f = el as FrameElement;
            return (
              <div
                key={f.id}
                onPointerDown={(e) => startElementDrag(e, f, 'drag-el')}
                style={{ left: f.x, top: f.y, width: f.width, height: f.height, backgroundColor: f.fill, borderColor: isSelected ? '#f59e0b' : f.stroke }}
                className="absolute rounded-2xl border-2 border-dashed bg-opacity-50 transition-shadow"
              >
                <div
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingId(f.id);
                  }}
                  className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200/50 cursor-move"
                >
                  {editingId === f.id ? (
                    <input
                      autoFocus
                      value={f.title}
                      onChange={(e) => updateElement(f.id, { title: e.target.value }, false)}
                      onBlur={() => {
                        setEditingId(null);
                        commitElements(doc.elements);
                      }}
                      className="w-full rounded bg-white/90 px-2 py-0.5 text-sm font-bold text-slate-800 outline-none"
                    />
                  ) : (
                    <span className={`text-sm font-bold ${isDarkBoard ? 'text-white' : 'text-slate-700'}`}>
                      {f.orderIndex}. {f.title}
                    </span>
                  )}
                </div>
                {isSelected && (
                  <div
                    onPointerDown={(e) => startElementDrag(e, f, 'resize-el')}
                    className="absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-amber-500 shadow"
                  />
                )}
              </div>
            );
          }

          if (el.kind === 'sticky') {
            const st = el as StickyElement;
            return (
              <div
                key={st.id}
                onPointerDown={(e) => startElementDrag(e, st, 'drag-el')}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingId(st.id);
                }}
                style={{ left: st.x, top: st.y, width: st.width, height: st.height, backgroundColor: st.color }}
                className={`absolute flex flex-col justify-between rounded-2xl p-3.5 shadow-md transition-shadow ${
                  isSelected ? 'ring-2 ring-amber-500 shadow-xl' : 'ring-1 ring-black/10 hover:shadow-lg'
                }`}
              >
                {editingId === st.id ? (
                  <textarea
                    autoFocus
                    value={st.text}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => updateElement(st.id, { text: e.target.value }, false)}
                    onBlur={() => {
                      setEditingId(null);
                      commitElements(doc.elements);
                    }}
                    className="h-full w-full resize-none bg-transparent text-sm font-medium leading-relaxed text-slate-900 outline-none"
                  />
                ) : (
                  <div className="overflow-hidden text-sm font-medium leading-relaxed text-slate-900 whitespace-pre-wrap">
                    {st.text}
                  </div>
                )}

                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="mt-2 flex items-center justify-between pt-1 border-t border-black/5"
                >
                  <button
                    onClick={() => voteSticky(st.id)}
                    title="Vote for this idea"
                    className="flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-semibold text-slate-800 hover:bg-white transition"
                  >
                    <ThumbsUp className="h-3 w-3 text-amber-600" />
                    <span>{st.votes || 0}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {Object.entries(st.reactions || {})
                      .slice(0, 2)
                      .map(([em, cnt]) => (
                        <button
                          key={em}
                          onClick={() => reactSticky(st.id, em)}
                          className="rounded-full bg-white/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-white"
                        >
                          {em} {cnt}
                        </button>
                      ))}
                    <button
                      onClick={() => reactSticky(st.id, REACTION_EMOJIS[Math.floor(Math.random() * 3)])}
                      title="Quick React"
                      className="rounded-full bg-white/60 px-1.5 py-0.5 text-[10px] hover:bg-white"
                    >
                      +😊
                    </button>
                  </div>
                </div>

                {isSelected && (
                  <div
                    onPointerDown={(e) => startElementDrag(e, st, 'resize-el')}
                    className="absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-amber-500 shadow"
                  />
                )}
              </div>
            );
          }

          if (el.kind === 'shape') {
            const sh = el as ShapeElement;
            return (
              <div
                key={sh.id}
                onPointerDown={(e) => startElementDrag(e, sh, 'drag-el')}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingId(sh.id);
                }}
                style={{ left: sh.x, top: sh.y, width: sh.width, height: sh.height }}
                className={`absolute flex items-center justify-center ${
                  isSelected ? 'ring-2 ring-amber-500 ring-offset-2 rounded-xl' : ''
                }`}
              >
                <svg className="absolute inset-0 h-full w-full overflow-visible pointer-events-none">
                  {renderShapeSvg(sh)}
                </svg>
                {editingId === sh.id ? (
                  <input
                    autoFocus
                    value={sh.text}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => updateElement(sh.id, { text: e.target.value }, false)}
                    onBlur={() => {
                      setEditingId(null);
                      commitElements(doc.elements);
                    }}
                    className="relative z-10 w-4/5 rounded bg-white/90 px-2 py-1 text-center text-sm font-semibold text-slate-900 outline-none"
                  />
                ) : (
                  <span
                    className="relative z-10 px-3 text-center text-sm font-semibold leading-snug"
                    style={{ color: sh.fill === '#6366f1' ? '#ffffff' : sh.fill === 'transparent' && isDarkBoard ? '#ffffff' : '#0f172a' }}
                  >
                    {sh.text}
                  </span>
                )}
                {isSelected && (
                  <div
                    onPointerDown={(e) => startElementDrag(e, sh, 'resize-el')}
                    className="absolute -bottom-1.5 -right-1.5 z-20 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-amber-500 shadow"
                  />
                )}
              </div>
            );
          }

          if (el.kind === 'text') {
            const tx = el as TextElement;
            const fontClass = tx.fontFamily === 'mono' ? 'font-mono' : tx.fontFamily === 'hand' ? 'italic font-serif' : 'font-sans';
            return (
              <div
                key={tx.id}
                onPointerDown={(e) => startElementDrag(e, tx, 'drag-el')}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setEditingId(tx.id);
                }}
                style={{ left: tx.x, top: tx.y, minWidth: tx.width }}
                className={`absolute rounded-xl px-2.5 py-1.5 ${
                  tx.isFormula ? 'bg-slate-900/80 text-white border border-emerald-400/50 shadow' : ''
                } ${isSelected ? 'ring-2 ring-amber-500' : ''}`}
              >
                {editingId === tx.id ? (
                  <input
                    autoFocus
                    value={tx.text}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => updateElement(tx.id, { text: e.target.value }, false)}
                    onBlur={() => {
                      setEditingId(null);
                      commitElements(doc.elements);
                    }}
                    className="w-full rounded bg-white px-2 py-0.5 text-slate-900 outline-none"
                    style={{ fontSize: tx.fontSize }}
                  />
                ) : (
                  <div
                    className={`${fontClass} ${tx.fontWeight === 'bold' ? 'font-bold' : 'font-normal'} whitespace-pre`}
                    style={{ fontSize: tx.fontSize, color: tx.isFormula ? '#a7f3d0' : tx.color }}
                  >
                    {tx.text}
                  </div>
                )}
              </div>
            );
          }

          if (el.kind === 'image') {
            const im = el as ImageElement;
            return (
              <div
                key={im.id}
                onPointerDown={(e) => startElementDrag(e, im, 'drag-el')}
                style={{ left: im.x, top: im.y, width: im.width, height: im.height }}
                className={`absolute overflow-hidden rounded-2xl bg-white shadow-lg ${
                  isSelected ? 'ring-2 ring-amber-500' : 'ring-1 ring-slate-200'
                }`}
              >
                <img src={im.src} alt={im.title || 'Board Image'} draggable={false} className="h-full w-full object-contain pointer-events-none" />
                {isSelected && (
                  <div
                    onPointerDown={(e) => startElementDrag(e, im, 'resize-el')}
                    className="absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-amber-500 shadow"
                  />
                )}
              </div>
            );
          }

          if (el.kind === 'stamp') {
            const sp = el as StampElement;
            return (
              <div
                key={sp.id}
                onPointerDown={(e) => startElementDrag(e, sp, 'drag-el')}
                style={{ left: sp.x, top: sp.y, width: sp.width, height: sp.height }}
                className={`absolute flex items-center justify-center text-4xl cursor-move transition hover:scale-110 ${
                  isSelected ? 'ring-2 ring-amber-500 rounded-full' : ''
                }`}
              >
                {sp.emoji}
              </div>
            );
          }

          if (el.kind === 'poll') {
            const pl = el as PollElement;
            const totalVotes = pl.options.reduce((s, o) => s + o.votes, 0);
            return (
              <div
                key={pl.id}
                onPointerDown={(e) => startElementDrag(e, pl, 'drag-el')}
                style={{ left: pl.x, top: pl.y, width: pl.width }}
                className={`absolute rounded-2xl border bg-white p-3.5 shadow-xl ${
                  isSelected ? 'border-amber-500 ring-2 ring-amber-400/50' : 'border-slate-200'
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">Live Poll</span>
                  <span className="text-[11px] font-medium text-slate-400">{totalVotes} votes</span>
                </div>
                <div className="mb-2.5 text-sm font-bold text-slate-900">{pl.question}</div>
                <div className="space-y-1.5" onPointerDown={(e) => e.stopPropagation()}>
                  {pl.options.map((opt) => {
                    const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => votePoll(pl.id, opt.id)}
                        className="relative w-full overflow-hidden rounded-xl border border-slate-200 px-3 py-1.5 text-left text-xs font-medium text-slate-800 hover:border-emerald-400 transition"
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-emerald-100/80 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative z-10 flex items-center justify-between">
                          <span>{opt.label}</span>
                          <span className="font-bold text-emerald-800">{pct}%</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }

          if (el.kind === 'audio') {
            const au = el as AudioNoteElement;
            return (
              <div
                key={au.id}
                onPointerDown={(e) => startElementDrag(e, au, 'drag-el')}
                style={{ left: au.x, top: au.y, width: au.width }}
                className={`absolute rounded-2xl border bg-white p-3 shadow-lg ${
                  isSelected ? 'border-amber-500 ring-2 ring-amber-400/50' : 'border-slate-200'
                }`}
              >
                <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-rose-600">
                  <Mic className="h-3.5 w-3.5" />
                  <span>{au.title}</span>
                </div>
                <audio
                  controls
                  src={au.audioDataUrl}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="h-8 w-full"
                />
              </div>
            );
          }

          return null;
        })}

        {/* Floating Selection Action Pill above selected item */}
        {selectedSingle && selectedSingle.kind !== 'connector' && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: selectedSingle.x,
              top: selectedSingle.y - 46,
            }}
            className="absolute z-50 flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1 shadow-xl"
          >
            {selectedSingle.kind === 'sticky' && (
              <div className="flex items-center gap-1 pr-1 border-r border-slate-200">
                {STICKY_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    onClick={() => updateElement(selectedSingle.id, { color: c.hex })}
                    className="h-4 w-4 rounded-full border border-black/10 hover:scale-110 transition"
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            )}
            {selectedSingle.kind === 'image' && (
              <button
                onClick={async () => {
                  const im = selectedSingle as ImageElement;
                  const { useMasterPicsStore } = await import('@/features/pics/stores/useMasterPicsStore');
                  useMasterPicsStore.getState().openImageAssetAsProject(im.title || 'Whiteboard Image', im.src, im.width, im.height);
                  navigate('/canvas/pics');
                }}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>Master Pics</span>
              </button>
            )}
            <button onClick={() => duplicateSelected()} title="Duplicate (Ctrl+D)" className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100">
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button onClick={() => bringToFront(selectedSingle.id)} title="Bring to Front" className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100">
              <BringToFront className="h-3.5 w-3.5" />
            </button>
            <button onClick={() => deleteSelected()} title="Delete (Del)" className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Live Collaborator Cursors from BroadcastChannel Tabs */}
        {Object.values(collaborators)
          .filter((c) => Date.now() - c.updatedAt < 15000)
          .map((c) => (
            <div
              key={c.clientId}
              className="pointer-events-none absolute z-50 transition-all duration-75"
              style={{ left: c.x, top: c.y }}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M2 2L17 8L10 11L7 18L2 2Z" fill={c.color} stroke="#ffffff" strokeWidth="1.5" />
              </svg>
              <span
                className="ml-3 -mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold text-white shadow"
                style={{ backgroundColor: c.color }}
              >
                {c.name}
              </span>
            </div>
          ))}
      </div>

      {/* Classroom Interactive Ruler Overlay (Screen-Space) */}
      {showRuler && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            interactionRef.current = {
              mode: 'ruler',
              startScreenX: e.clientX,
              startScreenY: e.clientY,
              startWorldX: 0,
              startWorldY: 0,
              initPanX: 0,
              initPanY: 0,
              initX: rulerX,
              initY: rulerY,
            };
          }}
          style={{
            left: rulerX,
            top: rulerY,
            transform: `rotate(${rulerAngle}deg)`,
          }}
          className="fixed z-30 flex h-16 w-[440px] cursor-move items-end justify-between rounded-xl border-2 border-amber-500/80 bg-amber-100/85 px-4 pb-1 shadow-xl backdrop-blur-sm"
        >
          <div className="flex w-full justify-between text-[10px] font-mono font-bold text-amber-950">
            {Array.from({ length: 13 }).map((_, idx) => (
              <div key={idx} className="flex flex-col items-center">
                <span>{idx}</span>
                <div className="h-3 w-0.5 bg-amber-900" />
              </div>
            ))}
          </div>
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => updateRuler(rulerX, rulerY, (rulerAngle + 15) % 90)}
            title="Rotate Ruler +15°"
            className="absolute -top-3 right-10 flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-white shadow"
          >
            <RotateCw className="h-3 w-3" />
          </button>
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => useMasterWhiteboardStore.getState().toggleRuler()}
            className="absolute -top-3 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-white shadow"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Classroom Spotlight Screen Shade Curtain */}
      {spotlightEnabled && (
        <div
          style={{ top: spotlightY }}
          className="fixed inset-x-0 bottom-0 z-30 bg-slate-950/95 backdrop-blur-md transition-none"
        >
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              interactionRef.current.mode = 'spotlight';
            }}
            className="flex h-8 w-full cursor-ns-resize items-center justify-center border-b border-amber-500/40 bg-slate-900 text-xs font-semibold text-amber-300"
          >
            Drag Screen Shade up or down to reveal answers gradually
          </div>
        </div>
      )}

      {/* Presentation Mode HUD */}
      {presentingFrameIdx !== null && framesList.length > 0 && (
        <div className="fixed top-16 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 py-2 shadow-2xl">
          <button
            onClick={() => prevPresentationFrame(window.innerWidth, window.innerHeight)}
            className="rounded-xl p-1.5 hover:bg-slate-100 text-slate-700"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="text-xs font-bold text-slate-800 px-2">
            Frame {presentingFrameIdx + 1} / {framesList.length}: {framesList[presentingFrameIdx]?.title}
          </span>
          <button
            onClick={() => nextPresentationFrame(window.innerWidth, window.innerHeight)}
            className="rounded-xl p-1.5 hover:bg-slate-100 text-slate-700"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            onClick={() => stopPresentation()}
            className="ml-2 rounded-xl bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-200"
          >
            Exit
          </button>
        </div>
      )}

      {/* Bottom Right Floating Zoom & Fit Controls */}
      <div className="pointer-events-auto fixed bottom-4 right-4 z-40 hidden sm:flex items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1 shadow-lg backdrop-blur-md">
        <button
          onClick={() => zoomAtPoint(doc.zoom * 0.85, window.innerWidth / 2, window.innerHeight / 2)}
          title="Zoom Out"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => resetView()}
          title="Reset Zoom to 100%"
          className="min-w-[50px] rounded-xl px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          {Math.round(doc.zoom * 100)}%
        </button>
        <button
          onClick={() => zoomAtPoint(doc.zoom * 1.18, window.innerWidth / 2, window.innerHeight / 2)}
          title="Zoom In"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => fitToContent(window.innerWidth, window.innerHeight)}
          title="Fit Entire Board in View"
          className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
