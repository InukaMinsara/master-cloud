# MASTER CLOUD – CAR EDITION: Backend Integration Guide

## 1. Architecture Overview

`MASTER CLOUD – CAR EDITION` (`com.mastercloud.car`) uses a strict **Zero-Secrets-in-APK** split architecture:

1. **Direct Supabase Client (`SupabaseClient.kt`)**
   - Uses only the public RLS-protected `SUPABASE_URL` and `SUPABASE_ANON_KEY` (injected via `BuildConfig` from `.env` or configured in Settings).
   - Connects directly over HTTPS to:
     - `/auth/v1/*` — Password sign-in, sign-up, token refresh, logout.
     - `/rest/v1/profiles`, `/rest/v1/storage_quotas`, `/rest/v1/folders`, `/rest/v1/files` — Real quota entitlement and metadata CRUD with PostgreSQL Row-Level Security (RLS).
     - `/storage/v1/object/master-cloud-files/*` — Streaming uploads (`32 KB` chunked `RequestBody` to avoid RAM spikes) and authenticated/signed `Range` downloads & ExoPlayer media streaming.
2. **MASTER CLOUD Car Gateway (`server/car-gateway.mjs`)**
   - Runs on your PC, RTX 3090/workstation, or cloud server (`npm run car:gateway`, default port `9070`).
   - Loads sensitive provider secrets strictly on the server from `.env` and `.env.local` (`GROQ_API_KEY`, `NVIDIA_API_KEY`, `GEMINI_API_KEY`, `XKIRO_API_KEY`, `OPENROUTER_API_KEY`, `CLOUD_15B_ENDPOINT`, `CLOUD_15B_MODEL`).
   - Authenticates requests via `CAR_GATEWAY_TOKEN` (stored in `~/.mastercloud/car-gateway-token`) **or** a live Supabase User JWT verified against `/auth/v1/user`.

## 2. Car Gateway Endpoints

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/car/health` | `GET` | Connectivity, uptime, auth requirement probe |
| `/api/car/gpu/status` | `GET` | Real `nvidia-smi` GPU model, total/used/free VRAM MB, temp, util%, and `ffmpeg` encoder list |
| `/api/car/gpu/jobs` | `POST` | Multipart/JSON remote GPU jobs (`video_transcode_1024x600`, `video_enhance`, `thumbnail_extract`, `image_process`, `media_convert_mp3`, `ai_gpu_inference`) |
| `/api/car/gpu/jobs/:id` | `GET` / `DELETE` | Poll real job progress or kill/cancel running FFmpeg/GPU job |
| `/api/car/gpu/outputs/:file` | `GET` | Download or HTTP `206` `Range` stream processed output |
| `/api/car/ai/models` | `GET` | Discovers actually configured Cloud 15B / LLM models (`auto-best` + explicit models) |
| `/api/car/ai/chat` | `POST` | SSE (`text/event-stream`) streaming chat completions with smart fallback on `auto-best` |
| `/api/car/ai/transcribe` | `POST` | Server-side Groq Whisper voice transcription (`GROQ_API_KEY` required) |
| `/api/car/play/search` | `GET` | Multi-provider audio stream search (Audius, SomaFM, Radio Browser) |
| `/api/car/play/discover` | `GET` | Mood/driving feed discovery across Audius & SomaFM channels |
| `/api/car/play/lyrics` | `GET` | Synchronized LRC & plain lyrics lookup via LRCLIB |

## 3. Connecting a Dedicated 15B Cloud Model or RTX 3090 / 32GB+ GPU Server

To point the gateway at an explicit 15B model server (e.g., vLLM, TGI, or Ollama running on your remote GPU host), set in `.env.local`:

```env
CLOUD_15B_ENDPOINT=https://your-15b-host.example.com/v1
CLOUD_15B_MODEL=qwen2.5-14b-instruct
CLOUD_15B_API_KEY=your-server-side-secret
```

Alternatively, configure an OpenAI-compatible HTTPS `/v1` endpoint directly in the Android app's **System -> Car Gateway / Direct 15B Endpoint** card; the bearer token is stored locally inside Android Keystore (`SecureVault`).

## 4. Hardware VRAM Accuracy Policy

- `GatewayClient.kt` inspects `vramTotalMB` reported by `nvidia-smi` without rounding up or faking specs:
  - **RTX 3090** reports `24576 MB` (`24.0 GB`) and is classified as `RTX 3090-class (>=24GB)` with `meets32GbTarget = false`.
  - **>= 32GB GPUs** (e.g., A100 40GB/80GB, RTX 5090 32GB, RTX 6000 Ada 48GB) report `meets32GbTarget = true`.
  - When offline or unconfigured, MASTER GPU reports `Unavailable (Offline)` and never blocks the rest of the application.
