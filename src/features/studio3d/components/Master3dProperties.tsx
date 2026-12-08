import React, { useRef, useState } from 'react';
import {
  Box,
  Camera,
  Globe,
  Layers,
  Lightbulb,
  Palette,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { useMaster3dStore } from '../stores/useMaster3dStore';
import {
  EnvironmentPreset,
  LightType,
  ModifierType,
  ProceduralTexturePattern,
  SculptBrushType,
} from '../types';

type PropTab = 'object' | 'modifiers' | 'material' | 'world';

interface Vec3InputProps {
  label: string;
  value: [number, number, number];
  step?: number;
  toDisplay?: (v: number) => number;
  fromDisplay?: (v: number) => number;
  onChange: (next: [number, number, number]) => void;
}

const Vec3Input: React.FC<Vec3InputProps> = ({
  label,
  value,
  step = 0.1,
  toDisplay = (v) => v,
  fromDisplay = (v) => v,
  onChange,
}) => {
  const axes: ('X' | 'Y' | 'Z')[] = ['X', 'Y', 'Z'];
  const axisColors = ['text-rose-400', 'text-emerald-400', 'text-sky-400'];

  return (
    <div className="space-y-1">
      <div className="text-[11px] font-medium text-slate-400">{label}</div>
      <div className="grid grid-cols-3 gap-1">
        {axes.map((ax, i) => (
          <label
            key={ax}
            className="flex items-center rounded bg-[#14161b] px-1.5 py-1 border border-[#2c303b] focus-within:border-[#f97316]"
          >
            <span className={`mr-1 text-[10px] font-bold ${axisColors[i]}`}>{ax}</span>
            <input
              type="number"
              step={step}
              value={Number(toDisplay(value[i]).toFixed(2))}
              onChange={(e) => {
                const next = [...value] as [number, number, number];
                next[i] = fromDisplay(Number(e.target.value) || 0);
                onChange(next);
              }}
              className="w-full bg-transparent text-[11px] text-white outline-none tabular-nums"
            />
          </label>
        ))}
      </div>
    </div>
  );
};

interface RangeRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
}

const RangeRow: React.FC<RangeRowProps> = ({ label, value, min, max, step = 0.02, onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-slate-300">{label}</span>
      <span className="text-slate-400 tabular-nums">{value.toFixed(2)}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-[#f97316] cursor-pointer"
    />
  </div>
);

const ENV_PRESETS: { id: EnvironmentPreset; label: string; bg: string; ambient: number; exp: number }[] = [
  { id: 'dark_blender', label: 'Dark Blender', bg: '#23252a', ambient: 0.65, exp: 1.05 },
  { id: 'studio', label: 'Bright Studio', bg: '#374151', ambient: 0.9, exp: 1.2 },
  { id: 'sunset', label: 'Warm Sunset', bg: '#2b1e26', ambient: 0.75, exp: 1.15 },
  { id: 'night', label: 'Neon Night', bg: '#0b0f19', ambient: 0.35, exp: 1.15 },
  { id: 'white_cyclorama', label: 'White Cyclorama', bg: '#e2e8f0', ambient: 1.0, exp: 1.0 },
];

const PATTERNS: { id: ProceduralTexturePattern; label: string }[] = [
  { id: 'none', label: 'Solid / Smooth' },
  { id: 'checker', label: 'Checkerboard' },
  { id: 'wood', label: 'Oak Wood' },
  { id: 'marble', label: 'Vein Marble' },
  { id: 'grid', label: 'Tech Grid' },
  { id: 'carbon', label: 'Carbon Weave' },
];

const SWATCH_COLORS = ['#f97316', '#38bdf8', '#22c55e', '#f43f5e', '#a855f7', '#eab308', '#e2e8f0', '#1e293b'];
const DEG = 180 / Math.PI;
const RAD = Math.PI / 180;

export const Master3dProperties: React.FC = () => {
  const [tab, setTab] = useState<PropTab>('object');
  const texInputRef = useRef<HTMLInputElement>(null);

  const selectedId = useMaster3dStore((s) => s.selectedId);
  const selectedNode = useMaster3dStore((s) => s.nodes.find((n) => n.id === s.selectedId));
  const mode = useMaster3dStore((s) => s.mode);
  const sculptBrush = useMaster3dStore((s) => s.sculptBrush);
  const sculptRadius = useMaster3dStore((s) => s.sculptRadius);
  const sculptStrength = useMaster3dStore((s) => s.sculptStrength);
  const sculptMirrorX = useMaster3dStore((s) => s.sculptMirrorX);
  const selectedClusterIndices = useMaster3dStore((s) => s.selectedClusterIndices);
  const world = useMaster3dStore((s) => s.world);
  const activeCameraId = useMaster3dStore((s) => s.activeCameraId);

  const updateNode = useMaster3dStore((s) => s.updateNode);
  const updateNodeTransform = useMaster3dStore((s) => s.updateNodeTransform);
  const updateNodeMaterial = useMaster3dStore((s) => s.updateNodeMaterial);
  const updateNodeLight = useMaster3dStore((s) => s.updateNodeLight);
  const updateNodeCamera = useMaster3dStore((s) => s.updateNodeCamera);
  const addModifier = useMaster3dStore((s) => s.addModifier);
  const updateModifier = useMaster3dStore((s) => s.updateModifier);
  const removeModifier = useMaster3dStore((s) => s.removeModifier);
  const applyModifier = useMaster3dStore((s) => s.applyModifier);
  const subdivideMesh = useMaster3dStore((s) => s.subdivideMesh);
  const smoothMeshGeometry = useMaster3dStore((s) => s.smoothMeshGeometry);
  const extrudeSelectedCluster = useMaster3dStore((s) => s.extrudeSelectedCluster);
  const resetNodeGeometry = useMaster3dStore((s) => s.resetNodeGeometry);
  const setWorld = useMaster3dStore((s) => s.setWorld);
  const setSculptBrush = useMaster3dStore((s) => s.setSculptBrush);
  const setSculptRadius = useMaster3dStore((s) => s.setSculptRadius);
  const setSculptStrength = useMaster3dStore((s) => s.setSculptStrength);
  const setSculptMirrorX = useMaster3dStore((s) => s.setSculptMirrorX);
  const triggerCameraCommand = useMaster3dStore((s) => s.triggerCameraCommand);

  const handleTextureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedNode) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateNodeMaterial(selectedNode.id, { textureDataUrl: reader.result }, true);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside className="flex w-64 xl:w-72 shrink-0 border-l border-[#121418] bg-[#202229] text-xs text-slate-200 select-none">
      {/* Vertical Blender Properties Icon Rail */}
      <div className="flex w-10 shrink-0 flex-col items-center gap-1 border-r border-[#15171c] bg-[#181a20] py-2">
        {[
          { id: 'object' as PropTab, icon: Box, title: 'Object Properties (Transform)' },
          { id: 'modifiers' as PropTab, icon: Wrench, title: 'Modifiers & Mesh Operations' },
          { id: 'material' as PropTab, icon: Palette, title: 'Material & Principled BSDF Shader' },
          { id: 'world' as PropTab, icon: Globe, title: 'World Lighting & Grid' },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              title={item.title}
              onClick={() => setTab(item.id)}
              className={`flex h-8 w-8 items-center justify-center rounded transition ${
                active
                  ? 'bg-[#363b48] text-[#f97316] shadow-inner border-l-2 border-[#f97316]'
                  : 'text-slate-400 hover:bg-[#262a33] hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
      </div>

      {/* Inspector Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {tab === 'object' && (
          <>
            {selectedNode ? (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between border-b border-[#2c303a] pb-2">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                      {selectedNode.kind} Properties
                    </div>
                    <div className="font-semibold text-white truncate max-w-[170px]">{selectedNode.name}</div>
                  </div>
                  <button
                    title="Reset Transform"
                    onClick={() =>
                      updateNodeTransform(
                        selectedNode.id,
                        { position: [0, 1, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
                        true
                      )
                    }
                    className="rounded bg-[#2b2f3a] p-1.5 text-slate-300 hover:bg-[#383d4b]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>

                <Vec3Input
                  label="Location (m)"
                  value={selectedNode.position}
                  step={0.1}
                  onChange={(position) => updateNodeTransform(selectedNode.id, { position })}
                />
                <Vec3Input
                  label="Rotation (deg)"
                  value={selectedNode.rotation}
                  step={5}
                  toDisplay={(r) => r * DEG}
                  fromDisplay={(d) => d * RAD}
                  onChange={(rotation) => updateNodeTransform(selectedNode.id, { rotation })}
                />
                <Vec3Input
                  label="Scale"
                  value={selectedNode.scale}
                  step={0.1}
                  onChange={(scale) => updateNodeTransform(selectedNode.id, { scale })}
                />

                {/* Light Properties */}
                {selectedNode.kind === 'light' && selectedNode.light && (
                  <div className="space-y-3 border-t border-[#2c303a] pt-3">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                      <Lightbulb className="h-3.5 w-3.5" /> Light Settings
                    </div>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-400">Type</span>
                      <select
                        value={selectedNode.light.type}
                        onChange={(e) =>
                          updateNodeLight(selectedNode.id, { type: e.target.value as LightType })
                        }
                        className="w-full rounded bg-[#14161b] px-2 py-1.5 text-white border border-[#2c303b] outline-none"
                      >
                        <option value="point">Point</option>
                        <option value="directional">Sun (Directional)</option>
                        <option value="spot">Spot Cone</option>
                        <option value="hemisphere">Hemisphere Sky</option>
                      </select>
                    </label>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-300">Color</span>
                      <input
                        type="color"
                        value={selectedNode.light.color}
                        onChange={(e) => updateNodeLight(selectedNode.id, { color: e.target.value })}
                        className="h-6 w-12 cursor-pointer rounded border border-[#343946] bg-transparent"
                      />
                    </div>
                    <RangeRow
                      label="Power / Intensity"
                      value={selectedNode.light.intensity}
                      min={0}
                      max={selectedNode.light.type === 'point' || selectedNode.light.type === 'spot' ? 180 : 6}
                      step={selectedNode.light.type === 'point' || selectedNode.light.type === 'spot' ? 2 : 0.1}
                      onChange={(intensity) => updateNodeLight(selectedNode.id, { intensity })}
                    />
                    <label className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">Cast Shadows</span>
                      <input
                        type="checkbox"
                        checked={selectedNode.light.castShadow}
                        onChange={(e) => updateNodeLight(selectedNode.id, { castShadow: e.target.checked })}
                        className="accent-[#f97316]"
                      />
                    </label>
                  </div>
                )}

                {/* Camera Properties */}
                {selectedNode.kind === 'camera' && selectedNode.camera && (
                  <div className="space-y-3 border-t border-[#2c303a] pt-3">
                    <div className="flex items-center gap-1.5 font-semibold text-sky-400">
                      <Camera className="h-3.5 w-3.5" /> Lens & Camera
                    </div>
                    <RangeRow
                      label="Field of View (FOV °)"
                      value={selectedNode.camera.fov}
                      min={18}
                      max={110}
                      step={1}
                      onChange={(fov) => updateNodeCamera(selectedNode.id, { fov })}
                    />
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => {
                          updateNode(selectedNode.id, { visible: true });
                          useMaster3dStore.setState({ activeCameraId: selectedNode.id });
                        }}
                        className={`flex-1 rounded px-2 py-1.5 font-medium transition ${
                          activeCameraId === selectedNode.id
                            ? 'bg-sky-600 text-white'
                            : 'bg-[#2a2e38] text-slate-200 hover:bg-[#363c48]'
                        }`}
                      >
                        {activeCameraId === selectedNode.id ? 'Active Camera' : 'Set Active'}
                      </button>
                      <button
                        onClick={() => triggerCameraCommand('camera')}
                        className="rounded bg-[#2a2e38] px-2.5 py-1.5 text-slate-200 hover:bg-[#363c48]"
                      >
                        View (0)
                      </button>
                    </div>
                  </div>
                )}

                {/* Quick Sculpt / Edit Tools */}
                {selectedNode.kind === 'mesh' && mode === 'sculpt' && (
                  <div className="space-y-3 border-t border-[#2c303a] pt-3">
                    <div className="font-semibold text-[#fb923c]">Sculpt Brush Settings</div>
                    <div className="grid grid-cols-3 gap-1">
                      {(['draw', 'inflate', 'grab', 'smooth', 'crease', 'flatten'] as SculptBrushType[]).map((b) => (
                        <button
                          key={b}
                          onClick={() => setSculptBrush(b)}
                          className={`rounded px-2 py-1 capitalize text-[11px] transition ${
                            sculptBrush === b
                              ? 'bg-[#f97316] text-white font-semibold'
                              : 'bg-[#282c36] text-slate-300 hover:bg-[#343946]'
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                    <RangeRow label="Radius" value={sculptRadius} min={0.1} max={2.0} step={0.05} onChange={setSculptRadius} />
                    <RangeRow label="Strength" value={sculptStrength} min={0.05} max={1.2} step={0.05} onChange={setSculptStrength} />
                    <label className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">Symmetry Mirror X</span>
                      <input
                        type="checkbox"
                        checked={sculptMirrorX}
                        onChange={(e) => setSculptMirrorX(e.target.checked)}
                        className="accent-[#f97316]"
                      />
                    </label>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-slate-400">Select an object from the Outliner or 3D Viewport.</p>
            )}
          </>
        )}

        {tab === 'modifiers' && (
          <>
            {selectedNode?.kind === 'mesh' ? (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-sky-400" /> Modifier Stack
                    </span>
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) addModifier(selectedNode.id, e.target.value as ModifierType);
                      }}
                      className="rounded bg-[#f97316] px-2 py-1 text-[11px] font-semibold text-white outline-none cursor-pointer"
                    >
                      <option value="">+ Add Modifier</option>
                      <option value="subdivision">Subdivision Surface</option>
                      <option value="mirror">Mirror Symmetry</option>
                      <option value="array">Linear Array</option>
                      <option value="wireframe">Wireframe Skin</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    {(selectedNode.modifiers || []).map((mod) => (
                      <div key={mod.id} className="rounded-lg border border-[#323642] bg-[#17191f] p-2.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 font-semibold capitalize text-slate-100">
                            <input
                              type="checkbox"
                              checked={mod.enabled}
                              onChange={(e) => updateModifier(selectedNode.id, mod.id, { enabled: e.target.checked })}
                              className="accent-[#f97316]"
                            />
                            {mod.type}
                          </label>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => applyModifier(selectedNode.id, mod.id)}
                              className="rounded bg-emerald-600/30 px-1.5 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-600/50"
                            >
                              Apply
                            </button>
                            <button
                              onClick={() => removeModifier(selectedNode.id, mod.id)}
                              className="rounded p-1 text-slate-400 hover:text-rose-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        {mod.type === 'subdivision' && (
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-400">Levels</span>
                            <div className="flex gap-1">
                              {([1, 2] as const).map((lvl) => (
                                <button
                                  key={lvl}
                                  onClick={() => updateModifier(selectedNode.id, mod.id, { levels: lvl })}
                                  className={`rounded px-2 py-0.5 ${
                                    mod.levels === lvl ? 'bg-[#f97316] text-white' : 'bg-[#282c36] text-slate-300'
                                  }`}
                                >
                                  {lvl}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {mod.type === 'mirror' && (
                          <div className="flex items-center gap-2 text-[11px]">
                            {(['axisX', 'axisY', 'axisZ'] as const).map((ax) => (
                              <label key={ax} className="flex items-center gap-1">
                                <input
                                  type="checkbox"
                                  checked={Boolean(mod[ax])}
                                  onChange={(e) => updateModifier(selectedNode.id, mod.id, { [ax]: e.target.checked })}
                                  className="accent-[#f97316]"
                                />
                                {ax.replace('axis', '')}
                              </label>
                            ))}
                          </div>
                        )}

                        {mod.type === 'array' && (
                          <div className="space-y-1.5">
                            <RangeRow
                              label="Count"
                              value={mod.count || 3}
                              min={1}
                              max={10}
                              step={1}
                              onChange={(count) => updateModifier(selectedNode.id, mod.id, { count })}
                            />
                            <RangeRow
                              label="Offset X (m)"
                              value={mod.offsetX ?? 2.4}
                              min={-5}
                              max={5}
                              step={0.1}
                              onChange={(offsetX) => updateModifier(selectedNode.id, mod.id, { offsetX })}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                    {(selectedNode.modifiers || []).length === 0 && (
                      <div className="rounded border border-dashed border-[#323642] p-3 text-center text-[11px] text-slate-500">
                        No active modifiers on {selectedNode.name}.
                      </div>
                    )}
                  </div>
                </div>

                {/* Destructive Mesh Modeling & Sculpt Prep */}
                <div className="border-t border-[#2c303a] pt-3 space-y-2">
                  <div className="font-semibold text-white">Direct Mesh Tools</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => subdivideMesh(selectedNode.id, 1)}
                      className="flex items-center justify-center gap-1 rounded bg-[#2a2e38] px-2 py-1.5 hover:bg-[#363c48]"
                    >
                      <Plus className="h-3 w-3 text-[#f97316]" /> Subdivide
                    </button>
                    <button
                      onClick={() => smoothMeshGeometry(selectedNode.id, 0.4)}
                      className="flex items-center justify-center gap-1 rounded bg-[#2a2e38] px-2 py-1.5 hover:bg-[#363c48]"
                    >
                      <Sparkles className="h-3 w-3 text-sky-400" /> Relax Smooth
                    </button>
                    <button
                      disabled={selectedClusterIndices.length === 0}
                      onClick={() => extrudeSelectedCluster(selectedNode.id, 0.3)}
                      className="col-span-2 rounded bg-[#f97316]/20 border border-[#f97316]/40 px-2 py-1.5 text-[#fb923c] hover:bg-[#f97316]/30 disabled:opacity-40"
                    >
                      Push / Extrude Vertex Along Normal (+0.3m)
                    </button>
                    {selectedNode.primitive && selectedNode.customPositions && (
                      <button
                        onClick={() => resetNodeGeometry(selectedNode.id)}
                        className="col-span-2 rounded bg-rose-950/40 px-2 py-1.5 text-rose-300 hover:bg-rose-900/60"
                      >
                        Reset to Original Primitive
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-slate-400">Select a Mesh object to configure Modifiers and topology tools.</p>
            )}
          </>
        )}

        {tab === 'material' && (
          <>
            {selectedNode?.kind === 'mesh' && selectedNode.material ? (
              <div className="space-y-3">
                <input
                  ref={texInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleTextureUpload}
                />
                <div className="font-semibold text-white border-b border-[#2c303a] pb-2">
                  Principled BSDF Surface
                </div>

                {/* Base Color + Quick Palette */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-300">Base Color</span>
                    <input
                      type="color"
                      value={selectedNode.material.color}
                      onChange={(e) => updateNodeMaterial(selectedNode.id, { color: e.target.value })}
                      className="h-6 w-12 cursor-pointer rounded border border-[#343946] bg-transparent"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SWATCH_COLORS.map((hex) => (
                      <button
                        key={hex}
                        onClick={() => updateNodeMaterial(selectedNode.id, { color: hex }, true)}
                        style={{ backgroundColor: hex }}
                        className="h-5 w-5 rounded border border-white/20 hover:scale-110 transition"
                      />
                    ))}
                  </div>
                </div>

                {/* Procedural Texture & Custom Image Map */}
                <div className="space-y-1.5">
                  <span className="text-[11px] text-slate-400">Texture Pattern</span>
                  <div className="flex gap-1.5">
                    <select
                      value={selectedNode.material.proceduralPattern}
                      onChange={(e) =>
                        updateNodeMaterial(
                          selectedNode.id,
                          {
                            proceduralPattern: e.target.value as ProceduralTexturePattern,
                            textureDataUrl: undefined,
                          },
                          true
                        )
                      }
                      className="flex-1 rounded bg-[#14161b] px-2 py-1.5 text-white border border-[#2c303b] outline-none"
                    >
                      {PATTERNS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => texInputRef.current?.click()}
                      title="Upload Image Texture"
                      className="rounded bg-[#2b2f3a] px-2 py-1 text-slate-200 hover:bg-[#383d4a]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <RangeRow
                  label="Metallic"
                  value={selectedNode.material.metallic}
                  min={0}
                  max={1}
                  onChange={(metallic) => updateNodeMaterial(selectedNode.id, { metallic })}
                />
                <RangeRow
                  label="Roughness"
                  value={selectedNode.material.roughness}
                  min={0.02}
                  max={1}
                  onChange={(roughness) => updateNodeMaterial(selectedNode.id, { roughness })}
                />
                <RangeRow
                  label="Transmission (Glass)"
                  value={selectedNode.material.transmission}
                  min={0}
                  max={1}
                  onChange={(transmission) => updateNodeMaterial(selectedNode.id, { transmission })}
                />
                <RangeRow
                  label="Clearcoat"
                  value={selectedNode.material.clearcoat}
                  min={0}
                  max={1}
                  onChange={(clearcoat) => updateNodeMaterial(selectedNode.id, { clearcoat })}
                />
                <RangeRow
                  label="Alpha Opacity"
                  value={selectedNode.material.opacity}
                  min={0.05}
                  max={1}
                  onChange={(opacity) => updateNodeMaterial(selectedNode.id, { opacity })}
                />

                {/* Emission */}
                <div className="border-t border-[#2c303a] pt-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-300">Emission Color</span>
                    <input
                      type="color"
                      value={selectedNode.material.emissive}
                      onChange={(e) => updateNodeMaterial(selectedNode.id, { emissive: e.target.value })}
                      className="h-6 w-12 cursor-pointer rounded border border-[#343946] bg-transparent"
                    />
                  </div>
                  <RangeRow
                    label="Emission Strength"
                    value={selectedNode.material.emissiveIntensity}
                    min={0}
                    max={3}
                    step={0.05}
                    onChange={(emissiveIntensity) => updateNodeMaterial(selectedNode.id, { emissiveIntensity })}
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-1.5 text-[11px]">
                    <input
                      type="checkbox"
                      checked={selectedNode.material.flatShading}
                      onChange={(e) => updateNodeMaterial(selectedNode.id, { flatShading: e.target.checked }, true)}
                      className="accent-[#f97316]"
                    />
                    Flat Faceted
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px]">
                    <input
                      type="checkbox"
                      checked={selectedNode.material.wireframe}
                      onChange={(e) => updateNodeMaterial(selectedNode.id, { wireframe: e.target.checked }, true)}
                      className="accent-[#f97316]"
                    />
                    Wireframe
                  </label>
                </div>
              </div>
            ) : (
              <p className="text-slate-400">Select a Mesh object to customize Principled BSDF materials.</p>
            )}
          </>
        )}

        {tab === 'world' && (
          <div className="space-y-3.5">
            <div className="font-semibold text-white border-b border-[#2c303a] pb-2">
              World & Viewport Environment
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] text-slate-400">Studio Lighting Preset</span>
              <div className="grid grid-cols-1 gap-1">
                {ENV_PRESETS.map((env) => (
                  <button
                    key={env.id}
                    onClick={() =>
                      setWorld({
                        environmentPreset: env.id,
                        backgroundColor: env.bg,
                        ambientIntensity: env.ambient,
                        exposure: env.exp,
                      })
                    }
                    className={`flex items-center justify-between rounded px-2.5 py-1.5 text-left transition ${
                      world.environmentPreset === env.id
                        ? 'bg-[#f97316]/20 text-white border border-[#f97316]/50'
                        : 'bg-[#17191f] text-slate-300 hover:bg-[#272b35]'
                    }`}
                  >
                    <span>{env.label}</span>
                    <span
                      style={{ backgroundColor: env.bg }}
                      className="h-3.5 w-3.5 rounded-full border border-white/25"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-300">Background Color</span>
              <input
                type="color"
                value={world.backgroundColor}
                onChange={(e) => setWorld({ backgroundColor: e.target.value })}
                className="h-6 w-12 cursor-pointer rounded border border-[#343946] bg-transparent"
              />
            </div>

            <RangeRow
              label="Ambient IBL Fill"
              value={world.ambientIntensity}
              min={0}
              max={2}
              step={0.05}
              onChange={(ambientIntensity) => setWorld({ ambientIntensity })}
            />
            <RangeRow
              label="Tone Exposure"
              value={world.exposure}
              min={0.4}
              max={2.2}
              step={0.05}
              onChange={(exposure) => setWorld({ exposure })}
            />

            <div className="border-t border-[#2c303a] pt-3 space-y-2 text-[11px]">
              <label className="flex items-center justify-between">
                <span>Floor Grid</span>
                <input
                  type="checkbox"
                  checked={world.gridVisible}
                  onChange={(e) => setWorld({ gridVisible: e.target.checked })}
                  className="accent-[#f97316]"
                />
              </label>
              <label className="flex items-center justify-between">
                <span>3D Axes</span>
                <input
                  type="checkbox"
                  checked={world.axesVisible}
                  onChange={(e) => setWorld({ axesVisible: e.target.checked })}
                  className="accent-[#f97316]"
                />
              </label>
              <label className="flex items-center justify-between">
                <span>Real-time Soft Shadows</span>
                <input
                  type="checkbox"
                  checked={world.shadows}
                  onChange={(e) => setWorld({ shadows: e.target.checked })}
                  className="accent-[#f97316]"
                />
              </label>
              <label className="flex items-center justify-between">
                <span>Transform Snap ({world.snapStep}m)</span>
                <input
                  type="checkbox"
                  checked={world.snapEnabled}
                  onChange={(e) => setWorld({ snapEnabled: e.target.checked })}
                  className="accent-[#f97316]"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
