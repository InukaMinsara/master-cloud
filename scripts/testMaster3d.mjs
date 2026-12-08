import assert from 'node:assert/strict';
import { createServer } from 'vite';
import * as THREE from 'three';

async function run() {
  const vite = await createServer({
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, ws: false, watch: null },
    logLevel: 'silent',
  });

  try {
    const engine = await vite.ssrLoadModule('/src/features/studio3d/meshEngine.ts');
    const {
      M3D_STARTER_PRESETS,
      applySculptBrushStroke,
      applySubdivisionStep,
      buildModifiedGeometry,
      buildPrimitiveGeometry,
      displaceVertexCluster,
      evaluateNodeTransformAtFrame,
      exportObjectToObj,
      exportObjectToStl,
      extractEditableVertexClusters,
      extractGeometryArrays,
      extrudeClusterAlongNormal,
      importObjToNodes,
      importStlToNodes,
      parseM3dBundle,
      relaxGeometryLaplacian,
      serializeM3dBundle,
    } = engine;

    // 1. Test all 10 primitives
    const primitives = ['cube', 'sphere', 'icosphere', 'cylinder', 'cone', 'torus', 'torusknot', 'plane', 'capsule', 'monkey'];
    for (const p of primitives) {
      const geo = buildPrimitiveGeometry(p);
      const pos = geo.getAttribute('position');
      assert.ok(pos && pos.count > 10, `Primitive ${p} must have valid vertex positions`);
      geo.dispose();
    }

    // 2. Test Edit Mode vertex clustering & tear-free displacement + extrusion
    const cube = buildPrimitiveGeometry('cube');
    const clusters = extractEditableVertexClusters(cube);
    assert.ok(clusters.length >= 20, `Cube should have expected clusters, got ${clusters.length}`);
    const firstCluster = clusters[0];
    const origY = cube.getAttribute('position').getY(firstCluster.indices[0]);
    displaceVertexCluster(cube, firstCluster.indices, 0, 0.5, 0);
    const displacedY = cube.getAttribute('position').getY(firstCluster.indices[0]);
    assert.ok(Math.abs(displacedY - (origY + 0.5)) < 1e-4, 'Displace cluster moved vertex by +0.5');
    extrudeClusterAlongNormal(cube, firstCluster.indices, 0.25);
    cube.dispose();

    // 3. Test Subdivision + Laplacian Smooth
    const baseCube = buildPrimitiveGeometry('cube');
    const baseVerts = baseCube.getAttribute('position').count;
    const sub1 = applySubdivisionStep(baseCube, 1);
    const subVerts = sub1.getAttribute('position').count;
    assert.ok(subVerts > baseVerts * 2, `Subdivision increased vertex count (${baseVerts} -> ${subVerts})`);
    relaxGeometryLaplacian(sub1, 0.35);
    sub1.dispose();
    baseCube.dispose();

    // 4. Test Sculpt Brushes + Mirror X
    const sculptGeo = buildPrimitiveGeometry('sphere').toNonIndexed();
    for (const brush of ['draw', 'inflate', 'grab', 'smooth', 'crease', 'flatten']) {
      const ok = applySculptBrushStroke(
        sculptGeo,
        [0.4, 0.2, 0.8],
        [0.3, 0.2, 0.9],
        brush,
        0.5,
        0.2,
        true,
        [0.1, 0.1, 0.1]
      );
      assert.equal(ok, true, `Sculpt brush '${brush}' returned modified=true`);
    }
    const arrays = extractGeometryArrays(sculptGeo);
    assert.ok(arrays.positions.length >= 27, 'Extracted geometry arrays populated');
    sculptGeo.dispose();

    // 5. Test Non-Destructive Modifiers (Array + Mirror + Wireframe)
    const modSource = buildPrimitiveGeometry('cube');
    const arrayed = buildModifiedGeometry(modSource, [
      { id: 'm1', type: 'array', enabled: true, count: 3, offsetX: 2.2, offsetY: 0, offsetZ: 0 },
      { id: 'm2', type: 'mirror', enabled: true, axisX: true, axisY: false, axisZ: false },
    ]);
    assert.ok(arrayed.getAttribute('position').count >= modSource.getAttribute('position').count * 4, 'Array+Mirror expanded mesh vertices');
    modSource.dispose();
    arrayed.dispose();

    // 6. Test Keyframe Smoothstep Interpolation
    const animNode = {
      id: 'n1',
      name: 'Box',
      kind: 'mesh',
      collection: 'Test',
      visible: true,
      locked: false,
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      keyframes: [
        { frame: 1, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
        { frame: 11, position: [10, 0, 0], rotation: [0, Math.PI, 0], scale: [2, 2, 2] },
      ],
    };
    const mid = evaluateNodeTransformAtFrame(animNode, 6);
    assert.ok(Math.abs(mid.position[0] - 5) < 0.01, `Midpoint X interpolated cleanly: ${mid.position[0]}`);
    assert.ok(Math.abs(mid.scale[0] - 1.5) < 0.01, 'Scale interpolated cleanly');

    // 7. Test .m3d Bundle Serialize/Parse & Starter Presets
    assert.equal(M3D_STARTER_PRESETS.length, 3, 'All 3 starter presets exist');
    for (const preset of M3D_STARTER_PRESETS) {
      const json = serializeM3dBundle(preset.bundle);
      const parsed = parseM3dBundle(json);
      assert.ok(parsed && parsed.nodes.length === preset.bundle.nodes.length, `Preset ${preset.id} roundtripped`);
    }

    // 8. Test OBJ & STL Export + Import roundtrip
    const testGroup = new THREE.Group();
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    boxMesh.name = 'TestCube';
    testGroup.add(boxMesh);

    const objText = exportObjectToObj(testGroup);
    assert.ok(objText.includes('v '), 'OBJ export contains vertices');
    const objNodes = importObjToNodes(objText, 'ImportedCube');
    assert.ok(objNodes.length === 1 && objNodes[0].customPositions.length > 0, 'OBJ import produced SceneNode');

    const stlBuf = exportObjectToStl(testGroup);
    assert.ok(stlBuf.byteLength > 84, 'STL export binary buffer valid');
    const stlNodes = importStlToNodes(stlBuf, 'StlCube');
    assert.ok(stlNodes.length === 1 && stlNodes[0].customPositions.length > 0, 'STL import produced SceneNode');
    boxMesh.geometry.dispose();

    console.log('MASTER_3D_UNIT_TESTS_PASSED: 8/8 suites green');
  } finally {
    await vite.close();
  }
}

run().catch((err) => {
  console.error('MASTER_3D_UNIT_TESTS_FAILED:', err);
  process.exit(1);
});
