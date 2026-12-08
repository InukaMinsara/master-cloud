import assert from 'node:assert/strict';
import { createServer } from 'vite';

async function run() {
  const vite = await createServer({
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, ws: false, watch: null },
    logLevel: 'silent',
  });

  try {
    const engine = await vite.ssrLoadModule('/src/features/audio/audioEngine.ts');
    const {
      DEMO_SONGS,
      analyzePcmAudio,
      buildDefaultStemConfigs,
      detectBpmAndBeats,
      encodePcmToWavBlob,
      generateDemoSongStems,
      parseLrcLyrics,
      parseMaudioBundle,
      pitchShiftPcm,
      separatePcmStems,
      separatePcmStemsAsync,
      serializeMaudioBundle,
      transposeChordName,
      transposeKeyName,
    } = engine;

    const sr = 44100;

    // 1. Chord & Key Transposition
    assert.equal(transposeChordName('Am', 2), 'Bm');
    assert.equal(transposeChordName('C', -1), 'B');
    assert.equal(transposeChordName('F#m7', 1), 'Gm7');
    assert.equal(transposeKeyName('A Minor', 3), 'C Minor');

    // 2. Synced LRC Lyrics Parser
    const lrc = parseLrcLyrics('[00:01.50] First line\n[00:05.00] Second line', 16);
    assert.equal(lrc.length, 2);
    assert.equal(lrc[0].startTime, 1.5);
    assert.equal(lrc[1].text, 'Second line');

    // 3. STFT + 2D Median-Filter HPSS Stem Separation & Coherent Sum Reconstruction
    const n = sr * 2;
    const left = new Float32Array(n);
    const right = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const bass = Math.sin(2 * Math.PI * 80 * t) * 0.35; // Low center bass
      const vocal = Math.sin(2 * Math.PI * 660 * t) * 0.3; // Sustained center formant
      const guitarL = Math.sin(2 * Math.PI * 1100 * t) * 0.25; // Stereo wide guitar
      const guitarR = -Math.sin(2 * Math.PI * 1100 * t) * 0.25;
      const drumHit = (i % Math.round(sr * 0.5)) < 400 ? Math.sin(2 * Math.PI * 6500 * t) * 0.4 : 0;
      left[i] = bass + vocal + guitarL + drumHit;
      right[i] = bass + vocal + guitarR + drumHit;
    }

    const rms = (arr) => {
      let s = 0;
      for (let i = 0; i < arr.length; i++) s += arr[i] * arr[i];
      return Math.sqrt(s / arr.length);
    };

    const sep4 = await separatePcmStems(left, right, sr, '4-stems');
    assert.ok(rms(sep4.stems.bass.left) > 0.05, 'STFT Bass stem isolated');
    assert.ok(rms(sep4.stems.vocals.left) > 0.05, 'STFT Vocal center stem isolated');
    assert.ok(rms(sep4.stems.drums.left) > 0.01, 'STFT HPSS Drum stem isolated');
    assert.ok(rms(sep4.stems.other.left) > 0.05, 'STFT Stereo Other stem isolated');
    assert.equal(sep4.stems.vocals.peaks.length, 240, '240 normalized peaks computed');

    // Check STFT OLA reconstruction energy error inside middle steady region is tiny
    let origPow = 0;
    let errPow = 0;
    for (let i = 4096; i < n - 4096; i++) {
      const recon =
        sep4.stems.vocals.left[i] +
        sep4.stems.drums.left[i] +
        sep4.stems.bass.left[i] +
        sep4.stems.other.left[i];
      origPow += left[i] * left[i];
      const diff = left[i] - recon;
      errPow += diff * diff;
    }
    const relErr = errPow / (origPow + 1e-9);
    assert.ok(relErr < 0.05, `Coherent STFT Wiener reconstruction relative error < 5% (got ${(relErr * 100).toFixed(2)}%)`);

    const sep5 = await separatePcmStemsAsync(left, right, sr, '5-stems');
    assert.equal(sep5.stems.piano.left.length, n, '5-stem Piano channel present');

    // 4. BPM Beat Grid Detection
    const beatLen = sr * 6;
    const pulsed = new Float32Array(beatLen);
    const stepSamples = Math.round(sr * 0.5);
    for (let i = 0; i < beatLen; i++) {
      const local = i % stepSamples;
      if (local < 1200) pulsed[i] = Math.exp(-local / 250) * Math.sin(2 * Math.PI * 120 * (local / sr));
    }
    const { bpm, beats } = detectBpmAndBeats(pulsed, sr);
    assert.ok(Math.abs(bpm - 120) <= 4, `Detected ~120 BPM cleanly, got ${bpm}`);
    assert.ok(beats.length >= 10 && beats[0].isDownbeat === true);

    // 5. Chromagram Chord & Key Detection
    const chordPcm = new Float32Array(sr * 2);
    for (let i = 0; i < chordPcm.length; i++) {
      const t = i / sr;
      chordPcm[i] =
        (Math.sin(2 * Math.PI * 261.63 * t) + Math.sin(2 * Math.PI * 329.63 * t) + Math.sin(2 * Math.PI * 392.0 * t)) * 0.25;
    }
    const analysis = analyzePcmAudio(chordPcm, sr);
    assert.ok(analysis.chords.some((c) => c.chord === 'C'));
    assert.ok(analysis.detectedKey.startsWith('C '));

    // 6. Dual-Tap Pitch Shifter
    const shifted = pitchShiftPcm(chordPcm, 3, sr);
    assert.equal(shifted.length, chordPcm.length);
    assert.ok(rms(shifted) > 0.05);

    // 7. RIFF WAV Binary Encoder
    const wav = encodePcmToWavBlob(chordPcm, chordPcm, sr);
    const wavBytes = new Uint8Array(await wav.arrayBuffer());
    assert.equal(String.fromCharCode(...wavBytes.slice(0, 4)), 'RIFF');
    assert.equal(wavBytes.byteLength, 44 + chordPcm.length * 4);

    // 8. Demo Songs + .maudio Roundtrip
    assert.equal(DEMO_SONGS.length, 3);
    for (const demoMeta of DEMO_SONGS) {
      const g = generateDemoSongStems(demoMeta.id, sr);
      assert.equal(g.analysis.bpm, demoMeta.bpm);
      assert.ok(g.analysis.chords.length > 0 && g.analysis.beats.length > 0);
      const stems = buildDefaultStemConfigs('4-stems', { vocals: g.separated.stems.vocals.peaks });
      const bundle = {
        format: 'master-audio-v1',
        title: demoMeta.title,
        artist: demoMeta.artist,
        updatedAt: new Date().toISOString(),
        duration: demoMeta.duration,
        sampleRate: sr,
        separationPreset: '4-stems',
        bpm: demoMeta.bpm,
        musicalKey: demoMeta.musicalKey,
        transposeSemitones: 0,
        tempoScale: 1.0,
        metronomeEnabled: true,
        metronomeVolume: 0.75,
        masteringPreset: 'flat',
        stems,
        beats: g.analysis.beats,
        chords: g.analysis.chords,
        sections: g.analysis.sections,
        lyrics: g.analysis.lyrics,
      };
      const parsed = parseMaudioBundle(serializeMaudioBundle(bundle));
      assert.ok(parsed && parsed.title === demoMeta.title && parsed.stems.length === 4);
    }

    console.log('MASTER_AUDIO_PRO_DSP_TESTS_PASSED: 8/8 suites green');
  } finally {
    await vite.close();
  }
}

run().catch((err) => {
  console.error('MASTER_AUDIO_DSP_TESTS_FAILED:', err);
  process.exit(1);
});
