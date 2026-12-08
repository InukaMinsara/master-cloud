import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Box,
  Camera,
  ChevronDown,
  Cloud,
  Download,
  FilePlus2,
  Film,
  FolderOpen,
  Lightbulb,
  Plus,
  Redo2,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  M3D_STARTER_PRESETS,
  importGlbToNodes,
  importObjToNodes,
  importStlToNodes,
  parseM3dBundle,
  serializeM3dBundle,
} from '../meshEngine';
import { useMaster3dStore } from '../stores/useMaster3dStore';
import { LightType, PrimitiveType, StudioWorkspace } from '../types';

const WORKSPACES: { id: StudioWorkspace; label: string }[] = [
  { id: 'layout', label: 'Layout' },
  { id: 'modeling', label: 'Modeling' },
  { id: 'sculpting', label: 'Sculpting' },
  { id: 'shading', label: 'Shading' },
  { id: 'animation', label: 'Animation' },
  { id: 'rendering', label: 'Rendering' },
];

const PRIMITIVES: { id: PrimitiveType; label: string }[] = [
  { id: 'cube', label: 'Cube' },
  { id: 'sphere', label: 'UV Sphere' },
  { id: 'icosphere', label: 'Icosphere' },
  { id: 'cylinder', label: 'Cylinder' },
  { id: 'cone', label: 'Cone' },
  { id: 'torus', label: 'Torus' },
  { id: 'torusknot', label: 'Torus Knot' },
  { id: 'plane', label: 'Plane' },
  { id: 'capsule', label: 'Capsule' },
  { id: 'monkey', label: 'Suzanne Monkey' },
];

const LIGHTS: { id: LightType; label: string }[] = [
  { id: 'point', label: 'Point Light' },
  { id: 'directional', label: 'Sun Light' },
  { id: 'spot', label: 'Spot Light' },
  { id: 'hemisphere', label: 'Hemisphere Sky' },
];

export const Master3dHeader: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [openMenu, setOpenMenu] = useState<'file' | 'add' | 'presets' | null>(null);

  const title = useMaster3dStore((s) => s.title);
  const workspace = useMaster3dStore((s) => s.workspace);
  const isSaving = useMaster3dStore((s) => s.isSaving);
  const undoCount = useMaster3dStore((s) => s.undoStack.length);
  const redoCount = useMaster3dStore((s) => s.redoStack.length);

  const setTitle = useMaster3dStore((s) => s.setTitle);
  const setWorkspace = useMaster3dStore((s) => s.setWorkspace);
  const undo = useMaster3dStore((s) => s.undo);
  const redo = useMaster3dStore((s) => s.redo);
  const addPrimitive = useMaster3dStore((s) => s.addPrimitive);
  const addLight = useMaster3dStore((s) => s.addLight);
  const addCamera = useMaster3dStore((s) => s.addCamera);
  const addEmpty = useMaster3dStore((s) => s.addEmpty);
  const loadPreset = useMaster3dStore((s) => s.loadPreset);
  const loadBundle = useMaster3dStore((s) => s.loadBundle);
  const importNodes = useMaster3dStore((s) => s.importNodes);
  const buildBundle = useMaster3dStore((s) => s.buildBundle);
  const saveM3dToCloud = useMaster3dStore((s) => s.saveM3dToCloud);
  const triggerRender = useMaster3dStore((s) => s.triggerRender);
  const triggerExport = useMaster3dStore((s) => s.triggerExport);
  const setShowAiModal = useMaster3dStore((s) => s.setShowAiModal);
  const setToast = useMaster3dStore((s) => s.setToast);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    try {
      if (ext === 'm3d' || ext === 'json') {
        const text = await file.text();
        const bundle = parseM3dBundle(text);
        if (bundle) {
          loadBundle(bundle, { fileId: null, isCloudM3d: false });
          setToast(`Opened "${bundle.title}"`);
        } else {
          setToast('Invalid .m3d project file');
        }
      } else if (ext === 'obj') {
        const text = await file.text();
        importNodes(importObjToNodes(text, file.name.replace(/\.obj$/i, '')), file.name);
      } else if (ext === 'stl') {
        const buf = await file.arrayBuffer();
        importNodes(importStlToNodes(buf, file.name.replace(/\.stl$/i, '')), file.name);
      } else if (ext === 'glb' || ext === 'gltf') {
        const buf = await file.arrayBuffer();
        const nodes = await importGlbToNodes(buf, file.name.replace(/\.(glb|gltf)$/i, ''));
        importNodes(nodes, file.name);
      } else {
        setToast('Supported formats: .m3d, .glb, .gltf, .obj, .stl');
      }
    } catch (err: any) {
      setToast(err?.message || 'Failed to import 3D file');
    }
  };

  const handleDownloadM3d = () => {
    const bundle = buildBundle();
    const blob = new Blob([serializeM3dBundle(bundle)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(bundle.title || 'scene').replace(/[\\/:*?"<>|]/g, '_')}.m3d`;
    a.click();
    URL.revokeObjectURL(url);
    setOpenMenu(null);
  };

  return (
    <header className="relative z-30 flex min-h-11 flex-wrap shrink-0 items-center justify-between gap-x-2 gap-y-1 border-b border-[#111317] bg-[#1e2026] px-2.5 py-1 text-xs text-slate-200 select-none">
      <input
        ref={fileInputRef}
        type="file"
        accept=".m3d,.glb,.gltf,.obj,.stl"
        className="hidden"
        onChange={handleImportFile}
      />

      {/* Left: Brand, Title, Menus */}
      <div className="flex items-center gap-1 min-w-0 shrink-0">
        <button
          onClick={() => navigate('/canvas')}
          title="Back to Master Canvas"
          className="flex items-center gap-1 rounded bg-[#2a2d36] px-2 py-1 text-slate-300 hover:bg-[#353944] hover:text-white transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden xl:inline font-medium">Canvas</span>
        </button>

        <div className="flex items-center gap-1 rounded bg-[#f97316]/15 px-2 py-1 text-[#fb923c] border border-[#f97316]/30 whitespace-nowrap">
          <Box className="h-3.5 w-3.5" />
          <span className="font-semibold tracking-tight hidden sm:inline">Master 3D</span>
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Scene Title"
          className="w-24 xl:w-36 rounded border border-transparent bg-[#262932] px-2 py-1 text-xs font-medium text-white outline-none focus:border-[#f97316] transition"
        />

        {/* File Dropdown */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'file' ? null : 'file')}
            className="flex items-center gap-1 rounded px-2 py-1 hover:bg-[#2f333d] text-slate-200 transition"
          >
            <span>File</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          {openMenu === 'file' && (
            <div
              onMouseLeave={() => setOpenMenu(null)}
              className="absolute left-0 top-full mt-1 w-56 rounded-md border border-[#3a3f4b] bg-[#22252c] py-1 shadow-2xl z-50"
            >
              <button
                onClick={() => {
                  fileInputRef.current?.click();
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[#323642]"
              >
                <Upload className="h-3.5 w-3.5 text-sky-400" /> Import GLB / OBJ / STL / .m3d
              </button>
              <button
                onClick={() => {
                  saveM3dToCloud();
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[#323642]"
              >
                <Cloud className="h-3.5 w-3.5 text-orange-400" /> Save .m3d to Master Cloud
              </button>
              <button
                onClick={handleDownloadM3d}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[#323642]"
              >
                <Download className="h-3.5 w-3.5 text-emerald-400" /> Download .m3d Project
              </button>
              <div className="my-1 border-t border-[#323642]" />
              <button
                onClick={() => {
                  triggerExport('glb');
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[#323642]"
              >
                <Box className="h-3.5 w-3.5 text-amber-400" /> Export Binary .glb
              </button>
              <button
                onClick={() => {
                  triggerExport('obj');
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[#323642]"
              >
                <Box className="h-3.5 w-3.5 text-indigo-400" /> Export Wavefront .obj
              </button>
              <button
                onClick={() => {
                  triggerExport('stl');
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[#323642]"
              >
                <Box className="h-3.5 w-3.5 text-purple-400" /> Export 3D Print .stl
              </button>
              <button
                onClick={() => {
                  triggerExport('webm');
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[#323642]"
              >
                <Film className="h-3.5 w-3.5 text-pink-400" /> Export Turntable Video (.webm)
              </button>
            </div>
          )}
        </div>

        {/* Add (Shift+A) Dropdown */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'add' ? null : 'add')}
            className="flex items-center gap-1 rounded px-2 py-1 hover:bg-[#2f333d] text-slate-200 transition"
          >
            <Plus className="h-3.5 w-3.5 text-[#f97316]" />
            <span>Add</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          {openMenu === 'add' && (
            <div
              onMouseLeave={() => setOpenMenu(null)}
              className="absolute left-0 top-full mt-1 w-64 max-h-96 overflow-y-auto rounded-md border border-[#3a3f4b] bg-[#22252c] py-1 shadow-2xl z-50"
            >
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Mesh Primitives (Shift+A)
              </div>
              <div className="grid grid-cols-2 gap-0.5 px-1">
                {PRIMITIVES.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      addPrimitive(p.id);
                      setOpenMenu(null);
                    }}
                    className="flex items-center gap-1.5 rounded px-2 py-1.5 text-left hover:bg-[#323642] text-slate-200"
                  >
                    <Box className="h-3 w-3 text-[#f97316]" /> {p.label}
                  </button>
                ))}
              </div>
              <div className="my-1 border-t border-[#323642]" />
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Lights & Stage
              </div>
              {LIGHTS.map((l) => (
                <button
                  key={l.id}
                  onClick={() => {
                    addLight(l.id);
                    setOpenMenu(null);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[#323642]"
                >
                  <Lightbulb className="h-3.5 w-3.5 text-amber-300" /> {l.label}
                </button>
              ))}
              <button
                onClick={() => {
                  addCamera();
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[#323642]"
              >
                <Camera className="h-3.5 w-3.5 text-sky-400" /> Camera
              </button>
              <button
                onClick={() => {
                  addEmpty();
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[#323642]"
              >
                <FilePlus2 className="h-3.5 w-3.5 text-slate-400" /> Empty Axis
              </button>
            </div>
          )}
        </div>

        {/* Starter Presets Dropdown */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'presets' ? null : 'presets')}
            className="hidden md:flex items-center gap-1 rounded px-2 py-1 hover:bg-[#2f333d] text-slate-300 transition"
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-400" />
            <span>Scenes</span>
            <ChevronDown className="h-3 w-3 opacity-70" />
          </button>
          {openMenu === 'presets' && (
            <div
              onMouseLeave={() => setOpenMenu(null)}
              className="absolute left-0 top-full mt-1 w-64 rounded-md border border-[#3a3f4b] bg-[#22252c] py-1 shadow-2xl z-50"
            >
              {M3D_STARTER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => {
                    loadPreset(preset.id);
                    setOpenMenu(null);
                  }}
                  className="flex w-full flex-col px-3 py-2 text-left hover:bg-[#323642]"
                >
                  <span className="font-medium text-white">{preset.name}</span>
                  <span className="text-[11px] text-slate-400">{preset.tagline}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Center: Blender Workspace Tabs */}
      <nav className="hidden lg:flex items-center gap-0.5 rounded bg-[#14161b] p-0.5 border border-[#2c303a] overflow-x-auto max-w-full shrink">
        {WORKSPACES.map((ws) => {
          const active = workspace === ws.id;
          return (
            <button
              key={ws.id}
              onClick={() => setWorkspace(ws.id)}
              className={`whitespace-nowrap rounded px-2 py-1 text-[11px] font-medium transition ${
                active
                  ? 'bg-[#3d4250] text-white shadow-sm border-b-2 border-[#f97316]'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#252830]'
              }`}
            >
              {ws.label}
            </button>
          );
        })}
      </nav>

      {/* Right: Undo/Redo, AI Copilot, Save, Render F12 */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="hidden sm:flex items-center gap-0.5">
          <button
            onClick={undo}
            disabled={undoCount === 0}
            title="Undo (Ctrl+Z)"
            className="rounded p-1.5 hover:bg-[#2f333d] disabled:opacity-35 transition"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={redo}
            disabled={redoCount === 0}
            title="Redo (Ctrl+Y)"
            className="rounded p-1.5 hover:bg-[#2f333d] disabled:opacity-35 transition"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          onClick={() => setShowAiModal(true)}
          className="flex items-center gap-1 rounded bg-gradient-to-r from-violet-600/80 to-indigo-600/80 px-2.5 py-1 font-medium text-white hover:from-violet-500 hover:to-indigo-500 transition shadow-sm"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">AI Scene</span>
        </button>

        <button
          onClick={saveM3dToCloud}
          disabled={isSaving}
          className="flex items-center gap-1 rounded bg-[#2d323e] px-2.5 py-1 font-medium text-slate-100 hover:bg-[#3a404f] border border-[#434959] disabled:opacity-50 transition"
        >
          <Cloud className="h-3.5 w-3.5 text-sky-400" />
          <span className="hidden md:inline">{isSaving ? 'Saving...' : 'Save'}</span>
        </button>

        <button
          onClick={triggerRender}
          title="Render Image (F12)"
          className="flex items-center gap-1 rounded bg-[#f97316] px-2.5 py-1 font-semibold text-white hover:bg-[#ea580c] transition shadow-sm"
        >
          <Camera className="h-3.5 w-3.5" />
          <span>Render F12</span>
        </button>
      </div>
    </header>
  );
};
