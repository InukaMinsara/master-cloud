// Comprehensive verification suite for Master Maps Extreme (Geo Math, A-R-P Survey, DEM Physics, SunCalc Detective, OMM Satellites, Polyline, Exports)
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('====================================================');
console.log(' MASTER CLOUD: MASTER MAPS EXTREME TEST SUITE');
console.log('====================================================');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`✅ [PASS] ${message}`);
  } else {
    failed++;
    console.error(`❌ [FAIL] ${message}`);
  }
}

const vite = await createServer({
  root: rootDir,
  configFile: false,
  logLevel: 'silent',
  server: { middlewareMode: true, ws: false },
  appType: 'custom',
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'src'),
    },
  },
});

try {
  const engine = await vite.ssrLoadModule('/src/features/maps/mapsEngine.ts');
  const templates = await vite.ssrLoadModule('/src/features/maps/mapsTemplates.ts');
  const proxyMod = await vite.ssrLoadModule('/vite-plugin-maps-proxy.ts');

  // 1. Templates & Catalog Completeness
  assert(templates.MAPS_BASEMAPS.length === 8, 'All 8 global vector/aerial/satellite/topo basemaps configured');
  assert(templates.MAPS_RADAR_CATALOG.length === 14, 'All 14 planetary live radar overlays registered');
  assert(templates.MAPS_ROUTE_PROFILES.length === 5, 'All 5 Valhalla multimodal costing profiles configured');
  assert(templates.MAPS_QUICK_PRESETS.length >= 5, 'Quick world/Sri Lanka 3D presets configured');

  // 2. Open Location Code (Plus Codes), Geohash, Coordinates, Magnetic Declination & Antipode
  const olc = engine.encodePlusCode(6.9271, 79.8612);
  assert(olc.startsWith('6JRXWV'), `Colombo Plus Code encoded accurately (${olc})`);
  const decodedOlc = engine.decodePlusCode(olc);
  assert(
    decodedOlc !== null && Math.abs(decodedOlc.lat - 6.9271) < 0.002 && Math.abs(decodedOlc.lng - 79.8612) < 0.002,
    'Plus Code decodes back to Colombo within street accuracy'
  );

  const gh = engine.encodeGeohash(6.9271, 79.8612, 8);
  const parsedGh = engine.parseCoordinateOrCodeInput(gh);
  assert(parsedGh?.kind === 'geohash' && Math.abs(parsedGh.lat - 6.9271) < 0.01, `Geohash roundtrip accurate (${gh})`);

  const mag = engine.computeMagneticDeclination(6.9271, 79.8612);
  assert(mag.declinationDeg < 0 && mag.declinationDeg > -10, `WMM magnetic declination valid for Sri Lanka (${mag.declinationDeg}°)`);

  const anti = engine.computeAntipode(6.9271, 79.8612);
  assert(Math.abs(anti.lat + 6.9271) < 0.001 && Math.abs(anti.lng + 100.1388) < 0.01, 'Antipode opposite-earth math accurate');

  // 3. Sri Lankan Acres-Roods-Perches (A-R-P) Deed Survey & Bearings
  // Construct ~1011.7 m2 (~40 perches = 0A-1R-0P) near equator
  // At lat=6.92, 1 deg lat ≈ 110590m, 1 deg lon ≈ 110510m. 31.807m x 31.807m ≈ 1011.7m2 = 40 Perches
  const dLat = 31.81 / 110590;
  const dLon = 31.81 / 110510;
  const baseLat = 6.92;
  const baseLng = 79.86;
  const surveyMetrics = engine.computeSurveyMetrics([
    [baseLng, baseLat],
    [baseLng + dLon, baseLat],
    [baseLng + dLon, baseLat + dLat],
    [baseLng, baseLat + dLat],
  ]);
  assert(Math.abs(surveyMetrics.perches - 40) < 1.2, `Survey calculates Sri Lankan Perches accurately (${surveyMetrics.perches} P)`);
  assert(surveyMetrics.arpFormatted.includes('0A -') && surveyMetrics.segments.length === 4, `Formatted A-R-P (${surveyMetrics.arpFormatted}) & 4 quadrant bearings`);

  // 4. SunCalc Solar Physics & Reverse Shadow Clock Detective
  const sunData = engine.computeSunAnalysis(new Date('2026-06-15T10:30:00Z'), 6.9271, 79.8612);
  assert(sunData.isDaylight && sunData.shadowAzimuthDeg >= 0 && sunData.shadowLengthFactor > 0, 'SunCalc daylight & shadow length multiplier computed accurately');
  const solvedTime = engine.estimateTimeFromShadowAzimuth('2026-06-15', 6.9271, 79.8612, sunData.shadowAzimuthDeg);
  assert(solvedTime !== null && solvedTime.errorDeg <= 3, `Shadow Detective solves time of day within 3° azimuth (${solvedTime?.estimatedUtcIso})`);

  // 5. AWS Terrarium RGB Elevation Decoder & Line-of-Sight Terrain Clearance
  assert(Math.round(engine.decodeTerrariumElevationM(128, 0, 0)) === 0, 'Terrarium RGB (128,0,0) decodes cleanly to 0m sea level');
  assert(Math.round(engine.decodeTerrariumElevationM(137, 212, 0)) === 2516, 'Terrarium RGB decodes highland elevation (2516m) cleanly');

  const blockedLos = engine.computeLineOfSightProfile(
    [
      { distanceKm: 0, elevationM: 100 },
      { distanceKm: 1.0, elevationM: 450 },
      { distanceKm: 2.0, elevationM: 120 },
    ],
    10,
    10
  );
  assert(!blockedLos.clear && blockedLos.maxObstructionM > 300, 'Line-of-Sight correctly detects mountain peak obstruction (+300m)');

  // 6. Elevation Grade Fuel/EV Physics & Hairpin Rally Bend Detector
  const energy = engine.computeRouteEnergyPhysics(115, 1400, 300, 'auto');
  assert(energy.climbPenaltyPct > 0 && energy.fuelLiters > 9 && energy.evKwh > 19, 'Hill climb accurately boosts predicted fuel & EV energy consumption');

  const corners = engine.detectSharpCorners([
    [79.85, 6.90],
    [79.85, 6.91],
    [79.855, 6.91],
    [79.855, 6.901],
  ]);
  assert(corners.length >= 2 && corners[0].angleDeg >= 80, `Corner detector identifies ${corners.length} sharp route turns`);

  // 7. Orbital SGP4 Satellite Propagation & Meet-in-Middle Overlap
  const mockIssOmm = {
    OBJECT_NAME: 'ISS (ZARYA)',
    OBJECT_ID: '1998-067A',
    EPOCH: '2026-12-01T21:49:48.182880',
    MEAN_MOTION: 15.495,
    ECCENTRICITY: 0.0005,
    INCLINATION: 51.64,
    RA_OF_ASC_NODE: 120.0,
    ARG_OF_PERICENTER: 45.0,
    MEAN_ANOMALY: 10.0,
    EPHEMERIS_TYPE: 0,
    CLASSIFICATION_TYPE: 'U',
    NORAD_CAT_ID: 25544,
    ELEMENT_SET_NO: 999,
    REV_AT_EPOCH: 48000,
    BSTAR: 0.0001,
    MEAN_MOTION_DOT: 0.00001,
    MEAN_MOTION_DDOT: 0,
  };
  const sats = engine.propagateOrbitalSatellites([mockIssOmm], new Date('2026-12-02T10:00:00Z'));
  assert(sats.length === 1 && sats[0].altKm > 300 && sats[0].altKm < 550, `SGP4 propagates ISS orbital position at ~${sats[0]?.altKm} km altitude`);

  // 8. Valhalla Polyline6 Decoder & All Export Formats (.mmap, GeoJSON, KML, GPX, CSV)
  const decodedPoly = proxyMod.decodePolyline('_p~iF~ps|U_ulLnnqC', 5);
  assert(decodedPoly.length === 2 && Math.abs(decodedPoly[0][1] - 38.5) < 0.01, 'Polyline decoder restores coordinates cleanly');

  const sampleProj = {
    version: 1,
    title: 'Colombo & Galle <Survey>',
    fileId: null,
    center: [79.8612, 6.9271],
    zoom: 14,
    pitch: 50,
    bearing: 0,
    basemap: 'liberty',
    cameraMode: '3d-terrain',
    pins: [{ id: 'p1', name: 'Office & Lab', lat: 6.9271, lng: 79.8612, color: '#6366f1', icon: 'pin', createdAt: '' }],
    polygons: [{ id: 'g1', name: 'Lot 1', coordinates: [[baseLng, baseLat], [baseLng + dLon, baseLat], [baseLng + dLon, baseLat + dLat]], color: '#10b981', fillOpacity: 0.3, metrics: surveyMetrics }],
    alerts: [],
    waypoints: [{ id: 'w1', name: 'Start', lat: 6.9271, lng: 79.8612 }, { id: 'w2', name: 'End', lat: 7.2906, lng: 80.6337 }],
    updatedAt: '',
  };
  const restored = engine.parseMmapProjectJson(engine.serializeMmapProjectJson(sampleProj));
  assert(restored?.title === 'Colombo & Galle <Survey>' && restored.pins.length === 1 && restored.polygons.length === 1, '.mmap project roundtrip lossless');

  const kml = engine.exportProjectToKml(sampleProj);
  const gpx = engine.exportProjectToGpx(sampleProj, [[79.8612, 6.9271], [80.6337, 7.2906]]);
  const gj = JSON.parse(engine.exportProjectToGeoJson(sampleProj));
  assert(kml.includes('<kml') && kml.includes('&amp;') && gpx.includes('<gpx') && gj.features.length === 3, 'GeoJSON, XML-escaped KML & GPX exporters emit valid structures');

  const csvRows = engine.parseBulkGeoCsv('name,lat,lng,value\nColombo,6.9271,79.8612,95\nKandy,7.2906,80.6337,80');
  assert(csvRows.length === 2 && csvRows[0].value === 95, 'Bulk CSV geo parser extracts coordinates & heat weights cleanly');
} finally {
  await vite.close();
}

console.log('====================================================');
console.log(`MASTER MAPS TESTS: ${passed} passed, ${failed} failed`);
console.log('====================================================');
if (failed > 0) process.exit(1);
