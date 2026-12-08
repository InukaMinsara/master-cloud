import React from 'react';
import {
  buildConnectorPath,
  buildShapeOutlinePaths,
  resolveConnectorEndpoints,
  smoothFreehandPath,
} from '../drawGeometry';
import { getStrokeDashArray, resolveFontFamilyCss } from '../drawConverters';
import { AnchorSide, ConnectorMarker, DrawElement, DrawRenderStyle } from '../types';

interface MasterDrawElementViewProps {
  element: DrawElement;
  elementMap: Map<string, DrawElement>;
  pageRenderStyle: DrawRenderStyle;
  pageBgColor: string;
  isSelected: boolean;
  isEditing: boolean;
  showPorts: boolean;
  onPointerDownElement: (e: React.PointerEvent, el: DrawElement) => void;
  onDoubleClickElement: (e: React.MouseEvent, el: DrawElement) => void;
  onStartConnectorFromPort: (e: React.PointerEvent, el: DrawElement, side: Exclude<AnchorSide, 'auto'>) => void;
  onPointerEnterElement?: (el: DrawElement) => void;
  onPointerLeaveElement?: (el: DrawElement) => void;
}

function markerUrl(marker: ConnectorMarker | undefined, color: string, end: 'start' | 'end'): string | undefined {
  if (!marker || marker === 'none') return undefined;
  const clean = color.replace(/[^a-zA-Z0-9]/g, '');
  return `url(#stage_${marker}_${end}_${clean})`;
}

export const MasterDrawElementView: React.FC<MasterDrawElementViewProps> = ({
  element,
  elementMap,
  pageRenderStyle,
  pageBgColor,
  isSelected,
  isEditing,
  showPorts,
  onPointerDownElement,
  onDoubleClickElement,
  onStartConnectorFromPort,
  onPointerEnterElement,
  onPointerLeaveElement,
}) => {
  if (element.visible === false) return null;

  const dash = getStrokeDashArray(element.style.strokeStyle, element.style.strokeWidth);

  if (element.type === 'connector') {
    const { start, end, startDir, endDir } = resolveConnectorEndpoints(element, elementMap);
    const { path, labelPos } = buildConnectorPath(
      start,
      end,
      startDir,
      endDir,
      element.routing || 'orthogonal'
    );
    const stroke = element.style.stroke || '#475569';

    return (
      <g
        data-draw-el={element.id}
        style={{ opacity: element.style.opacity }}
        onPointerDown={(e) => onPointerDownElement(e, element)}
        onDoubleClick={(e) => onDoubleClickElement(e, element)}
        className="cursor-pointer"
      >
        {/* Invisible wide hit target for easy clicking */}
        <path d={path} fill="none" stroke="transparent" strokeWidth={Math.max(14, element.style.strokeWidth + 10)} />
        {isSelected && (
          <path
            d={path}
            fill="none"
            stroke="#ec4899"
            strokeOpacity={0.3}
            strokeWidth={element.style.strokeWidth + 6}
            strokeLinecap="round"
          />
        )}
        <path
          d={path}
          fill="none"
          stroke={stroke}
          strokeWidth={element.style.strokeWidth}
          strokeDasharray={dash}
          strokeLinecap="round"
          strokeLinejoin="round"
          markerStart={markerUrl(element.startMarker, stroke, 'start')}
          markerEnd={markerUrl(element.endMarker, stroke, 'end')}
        />
        {!isEditing && element.text && (
          <g transform={`translate(${labelPos.x}, ${labelPos.y})`}>
            <rect
              x={-Math.max(26, element.text.length * 4 + 8)}
              y={-11}
              width={Math.max(52, element.text.length * 8 + 16)}
              height={22}
              rx={6}
              fill={pageBgColor || '#ffffff'}
              stroke={isSelected ? '#ec4899' : stroke}
              strokeWidth={1}
              opacity={0.96}
            />
            <text
              x={0}
              y={4}
              textAnchor="middle"
              fill={element.style.textColor || stroke}
              fontSize={element.style.fontSize || 11}
              fontWeight={600}
              fontFamily={resolveFontFamilyCss(element.style.fontFamily)}
            >
              {element.text}
            </text>
          </g>
        )}
      </g>
    );
  }

  if (element.type === 'freehand' && element.points && element.points.length > 0) {
    const d = smoothFreehandPath(element.points);
    return (
      <g
        data-draw-el={element.id}
        style={{ opacity: element.style.opacity }}
        onPointerDown={(e) => onPointerDownElement(e, element)}
        className="cursor-move"
      >
        <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(14, element.style.strokeWidth + 8)} />
        <path
          d={d}
          fill="none"
          stroke={element.style.stroke}
          strokeWidth={element.style.strokeWidth}
          strokeDasharray={dash}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    );
  }

  const cx = element.width / 2;
  const cy = element.height / 2;
  const transform = element.rotation
    ? `translate(${element.x}, ${element.y}) rotate(${element.rotation}, ${cx}, ${cy})`
    : `translate(${element.x}, ${element.y})`;

  const { fillPath, strokePath, detailPath } = buildShapeOutlinePaths(element, pageRenderStyle);
  const lines = (element.text || '').split('\n');
  const fontCss = resolveFontFamilyCss(element.style.fontFamily);
  const lineHeight = element.style.fontSize * 1.35;

  const anchorX =
    element.style.textAlign === 'left' ? 14 : element.style.textAlign === 'right' ? element.width - 14 : cx;
  const textAnchor =
    element.style.textAlign === 'left' ? 'start' : element.style.textAlign === 'right' ? 'end' : 'middle';
  const startY =
    element.type === 'frame'
      ? 22
      : element.type === 'actor'
      ? element.height + 16
      : cy - ((lines.length - 1) * lineHeight) / 2 + element.style.fontSize * 0.36;

  return (
    <g
      data-draw-el={element.id}
      transform={transform}
      style={{ opacity: element.style.opacity }}
      onPointerDown={(e) => onPointerDownElement(e, element)}
      onDoubleClick={(e) => onDoubleClickElement(e, element)}
      onPointerEnter={() => onPointerEnterElement?.(element)}
      onPointerLeave={() => onPointerLeaveElement?.(element)}
      className={element.locked ? 'cursor-not-allowed' : 'cursor-move'}
    >
      {element.type === 'image' && element.imageSrc ? (
        <image
          href={element.imageSrc}
          width={element.width}
          height={element.height}
          preserveAspectRatio="xMidYMid meet"
        />
      ) : (
        <>
          {element.type !== 'text' && fillPath && (
            <path
              d={fillPath}
              fill={element.style.fill}
              stroke="none"
              filter={element.style.shadow ? 'url(#stage_drop_shadow)' : undefined}
            />
          )}
          {/* Sticky note paper curl fold */}
          {element.type === 'sticky' && (
            <path
              d={`M ${element.width - 18} ${element.height} L ${element.width} ${element.height - 18} L ${element.width - 18} ${element.height - 18} Z`}
              fill="rgba(0,0,0,0.08)"
            />
          )}
          {element.type !== 'text' && strokePath && (
            <path
              d={strokePath}
              fill="none"
              stroke={element.style.stroke}
              strokeWidth={element.style.strokeWidth}
              strokeDasharray={dash}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {element.type === 'text' && (
            <rect
              x={0}
              y={0}
              width={element.width}
              height={element.height}
              fill="transparent"
              stroke={isSelected ? '#ec4899' : 'transparent'}
              strokeDasharray="4 3"
              strokeWidth={1}
            />
          )}
          {detailPath && (
            <path
              d={detailPath}
              fill="none"
              stroke={element.style.stroke}
              strokeWidth={Math.max(1.2, element.style.strokeWidth * 0.85)}
            />
          )}
        </>
      )}

      {/* Label Text */}
      {!isEditing && lines.some((l) => l.trim().length > 0) && (
        <text
          x={anchorX}
          y={startY}
          textAnchor={textAnchor}
          fill={element.style.textColor}
          fontFamily={fontCss}
          fontSize={element.style.fontSize}
          fontWeight={
            element.style.fontWeight === 'bold'
              ? 700
              : element.style.fontWeight === 'semibold'
              ? 600
              : 400
          }
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          {lines.map((ln, idx) => (
            <tspan key={idx} x={anchorX} dy={idx === 0 ? 0 : lineHeight}>
              {ln || ' '}
            </tspan>
          ))}
        </text>
      )}

      {/* Quick Anchor Ports for Smart Connector Drag */}
      {showPorts && element.type !== 'frame' && element.type !== 'text' && (
        <g>
          {(
            [
              { side: 'top' as const, px: cx, py: 0 },
              { side: 'right' as const, px: element.width, py: cy },
              { side: 'bottom' as const, px: cx, py: element.height },
              { side: 'left' as const, px: 0, py: cy },
            ]
          ).map((port) => (
            <g
              key={port.side}
              transform={`translate(${port.px}, ${port.py})`}
              onPointerDown={(e) => {
                e.stopPropagation();
                onStartConnectorFromPort(e, element, port.side);
              }}
              className="cursor-crosshair"
            >
              <circle r={9} fill="transparent" />
              <circle r={4.5} fill="#ffffff" stroke="#ec4899" strokeWidth={2} />
            </g>
          ))}
        </g>
      )}
    </g>
  );
};
