import React from 'react';
import {
  Palette,
  Layers,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  ArrowUpToLine,
  ArrowDownToLine,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  Sparkles,
  Grid3X3,
  Copy,
  PanelRightClose,
  Group,
  Ungroup,
} from 'lucide-react';
import { useMasterDrawStore } from '../stores/useMasterDrawStore';
import { DRAW_THEMES, getDrawThemeById } from '../drawTemplates';
import { AnchorSide, ConnectorMarker, ConnectorRouting, DrawBackgroundStyle, DrawFontFamily } from '../types';

const BG_STYLES: Array<{ id: DrawBackgroundStyle; label: string }> = [
  { id: 'dots', label: 'Dotted' },
  { id: 'grid', label: 'Square Grid' },
  { id: 'blueprint', label: 'Blueprint' },
  { id: 'lined', label: 'Ruled' },
  { id: 'blank', label: 'Clean Blank' },
];

export const MasterDrawInspector: React.FC = () => {
  const {
    tabs,
    activeTabId,
    selectedIds,
    setSelectedIds,
    inspectorTab,
    setInspectorTab,
    updateSelectedStyle,
    updateSelectedConnector,
    updateElement,
    updatePageSettings,
    applyTheme,
    bringToFront,
    sendToBack,
    bringForward,
    sendBackward,
    alignSelected,
    distributeSelected,
    groupSelected,
    ungroupSelected,
    toggleLockSelected,
    toggleElementVisibility,
    toggleElementLock,
    deleteElementById,
    duplicateSelected,
  } = useMasterDrawStore();

  if (inspectorTab === 'none') return null;

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const activePage = activeTab?.pages.find((p) => p.id === activeTab.activePageId) || activeTab?.pages[0];
  if (!activeTab || !activePage) return null;

  const theme = getDrawThemeById(activeTab.activeThemeId);
  const selectedEls = activePage.elements.filter((el) => selectedIds.includes(el.id));
  const primary = selectedEls[0] || null;
  const allConnectors = selectedEls.length > 0 && selectedEls.every((e) => e.type === 'connector');
  const sortedLayers = [...activePage.elements].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <aside className="w-[272px] border-l border-border bg-card/95 backdrop-blur-sm flex flex-col shrink-0 select-none z-20">
      {/* Header Tabs */}
      <div className="flex items-center justify-between px-2 py-1.5 border-b border-border/60 bg-secondary/20">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setInspectorTab('style')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              inspectorTab === 'style'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            <span>Style</span>
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('layers')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              inspectorTab === 'layers'
                ? 'bg-primary text-primary-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Layers ({activePage.elements.length})</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => setInspectorTab('none')}
          className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
          title="Collapse Inspector"
        >
          <PanelRightClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
        {inspectorTab === 'layers' ? (
          <div className="space-y-1.5">
            {sortedLayers.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-xs">
                Canvas is empty. Drag shapes from the left panel or use the toolbar.
              </div>
            ) : (
              sortedLayers.map((el) => {
                const isSelected = selectedIds.includes(el.id);
                const label = (el.text || el.name || el.type).replace(/\n/g, ' ').slice(0, 26);
                return (
                  <div
                    key={el.id}
                    onClick={() => setSelectedIds([el.id])}
                    className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-primary bg-primary/10 text-foreground font-semibold'
                        : 'border-border/50 bg-background/60 hover:bg-secondary/50'
                    } ${el.visible === false ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 rounded-xs border shrink-0"
                        style={{
                          backgroundColor: el.style.fill === 'transparent' ? 'transparent' : el.style.fill,
                          borderColor: el.style.stroke === 'transparent' ? '#94a3b8' : el.style.stroke,
                        }}
                      />
                      <span className="truncate">{label}</span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => toggleElementVisibility(el.id)}
                        className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
                        title={el.visible === false ? 'Show Layer' : 'Hide Layer'}
                      >
                        {el.visible === false ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleElementLock(el.id)}
                        className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
                        title={el.locked ? 'Unlock' : 'Lock'}
                      >
                        {el.locked ? <Lock className="h-3 w-3 text-amber-500" /> : <Unlock className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteElementById(el.id)}
                        className="p-1 rounded hover:bg-rose-500/15 text-muted-foreground hover:text-rose-500 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : !primary ? (
          /* Canvas / Page Inspector when nothing is selected */
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Grid3X3 className="h-3.5 w-3.5" />
                <span>Canvas & Grid ({activePage.name})</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {BG_STYLES.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => updatePageSettings({ backgroundStyle: bg.id })}
                    className={`px-2 py-1.5 rounded-lg border text-left font-medium transition-colors cursor-pointer ${
                      activePage.backgroundStyle === bg.id
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border/70 hover:bg-secondary'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-muted-foreground">Paper Color</span>
                <div className="flex items-center gap-1.5">
                  {['#ffffff', '#fffef9', '#f8fafc', '#0b172a', '#09090b'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updatePageSettings({ backgroundColor: c })}
                      className={`h-5 w-5 rounded-full border cursor-pointer ${
                        activePage.backgroundColor === c ? 'ring-2 ring-primary ring-offset-1' : 'border-border'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={activePage.backgroundColor || '#ffffff'}
                    onChange={(e) => updatePageSettings({ backgroundColor: e.target.value })}
                    className="h-5 w-6 rounded border border-border cursor-pointer bg-transparent"
                  />
                </div>
              </div>
              <label className="flex items-center justify-between py-1 cursor-pointer">
                <span>Snap to Grid ({activePage.gridSize}px)</span>
                <input
                  type="checkbox"
                  checked={activePage.snapToGrid}
                  onChange={(e) => updatePageSettings({ snapToGrid: e.target.checked })}
                  className="accent-pink-600"
                />
              </label>
              <label className="flex items-center justify-between py-1 cursor-pointer">
                <span>Smart Alignment Guides</span>
                <input
                  type="checkbox"
                  checked={activePage.snapToObjects}
                  onChange={(e) => updatePageSettings({ snapToObjects: e.target.checked })}
                  className="accent-pink-600"
                />
              </label>
            </div>

            <div className="space-y-2 border-t border-border/60 pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Drawing Engine Mode</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => updatePageSettings({ renderStyle: 'crisp' })}
                  className={`px-2 py-2 rounded-xl border text-center font-semibold cursor-pointer ${
                    activePage.renderStyle === 'crisp'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border hover:bg-secondary'
                  }`}
                >
                  Crisp Vector
                </button>
                <button
                  type="button"
                  onClick={() => updatePageSettings({ renderStyle: 'sketch' })}
                  className={`px-2 py-2 rounded-xl border text-center font-semibold cursor-pointer ${
                    activePage.renderStyle === 'sketch'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border hover:bg-secondary'
                  }`}
                >
                  Hand-Drawn ✨
                </button>
              </div>
            </div>

            <div className="space-y-2 border-t border-border/60 pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Diagram Palette Themes
              </div>
              <div className="space-y-1.5">
                {DRAW_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => applyTheme(t.id, true)}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl border transition-all cursor-pointer ${
                      activeTab.activeThemeId === t.id
                        ? 'border-primary bg-primary/10 font-semibold'
                        : 'border-border/60 hover:bg-secondary/60'
                    }`}
                  >
                    <span className="truncate">{t.name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: t.primaryFill }} />
                      <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: t.primaryStroke }} />
                      <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: t.secondaryStroke }} />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Selected Element(s) Style Inspector */
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-bold text-foreground">
                {selectedEls.length > 1 ? `${selectedEls.length} Selected` : primary.type.toUpperCase()}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={duplicateSelected}
                  className="p-1.5 rounded-lg border border-border/60 hover:bg-secondary cursor-pointer"
                  title="Duplicate (Ctrl+D)"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={toggleLockSelected}
                  className={`p-1.5 rounded-lg border border-border/60 hover:bg-secondary cursor-pointer ${
                    primary.locked ? 'bg-amber-500/15 text-amber-600 border-amber-500/40' : ''
                  }`}
                  title="Lock / Unlock"
                >
                  {primary.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {/* Fill Colors */}
            {!allConnectors && primary.type !== 'freehand' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                  <span>Fill Color</span>
                  <button
                    type="button"
                    onClick={() => updateSelectedStyle({ fill: 'transparent' })}
                    className="text-[10px] underline hover:text-foreground cursor-pointer"
                  >
                    Transparent
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {theme.swatches.map((hex) => (
                    <button
                      key={`fill-${hex}`}
                      type="button"
                      onClick={() => updateSelectedStyle({ fill: hex })}
                      className={`h-5 w-5 rounded-md border cursor-pointer ${
                        primary.style.fill === hex ? 'ring-2 ring-primary ring-offset-1' : 'border-border'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={primary.style.fill.startsWith('#') ? primary.style.fill : '#fdf2f8'}
                    onChange={(e) => updateSelectedStyle({ fill: e.target.value })}
                    className="h-5 w-6 rounded border border-border cursor-pointer bg-transparent"
                  />
                </div>
              </div>
            )}

            {/* Stroke Color & Style */}
            <div className="space-y-2 border-t border-border/60 pt-3">
              <div className="text-[11px] font-semibold text-muted-foreground">Stroke / Border</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {['#db2777', '#2563eb', '#059669', '#d97706', '#7c3aed', '#0f172a', '#64748b', '#dc2626'].map(
                  (hex) => (
                    <button
                      key={`stroke-${hex}`}
                      type="button"
                      onClick={() => updateSelectedStyle({ stroke: hex })}
                      className={`h-5 w-5 rounded-full border cursor-pointer ${
                        primary.style.stroke === hex ? 'ring-2 ring-primary ring-offset-1' : 'border-border'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  )
                )}
                <input
                  type="color"
                  value={primary.style.stroke.startsWith('#') ? primary.style.stroke : '#db2777'}
                  onChange={(e) => updateSelectedStyle({ stroke: e.target.value })}
                  className="h-5 w-6 rounded border border-border cursor-pointer bg-transparent"
                />
              </div>

              <div className="grid grid-cols-3 gap-1 pt-1">
                {(['solid', 'dashed', 'dotted'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateSelectedStyle({ strokeStyle: st })}
                    className={`py-1 rounded-lg border text-[11px] capitalize cursor-pointer ${
                      primary.style.strokeStyle === st
                        ? 'border-primary bg-primary/10 text-primary font-semibold'
                        : 'border-border hover:bg-secondary'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <span className="text-[10px] text-muted-foreground">Width: {primary.style.strokeWidth}px</span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={0.5}
                    value={primary.style.strokeWidth}
                    onChange={(e) => updateSelectedStyle({ strokeWidth: Number(e.target.value) })}
                    className="w-full accent-pink-600"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground">
                    Opacity: {Math.round(primary.style.opacity * 100)}%
                  </span>
                  <input
                    type="range"
                    min={0.15}
                    max={1}
                    step={0.05}
                    value={primary.style.opacity}
                    onChange={(e) => updateSelectedStyle({ opacity: Number(e.target.value) })}
                    className="w-full accent-pink-600"
                  />
                </div>
              </div>
            </div>

            {/* Connector Specific Controls */}
            {allConnectors && (
              <div className="space-y-2 border-t border-border/60 pt-3">
                <div className="text-[11px] font-semibold text-muted-foreground">Connector Routing & Arrows</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['orthogonal', 'curved', 'straight'] as ConnectorRouting[]).map((rt) => (
                    <button
                      key={rt}
                      type="button"
                      onClick={() => updateSelectedConnector({ routing: rt })}
                      className={`py-1 rounded-lg border text-[11px] capitalize cursor-pointer ${
                        (primary.routing || 'orthogonal') === rt
                          ? 'border-primary bg-primary/10 text-primary font-semibold'
                          : 'border-border hover:bg-secondary'
                      }`}
                    >
                      {rt === 'orthogonal' ? 'Elbow' : rt}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-muted-foreground block mb-1">Start Arrow</label>
                    <select
                      value={primary.startMarker || 'none'}
                      onChange={(e) => updateSelectedConnector({ startMarker: e.target.value as ConnectorMarker })}
                      className="w-full rounded-lg border border-border bg-background px-2 py-1 text-xs"
                    >
                      <option value="none">None</option>
                      <option value="arrow">Filled Arrow</option>
                      <option value="open-arrow">Open Arrow</option>
                      <option value="diamond">Diamond</option>
                      <option value="dot">Dot</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-muted-foreground block mb-1">End Arrow</label>
                    <select
                      value={primary.endMarker || 'arrow'}
                      onChange={(e) => updateSelectedConnector({ endMarker: e.target.value as ConnectorMarker })}
                      className="w-full rounded-lg border border-border bg-background px-2 py-1 text-xs"
                    >
                      <option value="arrow">Filled Arrow</option>
                      <option value="open-arrow">Open Arrow</option>
                      <option value="diamond">Diamond</option>
                      <option value="dot">Dot</option>
                      <option value="none">None</option>
                    </select>
                  </div>
                </div>

                {(primary.fromId || primary.toId) && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-muted-foreground block mb-1">From Port</label>
                      <select
                        value={primary.fromAnchor || 'auto'}
                        onChange={(e) => updateSelectedConnector({ fromAnchor: e.target.value as AnchorSide })}
                        className="w-full rounded-lg border border-border bg-background px-2 py-1 text-xs"
                      >
                        <option value="auto">Auto Smart</option>
                        <option value="top">Top</option>
                        <option value="right">Right</option>
                        <option value="bottom">Bottom</option>
                        <option value="left">Left</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground block mb-1">To Port</label>
                      <select
                        value={primary.toAnchor || 'auto'}
                        onChange={(e) => updateSelectedConnector({ toAnchor: e.target.value as AnchorSide })}
                        className="w-full rounded-lg border border-border bg-background px-2 py-1 text-xs"
                      >
                        <option value="auto">Auto Smart</option>
                        <option value="top">Top</option>
                        <option value="right">Right</option>
                        <option value="bottom">Bottom</option>
                        <option value="left">Left</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Roughness / Excalidraw Hand-Drawn + Shadow */}
            {!allConnectors && primary.type !== 'freehand' && (
              <div className="space-y-2 border-t border-border/60 pt-3">
                <div className="text-[11px] font-semibold text-muted-foreground">Sloppiness & Effects</div>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { v: 0, label: 'Crisp' },
                    { v: 1.3, label: 'Sketch' },
                    { v: 2.2, label: 'Cartoon' },
                  ].map((r) => (
                    <button
                      key={r.label}
                      type="button"
                      onClick={() => updateSelectedStyle({ roughness: r.v })}
                      className={`py-1 rounded-lg border text-[11px] cursor-pointer ${
                        Math.abs(primary.style.roughness - r.v) < 0.4
                          ? 'border-primary bg-primary/10 text-primary font-semibold'
                          : 'border-border hover:bg-secondary'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={primary.style.shadow}
                      onChange={(e) => updateSelectedStyle({ shadow: e.target.checked })}
                      className="accent-pink-600"
                    />
                    <span>Soft Shadow</span>
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-muted-foreground">Radius</span>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={primary.style.borderRadius}
                      onChange={(e) => updateSelectedStyle({ borderRadius: Number(e.target.value) })}
                      className="w-12 rounded border border-border bg-background px-1.5 py-0.5 text-center"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Typography */}
            {primary.type !== 'freehand' && (
              <div className="space-y-2 border-t border-border/60 pt-3">
                <div className="text-[11px] font-semibold text-muted-foreground">Label Typography</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['sans', 'mono', 'hand'] as DrawFontFamily[]).map((ff) => (
                    <button
                      key={ff}
                      type="button"
                      onClick={() => updateSelectedStyle({ fontFamily: ff })}
                      className={`py-1 rounded-lg border text-[11px] capitalize cursor-pointer ${
                        primary.style.fontFamily === ff
                          ? 'border-primary bg-primary/10 text-primary font-semibold'
                          : 'border-border hover:bg-secondary'
                      }`}
                    >
                      {ff}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {(['left', 'center', 'right'] as const).map((al) => (
                      <button
                        key={al}
                        type="button"
                        onClick={() => updateSelectedStyle({ textAlign: al })}
                        className={`p-1.5 rounded-lg border cursor-pointer ${
                          primary.style.textAlign === al
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border hover:bg-secondary'
                        }`}
                      >
                        {al === 'left' ? (
                          <AlignLeft className="h-3 w-3" />
                        ) : al === 'center' ? (
                          <AlignCenter className="h-3 w-3" />
                        ) : (
                          <AlignRight className="h-3 w-3" />
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={9}
                      max={48}
                      value={primary.style.fontSize}
                      onChange={(e) => updateSelectedStyle({ fontSize: Number(e.target.value) || 13 })}
                      className="w-12 rounded border border-border bg-background px-1.5 py-0.5 text-center"
                    />
                    <input
                      type="color"
                      value={primary.style.textColor}
                      onChange={(e) => updateSelectedStyle({ textColor: e.target.value })}
                      className="h-6 w-6 rounded border border-border cursor-pointer bg-transparent"
                      title="Text Color"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Arrange, Align & Exact Coordinates */}
            <div className="space-y-2 border-t border-border/60 pt-3">
              <div className="text-[11px] font-semibold text-muted-foreground">Arrange & Align</div>
              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={bringToFront}
                  className="py-1 px-1 rounded border border-border hover:bg-secondary flex items-center justify-center gap-1 text-[10px] cursor-pointer"
                  title="Bring to Front"
                >
                  <ArrowUpToLine className="h-3 w-3" />
                  <span>Front</span>
                </button>
                <button
                  type="button"
                  onClick={sendToBack}
                  className="py-1 px-1 rounded border border-border hover:bg-secondary flex items-center justify-center gap-1 text-[10px] cursor-pointer"
                  title="Send to Back"
                >
                  <ArrowDownToLine className="h-3 w-3" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={bringForward}
                  className="py-1 rounded border border-border hover:bg-secondary text-[10px] cursor-pointer"
                >
                  +Layer
                </button>
                <button
                  type="button"
                  onClick={sendBackward}
                  className="py-1 rounded border border-border hover:bg-secondary text-[10px] cursor-pointer"
                >
                  -Layer
                </button>
              </div>

              {selectedEls.length >= 2 && (
                <>
                  <div className="grid grid-cols-6 gap-1">
                    <button type="button" onClick={() => alignSelected('left')} className="p-1.5 rounded border border-border hover:bg-secondary flex justify-center cursor-pointer" title="Align Left">
                      <AlignLeft className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => alignSelected('center')} className="p-1.5 rounded border border-border hover:bg-secondary flex justify-center cursor-pointer" title="Align Center">
                      <AlignCenter className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => alignSelected('right')} className="p-1.5 rounded border border-border hover:bg-secondary flex justify-center cursor-pointer" title="Align Right">
                      <AlignRight className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => alignSelected('top')} className="p-1.5 rounded border border-border hover:bg-secondary flex justify-center cursor-pointer" title="Align Top">
                      <AlignVerticalJustifyStart className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => alignSelected('middle')} className="p-1.5 rounded border border-border hover:bg-secondary flex justify-center cursor-pointer" title="Align Middle">
                      <AlignVerticalJustifyCenter className="h-3 w-3" />
                    </button>
                    <button type="button" onClick={() => alignSelected('bottom')} className="p-1.5 rounded border border-border hover:bg-secondary flex justify-center cursor-pointer" title="Align Bottom">
                      <AlignVerticalJustifyEnd className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <button type="button" onClick={groupSelected} className="py-1 rounded border border-border hover:bg-secondary flex items-center justify-center gap-1 text-[11px] cursor-pointer">
                      <Group className="h-3 w-3" /> Group
                    </button>
                    <button type="button" onClick={ungroupSelected} className="py-1 rounded border border-border hover:bg-secondary flex items-center justify-center gap-1 text-[11px] cursor-pointer">
                      <Ungroup className="h-3 w-3" /> Ungroup
                    </button>
                  </div>
                  {selectedEls.length >= 3 && (
                    <div className="grid grid-cols-2 gap-1">
                      <button type="button" onClick={() => distributeSelected('horizontal')} className="py-1 rounded border border-border hover:bg-secondary text-[10px] cursor-pointer">
                        Distribute H
                      </button>
                      <button type="button" onClick={() => distributeSelected('vertical')} className="py-1 rounded border border-border hover:bg-secondary text-[10px] cursor-pointer">
                        Distribute V
                      </button>
                    </div>
                  )}
                </>
              )}

              {selectedEls.length === 1 && !allConnectors && (
                <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
                  <label className="flex items-center justify-between rounded border border-border px-2 py-1">
                    <span className="text-muted-foreground">X</span>
                    <input
                      type="number"
                      value={Math.round(primary.x)}
                      onChange={(e) => updateElement(primary.id, { x: Number(e.target.value) })}
                      className="w-14 bg-transparent text-right font-mono focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded border border-border px-2 py-1">
                    <span className="text-muted-foreground">Y</span>
                    <input
                      type="number"
                      value={Math.round(primary.y)}
                      onChange={(e) => updateElement(primary.id, { y: Number(e.target.value) })}
                      className="w-14 bg-transparent text-right font-mono focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded border border-border px-2 py-1">
                    <span className="text-muted-foreground">W</span>
                    <input
                      type="number"
                      min={16}
                      value={Math.round(primary.width)}
                      onChange={(e) => updateElement(primary.id, { width: Math.max(16, Number(e.target.value)) })}
                      className="w-14 bg-transparent text-right font-mono focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded border border-border px-2 py-1">
                    <span className="text-muted-foreground">H</span>
                    <input
                      type="number"
                      min={16}
                      value={Math.round(primary.height)}
                      onChange={(e) => updateElement(primary.id, { height: Math.max(16, Number(e.target.value)) })}
                      className="w-14 bg-transparent text-right font-mono focus:outline-none"
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
