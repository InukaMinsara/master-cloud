import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Box,
  Grid,
  Magnet,
  Maximize2,
  MousePointer,
  Move,
  PenTool,
  RotateCw,
  Scale,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_MATERIAL,
  applySculptBrushStroke,
  buildModifiedGeometry,
  buildProceduralTexture,
  displaceVertexCluster,
  evaluateNodeTransformAtFrame,
  extractEditableVertexClusters,
  extractGeometryArrays,
  resolveBaseGeometry,
} from '../meshEngine';
import { useMaster3dStore } from '../stores/useMaster3dStore';
import { GizmoMode, InteractionMode, SceneNode, SculptBrushType, ViewportShading } from '../types';

interface ManagedObject {
  nodeId: string;
  kind: SceneNode['kind'];
  object: THREE.Object3D;
  mesh?: THREE.Mesh;
  helper?: THREE.Mesh;
  geoKey: string;
  texKey: string;
}

export const Master3dViewport: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const nodes = useMaster3dStore((s) => s.nodes);
  const selectedId = useMaster3dStore((s) => s.selectedId);
  const activeCameraId = useMaster3dStore((s) => s.activeCameraId);
  const mode = useMaster3dStore((s) => s.mode);
  const shading = useMaster3dStore((s) => s.shading);
  const gizmo = useMaster3dStore((s) => s.gizmo);
  const world = useMaster3dStore((s) => s.world);
  const stats = useMaster3dStore((s) => s.stats);
  const sculptBrush = useMaster3dStore((s) => s.sculptBrush);
  const sculptRadius = useMaster3dStore((s) => s.sculptRadius);
  const sculptStrength = useMaster3dStore((s) => s.sculptStrength);
  const sculptMirrorX = useMaster3dStore((s) => s.sculptMirrorX);
  const timeline = useMaster3dStore((s) => s.timeline);
  const cameraCommand = useMaster3dStore((s) => s.cameraCommand);
  const renderTriggerSeq = useMaster3dStore((s) => s.renderTriggerSeq);
  const exportTrigger = useMaster3dStore((s) => s.exportTrigger);

  const setMode = useMaster3dStore((s) => s.setMode);
  const setShading = useMaster3dStore((s) => s.setShading);
  const setGizmo = useMaster3dStore((s) => s.setGizmo);
  const setSculptBrush = useMaster3dStore((s) => s.setSculptBrush);
  const setSculptRadius = useMaster3dStore((s) => s.setSculptRadius);
  const setWorld = useMaster3dStore((s) => s.setWorld);
  const triggerCameraCommand = useMaster3dStore((s) => s.triggerCameraCommand);
  const subdivideMesh = useMaster3dStore((s) => s.subdivideMesh);
  const smoothMeshGeometry = useMaster3dStore((s) => s.smoothMeshGeometry);
  const extrudeSelectedCluster = useMaster3dStore((s) => s.extrudeSelectedCluster);

  // Persistent Three.js scene graph refs
  const threeRef = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    orbit?: OrbitControls;
    transform?: TransformControls;
    transformHelper?: THREE.Object3D;
    ambientLight?: THREE.AmbientLight;
    keyLight?: THREE.DirectionalLight;
    rimLight?: THREE.DirectionalLight;
    gridHelper?: THREE.GridHelper;
    axesHelper?: THREE.AxesHelper;
    sculptCursor?: THREE.Mesh;
    editGroup?: THREE.Group;
    editPivot?: THREE.Object3D;
    editPivotPrev?: THREE.Vector3;
    managed: Map<string, ManagedObject>;
    texCache: Map<string, THREE.Texture>;
    isTransformDragging: boolean;
    isSculpting: boolean;
    lastSculptLocal: THREE.Vector3 | null;
    envTexture?: THREE.Texture;
  }>({
    managed: new Map(),
    texCache: new Map(),
    isTransformDragging: false,
    isSculpting: false,
    lastSculptLocal: null,
  });

  // 1. Initialize WebGLRenderer, Scene, Controls & Resize Observer once
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(240, container.clientHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#23252a');

    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new RoomEnvironment();
      const envRT = pmrem.fromScene(envScene, 0.04);
      scene.environment = envRT.texture;
      threeRef.current.envTexture = envRT.texture;
      pmrem.dispose();
    } catch {
      // Fallback safely when WebGL context doesn't support float PMREM
    }

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 500);
    camera.position.set(5.5, 4.2, 6.2);

    const ambientLight = new THREE.AmbientLight('#ffffff', 0.65);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight('#fffbeb', 1.4);
    keyLight.position.set(6, 9, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#93c5fd', 0.55);
    rimLight.position.set(-6, 4, -6);
    scene.add(rimLight);

    const gridHelper = new THREE.GridHelper(30, 30, '#475569', '#2b2f3a');
    scene.add(gridHelper);

    const axesHelper = new THREE.AxesHelper(2.5);
    scene.add(axesHelper);

    const sculptCursor = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1.0, 48),
      new THREE.MeshBasicMaterial({
        color: '#f97316',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      })
    );
    sculptCursor.visible = false;
    sculptCursor.renderOrder = 999;
    scene.add(sculptCursor);

    const editGroup = new THREE.Group();
    scene.add(editGroup);

    const editPivot = new THREE.Object3D();
    scene.add(editPivot);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.target.set(0, 1, 0);

    const transform = new TransformControls(camera, renderer.domElement);
    const tHelper = transform.getHelper();
    scene.add(tHelper);

    threeRef.current.renderer = renderer;
    threeRef.current.scene = scene;
    threeRef.current.camera = camera;
    threeRef.current.orbit = orbit;
    threeRef.current.transform = transform;
    threeRef.current.transformHelper = tHelper;
    threeRef.current.ambientLight = ambientLight;
    threeRef.current.keyLight = keyLight;
    threeRef.current.rimLight = rimLight;
    threeRef.current.gridHelper = gridHelper;
    threeRef.current.axesHelper = axesHelper;
    threeRef.current.sculptCursor = sculptCursor;
    threeRef.current.editGroup = editGroup;
    threeRef.current.editPivot = editPivot;

    const handleDraggingChanged = (event: any) => {
      const dragging = Boolean(event.value);
      orbit.enabled = !dragging;
      threeRef.current.isTransformDragging = dragging;
      const store = useMaster3dStore.getState();

      if (dragging) {
        if (store.mode === 'object') {
          store.pushUndo();
        } else if (store.mode === 'edit') {
          threeRef.current.editPivotPrev = editPivot.position.clone();
        }
      } else if (store.mode === 'edit' && store.selectedId && store.selectedClusterIndices.length > 0) {
        const managed = threeRef.current.managed.get(store.selectedId);
        if (managed?.mesh) {
          const { positions, indices } = extractGeometryArrays(managed.mesh.geometry);
          store.commitCustomGeometry(store.selectedId, positions, indices);
        }
      }
    };

    const handleObjectChange = () => {
      const store = useMaster3dStore.getState();
      if (!store.selectedId) return;

      if (store.mode === 'object') {
        const entry = threeRef.current.managed.get(store.selectedId);
        if (!entry) return;
        const o = entry.object;
        store.updateNodeTransform(
          store.selectedId,
          {
            position: [o.position.x, o.position.y, o.position.z],
            rotation: [o.rotation.x, o.rotation.y, o.rotation.z],
            scale: [o.scale.x, o.scale.y, o.scale.z],
          },
          false
        );
      } else if (store.mode === 'edit' && store.selectedClusterIndices.length > 0) {
        const managed = threeRef.current.managed.get(store.selectedId);
        const prev = threeRef.current.editPivotPrev;
        if (managed?.mesh && prev) {
          const worldDelta = editPivot.position.clone().sub(prev);
          const invQuat = managed.object.quaternion.clone().invert();
          const localDelta = worldDelta.applyQuaternion(invQuat);
          localDelta.x /= managed.object.scale.x || 1;
          localDelta.y /= managed.object.scale.y || 1;
          localDelta.z /= managed.object.scale.z || 1;

          displaceVertexCluster(
            managed.mesh.geometry,
            store.selectedClusterIndices,
            localDelta.x,
            localDelta.y,
            localDelta.z
          );
          threeRef.current.editPivotPrev = editPivot.position.clone();
          // Sync dot positions visually while dragging
          editGroup.children.forEach((dot: any) => {
            if (dot.userData?.firstIdx !== undefined) {
              const posAttr = managed.mesh!.geometry.getAttribute('position');
              dot.position.set(
                posAttr.getX(dot.userData.firstIdx),
                posAttr.getY(dot.userData.firstIdx),
                posAttr.getZ(dot.userData.firstIdx)
              );
            }
          });
        }
      }
    };

    transform.addEventListener('dragging-changed', handleDraggingChanged);
    transform.addEventListener('objectChange', handleObjectChange);

    // ResizeObserver for crisp responsive viewport
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, Math.floor(entry.contentRect.width));
        const h = Math.max(100, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    ro.observe(container);

    // Main 60fps animation & stats loop
    let rafId = 0;
    let lastTime = performance.now();
    let frameCount = 0;
    let fpsAccumulator = 0;
    let animClock = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const store = useMaster3dStore.getState();
      if (store.timeline.isPlaying) {
        animClock += dt * store.timeline.fps;
        if (animClock >= 1) {
          const step = Math.floor(animClock);
          animClock -= step;
          let nextFrame = store.timeline.currentFrame + step;
          if (nextFrame > store.timeline.endFrame) {
            nextFrame = store.timeline.loop ? store.timeline.startFrame : store.timeline.endFrame;
            if (!store.timeline.loop) store.setTimelinePlaying(false);
          }
          store.setCurrentFrame(nextFrame);
        }
      }

      orbit.update();
      renderer.render(scene, camera);

      frameCount++;
      fpsAccumulator += dt;
      if (fpsAccumulator >= 0.5) {
        const measuredFps = Math.round(frameCount / fpsAccumulator);
        let verts = 0;
        let tris = 0;
        threeRef.current.managed.forEach((m) => {
          if (m.mesh?.geometry) {
            const p = m.mesh.geometry.getAttribute('position');
            const idx = m.mesh.geometry.index;
            if (p) verts += p.count;
            tris += idx ? Math.floor(idx.count / 3) : p ? Math.floor(p.count / 3) : 0;
          }
        });
        store.setStats({
          objects: store.nodes.length,
          vertices: verts,
          triangles: tris,
          fps: measuredFps,
        });
        frameCount = 0;
        fpsAccumulator = 0;
      }
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      transform.removeEventListener('dragging-changed', handleDraggingChanged);
      transform.removeEventListener('objectChange', handleObjectChange);
      transform.dispose();
      orbit.dispose();
      threeRef.current.managed.forEach((m) => {
        scene.remove(m.object);
        m.mesh?.geometry.dispose();
        (m.mesh?.material as THREE.Material | undefined)?.dispose?.();
      });
      threeRef.current.managed.clear();
      threeRef.current.texCache.forEach((t) => t.dispose());
      threeRef.current.texCache.clear();
      threeRef.current.envTexture?.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Sync World Lighting, Grid, Snap & Gizmo Settings
  useEffect(() => {
    const t = threeRef.current;
    if (!t.scene || !t.renderer) return;
    t.scene.background = new THREE.Color(world.backgroundColor);
    t.renderer.toneMappingExposure = world.exposure;
    t.renderer.shadowMap.enabled = world.shadows;
    if (t.ambientLight) t.ambientLight.intensity = world.ambientIntensity;
    if (t.keyLight) t.keyLight.castShadow = world.shadows;
    if (t.gridHelper) t.gridHelper.visible = world.gridVisible && shading !== 'rendered';
    if (t.axesHelper) t.axesHelper.visible = world.axesVisible && shading !== 'rendered';

    if (t.transform) {
      if (gizmo === 'rotate') t.transform.setMode('rotate');
      else if (gizmo === 'scale') t.transform.setMode('scale');
      else t.transform.setMode('translate');

      t.transform.setTranslationSnap(world.snapEnabled ? world.snapStep : null);
      t.transform.setRotationSnap(world.snapEnabled ? Math.PI / 12 : null);
      t.transform.setScaleSnap(world.snapEnabled ? 0.1 : null);
    }
  }, [world, gizmo, shading]);

  // 3. Sync SceneNodes incrementally with Three.js scene graph
  useEffect(() => {
    const t = threeRef.current;
    const scene = t.scene;
    if (!scene) return;

    const currentIds = new Set(nodes.map((n) => n.id));
    // Remove deleted nodes
    t.managed.forEach((entry, id) => {
      if (!currentIds.has(id)) {
        if (t.transform && (t.transform as any).object === entry.object) {
          t.transform.detach();
        }
        scene.remove(entry.object);
        entry.mesh?.geometry.dispose();
        (entry.mesh?.material as THREE.Material | undefined)?.dispose?.();
        t.managed.delete(id);
      }
    });

    // Helper for textures
    const getTexture = (pattern: string, color: string, dataUrl?: string): THREE.Texture | null => {
      if (dataUrl) {
        const key = `img:${dataUrl.slice(0, 48)}`;
        if (t.texCache.has(key)) return t.texCache.get(key)!;
        const img = new Image();
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        img.onload = () => {
          tex.needsUpdate = true;
        };
        img.src = dataUrl;
        t.texCache.set(key, tex);
        return tex;
      }
      if (!pattern || pattern === 'none') return null;
      const key = `proc:${pattern}:${color}`;
      if (t.texCache.has(key)) return t.texCache.get(key)!;
      const tex = buildProceduralTexture(pattern as any, color);
      if (tex) t.texCache.set(key, tex);
      return tex;
    };

    for (const node of nodes) {
      let entry = t.managed.get(node.id);
      const evalTf =
        node.keyframes && node.keyframes.length > 0 && !t.isTransformDragging
          ? evaluateNodeTransformAtFrame(node, timeline.currentFrame)
          : { position: node.position, rotation: node.rotation, scale: node.scale };

      if (!entry || entry.kind !== node.kind) {
        if (entry) scene.remove(entry.object);

        if (node.kind === 'mesh') {
          const base = resolveBaseGeometry(node);
          const modified = buildModifiedGeometry(base, node.modifiers);
          base.dispose();
          const mesh = new THREE.Mesh(modified, new THREE.MeshPhysicalMaterial());
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData = { nodeId: node.id };
          scene.add(mesh);
          entry = {
            nodeId: node.id,
            kind: 'mesh',
            object: mesh,
            mesh,
            geoKey: `${node.primitive}:${node.customPositions?.length || 0}:${JSON.stringify(node.modifiers || [])}`,
            texKey: '',
          };
        } else if (node.kind === 'light') {
          const group = new THREE.Group();
          group.userData = { nodeId: node.id };
          const lcfg = node.light || { type: 'point', color: '#ffffff', intensity: 50, castShadow: true };
          let light: THREE.Light;
          if (lcfg.type === 'directional') light = new THREE.DirectionalLight(lcfg.color, lcfg.intensity);
          else if (lcfg.type === 'spot') light = new THREE.SpotLight(lcfg.color, lcfg.intensity);
          else if (lcfg.type === 'hemisphere') light = new THREE.HemisphereLight(lcfg.color, '#1e293b', lcfg.intensity);
          else light = new THREE.PointLight(lcfg.color, lcfg.intensity);
          if ('castShadow' in light) (light as any).castShadow = lcfg.castShadow;
          const bulb = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.22, 0),
            new THREE.MeshBasicMaterial({ color: '#fbbf24', wireframe: true })
          );
          bulb.userData = { nodeId: node.id };
          group.add(light);
          group.add(bulb);
          scene.add(group);
          entry = { nodeId: node.id, kind: 'light', object: group, helper: bulb, geoKey: lcfg.type, texKey: '' };
        } else {
          // Camera or Empty helper
          const group = new THREE.Group();
          group.userData = { nodeId: node.id };
          const geom =
            node.kind === 'camera' ? new THREE.ConeGeometry(0.28, 0.5, 4) : new THREE.BoxGeometry(0.35, 0.35, 0.35);
          if (node.kind === 'camera') geom.rotateX(Math.PI / 2);
          const helper = new THREE.Mesh(
            geom,
            new THREE.MeshBasicMaterial({ color: node.kind === 'camera' ? '#38bdf8' : '#94a3b8', wireframe: true })
          );
          helper.userData = { nodeId: node.id };
          group.add(helper);
          scene.add(group);
          entry = { nodeId: node.id, kind: node.kind, object: group, helper, geoKey: node.kind, texKey: '' };
        }
        t.managed.set(node.id, entry);
      }

      // Sync visibility & transform
      entry.object.visible = node.visible;
      if (!t.isTransformDragging || node.id !== selectedId) {
        entry.object.position.set(evalTf.position[0], evalTf.position[1], evalTf.position[2]);
        entry.object.rotation.set(evalTf.rotation[0], evalTf.rotation[1], evalTf.rotation[2]);
        entry.object.scale.set(evalTf.scale[0], evalTf.scale[1], evalTf.scale[2]);
      }

      if (node.kind === 'mesh' && entry.mesh) {
        // Rebuild geometry only if geometry fingerprint changed (keeps sculpt smooth)
        const geoSig = `${node.primitive}:${node.customPositions?.length || 0}:${
          node.customPositions?.[0]?.toFixed(4) || ''
        }:${JSON.stringify(node.modifiers || [])}`;
        if (entry.geoKey !== geoSig && !t.isSculpting && !t.isTransformDragging) {
          const base = resolveBaseGeometry(node);
          const mod = buildModifiedGeometry(base, node.modifiers);
          base.dispose();
          entry.mesh.geometry.dispose();
          entry.mesh.geometry = mod;
          entry.geoKey = geoSig;
        }

        const matCfg = node.material || DEFAULT_MATERIAL;
        const pbr = entry.mesh.material as THREE.MeshPhysicalMaterial;
        const isWire = shading === 'wireframe' || matCfg.wireframe;
        const isSolidClay = shading === 'solid';

        pbr.wireframe = isWire;
        pbr.flatShading = matCfg.flatShading;
        pbr.color.set(isSolidClay ? '#a8b0be' : matCfg.color);
        pbr.roughness = isSolidClay ? 0.6 : matCfg.roughness;
        pbr.metalness = isSolidClay ? 0.08 : matCfg.metallic;
        pbr.transmission = isSolidClay ? 0 : matCfg.transmission;
        pbr.ior = matCfg.ior;
        pbr.clearcoat = isSolidClay ? 0 : matCfg.clearcoat;
        pbr.emissive.set(isSolidClay ? '#000000' : matCfg.emissive);
        pbr.emissiveIntensity = isSolidClay ? 0 : matCfg.emissiveIntensity;
        pbr.transparent = matCfg.opacity < 0.99 || matCfg.transmission > 0.05;
        pbr.opacity = matCfg.opacity;

        const mapTex = isSolidClay ? null : getTexture(matCfg.proceduralPattern, matCfg.color, matCfg.textureDataUrl);
        if (pbr.map !== mapTex) {
          pbr.map = mapTex;
        }
        pbr.needsUpdate = true;
      } else if (node.kind === 'light' && node.light) {
        if (entry.helper) entry.helper.visible = shading !== 'rendered';
        const lObj = entry.object.children[0] as any;
        if (lObj) {
          lObj.color?.set(node.light.color);
          lObj.intensity = node.light.intensity;
          if ('castShadow' in lObj) lObj.castShadow = world.shadows && node.light.castShadow;
        }
      } else if (entry.helper) {
        entry.helper.visible = shading !== 'rendered';
      }
    }

    // Update TransformControls attachment & Edit Mode Vertex Dots
    if (t.editGroup) {
      t.editGroup.clear();
    }
    const selEntry = selectedId ? t.managed.get(selectedId) : undefined;
    const selNode = nodes.find((n) => n.id === selectedId);

    if (mode === 'edit' && selNode?.kind === 'mesh' && selEntry?.mesh && t.editGroup) {
      t.transform?.detach();
      // Sync editGroup container to match selected mesh world transform
      t.editGroup.position.copy(selEntry.object.position);
      t.editGroup.rotation.copy(selEntry.object.rotation);
      t.editGroup.scale.copy(selEntry.object.scale);

      const baseGeo = resolveBaseGeometry(selNode);
      const clusters = extractEditableVertexClusters(baseGeo);
      baseGeo.dispose();

      // Limit visual dots safely so dense meshes stay responsive
      const stride = clusters.length > 450 ? Math.ceil(clusters.length / 450) : 1;
      const dotGeom = new THREE.SphereGeometry(0.055, 8, 8);
      for (let i = 0; i < clusters.length; i += stride) {
        const c = clusters[i];
        const isSelCluster =
          useMaster3dStore.getState().selectedClusterIndices[0] === c.indices[0];
        const dotMat = new THREE.MeshBasicMaterial({
          color: isSelCluster ? '#f97316' : '#38bdf8',
          depthTest: false,
        });
        const dot = new THREE.Mesh(dotGeom, dotMat);
        dot.position.set(c.representative[0], c.representative[1], c.representative[2]);
        dot.renderOrder = 950;
        dot.userData = { isVertexDot: true, indices: c.indices, firstIdx: c.indices[0], pos: c.representative };
        t.editGroup.add(dot);
      }

      const selPos = useMaster3dStore.getState().selectedClusterPos;
      if (selPos && t.editPivot && t.transform && gizmo !== 'select') {
        const worldVec = new THREE.Vector3(selPos[0], selPos[1], selPos[2]).applyMatrix4(
          selEntry.object.matrixWorld
        );
        t.editPivot.position.copy(worldVec);
        t.transform.setMode('translate');
        t.transform.attach(t.editPivot);
      }
    } else if (mode === 'object' && selEntry && selNode && !selNode.locked && gizmo !== 'select') {
      t.transform?.attach(selEntry.object);
    } else {
      t.transform?.detach();
    }
  }, [nodes, selectedId, mode, shading, gizmo, timeline.currentFrame, world.shadows]);

  // 4. Sculpt & Edit & Selection Mouse Interaction on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const t = threeRef.current;
    if (!canvas || !t.camera || !t.scene || !t.renderer) return;

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const planeHit = new THREE.Vector3();

    const getNdc = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      return ndc;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const store = useMaster3dStore.getState();
      if (store.mode !== 'sculpt' || !store.selectedId) {
        if (t.sculptCursor) t.sculptCursor.visible = false;
        return;
      }
      const entry = t.managed.get(store.selectedId);
      if (!entry?.mesh || !t.camera) return;

      raycaster.setFromCamera(getNdc(ev), t.camera);
      const hits = raycaster.intersectObject(entry.mesh, false);

      if (hits.length > 0 && t.sculptCursor) {
        const hit = hits[0];
        t.sculptCursor.visible = true;
        t.sculptCursor.position.copy(hit.point);
        const worldNorm = hit.face
          ? hit.face.normal.clone().transformDirection(entry.mesh.matrixWorld).normalize()
          : new THREE.Vector3(0, 1, 0);
        t.sculptCursor.lookAt(hit.point.clone().add(worldNorm));
        t.sculptCursor.scale.setScalar(store.sculptRadius);
      } else if (t.sculptCursor) {
        t.sculptCursor.visible = false;
      }

      if (t.isSculpting && hits.length > 0) {
        const hit = hits[0];
        const invMat = entry.mesh.matrixWorld.clone().invert();
        const localHit = hit.point.clone().applyMatrix4(invMat);
        const localNorm = hit.face ? hit.face.normal.clone().normalize() : new THREE.Vector3(0, 1, 0);

        let grabDelta: [number, number, number] | undefined;
        if (store.sculptBrush === 'grab') {
          if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
            const localPlaneHit = planeHit.clone().applyMatrix4(invMat);
            if (t.lastSculptLocal) {
              const d = localPlaneHit.clone().sub(t.lastSculptLocal);
              grabDelta = [d.x, d.y, d.z];
            }
            t.lastSculptLocal = localPlaneHit;
          }
        }

        applySculptBrushStroke(
          entry.mesh.geometry,
          [localHit.x, localHit.y, localHit.z],
          [localNorm.x, localNorm.y, localNorm.z],
          store.sculptBrush,
          store.sculptRadius / (entry.object.scale.x || 1),
          store.sculptStrength * 0.14,
          store.sculptMirrorX,
          grabDelta
        );
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (ev.button !== 0 || ev.altKey || t.isTransformDragging) return;
      const store = useMaster3dStore.getState();

      if (store.mode === 'sculpt' && store.selectedId) {
        const entry = t.managed.get(store.selectedId);
        if (!entry?.mesh || !t.camera) return;
        raycaster.setFromCamera(getNdc(ev), t.camera);
        const hits = raycaster.intersectObject(entry.mesh, false);
        if (hits.length > 0) {
          if (t.orbit) t.orbit.enabled = false;
          t.isSculpting = true;
          if (entry.mesh.geometry.index) {
            const nonIdx = entry.mesh.geometry.toNonIndexed();
            entry.mesh.geometry.dispose();
            entry.mesh.geometry = nonIdx;
          }
          const camDir = t.camera.getWorldDirection(new THREE.Vector3()).negate();
          dragPlane.setFromNormalAndCoplanarPoint(camDir, hits[0].point);
          const invMat = entry.mesh.matrixWorld.clone().invert();
          t.lastSculptLocal = hits[0].point.clone().applyMatrix4(invMat);
          onPointerMove(ev);
        }
        return;
      }

      if (store.mode === 'edit' && t.editGroup && t.camera) {
        raycaster.setFromCamera(getNdc(ev), t.camera);
        const hits = raycaster.intersectObjects(t.editGroup.children, false);
        if (hits.length > 0) {
          const dot = hits[0].object;
          if (dot.userData?.isVertexDot) {
            store.setSelectedCluster(dot.userData.indices, dot.userData.pos);
            if (t.editPivot && t.transform && store.selectedId) {
              const meshEntry = t.managed.get(store.selectedId);
              if (meshEntry) {
                const worldPt = new THREE.Vector3(...dot.userData.pos).applyMatrix4(meshEntry.object.matrixWorld);
                t.editPivot.position.copy(worldPt);
                t.transform.setMode('translate');
                t.transform.attach(t.editPivot);
              }
            }
          }
        }
        return;
      }

      // Object Mode click selection
      if (store.mode === 'object' && t.camera) {
        raycaster.setFromCamera(getNdc(ev), t.camera);
        const pickTargets: THREE.Object3D[] = [];
        t.managed.forEach((entry) => {
          if (entry.object.visible) pickTargets.push(entry.mesh || entry.helper || entry.object);
        });
        const hits = raycaster.intersectObjects(pickTargets, true);
        if (hits.length > 0) {
          const hitId = hits[0].object.userData?.nodeId;
          if (hitId) store.selectNode(hitId);
        }
      }
    };

    const onPointerUp = () => {
      if (t.isSculpting) {
        t.isSculpting = false;
        t.lastSculptLocal = null;
        if (t.orbit) t.orbit.enabled = true;
        const store = useMaster3dStore.getState();
        if (store.selectedId) {
          const entry = t.managed.get(store.selectedId);
          if (entry?.mesh) {
            const { positions, indices } = extractGeometryArrays(entry.mesh.geometry);
            store.commitCustomGeometry(store.selectedId, positions, indices);
          }
        }
      }
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  // 5. Camera Presets & Framing Commands (0 / 1 / 3 / 7 / .)
  useEffect(() => {
    if (!cameraCommand) return;
    const t = threeRef.current;
    if (!t.camera || !t.orbit) return;
    const cam = t.camera;
    const orbit = t.orbit;

    const sel = selectedId ? t.managed.get(selectedId)?.object : undefined;
    const targetPos = sel ? sel.position.clone() : new THREE.Vector3(0, 1, 0);

    switch (cameraCommand.type) {
      case 'front':
        cam.position.set(targetPos.x, targetPos.y + 0.5, targetPos.z + 8);
        orbit.target.copy(targetPos);
        break;
      case 'right':
        cam.position.set(targetPos.x + 8, targetPos.y + 0.5, targetPos.z);
        orbit.target.copy(targetPos);
        break;
      case 'top':
        cam.position.set(targetPos.x, targetPos.y + 10, targetPos.z + 0.01);
        orbit.target.copy(targetPos);
        break;
      case 'iso':
        cam.position.set(5.5, 4.2, 6.2);
        orbit.target.set(0, 1, 0);
        break;
      case 'frame':
        orbit.target.copy(targetPos);
        cam.position.copy(targetPos).add(new THREE.Vector3(3.8, 2.8, 4.4));
        break;
      case 'camera': {
        const camNode = nodes.find((n) => n.id === activeCameraId) || nodes.find((n) => n.kind === 'camera');
        if (camNode) {
          cam.position.set(camNode.position[0], camNode.position[1], camNode.position[2]);
          orbit.target.set(0, 1, 0);
          if (camNode.camera?.fov) {
            cam.fov = camNode.camera.fov;
            cam.updateProjectionMatrix();
          }
        }
        break;
      }
      case 'zoom_in':
        cam.position.lerp(orbit.target, 0.2);
        break;
      case 'zoom_out':
        cam.position.add(cam.position.clone().sub(orbit.target).multiplyScalar(0.25));
        break;
    }
    orbit.update();
  }, [cameraCommand]);

  // 6. Handle Render F12 Capture
  useEffect(() => {
    if (renderTriggerSeq === 0) return;
    const t = threeRef.current;
    if (!t.renderer || !t.scene || !t.camera) return;

    const prevGrid = t.gridHelper?.visible ?? false;
    const prevAxes = t.axesHelper?.visible ?? false;
    const prevGizmo = t.transformHelper?.visible ?? false;
    const prevEdit = t.editGroup?.visible ?? false;
    const prevCursor = t.sculptCursor?.visible ?? false;

    if (t.gridHelper) t.gridHelper.visible = false;
    if (t.axesHelper) t.axesHelper.visible = false;
    if (t.transformHelper) t.transformHelper.visible = false;
    if (t.editGroup) t.editGroup.visible = false;
    if (t.sculptCursor) t.sculptCursor.visible = false;
    t.managed.forEach((m) => {
      if (m.helper) m.helper.visible = false;
    });

    t.renderer.render(t.scene, t.camera);
    const dataUrl = t.renderer.domElement.toDataURL('image/png');

    if (t.gridHelper) t.gridHelper.visible = prevGrid;
    if (t.axesHelper) t.axesHelper.visible = prevAxes;
    if (t.transformHelper) t.transformHelper.visible = prevGizmo;
    if (t.editGroup) t.editGroup.visible = prevEdit;
    if (t.sculptCursor) t.sculptCursor.visible = prevCursor;
    t.managed.forEach((m) => {
      if (m.helper) m.helper.visible = shading !== 'rendered';
    });

    useMaster3dStore.getState().setLastRender(dataUrl, true);
  }, [renderTriggerSeq]);

  // 7. Handle 3D Export (.glb / .obj / .stl / .webm)
  useEffect(() => {
    if (!exportTrigger) return;
    const t = threeRef.current;
    const store = useMaster3dStore.getState();

    const runExport = async () => {
      if (exportTrigger.format === 'webm') {
        const canvas = canvasRef.current as any;
        if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
          store.setToast('WebM video recording not supported in this browser');
          return;
        }
        store.setToast('Recording 3s 3D Viewport Video (.webm)...');
        store.setTimelinePlaying(true);
        const stream = canvas.captureStream(30);
        const chunks: BlobPart[] = [];
        const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${(store.title || 'scene').replace(/[\\/:*?"<>|]/g, '_')}.webm`;
          a.click();
          URL.revokeObjectURL(url);
          store.setToast('Exported Turntable Video (.webm) ✨');
        };
        recorder.start();
        setTimeout(() => recorder.stop(), 3000);
        return;
      }

      const exportGroup = new THREE.Group();
      exportGroup.name = store.title || 'Master3D_Scene';
      t.managed.forEach((m) => {
        if (m.kind === 'mesh' && m.mesh && m.object.visible) {
          exportGroup.add(m.mesh.clone());
        }
      });
      const { blob, ext } = await store.exportSceneGroupToBlob(exportGroup, exportTrigger.format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(store.title || 'scene').replace(/[\\/:*?"<>|]/g, '_')}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      store.setToast(`Exported .${ext} 3D model ✨`);
    };

    runExport();
  }, [exportTrigger]);

  return (
    <div className="flex flex-1 flex-col min-h-0 bg-[#23252a] select-none">
      {/* Blender-Style Dedicated Viewport Header Bar (zero overlap at any width) */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#111317] bg-[#24272f] px-2.5 py-1.5 shrink-0">
        <div className="flex items-center gap-0.5 rounded-md border border-[#353a46] bg-[#1a1c22] p-0.5">
          {([
            { id: 'object', label: 'Object Mode' },
            { id: 'edit', label: 'Edit Mode' },
            { id: 'sculpt', label: 'Sculpt Mode' },
          ] as { id: InteractionMode; label: string }[]).map((m) => (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium transition ${
                mode === m.id
                  ? 'bg-[#f97316] text-white'
                  : 'text-slate-300 hover:bg-[#2a2e38]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-md border border-[#353a46] bg-[#1a1c22] p-0.5">
          <button
            title="Toggle Grid Floor"
            onClick={() => setWorld({ gridVisible: !world.gridVisible })}
            className={`rounded p-1 transition ${
              world.gridVisible ? 'bg-[#323744] text-sky-400' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
          </button>
          <button
            title="Toggle Grid Snap"
            onClick={() => setWorld({ snapEnabled: !world.snapEnabled })}
            className={`rounded p-1 transition ${
              world.snapEnabled ? 'bg-[#f97316]/25 text-[#fb923c]' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Magnet className="h-3.5 w-3.5" />
          </button>
          <div className="h-3.5 w-px bg-[#343946] mx-0.5" />
          {([
            { id: 'wireframe', label: 'Wire' },
            { id: 'solid', label: 'Solid' },
            { id: 'material', label: 'Material' },
            { id: 'rendered', label: 'Rendered' },
          ] as { id: ViewportShading; label: string }[]).map((sh) => (
            <button
              key={sh.id}
              onClick={() => setShading(sh.id)}
              className={`whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium transition ${
                shading === sh.id
                  ? 'bg-[#3a404f] text-[#fb923c] border border-[#f97316]/50'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {sh.label}
            </button>
          ))}
        </div>
      </div>

      {/* WebGL Canvas Area */}
      <div ref={containerRef} className="relative flex-1 min-h-0 overflow-hidden bg-[#23252a]">
        <canvas ref={canvasRef} className="block h-full w-full outline-none cursor-crosshair" />

        {/* Top-Inside Overlay Row: Stats HUD + Camera Views (wraps cleanly without overlap) */}
        <div className="pointer-events-none absolute left-14 right-2.5 top-2.5 flex flex-wrap items-center justify-between gap-1.5">
          <div className="rounded-md border border-[#2f3440] bg-[#16181e]/85 px-2.5 py-1 text-[10px] text-slate-300 tabular-nums backdrop-blur-md">
            Obj: <strong className="text-white">{stats.objects}</strong> | Verts:{' '}
            <strong className="text-sky-400">{stats.vertices.toLocaleString()}</strong> | Tris:{' '}
            <strong className="text-emerald-400">{stats.triangles.toLocaleString()}</strong> |{' '}
            <strong className="text-[#fb923c]">{stats.fps}</strong> fps
          </div>

          <div className="pointer-events-auto flex items-center gap-0.5 rounded-md border border-[#353a46] bg-[#1a1c22]/85 px-1.5 py-1 text-[10px] backdrop-blur-md">
            {[
              { cmd: 'iso' as const, label: 'Persp' },
              { cmd: 'front' as const, label: 'Front 1' },
              { cmd: 'right' as const, label: 'Right 3' },
              { cmd: 'top' as const, label: 'Top 7' },
              { cmd: 'camera' as const, label: 'Cam 0' },
            ].map((c) => (
              <button
                key={c.cmd}
                onClick={() => triggerCameraCommand(c.cmd)}
                className="whitespace-nowrap rounded px-1.5 py-0.5 text-slate-300 hover:bg-[#313643] hover:text-white transition"
              >
                {c.label}
              </button>
            ))}
            <button
              title="Frame Selected (.)"
              onClick={() => triggerCameraCommand('frame')}
              className="rounded p-0.5 text-slate-300 hover:bg-[#313643] hover:text-white"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Blender Left Floating Tool Shelf */}
        <div className="pointer-events-auto absolute left-2.5 top-2.5 flex flex-col gap-1.5 rounded-lg border border-[#353a46] bg-[#1a1c22]/90 p-1.5 shadow-xl backdrop-blur-md">
          {mode !== 'sculpt' ? (
            <>
              {([
                { id: 'select', icon: MousePointer, title: 'Select Only' },
                { id: 'translate', icon: Move, title: 'Move Gizmo (G)' },
                { id: 'rotate', icon: RotateCw, title: 'Rotate Gizmo (R)' },
                { id: 'scale', icon: Scale, title: 'Scale Gizmo (S)' },
              ] as { id: GizmoMode; icon: any; title: string }[]).map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.id}
                    title={tool.title}
                    onClick={() => setGizmo(tool.id)}
                    className={`flex h-8 w-8 items-center justify-center rounded transition ${
                      gizmo === tool.id
                        ? 'bg-[#f97316] text-white'
                        : 'text-slate-300 hover:bg-[#2d313d]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                );
              })}
              {mode === 'edit' && selectedId && (
                <>
                  <div className="my-0.5 border-t border-[#323642]" />
                  <button
                    title="Subdivide Mesh"
                    onClick={() => subdivideMesh(selectedId, 1)}
                    className="flex h-8 w-8 items-center justify-center rounded text-sky-400 hover:bg-[#2d313d]"
                  >
                    <Box className="h-4 w-4" />
                  </button>
                  <button
                    title="Extrude Selected Vertex Along Normal"
                    onClick={() => extrudeSelectedCluster(selectedId, 0.3)}
                    className="flex h-8 w-8 items-center justify-center rounded text-amber-400 hover:bg-[#2d313d]"
                  >
                    <PenTool className="h-4 w-4" />
                  </button>
                  <button
                    title="Smooth Topology"
                    onClick={() => smoothMeshGeometry(selectedId, 0.4)}
                    className="flex h-8 w-8 items-center justify-center rounded text-emerald-400 hover:bg-[#2d313d]"
                  >
                    <Sparkles className="h-4 w-4" />
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <div className="px-1 text-[9px] font-bold uppercase text-[#fb923c] text-center">Sculpt</div>
              {(['draw', 'inflate', 'grab', 'smooth', 'crease', 'flatten'] as SculptBrushType[]).map((b) => (
                <button
                  key={b}
                  title={`Sculpt Brush: ${b}`}
                  onClick={() => setSculptBrush(b)}
                  className={`flex h-7 items-center justify-center rounded px-1.5 text-[10px] capitalize transition ${
                    sculptBrush === b ? 'bg-[#f97316] text-white font-semibold' : 'text-slate-300 hover:bg-[#2d313d]'
                  }`}
                >
                  {b}
                </button>
              ))}
              <div className="my-0.5 border-t border-[#323642]" />
              <div className="px-1 text-[9px] text-slate-400 text-center">Size</div>
              <input
                type="range"
                min={0.1}
                max={1.8}
                step={0.05}
                value={sculptRadius}
                onChange={(e) => setSculptRadius(Number(e.target.value))}
                className="w-14 accent-[#f97316]"
              />
            </>
          )}
        </div>

        {/* Mode Hint Banner (Bottom-Left inside viewport) */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded bg-[#14161b]/80 px-2.5 py-1 text-[10px] text-slate-400 backdrop-blur">
          {mode === 'edit' && 'Edit Mode: Click blue vertex dots & drag axis gizmo • Tab to exit'}
          {mode === 'sculpt' && `Sculpt Mode (${sculptBrush}): Drag on mesh surface to sculpt • [ / ] Brush Size`}
          {mode === 'object' && 'Orbit: Left/Middle Drag • Pan: Right Drag • G Move • R Rotate • S Scale • Tab Edit'}
        </div>
      </div>
    </div>
  );
};
