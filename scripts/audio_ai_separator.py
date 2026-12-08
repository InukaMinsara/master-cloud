#!/usr/bin/env python3
"""
Master Cloud — Master Audio Studio Neural AI Separation & Transcription Worker
Uses real UVR5 / MDX-Net ONNX Neural Networks + FFmpeg + Faster-Whisper:
  - UVR-MDX-NET-Voc_FT.onnx : SOTA Fine-Tuned Studio Vocal Separator
  - kuielab_b_drums.onnx    : MDX Challenge Neural Drums Separator
  - kuielab_b_bass.onnx     : MDX Challenge Neural Bass Separator
  - 5-Stem Harmonic Piano   : SciPy STFT harmonic sustain isolation on clean Other stem
  - faster-whisper (optional): Real Vocal Stem Lyric Timestamp Transcription
"""
from __future__ import annotations

import argparse
import gc
import json
import subprocess
from pathlib import Path

import numpy as np
import onnxruntime as ort
import scipy.ndimage
import soundfile as sf

MODEL_DIR = Path(__file__).resolve().parent.parent / ".master-ai-models" / "mdx"

MDX_SPECS = {
    "vocals": {
        "file": "UVR-MDX-NET-Voc_FT.onnx",
        "n_fft": 7680,
        "hop": 1024,
        "dim_f": 3072,
        "dim_t": 256,
        "compensate": 1.021,
    },
    "vocals_lite": {
        "file": "UVR_MDXNET_1_9703.onnx",
        "n_fft": 6144,
        "hop": 1024,
        "dim_f": 2048,
        "dim_t": 256,
        "compensate": 1.035,
    },
    "drums": {
        "file": "kuielab_b_drums.onnx",
        "n_fft": 4096,
        "hop": 1024,
        "dim_f": 2048,
        "dim_t": 128,
        "compensate": 1.035,
    },
    "bass": {
        "file": "kuielab_b_bass.onnx",
        "n_fft": 16384,
        "hop": 1024,
        "dim_f": 2048,
        "dim_t": 256,
        "compensate": 1.035,
    },
}


def emit_progress(pct: int, stage: str) -> None:
    print(f"PROGRESS:{pct}:{stage}", flush=True)


def decode_to_44k_stereo(input_path: Path, wav_out_path: Path) -> None:
    """Uses ffmpeg to decode any MP3/WAV/M4A/FLAC/OGG/MP4/WebM into 44.1kHz stereo WAV."""
    cmd = [
        "ffmpeg",
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(input_path),
        "-ac",
        "2",
        "-ar",
        "44100",
        "-c:a",
        "pcm_f32le",
        str(wav_out_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg decode error: {res.stderr.strip()}")


def stft_torch_equiv(audio_2ch: np.ndarray, n_fft: int, hop: int, window: np.ndarray) -> np.ndarray:
    pad = n_fft // 2
    padded = np.pad(audio_2ch, ((0, 0), (pad, pad)), mode="reflect")
    n_samples = padded.shape[1]
    n_frames = 1 + (n_samples - n_fft) // hop
    stride0, stride1 = padded.strides
    frames = np.lib.stride_tricks.as_strided(
        padded,
        shape=(2, n_frames, n_fft),
        strides=(stride0, hop * stride1, stride1),
    )
    windowed = frames * window[np.newaxis, np.newaxis, :]
    spec = np.fft.rfft(windowed, axis=-1)
    return np.transpose(spec, (0, 2, 1))


def istft_torch_equiv(spec_2ch: np.ndarray, n_fft: int, hop: int, window: np.ndarray, length: int) -> np.ndarray:
    n_frames = spec_2ch.shape[2]
    spec_t = np.transpose(spec_2ch, (0, 2, 1))
    time_frames = np.fft.irfft(spec_t, n=n_fft, axis=-1) * window[np.newaxis, np.newaxis, :]

    pad = n_fft // 2
    out_len = (n_frames - 1) * hop + n_fft
    out = np.zeros((2, out_len), dtype=np.float64)
    win_sq = np.zeros(out_len, dtype=np.float64)
    w2 = window.astype(np.float64) ** 2

    for f in range(n_frames):
        pos = f * hop
        out[:, pos : pos + n_fft] += time_frames[:, f, :]
        win_sq[pos : pos + n_fft] += w2

    valid_sq = np.maximum(win_sq[pad : pad + length], 1e-8)
    return (out[:, pad : pad + length] / valid_sq[np.newaxis, :]).astype(np.float32)


def run_mdx_model(
    mix_2ch: np.ndarray,
    spec_cfg: dict,
    pct_start: int,
    pct_end: int,
    label: str,
    low_ram_mode: bool = False,
) -> np.ndarray:
    """Runs chunked MDX-Net ONNX separation for one target stem and frees session cleanly afterward."""
    model_path = MODEL_DIR / spec_cfg["file"]
    if not model_path.exists():
        raise FileNotFoundError(f"Missing neural ONNX weights: {model_path}")

    n_fft = spec_cfg["n_fft"]
    hop = spec_cfg["hop"]
    dim_f = spec_cfg["dim_f"]
    dim_t = spec_cfg["dim_t"]
    compensate = spec_cfg["compensate"]
    n_bins = n_fft // 2 + 1
    window = np.hanning(n_fft + 1)[:-1].astype(np.float64)

    chunk_samples = hop * (dim_t - 1)
    overlap = min(chunk_samples // 8, hop * 16)  # ~0.37s seamless crossfade for speed + clean joins
    stride = chunk_samples - overlap
    total = mix_2ch.shape[1]

    padded_mix = np.pad(mix_2ch, ((0, 0), (overlap, overlap + chunk_samples)), mode="constant")
    n_chunks = max(1, int(np.ceil((total + overlap) / stride)))

    fade = np.linspace(0.0, 1.0, overlap, dtype=np.float32)
    chunk_win = np.ones(chunk_samples, dtype=np.float32)
    chunk_win[:overlap] = fade
    chunk_win[-overlap:] = fade[::-1]

    out_acc = np.zeros((2, padded_mix.shape[1]), dtype=np.float32)
    w_acc = np.zeros(padded_mix.shape[1], dtype=np.float32)

    opts = ort.SessionOptions()
    opts.enable_cpu_mem_arena = False
    opts.enable_mem_pattern = False
    opts.enable_mem_reuse = True
    opts.intra_op_num_threads = 2 if low_ram_mode else 4
    opts.inter_op_num_threads = 1
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
    if low_ram_mode:
        opts.add_session_config_entry("session.disable_prepacking", "1")
    sess = ort.InferenceSession(str(model_path), sess_options=opts, providers=["CPUExecutionProvider"])
    inp_name = sess.get_inputs()[0].name

    try:
        for idx in range(n_chunks):
            start = idx * stride
            end = start + chunk_samples
            chunk = padded_mix[:, start:end]

            if np.max(np.abs(chunk)) < 1e-5:
                w_acc[start:end] += chunk_win
            else:
                stft_c = stft_torch_equiv(chunk, n_fft, hop, window)
                sub = stft_c[:, :dim_f, :dim_t]

                inp_tensor = np.empty((1, 4, dim_f, dim_t), dtype=np.float32)
                inp_tensor[0, 0] = sub[0].real
                inp_tensor[0, 1] = sub[0].imag
                inp_tensor[0, 2] = sub[1].real
                inp_tensor[0, 3] = sub[1].imag

                pred = sess.run(None, {inp_name: inp_tensor})[0][0]

                full_pred = np.zeros((2, n_bins, dim_t), dtype=np.complex128)
                full_pred[0, :dim_f, :] = pred[0] + 1j * pred[1]
                full_pred[1, :dim_f, :] = pred[2] + 1j * pred[3]

                wave = istft_torch_equiv(full_pred, n_fft, hop, window, chunk_samples) * compensate
                out_acc[:, start:end] += wave * chunk_win
                w_acc[start:end] += chunk_win

            pct = pct_start + int(((idx + 1) / n_chunks) * (pct_end - pct_start))
            emit_progress(pct, f"AI Neural {label} ({idx + 1}/{n_chunks})...")
    finally:
        del sess
        gc.collect()

    w_safe = np.maximum(w_acc[overlap : overlap + total], 1e-6)
    return (out_acc[:, overlap : overlap + total] / w_safe[np.newaxis, :]).astype(np.float32)


def split_piano_from_other(other_2ch: np.ndarray, sr: int = 44100) -> tuple[np.ndarray, np.ndarray]:
    """Splits clean harmonic Keys/Piano from residual Other track using SciPy 2D median sustain mask."""
    n_fft = 2048
    hop = 512
    win = np.hanning(n_fft + 1)[:-1].astype(np.float64)
    spec = stft_torch_equiv(other_2ch, n_fft, hop, win)
    mag = 0.5 * (np.abs(spec[0]) + np.abs(spec[1]))
    # Smooth horizontal temporal sustain highlights piano/keys pads over guitar strums
    harm = scipy.ndimage.median_filter(mag, size=(1, 13))
    perc = scipy.ndimage.median_filter(mag, size=(13, 1))
    sustain_mask = (harm ** 2) / (harm ** 2 + perc ** 2 + 1e-10)

    freqs = np.fft.rfftfreq(n_fft, d=1.0 / sr)
    band = np.clip((freqs - 180.0) / 140.0, 0.0, 1.0) * np.clip((2200.0 - freqs) / 600.0, 0.0, 1.0)
    piano_mask = sustain_mask * band[:, np.newaxis] * 0.85

    piano_spec = spec * piano_mask[np.newaxis, :, :]
    guitar_spec = spec - piano_spec
    length = other_2ch.shape[1]
    piano = istft_torch_equiv(piano_spec, n_fft, hop, win, length)
    guitar = istft_torch_equiv(guitar_spec, n_fft, hop, win, length)
    return piano, guitar


def transcribe_vocals_lrc(vocals_wav: Path) -> list[dict]:
    try:
        from faster_whisper import WhisperModel
    except Exception:
        return []

    cache_dir = Path(__file__).resolve().parent.parent / ".master-ai-models" / "whisper"
    cache_dir.mkdir(parents=True, exist_ok=True)
    try:
        model = WhisperModel("tiny", device="cpu", compute_type="int8", download_root=str(cache_dir))
        segments, _ = model.transcribe(str(vocals_wav), vad_filter=True, word_timestamps=False)
        lines = []
        for seg in segments:
            text = (seg.text or "").strip()
            if text:
                lines.append({
                    "startTime": round(float(seg.start), 2),
                    "endTime": round(float(seg.end), 2),
                    "text": text,
                })
        del model
        gc.collect()
        return lines
    except Exception:
        return []


def _run_mdx_with_fallback(
    mix_2ch: np.ndarray,
    spec_cfg: dict,
    pct_start: int,
    pct_end: int,
    label: str,
) -> np.ndarray:
    """Runs fast NCHWc SIMD inference first and retries in low-RAM mode if commit memory is tight."""
    try:
        return run_mdx_model(mix_2ch, spec_cfg, pct_start, pct_end, label, low_ram_mode=False)
    except Exception:
        gc.collect()
        emit_progress(pct_start, f"Retrying {label} in Low-RAM Mode...")
        return run_mdx_model(mix_2ch, spec_cfg, pct_start, pct_end, f"{label} (Low-RAM)", low_ram_mode=True)


def run_separation(input_file: Path, out_dir: Path, mode: str, with_lyrics: bool) -> int:
    out_dir.mkdir(parents=True, exist_ok=True)
    emit_progress(4, "Decoding stereo 44.1kHz PCM via FFmpeg...")
    decoded_wav = out_dir / "_mix_44k.wav"
    decode_to_44k_stereo(input_file, decoded_wav)

    audio, _ = sf.read(str(decoded_wav), dtype="float32", always_2d=True)
    mix = audio.T
    try:
        decoded_wav.unlink()
    except OSError:
        pass

    # 1. Extract Studio Vocals via fast 2048-bin UVR_MDXNET_1_9703 (with Voc_FT fallback if absent)
    voc_end = 88 if mode == "2-stems" else 42
    voc_spec = MDX_SPECS["vocals_lite"] if (MODEL_DIR / MDX_SPECS["vocals_lite"]["file"]).exists() else MDX_SPECS["vocals"]
    vocals = _run_mdx_with_fallback(mix, voc_spec, 6, voc_end, "Vocals (UVR MDX-Net 9703)")
    sf.write(str(out_dir / "vocals.wav"), np.clip(vocals, -1.0, 1.0).T, 44100, subtype="PCM_16")

    if mode == "2-stems":
        inst = np.clip(mix - vocals, -1.0, 1.0)
        sf.write(str(out_dir / "other.wav"), inst.T, 44100, subtype="PCM_16")
        if with_lyrics:
            emit_progress(92, "Transcribing vocal timestamps via Faster-Whisper AI...")
            lyrics = transcribe_vocals_lrc(out_dir / "vocals.wav")
            if lyrics:
                (out_dir / "lyrics.json").write_text(json.dumps(lyrics), encoding="utf-8")
        emit_progress(100, "2-Stem Neural Separation Complete!")
        return 0

    # 2. Extract Neural Drums from Instrumental residue
    inst_res = mix - vocals
    drums = _run_mdx_with_fallback(inst_res, MDX_SPECS["drums"], 44, 68, "Drums (Kuielab MDX)")
    sf.write(str(out_dir / "drums.wav"), np.clip(drums, -1.0, 1.0).T, 44100, subtype="PCM_16")

    # 3. Extract Neural Bass from non-drum residue
    non_drum_res = inst_res - drums
    bass = _run_mdx_with_fallback(non_drum_res, MDX_SPECS["bass"], 70, 90, "Bass (Kuielab MDX)")
    sf.write(str(out_dir / "bass.wav"), np.clip(bass, -1.0, 1.0).T, 44100, subtype="PCM_16")

    # 4. Remaining Harmonic Accompaniment -> Guitar / Keys / Other
    other = np.clip(mix - vocals - drums - bass, -1.0, 1.0)
    if mode == "5-stems":
        emit_progress(92, "Isolating Harmonic Keys/Piano stem...")
        piano, guitar = split_piano_from_other(other, 44100)
        sf.write(str(out_dir / "piano.wav"), np.clip(piano, -1.0, 1.0).T, 44100, subtype="PCM_16")
        sf.write(str(out_dir / "other.wav"), np.clip(guitar, -1.0, 1.0).T, 44100, subtype="PCM_16")
    else:
        sf.write(str(out_dir / "other.wav"), other.T, 44100, subtype="PCM_16")

    if with_lyrics:
        emit_progress(95, "Transcribing lyrics via Faster-Whisper AI...")
        lyrics = transcribe_vocals_lrc(out_dir / "vocals.wav")
        if lyrics:
            (out_dir / "lyrics.json").write_text(json.dumps(lyrics), encoding="utf-8")

    emit_progress(100, f"{mode.upper()} Neural Separation Complete!")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--mode", default="4-stems", choices=["2-stems", "4-stems", "5-stems"])
    parser.add_argument("--lyrics", action="store_true")
    args = parser.parse_args()
    raise SystemExit(run_separation(args.input, args.output_dir, args.mode, args.lyrics))
