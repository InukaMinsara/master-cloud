import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  M3dProjectBundle,
  MaterialSettings,
  ModifierItem,
  PrimitiveType,
  ProceduralTexturePattern,
  SceneNode,
  TimelineState,
  WorldSettings,
} from './types';

export const DEFAULT_MATERIAL: MaterialSettings = {
  color: '#d8dee9',
  metallic: 0.12,
  roughness: 0.42,
  transmission: 0,
  ior: 1.45,
  clearcoat: 0.08,
  emissive: '#000000',
  emissiveIntensity: 0,
  flatShading: false,
  wireframe: false,
  opacity: 1,
  proceduralPattern: 'none',
};

export const DEFAULT_WORLD: WorldSettings = {
  backgroundColor: '#23252a',
  environmentPreset: 'dark_blender',
  gridVisible: true,
  axesVisible: true,
  snapEnabled: false,
  snapStep: 0.25,
  ambientIntensity: 0.65,
  exposure: 1.05,
  shadows: true,
};

export const DEFAULT_TIMELINE: TimelineState = {
  currentFrame: 1,
  startFrame: 1,
  endFrame: 120,
  fps: 24,
  isPlaying: false,
  loop: true,
};

/** Builds clean non-indexed or indexed BufferGeometry for built-in Blender primitives. */
export function buildPrimitiveGeometry(primitive: PrimitiveType): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry;
  switch (primitive) {
    case 'cube':
      geo = new THREE.BoxGeometry(2, 2, 2, 2, 2, 2);
      break;
    case 'sphere':
      geo = new THREE.SphereGeometry(1.15, 32, 24);
      break;
    case 'icosphere':
      geo = new THREE.IcosahedronGeometry(1.15, 2);
      break;
    case 'cylinder':
      geo = new THREE.CylinderGeometry(1, 1, 2, 32, 2);
      break;
    case 'cone':
      geo = new THREE.ConeGeometry(1.1, 2.2, 32, 2);
      break;
    case 'torus':
      geo = new THREE.TorusGeometry(1.05, 0.36, 20, 48);
      break;
    case 'torusknot':
      geo = new THREE.TorusKnotGeometry(0.85, 0.28, 128, 24);
      break;
    case 'plane':
      geo = new THREE.PlaneGeometry(4, 4, 8, 8);
      geo.rotateX(-Math.PI / 2);
      break;
    case 'capsule':
      geo = new THREE.CapsuleGeometry(0.65, 1.1, 12, 24);
      break;
    case 'monkey': {
      // Stylized Suzanne-inspired compound head built cleanly from welded geometric parts
      const parts: THREE.BufferGeometry[] = [];
      const cranium = new THREE.IcosahedronGeometry(0.82, 2);
      cranium.scale(1.05, 0.94, 0.92);
      parts.push(cranium.toNonIndexed());

      const snout = new THREE.SphereGeometry(0.48, 18, 14);
      snout.scale(1.15, 0.72, 1.05);
      snout.translate(0, -0.34, 0.68);
      parts.push(snout.toNonIndexed());

      const brow = new THREE.BoxGeometry(1.1, 0.22, 0.42);
      brow.translate(0, 0.26, 0.68);
      parts.push(brow.toNonIndexed());

      for (const side of [-1, 1]) {
        const ear = new THREE.CylinderGeometry(0.46, 0.38, 0.14, 18);
        ear.rotateX(Math.PI / 2);
        ear.rotateY(side * -0.22);
        ear.translate(side * 1.02, 0.08, -0.1);
        parts.push(ear.toNonIndexed());

        const eye = new THREE.SphereGeometry(0.18, 14, 12);
        eye.translate(side * 0.36, 0.12, 0.78);
        parts.push(eye.toNonIndexed());
      }
      const cleanParts = parts.map((p) => {
        if (p.attributes.uv) p.deleteAttribute('uv');
        return p;
      });
      geo = mergeGeometries(cleanParts, false) || new THREE.IcosahedronGeometry(1, 2);
      cleanParts.forEach((p) => p.dispose());
      break;
    }
    default:
      geo = new THREE.BoxGeometry(2, 2, 2);
      break;
  }
  geo.computeVertexNormals();
  return geo;
}

/** Reconstructs a BufferGeometry from persisted Float32 position/index arrays. */
export function geometryFromArrays(positions: number[], indices?: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  if (indices && indices.length > 0) {
    geo.setIndex(indices);
  }
  // Generate planar fallback UVs so procedural textures map cleanly on custom/imported meshes
  const vertCount = positions.length / 3;
  const uvs = new Float32Array(vertCount * 2);
  for (let i = 0; i < vertCount; i++) {
    uvs[i * 2] = positions[i * 3] * 0.35 + 0.5;
    uvs[i * 2 + 1] = positions[i * 3 + 1] * 0.35 + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/** Extracts clean serializable position & index arrays from any BufferGeometry. */
export function extractGeometryArrays(geo: THREE.BufferGeometry): { positions: number[]; indices?: number[] } {
  const posAttr = geo.getAttribute('position');
  const positions = posAttr ? Array.from(posAttr.array as Float32Array) : [];
  const idxAttr = geo.getIndex();
  const indices = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : undefined;
  return { positions, indices };
}

/** Builds final BufferGeometry for a SceneNode respecting custom geometry overrides. */
export function resolveBaseGeometry(node: SceneNode): THREE.BufferGeometry {
  if (node.customPositions && node.customPositions.length >= 9) {
    return geometryFromArrays(node.customPositions, node.customIndices);
  }
  return buildPrimitiveGeometry(node.primitive || 'cube');
}

const spatialKey = (x: number, y: number, z: number) =>
  `${Math.round(x * 10000)},${Math.round(y * 10000)},${Math.round(z * 10000)}`;

/** Groups coincident corner vertices so Edit Mode drags tear-free across connected faces. */
export function extractEditableVertexClusters(
  geo: THREE.BufferGeometry
): { representative: [number, number, number]; indices: number[] }[] {
  const pos = geo.getAttribute('position');
  if (!pos) return [];
  const map = new Map<string, { representative: [number, number, number]; indices: number[] }>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = spatialKey(x, y, z);
    const existing = map.get(k);
    if (existing) {
      existing.indices.push(i);
    } else {
      map.set(k, { representative: [x, y, z], indices: [i] });
    }
  }
  return Array.from(map.values());
}

/** Moves all vertices belonging to a cluster cleanly and updates normals. */
export function displaceVertexCluster(
  geo: THREE.BufferGeometry,
  indices: number[],
  dx: number,
  dy: number,
  dz: number
): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  if (!pos) return;
  for (const idx of indices) {
    if (idx >= 0 && idx < pos.count) {
      pos.setXYZ(idx, pos.getX(idx) + dx, pos.getY(idx) + dy, pos.getZ(idx) + dz);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

/** Pushes a vertex cluster outward along its averaged surface normal (Edit-Mode Extrude / Push). */
export function extrudeClusterAlongNormal(
  geo: THREE.BufferGeometry,
  indices: number[],
  amount: number
): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  let norm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!pos || indices.length === 0) return;
  if (!norm) {
    geo.computeVertexNormals();
    norm = geo.getAttribute('normal') as THREE.BufferAttribute;
  }
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (const idx of indices) {
    nx += norm.getX(idx);
    ny += norm.getY(idx);
    nz += norm.getZ(idx);
  }
  const len = Math.hypot(nx, ny, nz) || 1;
  displaceVertexCluster(geo, indices, (nx / len) * amount, (ny / len) * amount, (nz / len) * amount);
}

/** Performs Catmull/midpoint 1->4 triangle subdivision + smooth neighbor relaxation. */
export function applySubdivisionStep(source: THREE.BufferGeometry, levels: number): THREE.BufferGeometry {
  let working = source.index ? source.toNonIndexed() : source.clone();
  const safeLevels = Math.max(1, Math.min(2, Math.round(levels)));

  for (let step = 0; step < safeLevels; step++) {
    const pos = working.getAttribute('position') as THREE.BufferAttribute;
    if (!pos || pos.count / 3 > 16000) break; // Safeguard interactive FPS

    // Build spatial neighbor map for organic Loop-like vertex smoothing
    const clusterAvg = new Map<string, { sx: number; sy: number; sz: number; n: number }>();
    const triCount = Math.floor(pos.count / 3);
    for (let t = 0; t < triCount; t++) {
      const i0 = t * 3;
      const i1 = t * 3 + 1;
      const i2 = t * 3 + 2;
      const pts: [number, number, number][] = [
        [pos.getX(i0), pos.getY(i0), pos.getZ(i0)],
        [pos.getX(i1), pos.getY(i1), pos.getZ(i1)],
        [pos.getX(i2), pos.getY(i2), pos.getZ(i2)],
      ];
      for (let a = 0; a < 3; a++) {
        const b = (a + 1) % 3;
        const c = (a + 2) % 3;
        const key = spatialKey(pts[a][0], pts[a][1], pts[a][2]);
        const entry = clusterAvg.get(key) || { sx: 0, sy: 0, sz: 0, n: 0 };
        entry.sx += (pts[b][0] + pts[c][0]) * 0.5;
        entry.sy += (pts[b][1] + pts[c][1]) * 0.5;
        entry.sz += (pts[b][2] + pts[c][2]) * 0.5;
        entry.n += 1;
        clusterAvg.set(key, entry);
      }
    }

    const smoothCorner = (x: number, y: number, z: number): [number, number, number] => {
      const avg = clusterAvg.get(spatialKey(x, y, z));
      if (!avg || avg.n === 0) return [x, y, z];
      const w = 0.28;
      return [
        x * (1 - w) + (avg.sx / avg.n) * w,
        y * (1 - w) + (avg.sy / avg.n) * w,
        z * (1 - w) + (avg.sz / avg.n) * w,
      ];
    };

    const nextPos = new Float32Array(triCount * 4 * 3 * 3);
    let ptr = 0;
    const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
      nextPos[ptr++] = a[0]; nextPos[ptr++] = a[1]; nextPos[ptr++] = a[2];
      nextPos[ptr++] = b[0]; nextPos[ptr++] = b[1]; nextPos[ptr++] = b[2];
      nextPos[ptr++] = c[0]; nextPos[ptr++] = c[1]; nextPos[ptr++] = c[2];
    };

    for (let t = 0; t < triCount; t++) {
      const i0 = t * 3;
      const a = smoothCorner(pos.getX(i0), pos.getY(i0), pos.getZ(i0));
      const b = smoothCorner(pos.getX(i0 + 1), pos.getY(i0 + 1), pos.getZ(i0 + 1));
      const c = smoothCorner(pos.getX(i0 + 2), pos.getY(i0 + 2), pos.getZ(i0 + 2));
      const ab: [number, number, number] = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
      const bc: [number, number, number] = [(b[0] + c[0]) * 0.5, (b[1] + c[1]) * 0.5, (b[2] + c[2]) * 0.5];
      const ca: [number, number, number] = [(c[0] + a[0]) * 0.5, (c[1] + a[1]) * 0.5, (c[2] + a[2]) * 0.5];
      pushTri(a, ab, ca);
      pushTri(ab, b, bc);
      pushTri(bc, c, ca);
      pushTri(ab, bc, ca);
    }

    const nextGeo = geometryFromArrays(Array.from(nextPos));
    working.dispose();
    working = nextGeo;
  }

  working.computeVertexNormals();
  return working;
}

/** Relaxes vertex positions gently toward neighbor centroids (Smooth Mesh / Sculpt Smooth). */
export function relaxGeometryLaplacian(geo: THREE.BufferGeometry, strength = 0.35): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  if (!pos) return;
  const accum = new Map<string, { sx: number; sy: number; sz: number; n: number }>();
  const idx = geo.getIndex();

  const addEdge = (ia: number, ib: number) => {
    const ka = spatialKey(pos.getX(ia), pos.getY(ia), pos.getZ(ia));
    const e = accum.get(ka) || { sx: 0, sy: 0, sz: 0, n: 0 };
    e.sx += pos.getX(ib);
    e.sy += pos.getY(ib);
    e.sz += pos.getZ(ib);
    e.n += 1;
    accum.set(ka, e);
  };

  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
      addEdge(a, b); addEdge(a, c);
      addEdge(b, a); addEdge(b, c);
      addEdge(c, a); addEdge(c, b);
    }
  } else {
    for (let i = 0; i + 2 < pos.count; i += 3) {
      addEdge(i, i + 1); addEdge(i, i + 2);
      addEdge(i + 1, i); addEdge(i + 1, i + 2);
      addEdge(i + 2, i); addEdge(i + 2, i + 1);
    }
  }

  const alpha = Math.max(0.05, Math.min(0.85, strength));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const e = accum.get(spatialKey(x, y, z));
    if (!e || e.n === 0) continue;
    pos.setXYZ(
      i,
      x * (1 - alpha) + (e.sx / e.n) * alpha,
      y * (1 - alpha) + (e.sy / e.n) * alpha,
      z * (1 - alpha) + (e.sz / e.n) * alpha
    );
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

/** Real-time 3D sculpt brush mutation directly on BufferGeometry vertices. */
export function applySculptBrushStroke(
  geo: THREE.BufferGeometry,
  hitLocal: [number, number, number],
  normalLocal: [number, number, number],
  brush: 'draw' | 'inflate' | 'grab' | 'smooth' | 'crease' | 'flatten',
  radius: number,
  strength: number,
  mirrorX: boolean,
  grabDelta?: [number, number, number]
): boolean {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  let norm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!pos) return false;
  if (!norm) {
    geo.computeVertexNormals();
    norm = geo.getAttribute('normal') as THREE.BufferAttribute;
  }

  const centers: { hit: [number, number, number]; nrm: [number, number, number]; gDelta?: [number, number, number] }[] = [
    { hit: hitLocal, nrm: normalLocal, gDelta: grabDelta },
  ];
  if (mirrorX && Math.abs(hitLocal[0]) > 0.001) {
    centers.push({
      hit: [-hitLocal[0], hitLocal[1], hitLocal[2]],
      nrm: [-normalLocal[0], normalLocal[1], normalLocal[2]],
      gDelta: grabDelta ? [-grabDelta[0], grabDelta[1], grabDelta[2]] : undefined,
    });
  }

  let modified = false;
  const r = Math.max(0.05, radius);
  const str = Math.max(0.01, strength) * 0.14;

  // Compute centroid for smooth/flatten brushes when needed
  let smoothCentroid: [number, number, number] | null = null;
  if (brush === 'smooth' || brush === 'flatten') {
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (let i = 0; i < pos.count; i++) {
      const dx = pos.getX(i) - hitLocal[0];
      const dy = pos.getY(i) - hitLocal[1];
      const dz = pos.getZ(i) - hitLocal[2];
      if (dx * dx + dy * dy + dz * dz <= r * r) {
        sx += pos.getX(i);
        sy += pos.getY(i);
        sz += pos.getZ(i);
        cnt++;
      }
    }
    if (cnt > 0) smoothCentroid = [sx / cnt, sy / cnt, sz / cnt];
  }

  for (const c of centers) {
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const dx = vx - c.hit[0];
      const dy = vy - c.hit[1];
      const dz = vz - c.hit[2];
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq > r * r) continue;

      const dist = Math.sqrt(distSq);
      const falloff = Math.pow(1 - dist / r, 2);
      modified = true;

      if (brush === 'draw') {
        pos.setXYZ(i, vx + c.nrm[0] * str * falloff, vy + c.nrm[1] * str * falloff, vz + c.nrm[2] * str * falloff);
      } else if (brush === 'inflate') {
        const vnx = norm.getX(i), vny = norm.getY(i), vnz = norm.getZ(i);
        pos.setXYZ(i, vx + vnx * str * falloff, vy + vny * str * falloff, vz + vnz * str * falloff);
      } else if (brush === 'crease') {
        const pinch = str * 0.65 * falloff;
        pos.setXYZ(
          i,
          vx - c.nrm[0] * str * falloff - dx * pinch * 0.25,
          vy - c.nrm[1] * str * falloff - dy * pinch * 0.25,
          vz - c.nrm[2] * str * falloff - dz * pinch * 0.25
        );
      } else if (brush === 'grab' && c.gDelta) {
        pos.setXYZ(
          i,
          vx + c.gDelta[0] * falloff,
          vy + c.gDelta[1] * falloff,
          vz + c.gDelta[2] * falloff
        );
      } else if (brush === 'smooth' && smoothCentroid) {
        const tgt = c.hit[0] === hitLocal[0] ? smoothCentroid : [-smoothCentroid[0], smoothCentroid[1], smoothCentroid[2]];
        const alpha = Math.min(0.6, str * 2.2 * falloff);
        pos.setXYZ(
          i,
          vx * (1 - alpha) + tgt[0] * alpha,
          vy * (1 - alpha) + tgt[1] * alpha,
          vz * (1 - alpha) + tgt[2] * alpha
        );
      } else if (brush === 'flatten' && smoothCentroid) {
        const tgt = c.hit[0] === hitLocal[0] ? smoothCentroid : [-smoothCentroid[0], smoothCentroid[1], smoothCentroid[2]];
        const relX = vx - tgt[0], relY = vy - tgt[1], relZ = vz - tgt[2];
        const dot = relX * c.nrm[0] + relY * c.nrm[1] + relZ * c.nrm[2];
        const pull = dot * Math.min(0.75, str * 3 * falloff);
        pos.setXYZ(i, vx - c.nrm[0] * pull, vy - c.nrm[1] * pull, vz - c.nrm[2] * pull);
      }
    }
  }

  if (modified) {
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
  }
  return modified;
}

const procTextureCache = new Map<string, THREE.CanvasTexture>();

/** Generates cached procedural PBR diffuse textures (Checker, Wood, Marble, Grid, Carbon). */
export function buildProceduralTexture(
  pattern: ProceduralTexturePattern,
  baseColor: string
): THREE.CanvasTexture | null {
  if (pattern === 'none' || typeof document === 'undefined') return null;
  const key = `${pattern}:${baseColor}`;
  if (procTextureCache.has(key)) return procTextureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseColor || '#cbd5e1';
  ctx.fillRect(0, 0, 256, 256);

  if (pattern === 'checker') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        if ((x + y) % 2 === 0) ctx.fillRect(x * 32, y * 32, 32, 32);
      }
    }
  } else if (pattern === 'grid') {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
  } else if (pattern === 'wood') {
    for (let y = 0; y < 256; y++) {
      const wave = Math.sin(y * 0.14 + Math.sin(y * 0.03) * 3.5);
      ctx.fillStyle = wave > 0 ? 'rgba(60, 28, 10, 0.28)' : 'rgba(255, 220, 175, 0.08)';
      ctx.fillRect(0, y, 256, 1);
    }
  } else if (pattern === 'marble') {
    for (let y = 0; y < 256; y += 2) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.5;
      for (let x = 0; x <= 256; x += 8) {
        const yy = y + Math.sin(x * 0.04 + y * 0.05) * 14;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  } else if (pattern === 'carbon') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    for (let y = 0; y < 256; y += 8) {
      for (let x = (y % 16 === 0 ? 0 : 4); x < 256; x += 8) {
        ctx.fillRect(x, y, 4, 6);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  procTextureCache.set(key, tex);
  return tex;
}

/** Evaluates non-destructive Blender modifier stack into baked BufferGeometry when possible. */
export function buildModifiedGeometry(baseGeo: THREE.BufferGeometry, modifiers: ModifierItem[] = []): THREE.BufferGeometry {
  let current = baseGeo.clone();

  for (const mod of modifiers) {
    if (!mod.enabled) continue;
    if (mod.type === 'subdivision') {
      const sub = applySubdivisionStep(current, mod.levels || 1);
      current.dispose();
      current = sub;
    } else if (mod.type === 'solidify') {
      const thickness = Math.max(0.02, Math.min(0.6, mod.thickness || 0.08));
      const inner = current.clone();
      const p = inner.getAttribute('position') as THREE.BufferAttribute;
      inner.computeVertexNormals();
      const n = inner.getAttribute('normal') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        p.setXYZ(i, p.getX(i) - n.getX(i) * thickness, p.getY(i) - n.getY(i) * thickness, p.getZ(i) - n.getZ(i) * thickness);
      }
      const g1 = current.index ? current.toNonIndexed() : current.clone();
      const g2 = inner.index ? inner.toNonIndexed() : inner.clone();
      if (g1.attributes.uv) g1.deleteAttribute('uv');
      if (g2.attributes.uv) g2.deleteAttribute('uv');
      const merged = mergeGeometries([g1, g2], false);
      current.dispose();
      inner.dispose();
      g1.dispose();
      g2.dispose();
      if (merged) current = merged;
    } else if (mod.type === 'mirror') {
      const clones: THREE.BufferGeometry[] = [current.index ? current.toNonIndexed() : current.clone()];
      const addFlipped = (sx: number, sy: number, sz: number) => {
        const g = (current.index ? current.toNonIndexed() : current.clone());
        g.scale(sx, sy, sz);
        // Flip winding order when odd number of negative axes
        if (sx * sy * sz < 0) {
          const p = g.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i + 2 < p.count; i += 3) {
            const x1 = p.getX(i + 1), y1 = p.getY(i + 1), z1 = p.getZ(i + 1);
            p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
            p.setXYZ(i + 2, x1, y1, z1);
          }
        }
        if (g.attributes.uv) g.deleteAttribute('uv');
        clones.push(g);
      };
      if (mod.axisX) addFlipped(-1, 1, 1);
      if (mod.axisY) addFlipped(1, -1, 1);
      if (mod.axisZ) addFlipped(1, 1, -1);
      clones.forEach((c) => {
        if (c.attributes.uv) c.deleteAttribute('uv');
      });
      const merged = mergeGeometries(clones, false);
      current.dispose();
      clones.forEach((c) => c.dispose());
      if (merged) current = merged;
    } else if (mod.type === 'array') {
      const count = Math.max(1, Math.min(12, Math.round(mod.count || 3)));
      const ox = mod.offsetX ?? 2.4;
      const oy = mod.offsetY ?? 0;
      const oz = mod.offsetZ ?? 0;
      const pieces: THREE.BufferGeometry[] = [];
      for (let i = 0; i < count; i++) {
        const g = current.index ? current.toNonIndexed() : current.clone();
        g.translate(ox * i, oy * i, oz * i);
        if (g.attributes.uv) g.deleteAttribute('uv');
        pieces.push(g);
      }
      const merged = mergeGeometries(pieces, false);
      current.dispose();
      pieces.forEach((p) => p.dispose());
      if (merged) current = merged;
    }
  }

  // Ensure UVs exist after geometry merging
  if (!current.getAttribute('uv')) {
    const pos = current.getAttribute('position');
    if (pos) {
      const uvs = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uvs[i * 2] = pos.getX(i) * 0.35 + 0.5;
        uvs[i * 2 + 1] = pos.getY(i) * 0.35 + 0.5;
      }
      current.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    }
  }
  current.computeVertexNormals();
  current.computeBoundingSphere();
  current.computeBoundingBox();
  return current;
}

/** Evaluates interpolated [position, rotation, scale] for a keyframed node at `frame`. */
export function evaluateNodeTransformAtFrame(
  node: SceneNode,
  frame: number
): { position: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number] } {
  const kfs = node.keyframes;
  if (!kfs || kfs.length === 0) {
    return { position: node.position, rotation: node.rotation, scale: node.scale };
  }
  const sorted = [...kfs].sort((a, b) => a.frame - b.frame);
  if (frame <= sorted[0].frame) return sorted[0];
  if (frame >= sorted[sorted.length - 1].frame) return sorted[sorted.length - 1];

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (frame >= a.frame && frame <= b.frame) {
      const span = Math.max(0.0001, b.frame - a.frame);
      const tRaw = (frame - a.frame) / span;
      // Smoothstep easing for cinematic Blender Bezier-feel curves
      const t = tRaw * tRaw * (3 - 2 * tRaw);
      const lerp3 = (u: [number, number, number], v: [number, number, number]): [number, number, number] => [
        u[0] + (v[0] - u[0]) * t,
        u[1] + (v[1] - u[1]) * t,
        u[2] + (v[2] - u[2]) * t,
      ];
      return {
        position: lerp3(a.position, b.position),
        rotation: lerp3(a.rotation, b.rotation),
        scale: lerp3(a.scale, b.scale),
      };
    }
  }
  return { position: node.position, rotation: node.rotation, scale: node.scale };
}

/** Parses and validates a .m3d JSON project file cleanly. */
export function parseM3dBundle(raw: string): M3dProjectBundle | null {
  try {
    const data = JSON.parse(raw);
    if (!data || data.format !== 'master-3d-v1' || !Array.isArray(data.nodes)) return null;
    return {
      format: 'master-3d-v1',
      title: String(data.title || 'Untitled Scene'),
      updatedAt: data.updatedAt || new Date().toISOString(),
      world: { ...DEFAULT_WORLD, ...(data.world || {}) },
      timeline: { ...DEFAULT_TIMELINE, ...(data.timeline || {}) },
      nodes: data.nodes,
      activeCameraId: data.activeCameraId || null,
    };
  } catch {
    return null;
  }
}

export function serializeM3dBundle(bundle: M3dProjectBundle): string {
  return JSON.stringify(bundle, null, 2);
}

/** Exporters */
export function exportObjectToObj(root: THREE.Object3D): string {
  const exporter = new OBJExporter();
  return exporter.parse(root);
}

export function exportObjectToStl(root: THREE.Object3D): ArrayBuffer {
  const exporter = new STLExporter();
  const res = exporter.parse(root, { binary: true });
  return res instanceof DataView ? res.buffer : new TextEncoder().encode(String(res)).buffer;
}

export async function exportObjectToGlb(root: THREE.Object3D): Promise<ArrayBuffer> {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else resolve(new TextEncoder().encode(JSON.stringify(result)).buffer);
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

function meshesToSceneNodes(object: THREE.Object3D, baseName: string): SceneNode[] {
  const nodes: SceneNode[] = [];
  let idx = 1;
  object.traverse((child: any) => {
    if (child.isMesh && child.geometry) {
      const geom = (child.geometry as THREE.BufferGeometry).clone();
      geom.computeBoundingBox();
      const { positions, indices } = extractGeometryArrays(geom);
      geom.dispose();
      const matColor =
        child.material?.color && typeof child.material.color.getHexString === 'function'
          ? `#${child.material.color.getHexString()}`
          : '#cbd5e1';
      nodes.push({
        id: `m3d-${Date.now().toString(36)}-${idx}`,
        name: child.name || `${baseName}${idx > 1 ? `_${idx}` : ''}`,
        kind: 'mesh',
        collection: 'Imported',
        visible: true,
        locked: false,
        position: [child.position.x || 0, child.position.y || 0, child.position.z || 0],
        rotation: [child.rotation.x || 0, child.rotation.y || 0, child.rotation.z || 0],
        scale: [child.scale.x || 1, child.scale.y || 1, child.scale.z || 1],
        customPositions: positions,
        customIndices: indices,
        material: { ...DEFAULT_MATERIAL, color: matColor },
        modifiers: [],
      });
      idx++;
    }
  });
  return nodes;
}

export function importObjToNodes(text: string, title = 'Imported OBJ'): SceneNode[] {
  const loader = new OBJLoader();
  const group = loader.parse(text);
  return meshesToSceneNodes(group, title);
}

export function importStlToNodes(buffer: ArrayBuffer, title = 'Imported STL'): SceneNode[] {
  const loader = new STLLoader();
  const geom = loader.parse(buffer);
  const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial());
  mesh.name = title;
  return meshesToSceneNodes(mesh, title);
}

export async function importGlbToNodes(buffer: ArrayBuffer, title = 'Imported GLB'): Promise<SceneNode[]> {
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => {
    loader.parse(
      buffer,
      '',
      (gltf) => resolve(meshesToSceneNodes(gltf.scene, title)),
      (err) => reject(err)
    );
  });
}

export interface Studio3dTemplate {
  id: string;
  name: string;
  tagline: string;
  bundle: M3dProjectBundle;
}

export const M3D_STARTER_PRESETS: Studio3dTemplate[] = [
  {
    id: 'blender_default',
    name: 'Blender Classic Startup',
    tagline: 'Default Cube, Key Light & Camera',
    bundle: {
      format: 'master-3d-v1',
      title: 'Default Scene',
      updatedAt: new Date().toISOString(),
      world: { ...DEFAULT_WORLD },
      timeline: { ...DEFAULT_TIMELINE },
      activeCameraId: 'cam-main',
      nodes: [
        {
          id: 'mesh-cube',
          name: 'Cube',
          kind: 'mesh',
          collection: 'Scene Collection',
          visible: true,
          locked: false,
          primitive: 'cube',
          position: [0, 1, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          material: { ...DEFAULT_MATERIAL, color: '#cbd5e1', roughness: 0.45 },
          modifiers: [],
        },
        {
          id: 'light-key',
          name: 'Light',
          kind: 'light',
          collection: 'Scene Collection',
          visible: true,
          locked: false,
          position: [4.5, 6.2, 4.2],
          rotation: [-0.7, 0.5, 0],
          scale: [1, 1, 1],
          light: { type: 'point', color: '#fff7ed', intensity: 65, castShadow: true, distance: 35 },
        },
        {
          id: 'cam-main',
          name: 'Camera',
          kind: 'camera',
          collection: 'Scene Collection',
          visible: true,
          locked: false,
          position: [5.5, 4.2, 6.2],
          rotation: [-0.45, 0.72, 0.3],
          scale: [1, 1, 1],
          camera: { fov: 45, near: 0.1, far: 1000 },
        },
      ],
    },
  },
  {
    id: 'suzanne_sculpt',
    name: 'Sculpt Studio (Monkey)',
    tagline: 'Suzanne Bust + 3-Point Rim Lights',
    bundle: {
      format: 'master-3d-v1',
      title: 'Sculpt Bust Studio',
      updatedAt: new Date().toISOString(),
      world: { ...DEFAULT_WORLD, environmentPreset: 'studio', backgroundColor: '#1e2028' },
      timeline: { ...DEFAULT_TIMELINE },
      activeCameraId: 'cam-sculpt',
      nodes: [
        {
          id: 'mesh-suzanne',
          name: 'Suzanne',
          kind: 'mesh',
          collection: 'Sculpt',
          visible: true,
          locked: false,
          primitive: 'monkey',
          position: [0, 1.4, 0],
          rotation: [0, 0.2, 0],
          scale: [1.15, 1.15, 1.15],
          material: { ...DEFAULT_MATERIAL, color: '#d97757', roughness: 0.55, metallic: 0.05 },
          modifiers: [{ id: 'mod-sub', type: 'subdivision', enabled: true, levels: 1 }],
        },
        {
          id: 'mesh-pedestal',
          name: 'Pedestal',
          kind: 'mesh',
          collection: 'Stage',
          visible: true,
          locked: false,
          primitive: 'cylinder',
          position: [0, 0.15, 0],
          rotation: [0, 0, 0],
          scale: [1.8, 0.18, 1.8],
          material: { ...DEFAULT_MATERIAL, color: '#334155', roughness: 0.3, metallic: 0.4 },
          modifiers: [],
        },
        {
          id: 'light-rim',
          name: 'Rim Light',
          kind: 'light',
          collection: 'Lighting',
          visible: true,
          locked: false,
          position: [-4, 5, -3],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          light: { type: 'point', color: '#38bdf8', intensity: 55, castShadow: true },
        },
        {
          id: 'light-warm',
          name: 'Key Sun',
          kind: 'light',
          collection: 'Lighting',
          visible: true,
          locked: false,
          position: [5, 7, 5],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          light: { type: 'directional', color: '#ffedd5', intensity: 2.2, castShadow: true },
        },
        {
          id: 'cam-sculpt',
          name: 'Camera',
          kind: 'camera',
          collection: 'Stage',
          visible: true,
          locked: false,
          position: [0.4, 2.2, 5.2],
          rotation: [-0.15, 0.08, 0],
          scale: [1, 1, 1],
          camera: { fov: 40, near: 0.1, far: 500 },
        },
      ],
    },
  },
  {
    id: 'scifi_reactor',
    name: 'Animated Sci-Fi Core',
    tagline: 'Keyframed Torus Knot + Neon Ring',
    bundle: {
      format: 'master-3d-v1',
      title: 'Sci-Fi Reactor Core',
      updatedAt: new Date().toISOString(),
      world: { ...DEFAULT_WORLD, environmentPreset: 'night', backgroundColor: '#0b0f19' },
      timeline: { ...DEFAULT_TIMELINE, isPlaying: false, endFrame: 120 },
      nodes: [
        {
          id: 'mesh-core',
          name: 'Quantum Knot',
          kind: 'mesh',
          collection: 'Reactor',
          visible: true,
          locked: false,
          primitive: 'torusknot',
          position: [0, 1.8, 0],
          rotation: [0, 0, 0],
          scale: [0.9, 0.9, 0.9],
          material: {
            ...DEFAULT_MATERIAL,
            color: '#22d3ee',
            metallic: 0.92,
            roughness: 0.15,
            clearcoat: 1,
            emissive: '#06b6d4',
            emissiveIntensity: 0.65,
          },
          modifiers: [],
          keyframes: [
            { frame: 1, position: [0, 1.7, 0], rotation: [0, 0, 0], scale: [0.9, 0.9, 0.9] },
            { frame: 60, position: [0, 2.2, 0], rotation: [0.5, Math.PI, 0.3], scale: [1.05, 1.05, 1.05] },
            { frame: 120, position: [0, 1.7, 0], rotation: [0, Math.PI * 2, 0], scale: [0.9, 0.9, 0.9] },
          ],
        },
        {
          id: 'mesh-ring',
          name: 'Containment Ring',
          kind: 'mesh',
          collection: 'Reactor',
          visible: true,
          locked: false,
          primitive: 'torus',
          position: [0, 1.8, 0],
          rotation: [Math.PI / 2, 0, 0],
          scale: [2.1, 2.1, 0.6],
          material: { ...DEFAULT_MATERIAL, color: '#64748b', metallic: 0.85, roughness: 0.25 },
          modifiers: [],
        },
        {
          id: 'mesh-floor',
          name: 'Floor Grid',
          kind: 'mesh',
          collection: 'Stage',
          visible: true,
          locked: false,
          primitive: 'plane',
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [3, 1, 3],
          material: { ...DEFAULT_MATERIAL, color: '#1e293b', roughness: 0.25, metallic: 0.5, proceduralPattern: 'grid' },
          modifiers: [],
        },
        {
          id: 'light-core',
          name: 'Core Glow',
          kind: 'light',
          collection: 'Lighting',
          visible: true,
          locked: false,
          position: [0, 2.8, 1.5],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          light: { type: 'point', color: '#38bdf8', intensity: 85, castShadow: true },
        },
      ],
    },
  },
];
