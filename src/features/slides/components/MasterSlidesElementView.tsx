import React from 'react';
import { SlideElement, SlideThemePreset } from '../types';

interface ElementViewProps {
  element: SlideElement;
  theme: SlideThemePreset;
  isEditing?: boolean;
  onTextChange?: (nextText: string) => void;
  onFinishEdit?: () => void;
  onTableCellChange?: (rowIdx: number, colIdx: number, val: string) => void;
}

const SHADOW_MAP: Record<string, string> = {
  none: 'none',
  sm: '0 2px 6px rgba(15,23,42,0.12)',
  md: '0 6px 18px rgba(15,23,42,0.16)',
  lg: '0 14px 34px rgba(15,23,42,0.24)',
};

export const MasterSlidesElementView: React.FC<ElementViewProps> = ({
  element,
  theme,
  isEditing = false,
  onTextChange,
  onFinishEdit,
  onTableCellChange,
}) => {
  const s = element.style;
  const shadow = SHADOW_MAP[s.shadow || 'none'] || 'none';
  const verticalFlex =
    s.verticalAlign === 'middle' ? 'center' : s.verticalAlign === 'bottom' ? 'flex-end' : 'flex-start';

  const sharedBoxStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    background: s.backgroundGradient || s.backgroundColor || 'transparent',
    borderColor: s.borderColor || 'transparent',
    borderWidth: s.borderWidth ? `${s.borderWidth}px` : undefined,
    borderStyle: s.borderWidth ? s.borderStyle || 'solid' : 'none',
    borderRadius: s.borderRadius ? `${s.borderRadius}px` : undefined,
    opacity: s.opacity ?? 1,
    boxShadow: shadow,
    color: s.color || theme.bodyColor,
    fontFamily: s.fontFamily || theme.fontBody,
    fontSize: s.fontSize ? `${s.fontSize}px` : '18px',
    fontWeight: s.fontWeight || 'normal',
    fontStyle: s.fontStyle || 'normal',
    textDecoration: s.textDecoration || 'none',
    textAlign: s.textAlign || 'left',
    lineHeight: s.lineHeight || 1.4,
    padding: `${s.padding ?? 8}px`,
    boxSizing: 'border-box',
    overflow: 'hidden',
  };

  // 1. IMAGE ELEMENT
  if (element.type === 'image') {
    return (
      <div style={{ ...sharedBoxStyle, padding: 0 }} className="flex items-center justify-center">
        {element.imageSrc ? (
          <img
            src={element.imageSrc}
            alt={element.imageAlt || 'Slide graphic'}
            draggable={false}
            className="w-full h-full object-contain pointer-events-none select-none"
          />
        ) : (
          <div className="text-xs opacity-60">Empty Image</div>
        )}
      </div>
    );
  }

  // 2. INTERACTIVE TABLE ELEMENT
  if (element.type === 'table' && element.tableData) {
    return (
      <div style={{ ...sharedBoxStyle, padding: 0 }} className="overflow-hidden">
        <table className="w-full h-full border-collapse table-fixed" style={{ fontSize: `${s.fontSize || 13}px` }}>
          <tbody>
            {element.tableData.map((row, rIdx) => {
              const isHeader = rIdx === 0;
              return (
                <tr
                  key={rIdx}
                  style={{
                    backgroundColor: isHeader
                      ? element.tableHeaderBg || theme.accentColor
                      : rIdx % 2 === 1
                      ? theme.isDark
                        ? 'rgba(255,255,255,0.04)'
                        : 'rgba(15,23,42,0.03)'
                      : 'transparent',
                    color: isHeader ? '#ffffff' : s.color || theme.bodyColor,
                    fontWeight: isHeader ? 700 : 400,
                  }}
                >
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="border border-current/20 px-2 py-1 align-middle truncate"
                      style={{ borderColor: s.borderColor || 'rgba(148,163,184,0.35)' }}
                    >
                      {isEditing && onTableCellChange ? (
                        <input
                          value={cell}
                          onChange={(e) => onTableCellChange(rIdx, cIdx, e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          className="w-full bg-transparent outline-none text-inherit font-inherit"
                        />
                      ) : (
                        <span>{cell}</span>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  // 3. VECTOR CHART ELEMENT (BAR / LINE / DONUT)
  if (element.type === 'chart' && element.chartData) {
    const items = element.chartData;
    const maxVal = Math.max(1, ...items.map((d) => d.value));
    const totalVal = Math.max(1, items.reduce((sum, d) => sum + Math.max(0, d.value), 0));

    return (
      <div style={sharedBoxStyle} className="flex flex-col justify-between">
        <div className="font-bold text-sm truncate mb-2" style={{ color: s.color || theme.titleColor }}>
          {element.chartTitle || 'Chart'}
        </div>

        {element.chartKind === 'donut' ? (
          <div className="flex-1 flex items-center justify-around gap-3 min-h-0">
            <svg viewBox="0 0 120 120" className="w-36 h-36 shrink-0">
              {(() => {
                let offset = 0;
                const radius = 42;
                const circumference = 2 * Math.PI * radius;
                return items.map((d, i) => {
                  const seg = (Math.max(0, d.value) / totalVal) * circumference;
                  const circle = (
                    <circle
                      key={i}
                      cx="60"
                      cy="60"
                      r={radius}
                      fill="transparent"
                      stroke={d.color}
                      strokeWidth="22"
                      strokeDasharray={`${seg} ${circumference}`}
                      strokeDashoffset={-offset}
                      transform="rotate(-90 60 60)"
                    />
                  );
                  offset += seg;
                  return circle;
                });
              })()}
              <text
                x="60"
                y="64"
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill={s.color || theme.titleColor}
              >
                {Math.round(totalVal) === 100
                  ? '100%'
                  : Number.isInteger(totalVal)
                  ? totalVal
                  : totalVal.toFixed(1)}
              </text>
            </svg>
            <div className="flex flex-col gap-1.5 text-xs min-w-0">
              {items.map((d, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-xs shrink-0" style={{ backgroundColor: d.color }} />
                  <span className="truncate font-medium">{d.label}</span>
                  <span className="font-mono opacity-80 ml-auto">{Math.round((d.value / totalVal) * 100)}%</span>
                </div>
              ))}
            </div>
          </div>
        ) : element.chartKind === 'line' ? (
          <div className="flex-1 flex flex-col justify-end min-h-0">
            <svg viewBox="0 0 320 150" className="w-full h-full">
              <polyline
                fill="none"
                stroke={items[0]?.color || theme.accentColor}
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={items
                  .map((d, idx) => {
                    const px = 28 + (idx * 264) / Math.max(1, items.length - 1);
                    const py = 122 - (d.value / maxVal) * 95;
                    return `${px},${py}`;
                  })
                  .join(' ')}
              />
              {items.map((d, idx) => {
                const px = 28 + (idx * 264) / Math.max(1, items.length - 1);
                const py = 122 - (d.value / maxVal) * 95;
                return (
                  <g key={idx}>
                    <circle cx={px} cy={py} r="5.5" fill={d.color} stroke="#ffffff" strokeWidth="2" />
                    <text x={px} y={py - 10} textAnchor="middle" fontSize="10" fontWeight="700" fill={s.color || theme.titleColor}>
                      {d.value}
                    </text>
                    <text x={px} y="143" textAnchor="middle" fontSize="10" fill={theme.mutedColor}>
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          /* Bar Chart */
          <div className="flex-1 flex items-end justify-around gap-3 pt-4 pb-1 min-h-0">
            {items.map((d, idx) => {
              const pct = Math.max(8, Math.round((d.value / maxVal) * 100));
              return (
                <div key={idx} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
                  <span className="text-[11px] font-bold font-mono">{d.value}</span>
                  <div
                    className="w-full max-w-[44px] rounded-t-md transition-all"
                    style={{ height: `${pct}%`, backgroundColor: d.color }}
                  />
                  <span className="text-[11px] font-medium truncate max-w-full opacity-80">{d.label}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // 4. SVG SPECIAL SHAPES (triangle, arrow, star, callout, line, circle)
  if (element.type === 'shape' && ['triangle', 'arrow-right', 'star', 'callout', 'circle', 'line'].includes(element.shapeKind || '')) {
    const fill = s.backgroundColor || theme.accentColor;
    const stroke = s.borderColor || 'none';
    const strokeW = s.borderWidth || 0;

    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          position: 'relative',
          opacity: s.opacity ?? 1,
          display: 'flex',
          alignItems: verticalFlex,
          justifyContent: 'center',
        }}
      >
        {element.shapeKind === 'line' ? (
          <div
            style={{
              width: '100%',
              height: `${Math.max(3, Math.min(12, element.height))}px`,
              backgroundColor: fill,
              borderRadius: '999px',
            }}
          />
        ) : element.shapeKind === 'circle' ? (
          <div
            style={{
              ...sharedBoxStyle,
              borderRadius: '9999px',
              display: 'flex',
              alignItems: verticalFlex,
              justifyContent: 'center',
            }}
          >
            {renderTextContent(element, isEditing, s, onTextChange, onFinishEdit)}
          </div>
        ) : (
          <>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
              {element.shapeKind === 'triangle' && (
                <polygon points="50,4 96,94 4,94" fill={fill} stroke={stroke} strokeWidth={strokeW} />
              )}
              {element.shapeKind === 'arrow-right' && (
                <polygon points="4,28 62,28 62,10 96,50 62,90 62,72 4,72" fill={fill} stroke={stroke} strokeWidth={strokeW} />
              )}
              {element.shapeKind === 'star' && (
                <polygon
                  points="50,4 63,36 97,36 70,57 80,92 50,71 20,92 30,57 3,36 37,36"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeW}
                />
              )}
              {element.shapeKind === 'callout' && (
                <path
                  d="M6,10 H94 A4,4 0 0 1 98,14 V68 A4,4 0 0 1 94,72 H38 L20,92 L24,72 H6 A4,4 0 0 1 2,68 V14 A4,4 0 0 1 6,10 Z"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeW}
                />
              )}
            </svg>
            <div
              className="relative z-10 w-full px-3"
              style={{
                color: s.color || '#ffffff',
                fontFamily: s.fontFamily || theme.fontBody,
                fontSize: `${s.fontSize || 16}px`,
                fontWeight: s.fontWeight || 'semibold',
                textAlign: s.textAlign || 'center',
              }}
            >
              {renderTextContent(element, isEditing, s, onTextChange, onFinishEdit)}
            </div>
          </>
        )}
      </div>
    );
  }

  // 5. DEFAULT TEXT / RECTANGLE / PILL / CODE
  return (
    <div
      style={{
        ...sharedBoxStyle,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: verticalFlex,
      }}
    >
      {renderTextContent(element, isEditing, s, onTextChange, onFinishEdit)}
    </div>
  );
};

function renderTextContent(
  element: SlideElement,
  isEditing: boolean,
  style: SlideElement['style'],
  onTextChange?: (nextText: string) => void,
  onFinishEdit?: () => void
) {
  if (isEditing && onTextChange) {
    return (
      <textarea
        autoFocus
        value={element.text || ''}
        onChange={(e) => onTextChange(e.target.value)}
        onBlur={onFinishEdit}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onFinishEdit?.();
        }}
        style={{
          fontFamily: style.fontFamily,
          fontSize: style.fontSize ? `${style.fontSize}px` : undefined,
          fontWeight: style.fontWeight,
          fontStyle: style.fontStyle,
          color: style.color,
          textAlign: style.textAlign,
          lineHeight: style.lineHeight,
        }}
        className="w-full h-full bg-transparent outline-none resize-none overflow-hidden"
      />
    );
  }

  return (
    <div className="whitespace-pre-wrap break-words w-full select-none pointer-events-none">
      {element.text || ''}
    </div>
  );
}
