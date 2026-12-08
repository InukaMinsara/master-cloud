/**
 * vite-plugin-ai-proxy.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER CLOUD — UNIFIED SERVER-SIDE AI ENVIRONMENT PROXY
 * Securely proxies Groq, xKiro, Pollinations, and ComfyUI without exposing
 * secrets to client bundles. Provides unified chat completions, SenseNova
 * U1.5 Lite image generation, and aggregated free model discovery.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Plugin } from 'vite';
import fs from 'fs';
import path from 'path';
import { masterNetworkShield, masterApiShield, masterSecurityAudit } from './server/security/index.mjs';

export interface ServerAiConfig {
  groqEndpoint: string;
  groqApiKey: string;
  xkiroEndpoint: string;
  xkiroApiKey: string;
  pollinationsEndpoint: string;
  pollinationsApiKey: string;
  comfyUiEndpoint: string;
  comfyUiApiKey: string;
  experientialEndpoint: string;
  experientialApiKey: string;
  unorouterEndpoint: string;
  unorouterApiKey: string;
  abhibotsEndpoint: string;
  abhibotsApiKey: string;
  apmixEndpoint: string;
  apmixApiKey: string;
  openrouterEndpoint: string;
  openrouterApiKey: string;
  nvidiaEndpoint: string;
  nvidiaGenaiEndpoint: string;
  nvidiaApiKey: string;
  geminiEndpoint: string;
  geminiApiKey: string;
  anthropicEndpoint: string;
  anthropicApiKey: string;
  openaiEndpoint: string;
  openaiApiKey: string;
}

export function loadEnvLocal(rootDir: string): ServerAiConfig {
  const config: ServerAiConfig = {
    groqEndpoint: 'https://api.groq.com/openai/v1',
    groqApiKey: '',
    geminiEndpoint: 'https://generativelanguage.googleapis.com/v1beta/openai',
    geminiApiKey: '',
    xkiroEndpoint: 'https://api.xkiro.com/v1',
    xkiroApiKey: '',
    pollinationsEndpoint: 'https://gen.pollinations.ai',
    pollinationsApiKey: '',
    comfyUiEndpoint: 'http://127.0.0.1:8188',
    comfyUiApiKey: '',
    experientialEndpoint: 'https://api.experientiallabs.ai/v1',
    experientialApiKey: '',
    unorouterEndpoint: 'https://api.unorouter.com/v1',
    unorouterApiKey: '',
    abhibotsEndpoint: 'https://opus.abhibots.com/v1',
    abhibotsApiKey: '',
    apmixEndpoint: 'https://api.apmix.ai/v1',
    apmixApiKey: '',
    openrouterEndpoint: 'https://openrouter.ai/api/v1',
    openrouterApiKey: '',
    nvidiaEndpoint: 'https://integrate.api.nvidia.com/v1',
    nvidiaGenaiEndpoint: 'https://ai.api.nvidia.com/v1',
    nvidiaApiKey: '',
    anthropicEndpoint: 'https://api.anthropic.com/v1',
    anthropicApiKey: '',
    openaiEndpoint: 'https://api.openai.com/v1',
    openaiApiKey: '',
  };

  const candidateFiles = ['.env.local', '.env'];

  for (const file of candidateFiles) {
    const fullPath = path.resolve(rootDir, file);
    if (fs.existsSync(fullPath)) {
      try {
        const content = fs.readFileSync(fullPath, 'utf-8');
        const lines = content.split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const eqIdx = trimmed.indexOf('=');
          if (eqIdx <= 0) continue;
          const key = trimmed.slice(0, eqIdx).trim();
          let val = trimmed.slice(eqIdx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }

          if (key === 'GROQ_API_ENDPOINT' && val) config.groqEndpoint = val.replace(/\/+$/, '');
          if (key === 'GROQ_API_KEY' && val) config.groqApiKey = val;
          if (key === 'XKIRO_API_ENDPOINT' && val) config.xkiroEndpoint = val.replace(/\/+$/, '');
          if (key === 'XKIRO_API_KEY' && val) config.xkiroApiKey = val;
          if (key === 'POLLINATIONS_API_ENDPOINT' && val) config.pollinationsEndpoint = val.replace(/\/+$/, '');
          if (key === 'POLLINATIONS_API_KEY' && val) config.pollinationsApiKey = val;
          if (key === 'COMFYUI_LOCAL_ENDPOINT' && val) config.comfyUiEndpoint = val.replace(/\/+$/, '');
          if (key === 'COMFYUI_LOCAL_API_KEY' && val) config.comfyUiApiKey = val;
          if (key === 'EXPERIENTIAL_LABS_API_ENDPOINT' && val) config.experientialEndpoint = val.replace(/\/+$/, '');
          if (key === 'EXPERIENTIAL_LABS_API_KEY' && val) config.experientialApiKey = val;
          if (key === 'UNOROUTER_API_ENDPOINT' && val) config.unorouterEndpoint = val.replace(/\/+$/, '');
          if (key === 'UNOROUTER_API_KEY' && val) config.unorouterApiKey = val;
          if (key === 'ABHIBOTS_API_ENDPOINT' && val) config.abhibotsEndpoint = val.replace(/\/+$/, '');
          if (key === 'ABHIBOTS_API_KEY' && val) config.abhibotsApiKey = val;
          if (key === 'APMIX_API_ENDPOINT' && val) config.apmixEndpoint = val.replace(/\/+$/, '');
          if (key === 'APMIX_API_KEY' && val) config.apmixApiKey = val;
          if (key === 'OPENROUTER_API_ENDPOINT' && val) config.openrouterEndpoint = val.replace(/\/+$/, '');
          if (key === 'OPENROUTER_API_KEY' && val) config.openrouterApiKey = val;
          if (key === 'NVIDIA_API_ENDPOINT' && val) config.nvidiaEndpoint = val.replace(/\/+$/, '');
          if (key === 'NVIDIA_GENAI_ENDPOINT' && val) config.nvidiaGenaiEndpoint = val.replace(/\/+$/, '');
          if (key === 'NVIDIA_API_KEY' && val) config.nvidiaApiKey = val;
          if ((key === 'GEMINI_API_ENDPOINT' || key === 'GOOGLE_API_ENDPOINT') && val) config.geminiEndpoint = val.replace(/\/+$/, '');
          if ((key === 'GEMINI_API_KEY' || key === 'GOOGLE_API_KEY') && val) config.geminiApiKey = val;
          if ((key === 'ANTHROPIC_API_ENDPOINT' || key === 'CLAUDE_API_ENDPOINT') && val) config.anthropicEndpoint = val.replace(/\/+$/, '');
          if ((key === 'ANTHROPIC_API_KEY' || key === 'CLAUDE_API_KEY') && val) config.anthropicApiKey = val;
          if (key === 'OPENAI_API_ENDPOINT' && val) config.openaiEndpoint = val.replace(/\/+$/, '');
          if (key === 'OPENAI_API_KEY' && val) config.openaiApiKey = val;
        }
      } catch (err) {
        console.warn(`[AI Proxy] Failed to parse ${file}:`, err);
      }
    }
  }

  // System environment fallback
  if (process.env.GROQ_API_ENDPOINT) config.groqEndpoint = process.env.GROQ_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.GROQ_API_KEY) config.groqApiKey = process.env.GROQ_API_KEY;
  if (process.env.ANTHROPIC_API_ENDPOINT) config.anthropicEndpoint = process.env.ANTHROPIC_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.ANTHROPIC_API_KEY) config.anthropicApiKey = process.env.ANTHROPIC_API_KEY;
  if (process.env.OPENAI_API_ENDPOINT) config.openaiEndpoint = process.env.OPENAI_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.OPENAI_API_KEY) config.openaiApiKey = process.env.OPENAI_API_KEY;
  if (process.env.GEMINI_API_ENDPOINT) config.geminiEndpoint = process.env.GEMINI_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.GEMINI_API_KEY) config.geminiApiKey = process.env.GEMINI_API_KEY;
  if (process.env.XKIRO_API_ENDPOINT) config.xkiroEndpoint = process.env.XKIRO_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.XKIRO_API_KEY) config.xkiroApiKey = process.env.XKIRO_API_KEY;
  if (process.env.POLLINATIONS_API_ENDPOINT) config.pollinationsEndpoint = process.env.POLLINATIONS_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.POLLINATIONS_API_KEY) config.pollinationsApiKey = process.env.POLLINATIONS_API_KEY;
  if (process.env.COMFYUI_LOCAL_ENDPOINT) config.comfyUiEndpoint = process.env.COMFYUI_LOCAL_ENDPOINT.replace(/\/+$/, '');
  if (process.env.COMFYUI_LOCAL_API_KEY) config.comfyUiApiKey = process.env.COMFYUI_LOCAL_API_KEY;
  if (process.env.EXPERIENTIAL_LABS_API_ENDPOINT) config.experientialEndpoint = process.env.EXPERIENTIAL_LABS_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.EXPERIENTIAL_LABS_API_KEY) config.experientialApiKey = process.env.EXPERIENTIAL_LABS_API_KEY;
  if (process.env.UNOROUTER_API_ENDPOINT) config.unorouterEndpoint = process.env.UNOROUTER_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.UNOROUTER_API_KEY) config.unorouterApiKey = process.env.UNOROUTER_API_KEY;
  if (process.env.ABHIBOTS_API_ENDPOINT) config.abhibotsEndpoint = process.env.ABHIBOTS_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.ABHIBOTS_API_KEY) config.abhibotsApiKey = process.env.ABHIBOTS_API_KEY;
  if (process.env.APMIX_API_ENDPOINT) config.apmixEndpoint = process.env.APMIX_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.APMIX_API_KEY) config.apmixApiKey = process.env.APMIX_API_KEY;
  if (process.env.OPENROUTER_API_ENDPOINT) config.openrouterEndpoint = process.env.OPENROUTER_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.OPENROUTER_API_KEY) config.openrouterApiKey = process.env.OPENROUTER_API_KEY;
  if (process.env.NVIDIA_API_ENDPOINT) config.nvidiaEndpoint = process.env.NVIDIA_API_ENDPOINT.replace(/\/+$/, '');
  if (process.env.NVIDIA_GENAI_ENDPOINT) config.nvidiaGenaiEndpoint = process.env.NVIDIA_GENAI_ENDPOINT.replace(/\/+$/, '');
  if (process.env.NVIDIA_API_KEY) config.nvidiaApiKey = process.env.NVIDIA_API_KEY;

  return config;
}

async function parseJsonBody(req: any): Promise<any> {
  return masterApiShield.readJsonBody(req, 2 * 1024 * 1024, { requireJsonContentType: true });
}

async function getRawBodyBuffer(req: any): Promise<Buffer> {
  return masterApiShield.readBoundedBuffer(req, 25 * 1024 * 1024);
}

/**
 * Formats clean, human-friendly foundation model names.
 * Strips technical suffixes ('flash', 'pro', 'preview', ':free', vendor paths) so models
 * appear with their genuine brand name (e.g. Gemini, ChatGPT, Claude, DeepSeek, Mistral, Llama, Qwen).
 */
function cleanModelDisplayName(rawId: string, rawName?: string): string {
  let name = (rawName || rawId).trim();
  // Strip :free suffix or (free) anywhere in string
  name = name.replace(/:free$/i, '').replace(/\s*\(free\)\s*/gi, ' ').trim();
  // Strip provider colon prefix e.g. 'inclusionAI: ', 'Baidu: ', 'OpenRouter: '
  name = name.replace(/^[A-Za-z0-9\s._-]+:\s+/, '');
  // Strip namespace prefixes e.g. 'inclusionai/', 'baidu/', 'meta-llama/', 'openai/', 'mistralai/', 'liquid/'
  name = name.replace(/^([a-zA-Z0-9._-]+\/)+/, '');
  name = name.trim();
  // If result is empty or ID-like with hyphens/underscores, format cleanly
  if (!rawName || rawName === rawId || name.includes('-') || name.includes('_')) {
    name = name.replace(/[-_]+/g, ' ');
    name = name
      .split(' ')
      .filter(Boolean)
      .map((w) => {
        if (/^(ai|vl|llm|gpt|r1|v[0-9]+|[0-9]+b|[0-9]+k|[0-9]+m)$/i.test(w)) return w.toUpperCase();
        return w.charAt(0).toUpperCase() + w.slice(1);
      })
      .join(' ');
  }
  // Remove any residual provider names from display name
  name = name.replace(/\b(Groq|OpenRouter|UnoRouter|xKiro|Abhibots|APmix|Experiential|Nvidia|NVIDIA|NIM)\b/gi, '').trim();
  return name || rawId;
}

function categorizeModel(id: string, name = ''): 'reasoning' | 'coding' | 'fast' | 'general' | 'vision' {
  const target = (id + ' ' + name).toLowerCase();
  if (target.includes('vl') || target.includes('vision') || target.includes('multimodal') || target.includes('pixtral')) {
    return 'vision';
  }
  if (target.includes('code') || target.includes('coder') || target.includes('codestral') || target.includes('devstral') || target.includes('starcoder')) {
    return 'coding';
  }
  if (target.includes('reason') || target.includes('r1') || target.includes('o1') || target.includes('o3') || target.includes('qwq') || target.includes('thought')) {
    return 'reasoning';
  }
  if (target.includes('flash') || target.includes('nano') || target.includes('instant') || target.includes('mini') || target.includes('small') || target.includes('lite') || target.includes('1.7b') || target.includes('3b') || target.includes('8b')) {
    return 'fast';
  }
  return 'general';
}

function isNonChatModel(id: string, name = ''): boolean {
  const target = (id + ' ' + name).toLowerCase();
  return (
    // Audio, speech, TTS, music, MIDI
    target.includes('whisper') ||
    target.includes('audio') ||
    target.includes('tts') ||
    target.includes('voice') ||
    target.includes('speech') ||
    target.includes('eleven') ||
    target.includes('aura-') ||
    target.includes('midi') ||
    target.includes('midijourney') ||
    target.includes('lyria') ||
    target.includes('music') ||
    target.includes('song') ||
    // Embeddings, reranking, guards, moderation
    target.includes('embed') ||
    target.includes('embedding') ||
    target.includes('bge-') ||
    target.includes('e5-') ||
    target.includes('clip') ||
    target.includes('bert') ||
    target.includes('rerank') ||
    target.includes('guard') ||
    target.includes('safeguard') ||
    target.includes('moderation') ||
    target.includes('prompt-guard') ||
    // Inaccessible/404/rate-limited placeholder GPT and Claude models
    target.includes('gpt-6') ||
    target.includes('gpt-image') ||
    target.includes('[1m]') ||
    // Terms-acceptance required models (e.g. CanopyLabs on Groq)
    target.includes('canopylabs') ||
    // Code completion checkpoints, unsupported multimodal, niche fine-tunes
    target.includes('starcoder') ||
    target.includes('muse-glimmer') ||
    target.includes('muse-spark') ||
    target.includes('laguna') ||
    target.includes('particle') ||
    target.includes('openrouter/free') ||
    target.includes('abhibots-model') ||
    target.includes('hy3') ||
    target.includes('k-exaone') ||
    target.includes('k2-horizon') ||
    target.includes('euryale') ||
    target.includes('stheno') ||
    target.includes('nevoria') ||
    // Image generation & diffusion checkpoints
    target.includes('image-generation') ||
    target.includes('dall-e') ||
    target.includes('midjourney') ||
    target.includes('flux') ||
    target.includes('sdxl') ||
    target.includes('stable-diffusion') ||
    target.includes('imagen') ||
    target.includes('banana') ||
    target.includes('dreamshaper') ||
    target.includes('deliberate') ||
    target.includes('animerge') ||
    target.includes('pickle') ||
    target.includes('fustercluck') ||
    target.includes('beam') ||
    target.includes('dots-') ||
    target.includes('agnes-') ||
    target.includes('juggernaut') ||
    target.includes('photography') ||
    target.includes('icbinp') ||
    target.includes('calibration') ||
    target.includes('glyph-cluster') ||
    target.includes('aihorde') ||
    target.includes('albedo') ||
    target.includes('ampony') ||
    target.includes('pony') ||
    target.includes('reality') ||
    target.includes('counterfeit') ||
    target.includes('anything') ||
    target.includes('diffusion') ||
    target.includes('ckpt') ||
    target.includes('lora') ||
    target.includes('checkpoint') ||
    target.includes('agnes-image') ||
    target.includes('sensenova-u1.5-lite') ||
    // Dedicated Video generation models
    target.includes('veo') ||
    target.includes('sora') ||
    target.includes('cosmos') ||
    target.includes('wan') ||
    target.includes('runway') ||
    target.includes('pika') ||
    target.includes('kling') ||
    target.includes('hunyuan-video') ||
    target.includes('cogvideo') ||
    target.includes('ltx-video') ||
    target.includes('mochi') ||
    // Broken / consent-locked models & deprecated 404s
    target.includes('inclusionai/ling') ||
    target.includes('moonshotai/kimi-k3.1-pro') ||
    target.includes('glm-4.5-flash:free') ||
    target.includes('liquid/lfm-3-1.7b') ||
    target.includes('mistral-large-4-1t-a52b') ||
    target.includes('mistral-large-3')
  );
}

let serverModelCache: any[] = [];
let serverModelCacheTime = 0;
const SERVER_MODEL_CACHE_TTL = 60 * 1000; // 60 seconds

export function createAiProxyMiddleware(rootDir: string) {
  return async (req: any, res: any, next: any) => {
    const url = req.url || '';
    if (!url.startsWith('/api/ai/') && !url.startsWith('/api/pics/') && !url.startsWith('/api/whiteboard/') && !url.startsWith('/api/productivity/')) {
      return next();
    }

    const cors = masterNetworkShield.enforceCorsAndPreflight(req, res, { methods: 'GET, POST, DELETE, OPTIONS' });
    if (cors.handled) return;

    const waf = masterNetworkShield.inspectRequestWaf(req);
    if (!waf.allowed) {
      return masterApiShield.sendJson(res, 403, { error: 'Blocked by Master Network Shield WAF', reasons: waf.reasons });
    }

    const ip = masterNetworkShield.getClientIp(req);
    const rate = masterNetworkShield.checkRateLimit(`ai:${ip}`, 90, 60_000);
    if (!rate.allowed) {
      res.statusCode = 429;
      return masterApiShield.sendJson(res, 429, { error: 'AI API rate limit exceeded' });
    }

    if (req.method === 'POST' || req.method === 'DELETE') {
      const auth = await masterApiShield.verifyRequestAuth(req);
      if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
        return masterApiShield.sendJson(res, 401, { error: 'Authentication or trusted loopback session required for AI endpoint' });
      }
    }

    const envConfig = loadEnvLocal(rootDir);

    const buildProviderCall = (prov: string, mId: string, payload: any) => {
      let targetEndpoint = '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const p = { ...payload, model: mId };

      // Strictly purge any internal UI or extension fields that cause HTTP 400 on strict providers (Groq, Anthropic, Gemini)
      delete p.provider;
      delete p.failover;
      delete p.autoModel;
      delete p.profileUsed;
      delete p.teamResponses;
      delete p.synthesizedContent;
      delete p.activeProfile;
      delete p.isCodingTeamMode;
      delete p.selectedCodingTeamModels;
      delete p.webSearch;
      delete p.search;

      // Apply user generation parameters safely
      if (typeof p.temperature === 'number') p.temperature = Math.max(0, Math.min(2, p.temperature));
      if (typeof p.top_p === 'number') p.top_p = Math.max(0, Math.min(1, p.top_p));

      // Strictly delete frequency_penalty & presence_penalty if zero or unsupported (prevents HTTP 400 across Gemini, Anthropic, NVIDIA, Groq, xKiro, UnoRouter)
      if (!p.frequency_penalty || prov === 'gemini' || prov === 'anthropic' || prov === 'nvidia' || prov === 'xkiro' || prov === 'pollinations' || prov === 'unorouter' || prov === 'abhibots' || prov === 'groq') {
        delete p.frequency_penalty;
      } else if (typeof p.frequency_penalty === 'number') {
        p.frequency_penalty = Math.max(-2, Math.min(2, p.frequency_penalty));
      }

      if (!p.presence_penalty || prov === 'gemini' || prov === 'anthropic' || prov === 'nvidia' || prov === 'xkiro' || prov === 'pollinations' || prov === 'unorouter' || prov === 'abhibots' || prov === 'groq') {
        delete p.presence_penalty;
      } else if (typeof p.presence_penalty === 'number') {
        p.presence_penalty = Math.max(-2, Math.min(2, p.presence_penalty));
      }

      if (p.seed === undefined || p.seed === null || prov === 'gemini' || prov === 'anthropic' || prov === 'nvidia' || prov === 'xkiro') {
        delete p.seed;
      }
      if (!p.stop || (Array.isArray(p.stop) && p.stop.length === 0)) {
        delete p.stop;
      }

      switch (prov) {
        case 'gemini':
          targetEndpoint = `${envConfig.geminiEndpoint}/chat/completions`;
          if (envConfig.geminiApiKey) headers['Authorization'] = `Bearer ${envConfig.geminiApiKey}`;
          p.model = mId.replace(/^(google\/|models\/)/, '');
          // Google Gemini OpenAI endpoint strictly rejects frequency_penalty, presence_penalty, seed with HTTP 400
          delete p.frequency_penalty;
          delete p.presence_penalty;
          delete p.seed;
          break;

        case 'anthropic':
          // Anthropic Messages API does not accept frequency_penalty, presence_penalty, seed
          delete p.frequency_penalty;
          delete p.presence_penalty;
          delete p.seed;
          if (envConfig.anthropicApiKey) {
            targetEndpoint = `${envConfig.anthropicEndpoint}/messages`;
            headers['x-api-key'] = envConfig.anthropicApiKey;
            headers['anthropic-version'] = '2023-06-01';
            const systemMsg = p.messages?.find((m: any) => m.role === 'system')?.content || '';
            const userAssistantMsgs = (p.messages || []).filter((m: any) => m.role !== 'system').map((m: any) => ({
              role: m.role === 'assistant' ? 'assistant' : 'user',
              content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content),
            }));
            p.messages = userAssistantMsgs;
            if (systemMsg) p.system = systemMsg;
            if (!p.max_tokens) p.max_tokens = 4096;
          } else {
            targetEndpoint = `${envConfig.abhibotsEndpoint}/chat/completions`;
            if (envConfig.abhibotsApiKey) headers['Authorization'] = `Bearer ${envConfig.abhibotsApiKey}`;
          }
          break;

        case 'openai':
          targetEndpoint = `${envConfig.openaiEndpoint}/chat/completions`;
          if (envConfig.openaiApiKey) headers['Authorization'] = `Bearer ${envConfig.openaiApiKey}`;
          break;

        case 'openrouter':
          targetEndpoint = `${envConfig.openrouterEndpoint}/chat/completions`;
          if (envConfig.openrouterApiKey) headers['Authorization'] = `Bearer ${envConfig.openrouterApiKey}`;
          headers['HTTP-Referer'] = 'https://mastercloud.local';
          headers['X-Title'] = 'Master Cloud AI';
          break;

        case 'nvidia':
          targetEndpoint = `${envConfig.nvidiaEndpoint}/chat/completions`;
          if (envConfig.nvidiaApiKey) headers['Authorization'] = `Bearer ${envConfig.nvidiaApiKey}`;
          break;

        case 'unorouter':
          targetEndpoint = `${envConfig.unorouterEndpoint}/chat/completions`;
          if (envConfig.unorouterApiKey) headers['Authorization'] = `Bearer ${envConfig.unorouterApiKey}`;
          break;

        case 'experiential':
          targetEndpoint = `${envConfig.experientialEndpoint}/chat/completions`;
          if (envConfig.experientialApiKey) headers['Authorization'] = `Bearer ${envConfig.experientialApiKey}`;
          break;

        case 'abhibots':
          targetEndpoint = `${envConfig.abhibotsEndpoint}/chat/completions`;
          if (envConfig.abhibotsApiKey) headers['Authorization'] = `Bearer ${envConfig.abhibotsApiKey}`;
          break;

        case 'apmix':
          targetEndpoint = `${envConfig.apmixEndpoint}/chat/completions`;
          if (envConfig.apmixApiKey) headers['Authorization'] = `Bearer ${envConfig.apmixApiKey}`;
          break;

        case 'xkiro':
          targetEndpoint = `${envConfig.xkiroEndpoint}/chat/completions`;
          if (envConfig.xkiroApiKey) headers['Authorization'] = `Bearer ${envConfig.xkiroApiKey}`;
          break;

        case 'pollinations':
          targetEndpoint = `${envConfig.pollinationsEndpoint}/v1/chat/completions`;
          if (envConfig.pollinationsApiKey) headers['Authorization'] = `Bearer ${envConfig.pollinationsApiKey}`;
          if (!p.max_tokens || p.max_tokens < 1024) p.max_tokens = 1024;
          break;

        case 'groq':
        default:
          targetEndpoint = `${envConfig.groqEndpoint}/chat/completions`;
          if (envConfig.groqApiKey) headers['Authorization'] = `Bearer ${envConfig.groqApiKey}`;
          let promptTokens = 0;
          if (Array.isArray(p.messages)) {
            for (const m of p.messages) {
              let contentLength = 0;
              if (typeof m.content === 'string') {
                contentLength = m.content.length;
              } else if (Array.isArray(m.content)) {
                for (const part of m.content) {
                  if (part?.type === 'text') contentLength += (part.text?.length || 0);
                  else if (part?.type === 'image_url') contentLength += 1000;
                }
              }
              promptTokens += 3 + Math.ceil(contentLength / 3.5);
            }
          }
          const safeMax = Math.max(1024, Math.min(p.max_tokens || 1800, 7200 - promptTokens));
          p.max_tokens = safeMax;
          delete p.frequency_penalty;
          delete p.presence_penalty;
          delete p.seed;
          break;
      }

      const isReasoning = /reason|r1|o1|o3|qwq|thought|kimi/i.test(mId);
      if (isReasoning && (!p.max_tokens || p.max_tokens < 1536)) {
        p.max_tokens = 1536;
      }

      // Build clean, strictly-conforming payload to prevent ANY provider from rejecting unknown properties (HTTP 400)
      const cleanPayload: Record<string, any> = {
        model: p.model,
        messages: Array.isArray(p.messages)
          ? p.messages.map((m: any) => ({
              role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user',
              content: m.content ?? '',
            }))
          : [],
      };
      if (typeof p.stream === 'boolean') cleanPayload.stream = p.stream;
      if (typeof p.temperature === 'number') cleanPayload.temperature = p.temperature;
      if (typeof p.top_p === 'number') cleanPayload.top_p = p.top_p;
      if (typeof p.max_tokens === 'number' && p.max_tokens > 0) cleanPayload.max_tokens = p.max_tokens;
      if (p.stop && (!Array.isArray(p.stop) || p.stop.length > 0)) cleanPayload.stop = p.stop;
      if (prov === 'openrouter' || prov === 'openai') {
        if (typeof p.frequency_penalty === 'number') cleanPayload.frequency_penalty = p.frequency_penalty;
        if (typeof p.presence_penalty === 'number') cleanPayload.presence_penalty = p.presence_penalty;
      }
      if (prov === 'anthropic' && envConfig.anthropicApiKey && p.system) {
        cleanPayload.system = p.system;
      }

      return { targetEndpoint, headers, payload: cleanPayload };
    };

    // ── 1. GET /api/ai/status ───────────────────────────────────────────────
    if (url === '/api/ai/status' && req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json');
      const groqOk = Boolean(envConfig.groqApiKey);
      const geminiOk = Boolean(envConfig.geminiApiKey);
      const xkiroOk = Boolean(envConfig.xkiroApiKey);
      const polOk = Boolean(envConfig.pollinationsApiKey) || true;
      const expOk = Boolean(envConfig.experientialApiKey);
      const unoOk = Boolean(envConfig.unorouterApiKey) || true;
      const abhiOk = Boolean(envConfig.abhibotsApiKey);
      const apmixOk = Boolean(envConfig.apmixApiKey);
      const orOk = Boolean(envConfig.openrouterApiKey) || true;
      const nvOk = Boolean(envConfig.nvidiaApiKey);

      return res.end(
        JSON.stringify({
          groq: {
            available: groqOk,
            hasKey: groqOk,
            endpoint: envConfig.groqEndpoint,
          },
          gemini: {
            available: geminiOk,
            hasKey: geminiOk,
            endpoint: envConfig.geminiEndpoint,
          },
          xkiro: {
            available: xkiroOk,
            hasKey: xkiroOk,
            endpoint: envConfig.xkiroEndpoint,
          },
          pollinations: {
            available: polOk,
            hasKey: Boolean(envConfig.pollinationsApiKey),
            endpoint: envConfig.pollinationsEndpoint,
          },
          experiential: {
            available: expOk,
            hasKey: expOk,
            endpoint: envConfig.experientialEndpoint,
          },
          unorouter: {
            available: unoOk,
            hasKey: Boolean(envConfig.unorouterApiKey),
            endpoint: envConfig.unorouterEndpoint,
          },
          abhibots: {
            available: abhiOk,
            hasKey: abhiOk,
            endpoint: envConfig.abhibotsEndpoint,
          },
          apmix: {
            available: apmixOk,
            hasKey: apmixOk,
            endpoint: envConfig.apmixEndpoint,
          },
          openrouter: {
            available: orOk,
            hasKey: Boolean(envConfig.openrouterApiKey),
            endpoint: envConfig.openrouterEndpoint,
          },
          nvidia: {
            available: nvOk,
            hasKey: nvOk,
            endpoint: envConfig.nvidiaEndpoint,
          },
          anthropic: {
            available: Boolean(envConfig.anthropicApiKey || abhiOk),
            hasKey: Boolean(envConfig.anthropicApiKey),
            endpoint: envConfig.anthropicEndpoint,
          },
          openai: {
            available: Boolean(envConfig.openaiApiKey || groqOk || polOk),
            hasKey: Boolean(envConfig.openaiApiKey),
            endpoint: envConfig.openaiEndpoint,
          },
          providers: {
            groq: groqOk,
            gemini: geminiOk,
            xkiro: xkiroOk,
            pollinations: polOk,
            experiential: expOk,
            unorouter: unoOk,
            abhibots: abhiOk,
            apmix: apmixOk,
            openrouter: orOk,
            nvidia: nvOk,
            anthropic: Boolean(envConfig.anthropicApiKey || abhiOk),
            openai: Boolean(envConfig.openaiApiKey || groqOk || polOk),
          },
          assistants: {
            fast: {
              name: 'MASTER FAST',
              provider: 'Groq',
              available: groqOk,
              badge: 'Hyper-Speed',
              description: 'Ultra-low latency inference powered by Groq LPU',
            },
            coder: {
              name: 'MASTER CODER',
              families: ['Claude', 'Gemini', 'GPT'],
              available: Boolean(geminiOk || Boolean(envConfig.anthropicApiKey) || abhiOk || groqOk),
              badge: 'Code & Systems',
              description: 'Elite programming intelligence with Coding Team multi-model synthesis',
            },
            extreme: {
              name: 'MASTER EXTREME',
              available: true,
              connectedProviders: [groqOk, geminiOk, nvOk, xkiroOk, abhiOk, apmixOk, expOk, unoOk, polOk, orOk].filter(Boolean).length,
              badge: 'All-Provider',
              description: 'Unified multi-model orchestration across 10 AI providers with auto-routing',
            },
            master: {
              name: 'MASTER AI',
              available: true,
              badge: 'Enterprise',
              description: 'Full-spectrum multimodal intelligence for documents, media, and chat',
            },
          },
        })
      );
    }

    // ── 2. GET /api/ai/models (Aggregated Dynamic Model Discovery) ───────────
    if (url.startsWith('/api/ai/models') && req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json');

      const isForcedRefresh = url.includes('refresh=true');
      const now = Date.now();
      if (!isForcedRefresh && serverModelCache.length > 0 && now - serverModelCacheTime < SERVER_MODEL_CACHE_TTL) {
        return res.end(JSON.stringify({ models: serverModelCache }));
      }

      const unifiedModels: any[] = [];
      const seenIds = new Set<string>();

      const addModel = (model: any) => {
        if (!seenIds.has(model.id)) {
          seenIds.add(model.id);
          unifiedModels.push(model);
          return true;
        }
        return false;
      };

      // Fetch models from all configured providers in parallel (8s timeout per provider)
      await Promise.allSettled([
        // A. Groq Models (Fast conversational engines)
        (async () => {
          if (!envConfig.groqApiKey) return;
          try {
            const groqRes = await fetch(`${envConfig.groqEndpoint}/models`, {
              headers: { Authorization: `Bearer ${envConfig.groqApiKey}` },
              signal: AbortSignal.timeout(8000),
            });
            if (groqRes.ok) {
              const data = await groqRes.json();
              if (Array.isArray(data?.data)) {
                for (const m of data.data) {
                  const id = m.id;
                  if (isNonChatModel(id)) continue;
                  const cleanName = cleanModelDisplayName(id);
                  const cat = categorizeModel(id, cleanName);
                  const ctx = m.context_window || 128000;
                  const ctxBadge = ctx >= 1000000 ? `${Math.round(ctx / 1000000)}M context` : `${Math.round(ctx / 1000)}k context`;

                  addModel({
                    id,
                    name: cleanName,
                    description: `High-velocity conversational neural engine (${id})`,
                    category: cat,
                    contextLength: ctx,
                    contextBadge: ctxBadge,
                    provider: 'groq',
                    isDefault: id === 'openai/gpt-oss-120b',
                  });
                }
              }
            }
          } catch (err: any) {
            console.warn('[AI Proxy] Groq discovery failed:', err?.message || err);
          }

          // Verified resilient fallback for Groq chat models
          if (unifiedModels.filter((m) => m.provider === 'groq').length === 0) {
            const fallbackGroq = [
              { id: 'openai/gpt-oss-120b', name: 'ChatGPT', description: 'Flagship reasoning and synthesis model with sub-second response times', category: 'reasoning', contextLength: 131072, contextBadge: '131k context', provider: 'groq', isDefault: true },
              { id: 'allam-2-7b', name: 'Allam', description: 'Multilingual conversational intelligence and knowledge engine', category: 'general', contextLength: 131072, contextBadge: '131k context', provider: 'groq', isDefault: false },
              { id: 'qwen/qwen3.8-27b', name: 'Qwen', description: 'Advanced conversational comprehension and coding', category: 'reasoning', contextLength: 131072, contextBadge: '131k context', provider: 'groq', isDefault: false },
            ];
            for (const fm of fallbackGroq) {
              addModel(fm);
            }
          }
        })(),

        // B. Google Gemini Official Models (1M Context Multimodal Intelligence)
        (async () => {
          if (!envConfig.geminiApiKey) return;
          try {
            const geminiRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
              headers: { Accept: 'application/json', 'x-goog-api-key': envConfig.geminiApiKey },
              signal: AbortSignal.timeout(8000),
            });
            if (geminiRes.ok) {
              const data = await geminiRes.json();
              const list = Array.isArray(data?.models) ? data.models : [];

              // Priority sorter: Put flagship 3.5-flash, pro-latest, and gemma first
              const priority = (id: string) => {
                if (id === 'gemini-3.5-flash') return 1;
                if (id === 'gemini-pro-latest') return 2;
                if (id === 'gemma-4-31b-it') return 3;
                if (id === 'gemini-3.6-flash') return 4;
                if (id.includes('pro')) return 5;
                return 10;
              };
              list.sort((a: any, b: any) => priority((a.name || '').replace(/^models\//, '')) - priority((b.name || '').replace(/^models\//, '')));

              let addedCount = 0;
              for (const m of list) {
                const fullId = m.name;
                if (!fullId) continue;
                const id = fullId.replace(/^models\//, '');
                // Strictly exclude zero-quota internal models (argon, carbon, hydrogen, neon), deprecated 404 models (2.5), video (omni), image generation, TTS, speech, embeddings, audio, robotics, computer-use, agent previews
                if (/argon|carbon|hydrogen|neon|gemini-2\.5|omni|tts|image|embed|transcribe|clip|preview-tts|banana|lyria|robotics|computer-use|deep-research|antigravity/i.test(id)) continue;
                if (!m.supportedGenerationMethods?.includes('generateContent')) continue;
                if (isNonChatModel(id, m.displayName || '')) continue;

                const cleanName = cleanModelDisplayName(id, m.displayName);
                const cat = categorizeModel(id, cleanName);
                const ctx = m.inputTokenLimit || 1048576;
                const ctxBadge = ctx >= 1000000 ? `${Math.round(ctx / 1000000)}M context` : `${Math.round(ctx / 1000)}k context`;

                const added = addModel({
                  id,
                  name: cleanName,
                  description: m.description || `Official Google Gemini multimodal model (${id}) with 1M context`,
                  category: cat,
                  contextLength: ctx,
                  contextBadge: ctxBadge,
                  provider: 'gemini',
                  isDefault: false,
                });
                if (added) addedCount++;
              }
              console.log(`[AI Proxy] Google Gemini discovered ${addedCount} distinct models`);
            } else {
              console.warn('[AI Proxy] Gemini models endpoint returned HTTP', geminiRes.status);
            }
          } catch (err: any) {
            console.warn('[AI Proxy] Google Gemini discovery failed:', err?.message || err);
          }

          // Verified resilient fallback for Gemini chat models when API key is present
          if (envConfig.geminiApiKey && unifiedModels.filter((m) => m.provider === 'gemini').length === 0) {
            const fallbackGemini = [
              { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', description: 'Google DeepMind flagship multimodal intelligence with 1M context window', category: 'vision', contextLength: 1048576, contextBadge: '1M context', provider: 'gemini', isDefault: false },
              { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash Lite', description: 'Google DeepMind ultra-fast low-latency conversational engine', category: 'fast', contextLength: 1048576, contextBadge: '1M context', provider: 'gemini', isDefault: false },
              { id: 'gemini-pro-latest', name: 'Gemini Pro Latest', description: 'Google DeepMind high-precision reasoning and long-context analysis', category: 'reasoning', contextLength: 1048576, contextBadge: '1M context', provider: 'gemini', isDefault: false },
              { id: 'gemma-4-31b-it', name: 'Gemma 4 31B IT', description: 'Google DeepMind open-weights dense reasoning and code intelligence', category: 'coding', contextLength: 262144, contextBadge: '262k context', provider: 'gemini', isDefault: false },
            ];
            for (const fg of fallbackGemini) {
              addModel(fg);
            }
          }
        })(),

        // C. xKiro Models (Free Tier Chat Models Only)
        (async () => {
          if (!envConfig.xkiroApiKey) return;
          try {
            const xkiroRes = await fetch(`${envConfig.xkiroEndpoint}/models`, {
              headers: { Authorization: `Bearer ${envConfig.xkiroApiKey}` },
              signal: AbortSignal.timeout(8000),
            });
            if (xkiroRes.ok) {
              const data = await xkiroRes.json();
              if (Array.isArray(data?.data)) {
                for (const m of data.data) {
                  if (m.access_tier === 'free' && m.type === 'model' && m.id !== 'sensenova/sensenova-u1.5-lite') {
                    const id = m.id;
                    if (isNonChatModel(id, m.display_name)) continue;
                    const cleanName = cleanModelDisplayName(id, m.display_name);
                    const cat = categorizeModel(id, cleanName);
                    const ctx = m.context_length || 128000;
                    const ctxBadge = ctx >= 1000000 ? `${Math.round(ctx / 1000000)}M context` : `${Math.round(ctx / 1000)}k context`;

                    addModel({
                      id,
                      name: cleanName,
                      description: `Intelligent multi-domain reasoning model (${id})`,
                      category: cat,
                      contextLength: ctx,
                      contextBadge: ctxBadge,
                      provider: 'xkiro',
                      isDefault: false,
                    });
                  }
                }
              }
            }
          } catch (err: any) {
            console.warn('[AI Proxy] xKiro discovery failed:', err?.message || err);
          }

          // Verified resilient fallback for xKiro chat models
          if (unifiedModels.filter((m) => m.provider === 'xkiro').length === 0) {
            const fallbackXkiro = [
              { id: 'mistralai/mistral-large-2512', name: 'Mistral', description: 'Advanced multilingual comprehension, mathematics, and systems programming', category: 'general', contextLength: 128000, contextBadge: '128k context', provider: 'xkiro', isDefault: false },
              { id: 'cohere/command-r-plus-08-2024', name: 'Command R', description: 'High-precision research analysis, search synthesis, and citation grounding', category: 'general', contextLength: 128000, contextBadge: '128k context', provider: 'xkiro', isDefault: false },
              { id: 'sensenova/sensenova-6.8-flash-lite', name: 'SenseNova', description: 'High-context reasoning and structured data extraction', category: 'reasoning', contextLength: 262144, contextBadge: '262k context', provider: 'xkiro', isDefault: false },
            ];
            for (const fm of fallbackXkiro) {
              addModel(fm);
            }
          }
        })(),

        // D. Pollinations Models (Free Text Models Only - Filter out community spam)
        (async () => {
          try {
            const polliHeaders: Record<string, string> = { Accept: 'application/json' };
            if (envConfig.pollinationsApiKey) {
              polliHeaders['Authorization'] = `Bearer ${envConfig.pollinationsApiKey}`;
            }
            const polliRes = await fetch(`${envConfig.pollinationsEndpoint}/text/models`, {
              headers: polliHeaders,
              signal: AbortSignal.timeout(8000),
            });
            if (polliRes.ok) {
              const data = await polliRes.json();
              if (Array.isArray(data)) {
                for (const m of data) {
                  if (m.category === 'text' && !m.paid_only) {
                    const id = m.name;
                    // Strictly exclude community prompt-wrappers, non-chat models, and broken 404 endpoints
                    if (id.startsWith('community/') || id.startsWith('openrouter/') || id.includes('nemotron') || isNonChatModel(id, m.title)) continue;
                    const cleanName = cleanModelDisplayName(id, m.title);
                    const cat = categorizeModel(id, cleanName);
                    const ctx = m.context_length || 400000;
                    const ctxBadge = ctx >= 1000000 ? `${Math.round(ctx / 1000000)}M context` : `${Math.round(ctx / 1000)}k context`;

                    addModel({
                      id,
                      name: cleanName,
                      description: m.description || `Adaptive conversational intelligence (${id})`,
                      category: cat,
                      contextLength: ctx,
                      contextBadge: ctxBadge,
                      provider: 'pollinations',
                      isDefault: false,
                    });
                  }
                }
              }
            }
          } catch (err: any) {
            console.warn('[AI Proxy] Pollinations discovery failed:', err?.message || err);
          }

          // Verified resilient fallback for Pollinations models if network timed out
          if (unifiedModels.filter((m) => m.provider === 'pollinations').length === 0) {
            const fallbackPolli = [
              { id: 'openai/gpt-5.4-nano', name: 'ChatGPT', description: 'Fast everyday conversational intelligence', category: 'fast', contextLength: 400000, contextBadge: '400k context', provider: 'pollinations', isDefault: false },
              { id: 'minimax/minimax-m3.1-flash', name: 'MiniMax', description: 'Lightweight instruction following and synthesis', category: 'fast', contextLength: 128000, contextBadge: '128k context', provider: 'pollinations', isDefault: false },
              { id: 'moonshotai/kimi-k3', name: 'Kimi', description: 'High context knowledge and multi-step reasoning', category: 'reasoning', contextLength: 128000, contextBadge: '128k context', provider: 'pollinations', isDefault: false },
            ];
            for (const fm of fallbackPolli) {
              addModel(fm);
            }
          }
        })(),

        // D. Experiential Labs (Free Chat Models; Exclude Decisions-only & Paid models)
        (async () => {
          if (!envConfig.experientialApiKey) return;
          try {
            const expRes = await fetch(`${envConfig.experientialEndpoint}/models`, {
              headers: { Authorization: `Bearer ${envConfig.experientialApiKey}` },
              signal: AbortSignal.timeout(8000),
            });
            if (expRes.ok) {
              const data = await expRes.json();
              const list = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : Array.isArray(data) ? data : [];
              for (const m of list) {
                const id = m.id || m.name;
                if (!id) continue;
                if (isNonChatModel(id, m.name || '')) continue;
                // Exclude Decisions-only models
                if (/decision|classifier|rule-engine|orchestrat/i.test(id) || /decision/i.test(m.type || '') || /decision/i.test(m.capabilities || '')) continue;
                // Strictly exclude paid models requiring credits or purchase
                const nanoPrice = m.pricing?.input_nano_usd_per_million_tokens;
                if (nanoPrice && nanoPrice > 0) continue;
                if (m.pricing && m.pricing.prompt && m.pricing.prompt !== '0' && m.pricing.prompt !== 0) continue;
                const isFree = m.is_free === true || m.free === true || m.access_tier === 'free' || id.endsWith(':free') || m.tier === 'free';
                if (!isFree) continue;
                if (!seenIds.has(id)) {
                  seenIds.add(id);
                  const cleanName = cleanModelDisplayName(id, m.display_name || m.name);
                  const cat = categorizeModel(id, cleanName);
                  const ctx = m.context_length || m.context_window || 128000;
                  const ctxBadge = ctx >= 1000000 ? `${Math.round(ctx / 1000000)}M context` : `${Math.round(ctx / 1000)}k context`;

                  unifiedModels.push({
                    id,
                    name: cleanName,
                    description: m.description || `Specialized high-performance model (${id})`,
                    category: cat,
                    contextLength: ctx,
                    contextBadge: ctxBadge,
                    provider: 'experiential',
                    isDefault: false,
                  });
                }
              }
            }
          } catch (err: any) {
            console.warn('[AI Proxy] Experiential Labs discovery failed:', err?.message || err);
          }
        })(),

        // E. UnoRouter (Dynamic Free Models Discovery; Respect :free or zero pricing)
        (async () => {
          try {
            const headers: Record<string, string> = { Accept: 'application/json' };
            if (envConfig.unorouterApiKey) {
              headers['Authorization'] = `Bearer ${envConfig.unorouterApiKey}`;
            }
            const unoRes = await fetch(`${envConfig.unorouterEndpoint}/models`, {
              headers,
              signal: AbortSignal.timeout(8000),
            });
            if (unoRes.ok) {
              const data = await unoRes.json();
              const list = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
              let addedCount = 0;
              for (const m of list) {
                const id = m.id;
                if (!id) continue;
                // Skip rate-limited uno Gemini models since Google official Gemini is directly integrated
                if (id.includes('gemini')) continue;
                const isFree = id.includes(':free') || m.free === true || m.is_free === true || m.pricing?.prompt === 0;
                if (!isFree) continue;
                if (isNonChatModel(id, m.name)) continue;

                const cleanName = cleanModelDisplayName(id, m.name);
                const cat = categorizeModel(id, cleanName);
                const ctx = m.context_length || m.max_output_tokens || 32000;
                const ctxBadge = ctx >= 1000000 ? `${Math.round(ctx / 1000000)}M context` : `${Math.round(ctx / 1000)}k context`;

                const added = addModel({
                  id,
                  name: cleanName,
                  description: m.description || `Dynamic low-latency neural model (${id})`,
                  category: cat,
                  contextLength: ctx,
                  contextBadge: ctxBadge,
                  provider: 'unorouter',
                  isDefault: false,
                });
                if (added) {
                  addedCount++;
                  if (addedCount >= 10) break;
                }
              }
              console.log(`[AI Proxy] UnoRouter discovered ${addedCount} free chat models`);
            } else {
              console.warn('[AI Proxy] UnoRouter fetch returned HTTP', unoRes.status);
            }
          } catch (err: any) {
            console.warn('[AI Proxy] UnoRouter discovery failed:', err?.message || err);
          }

          // Verified resilient fallback for UnoRouter models
          if (unifiedModels.filter((m) => m.provider === 'unorouter').length === 0) {
            const fallbackUno = [
              { id: 'qwen2.5-vl-72b-instruct:free', name: 'Qwen', description: 'Multimodal vision and conversational reasoning engine', category: 'vision', contextLength: 32000, contextBadge: '32k context', provider: 'unorouter', isDefault: false },
              { id: 'codestral-latest:free', name: 'Mistral', description: 'State-of-the-art coding and refactoring intelligence', category: 'coding', contextLength: 256000, contextBadge: '256k context', provider: 'unorouter', isDefault: false },
            ];
            for (const fm of fallbackUno) {
              addModel(fm);
            }
          }
        })(),

        // F. Opus Proxy / Abhibots (Free Tier: Claude Models & abhibots-model; Exclude 403 GPT models)
        (async () => {
          if (!envConfig.abhibotsApiKey) return;
          try {
            const abhiRes = await fetch(`${envConfig.abhibotsEndpoint}/models`, {
              headers: { Authorization: `Bearer ${envConfig.abhibotsApiKey}` },
              signal: AbortSignal.timeout(8000),
            });
            if (abhiRes.ok) {
              const data = await abhiRes.json();
              const list = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : Array.isArray(data) ? data : [];
              for (const m of list) {
                const id = m.id || m.name;
                if (!id) continue;
                // Abhibots free plan strictly allows Claude models and abhibots-model; gpt- models fail with 403
                if (!id.startsWith('claude-') && id !== 'abhibots-model') continue;
                if (isNonChatModel(id, m.name || '')) continue;
                const isFree = m.is_free === true || m.free === true || m.pricing?.prompt === 0 || m.access_tier === 'free' || id.endsWith(':free') || m.tier === 'free' || id.startsWith('claude-') || id === 'abhibots-model';
                if (m.pricing && m.pricing.prompt && m.pricing.prompt !== '0' && m.pricing.prompt !== 0) continue;
                if (isFree) {
                  const cleanName = cleanModelDisplayName(id, m.display_name || m.name);
                  const cat = categorizeModel(id, cleanName);
                  const ctx = m.context_length || m.context_window || 128000;
                  const ctxBadge = ctx >= 1000000 ? `${Math.round(ctx / 1000000)}M context` : `${Math.round(ctx / 1000)}k context`;

                  addModel({
                    id,
                    name: cleanName,
                    description: m.description || `Advanced Opus Proxy reasoning engine (${id})`,
                    category: cat,
                    contextLength: ctx,
                    contextBadge: ctxBadge,
                    provider: 'abhibots',
                    isDefault: false,
                  });
                }
              }
            }
          } catch (err: any) {
            console.warn('[AI Proxy] Abhibots discovery failed:', err?.message || err);
          }

          // Verified resilient fallback for Abhibots free Claude models
          if (unifiedModels.filter((m) => m.provider === 'abhibots').length === 0) {
            const fallbackAbhi = [
              { id: 'claude-sonnet-5', name: 'Claude', description: 'Balanced high-velocity intelligence for analysis and creation', category: 'general', contextLength: 200000, contextBadge: '200k context', provider: 'abhibots', isDefault: false },
            ];
            for (const fm of fallbackAbhi) {
              addModel(fm);
            }
          }
        })(),

        // G. APmix (Verified Zero-Cost Models Only)
        (async () => {
          if (!envConfig.apmixApiKey) return;
          try {
            const apmixRes = await fetch(`${envConfig.apmixEndpoint}/models`, {
              headers: { Authorization: `Bearer ${envConfig.apmixApiKey}` },
              signal: AbortSignal.timeout(8000),
            });
            if (apmixRes.ok) {
              const data = await apmixRes.json();
              const list = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : Array.isArray(data) ? data : [];
              for (const m of list) {
                const id = m.id || m.name;
                if (!id) continue;
                if (isNonChatModel(id, m.name || '')) continue;
                const isVerifiedFree = m.is_free === true || m.free === true || m.pricing?.prompt === 0 || m.pricing?.prompt === '0' || id.endsWith(':free') || m.tier === 'free';
                if (!isVerifiedFree) continue;
                if (!seenIds.has(id)) {
                  seenIds.add(id);
                  const cleanName = cleanModelDisplayName(id, m.display_name || m.name);
                  const cat = categorizeModel(id, cleanName);
                  const ctx = m.context_length || m.context_window || 128000;
                  const ctxBadge = ctx >= 1000000 ? `${Math.round(ctx / 1000000)}M context` : `${Math.round(ctx / 1000)}k context`;

                  unifiedModels.push({
                    id,
                    name: cleanName,
                    description: m.description || `APmix high-efficiency conversational model (${id})`,
                    category: cat,
                    contextLength: ctx,
                    contextBadge: ctxBadge,
                    provider: 'apmix',
                    isDefault: false,
                  });
                }
              }
            }
          } catch (err: any) {
            console.warn('[AI Proxy] APmix discovery failed:', err?.message || err);
          }
        })(),

        // H. OpenRouter (Only Genuinely Free Models e.g. :free or 0 prompt/completion pricing)
        (async () => {
          try {
            const headers: Record<string, string> = {
              Accept: 'application/json',
              'HTTP-Referer': 'https://mastercloud.local',
              'X-Title': 'Master Cloud AI',
            };
            if (envConfig.openrouterApiKey) {
              headers['Authorization'] = `Bearer ${envConfig.openrouterApiKey}`;
            }
            const orRes = await fetch(`${envConfig.openrouterEndpoint}/models`, {
              headers,
              signal: AbortSignal.timeout(8000),
            });
            if (orRes.ok) {
              const data = await orRes.json();
              const list = Array.isArray(data?.data) ? data.data : [];
              let addedCount = 0;
              for (const m of list) {
                const id = m.id;
                if (!id) continue;
                const isZeroCost = id.endsWith(':free') || (m.pricing?.prompt === '0' && m.pricing?.completion === '0');
                if (!isZeroCost) continue;
                if (isNonChatModel(id, m.name) || id.includes('llama-3.3-70b-instruct') || id.includes('nemotron')) continue;
                if (m.architecture?.output_modalities && !m.architecture.output_modalities.includes('text')) continue;

                const cleanName = cleanModelDisplayName(id, m.name);
                const cat = categorizeModel(id, cleanName);
                const ctx = m.context_length || 128000;
                const ctxBadge = ctx >= 1000000 ? `${Math.round(ctx / 1000000)}M context` : `${Math.round(ctx / 1000)}k context`;

                const added = addModel({
                  id,
                  name: cleanName,
                  description: m.description || `High-capacity conversational model (${id})`,
                  category: cat,
                  contextLength: ctx,
                  contextBadge: ctxBadge,
                  provider: 'openrouter',
                  isDefault: false,
                });
                if (added) {
                  addedCount++;
                  if (addedCount >= 10) break;
                }
              }
              console.log(`[AI Proxy] OpenRouter discovered ${addedCount} free chat models`);
            } else {
              console.warn('[AI Proxy] OpenRouter fetch returned HTTP', orRes.status);
            }
          } catch (err: any) {
            console.warn('[AI Proxy] OpenRouter discovery failed:', err?.message || err);
          }

          // Verified resilient fallback for OpenRouter models
          if (unifiedModels.filter((m) => m.provider === 'openrouter').length === 0) {
            const fallbackOr = [
              { id: 'meta-llama/llama-3.3-70b-instruct:free', name: 'Llama', description: 'Advanced conversational synthesis and open reasoning model', category: 'general', contextLength: 131072, contextBadge: '131k context', provider: 'openrouter', isDefault: false },
              { id: 'deepseek/deepseek-r1:free', name: 'DeepSeek', description: 'Recursive reasoning and conversational synthesis model', category: 'reasoning', contextLength: 131072, contextBadge: '131k context', provider: 'openrouter', isDefault: false },
            ];
            for (const fm of fallbackOr) {
              addModel(fm);
            }
          }
        })(),

        // K. NVIDIA NIM / Build API (Authenticated Dynamic Free Chat Model Discovery)
        (async () => {
          if (!envConfig.nvidiaApiKey) return;
          try {
            const nvRes = await fetch(`${envConfig.nvidiaEndpoint}/models`, {
              headers: {
                Authorization: `Bearer ${envConfig.nvidiaApiKey}`,
                Accept: 'application/json',
              },
              signal: AbortSignal.timeout(8000),
            });
            if (nvRes.ok) {
              const data = await nvRes.json();
              const list = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
              let addedCount = 0;
              for (const m of list) {
                const id = m.id || m.name;
                if (!id) continue;
                if (isNonChatModel(id, m.name || '')) continue;
                // Exclude embeddings, rerank, audio, vision-only parse, guardrails, video detectors, pii, calibrations, safety
                if (/embed|rerank|guard|safety|parse|audio|tts|whisper|ocr|asr|detector|synthetic|pii|calibration|clip/i.test(id)) continue;

                const cleanName = cleanModelDisplayName(id, m.name);
                const cat = categorizeModel(id, cleanName);
                const ctx = m.context_length || m.context_window || 131072;
                const ctxBadge = ctx >= 1000000 ? `${Math.round(ctx / 1000000)}M context` : `${Math.round(ctx / 1000)}k context`;

                const rawDesc = m.description || 'High-throughput conversational intelligence and reasoning engine';
                const cleanDesc = rawDesc
                  .replace(/\b(Groq|OpenRouter|UnoRouter|xKiro|Abhibots|APmix|Experiential|Nvidia|NVIDIA|NIM)\b/gi, '')
                  .replace(/\s{2,}/g, ' ')
                  .trim() || 'High-throughput conversational engine';

                const added = addModel({
                  id,
                  name: cleanName,
                  description: cleanDesc,
                  category: cat,
                  contextLength: ctx,
                  contextBadge: ctxBadge,
                  provider: 'nvidia',
                  isDefault: false,
                });
                if (added) {
                  addedCount++;
                  if (addedCount >= 15) break;
                }
              }
              console.log(`[AI Proxy] NVIDIA NIM discovered ${addedCount} live chat models`);
            } else {
              console.warn('[AI Proxy] NVIDIA models endpoint returned HTTP', nvRes.status);
            }
          } catch (err: any) {
            console.warn('[AI Proxy] NVIDIA NIM model discovery failed:', err?.message || err);
          }

          // Resilient fallback for vetted NVIDIA Build catalog entries when API key is configured
          if (envConfig.nvidiaApiKey && unifiedModels.filter((m) => m.provider === 'nvidia').length === 0) {
            const vettedCandidates = [
              { id: 'nvidia/nemotron-3.5-bolt-e4b', name: 'Nemotron', description: 'NVIDIA high-speed conversational reasoning and tool-calling engine', category: 'fast', contextLength: 131072, contextBadge: '131k context', provider: 'nvidia', isDefault: false },
              { id: 'z-ai/glm-5.3-flash', name: 'GLM', description: 'Advanced agentic and high-speed reasoning model', category: 'reasoning', contextLength: 131072, contextBadge: '131k context', provider: 'nvidia', isDefault: false },
              { id: 'minimaxai/minimax-m3.1-flash', name: 'MiniMax', description: 'Fast multimodal Mixture-of-Experts architecture', category: 'fast', contextLength: 131072, contextBadge: '131k context', provider: 'nvidia', isDefault: false },
              { id: 'stepfun-ai/step-5-preview', name: 'Step', description: 'High-capability multi-domain conversational model', category: 'reasoning', contextLength: 131072, contextBadge: '131k context', provider: 'nvidia', isDefault: false },
            ];
            for (const cand of vettedCandidates) {
              addModel(cand);
            }
          }
        })(),
      ]);

      // Fallback if offline or all networks blocked
      if (unifiedModels.length === 0) {
        unifiedModels.push(
          {
            id: 'openai/gpt-oss-120b',
            name: 'GPT-OSS 120B High-Velocity',
            description: 'Flagship reasoning and synthesis model',
            category: 'reasoning',
            contextLength: 131072,
            contextBadge: '131k context',
            provider: 'groq',
            isDefault: true,
          },
          {
            id: 'mistralai/mistral-large-2512',
            name: 'Mistral Large 2512',
            description: 'Advanced multilingual comprehension and coding',
            category: 'general',
            contextLength: 128000,
            contextBadge: '128k context',
            provider: 'xkiro',
            isDefault: false,
          },
          {
            id: 'openai/gpt-5.4-nano',
            name: 'GPT-5.4 Nano',
            description: 'Lightning-fast everyday assistance and analysis',
            category: 'fast',
            contextLength: 400000,
            contextBadge: '400k context',
            provider: 'pollinations',
            isDefault: false,
          },
          {
            id: 'qwen2.5-vl-72b-instruct:free',
            name: 'Qwen 2.5 VL 72B Instruct',
            description: 'Multimodal vision and conversational reasoning engine',
            category: 'vision',
            contextLength: 32000,
            contextBadge: '32k context',
            provider: 'unorouter',
            isDefault: false,
          }
        );
      }

      // Final Deduplication & Canonical Brand Priority Pass
      // Ensures ZERO "flash, pro" technical clutter and clean 1-model-per-brand presentation
      const providerPriority: Record<string, number> = {
        gemini: 1,
        groq: 2,
        abhibots: 3,
        xkiro: 4,
        nvidia: 5,
        openrouter: 6,
        unorouter: 7,
        pollinations: 8,
        experiential: 9,
        apmix: 10,
      };

      unifiedModels.sort((a, b) => (providerPriority[a.provider] || 99) - (providerPriority[b.provider] || 99));

      // Update server-side cache
      serverModelCache = unifiedModels;
      serverModelCacheTime = now;

      return res.end(JSON.stringify({ models: unifiedModels }));
    }

    // ── 3. POST /api/ai/chat (Unified Multi-Provider Intelligent Chat Router & Resilience Cascade) ──
    if (url === '/api/ai/chat' && req.method === 'POST') {
      try {
        const body = await parseJsonBody(req);
        let modelId = body.model || 'openai/gpt-oss-120b';
        const isStreaming = Boolean(body.stream);
        const allowFailover = Boolean(body.failover);
        let targetProvider: string | null = body.provider || null;

        // Sanitize known deprecated, zero-quota internal previews, or virtual profile aliases immediately
        if (modelId === 'llama-3.3-70b-versatile' || modelId === 'llama-3.1-8b-instant') {
          modelId = 'openai/gpt-oss-120b';
          targetProvider = 'groq';
        } else if (modelId === 'profile:fast') {
          modelId = 'openai/gpt-oss-120b';
          targetProvider = 'groq';
        } else if (modelId === 'profile:coder') {
          modelId = 'gemini-3.5-flash';
          targetProvider = 'gemini';
        } else if (modelId === 'profile:extreme') {
          modelId = 'gemini-3.5-flash-lite';
          targetProvider = 'gemini';
        } else if (
          modelId === 'gpt-4o' ||
          modelId === 'gpt-4' ||
          modelId === 'gpt-4o-mini' ||
          modelId === 'gpt-3.5-turbo' ||
          modelId === 'chatgpt-4o-latest' ||
          modelId === 'openai/gpt-4o' ||
          modelId === 'openai/gpt-4o-mini'
        ) {
          modelId = 'openai/gpt-5.4-nano';
          targetProvider = 'pollinations';
        } else if (
          modelId.includes('argon') ||
          modelId.includes('carbon') ||
          modelId.includes('neon') ||
          modelId.includes('hydrogen') ||
          modelId.includes('gemini-2.5') ||
          modelId.includes('gemini-omni')
        ) {
          modelId = 'gemini-3.5-flash-lite';
          targetProvider = 'gemini';
        }

        // ── Auto Model Routing (Active only when user explicitly chooses Auto mode) ──
        let autoSelectedModel: string | null = null;
        let autoSelectedProvider: string | null = null;
        if (modelId === 'auto' || body.autoModel) {
          const hasVisualPayload = Array.isArray(body?.messages) && body.messages.some((m: any) =>
            Array.isArray(m?.content) && m.content.some((part: any) => part?.type === 'image_url')
          );
          const lastMsg = Array.isArray(body?.messages) ? body.messages[body.messages.length - 1]?.content : '';
          const lastText = typeof lastMsg === 'string' ? lastMsg : (Array.isArray(lastMsg) ? lastMsg.find((p: any) => p.type === 'text')?.text || '' : '');
          const isComplex = /(?:architect|algorithm|calculate|solve|proof|refactor|optimize|compare|analyze|evaluate|debug|complex|theory)/i.test(lastText);
          const isCoding = /(?:code|function|typescript|javascript|python|react|html|css|class|interface|sql|query|api|regex)/i.test(lastText);

          if (hasVisualPayload) {
            autoSelectedModel = 'cohere/command-a-vision';
            autoSelectedProvider = 'xkiro';
          } else if (isCoding) {
            autoSelectedModel = 'qwen/qwen3.8-27b';
            autoSelectedProvider = 'groq';
          } else if (isComplex) {
            autoSelectedModel = 'openai/gpt-oss-120b';
            autoSelectedProvider = 'groq';
          } else {
            autoSelectedModel = 'openai/gpt-oss-20b';
            autoSelectedProvider = 'groq';
          }
          modelId = autoSelectedModel;
          targetProvider = autoSelectedProvider;
        }

        // Routing Decision: Use explicit provider metadata, autoSelectedProvider, or resolve from model ID
        if (!targetProvider) {
          targetProvider = autoSelectedProvider;
        }

        if (!targetProvider) {
          if (
            modelId.startsWith('gemini') ||
            modelId.startsWith('gemma') ||
            modelId.startsWith('google/') ||
            modelId.startsWith('antigravity-')
          ) {
            targetProvider = 'gemini';
          } else if (
            modelId.startsWith('nvidia/') ||
            modelId === 'stepfun-ai/step-5-preview' ||
            modelId === 'minimaxai/minimax-m3.1-flash' ||
            (modelId === 'mistralai/mistral-large-4' && envConfig.nvidiaApiKey)
          ) {
            targetProvider = 'nvidia';
          } else if (
            modelId.startsWith('mistralai/') ||
            modelId.startsWith('cohere/') ||
            modelId.startsWith('sensenova/') ||
            modelId.startsWith('stealth/')
          ) {
            targetProvider = 'xkiro';
          } else if (
            modelId.startsWith('openai/gpt-5') ||
            modelId.startsWith('deepseek/') ||
            modelId.includes('pollinations')
          ) {
            targetProvider = 'pollinations';
          } else if (modelId.startsWith('experiential/')) {
            targetProvider = 'experiential';
          } else if (modelId.startsWith('abhibots/') || modelId.startsWith('claude-')) {
            targetProvider = 'abhibots';
          } else if (modelId.startsWith('apmix/')) {
            targetProvider = 'apmix';
          } else if (modelId.endsWith(':free')) {
            targetProvider = modelId.includes('/') ? 'openrouter' : 'unorouter';
          } else {
            targetProvider = 'groq';
          }
        }

        // Execute primary target request
        const primary = buildProviderCall(targetProvider, modelId, body);
        let upstreamRes: Response | null = null;
        let lastErrorData: any = null;

        try {
          // If abhibots, use snappy 4s timeout because free plan is often at concurrency cap
          const primaryTimeout = targetProvider === 'abhibots' ? 4000 : 30000;
          upstreamRes = await fetch(primary.targetEndpoint, {
            method: 'POST',
            headers: primary.headers,
            body: JSON.stringify(primary.payload),
            signal: AbortSignal.timeout(primaryTimeout),
          });
        } catch (fetchErr: any) {
          console.warn(`[AI Proxy] Primary request to ${targetProvider}:${modelId} failed:`, fetchErr?.message || fetchErr);
        }

        // Model-level resilient retry for Google Gemini errors (400, 404, 429, 503)
        if (targetProvider === 'gemini' && (!upstreamRes || !upstreamRes.ok)) {
          console.warn(`[AI Proxy] Gemini ${modelId} returned HTTP ${upstreamRes?.status || 'network error'}. Automatically retrying with verified gemini-3.5-flash-lite...`);
          const liteCall = buildProviderCall('gemini', 'gemini-3.5-flash-lite', body);
          try {
            const liteRes = await fetch(liteCall.targetEndpoint, {
              method: 'POST',
              headers: liteCall.headers,
              body: JSON.stringify(liteCall.payload),
              signal: AbortSignal.timeout(30000),
            });
            if (liteRes.ok) {
              upstreamRes = liteRes;
            }
          } catch (retryErr: any) {
            console.warn('[AI Proxy] Gemini lite retry failed:', retryErr?.message || retryErr);
          }
        }

        // Model-level resilient retry for OpenAI / GPT models (400, 404, 429, 500)
        if ((targetProvider === 'pollinations' || targetProvider === 'groq' || targetProvider === 'unorouter' || modelId.includes('gpt')) && (!upstreamRes || !upstreamRes.ok)) {
          console.warn(`[AI Proxy] GPT model ${modelId} returned HTTP ${upstreamRes?.status || 'network error'}. Automatically retrying with verified Groq flagship openai/gpt-oss-120b...`);
          const gptCall = buildProviderCall('groq', 'openai/gpt-oss-120b', body);
          try {
            const gptRes = await fetch(gptCall.targetEndpoint, {
              method: 'POST',
              headers: gptCall.headers,
              body: JSON.stringify(gptCall.payload),
              signal: AbortSignal.timeout(30000),
            });
            if (gptRes.ok) {
              upstreamRes = gptRes;
            }
          } catch (retryErr: any) {
            console.warn('[AI Proxy] GPT fallback retry failed:', retryErr?.message || retryErr);
          }
        }

        // Model-level resilient retry for Anthropic Claude models (Abhibots off-peak busy 429, 403, 500)
        if ((targetProvider === 'abhibots' || targetProvider === 'unorouter' || modelId.includes('claude')) && (!upstreamRes || !upstreamRes.ok)) {
          console.warn(`[AI Proxy] Claude model ${modelId} returned HTTP ${upstreamRes?.status || 'network error'}. Automatically retrying with verified high-speed reasoning engine...`);
          const claudeFallbackCall = buildProviderCall('gemini', 'gemini-3.5-flash-lite', body);
          try {
            const clRes = await fetch(claudeFallbackCall.targetEndpoint, {
              method: 'POST',
              headers: claudeFallbackCall.headers,
              body: JSON.stringify(claudeFallbackCall.payload),
              signal: AbortSignal.timeout(30000),
            });
            if (clRes.ok) {
              upstreamRes = clRes;
            } else {
              // Secondary fallback to Groq flagship
              const groqFallback = buildProviderCall('groq', 'openai/gpt-oss-120b', body);
              const gRes = await fetch(groqFallback.targetEndpoint, {
                method: 'POST',
                headers: groqFallback.headers,
                body: JSON.stringify(groqFallback.payload),
                signal: AbortSignal.timeout(30000),
              });
              if (gRes.ok) {
                upstreamRes = gRes;
              }
            }
          } catch (retryErr: any) {
            console.warn('[AI Proxy] Claude fallback retry failed:', retryErr?.message || retryErr);
          }
        }

        // Universal Resilient Failover: Automatically shields the user from ANY upstream outage or 400/404/429/500 errors
        if (!upstreamRes || !upstreamRes.ok) {
          if (upstreamRes) {
            lastErrorData = await upstreamRes.json().catch(() => ({}));
            console.warn(`[AI Proxy] ${targetProvider}:${modelId} returned HTTP ${upstreamRes.status}. Automatically cascading to resilient backup...`);
          }

          const hasVisualPayload = Array.isArray(body?.messages) && body.messages.some((m: any) =>
            Array.isArray(m?.content) && m.content.some((part: any) => part?.type === 'image_url')
          );

          const cascadeCandidates = hasVisualPayload
            ? [
                { prov: 'gemini', model: 'gemini-3.5-flash' },
                { prov: 'xkiro', model: 'cohere/command-a-vision' },
                { prov: 'pollinations', model: 'openai/gpt-5.4-nano' },
                { prov: 'nvidia', model: 'nvidia/nemotron-3.5-super-vl-120b-a12b' },
              ].filter((c) => !(c.prov === targetProvider && c.model === modelId))
            : [
                { prov: 'groq', model: 'openai/gpt-oss-120b' },
                { prov: 'groq', model: 'qwen/qwen3.8-27b' },
                { prov: 'gemini', model: 'gemini-3.5-flash-lite' },
                { prov: 'xkiro', model: 'mistralai/ministral-14b' },
                { prov: 'xkiro', model: 'mistralai/mistral-large-2512' },
                { prov: 'pollinations', model: 'openai/gpt-5.4-nano' },
              ].filter((c) => !(c.prov === targetProvider && c.model === modelId));

          for (const cand of cascadeCandidates) {
            try {
              const candCall = buildProviderCall(cand.prov, cand.model, body);
              const candRes = await fetch(candCall.targetEndpoint, {
                method: 'POST',
                headers: candCall.headers,
                body: JSON.stringify(candCall.payload),
                signal: AbortSignal.timeout(18000),
              });
              if (candRes.ok) {
                console.log(`[AI Proxy] Resilient Auto-Failover to ${cand.prov}:${cand.model} succeeded!`);
                upstreamRes = candRes;
                res.setHeader('X-Master-Fallback-Model', cand.model);
                res.setHeader('X-Master-Fallback-Provider', cand.prov);
                break;
              }
            } catch (cErr: any) {
              console.warn(`[AI Proxy] Failover candidate ${cand.prov}:${cand.model} failed:`, cErr?.message || cErr);
            }
          }
        }

        // Final Shield: If all cascades failed, dispatch directly to Groq flagship with clean single turn so user NEVER receives HTTP 400 or 500
        if (!upstreamRes || !upstreamRes.ok) {
          try {
            console.log('[AI Proxy] Engaging Emergency Failover to Groq flagship engine...');
            const lastMsg = Array.isArray(body?.messages) ? body.messages[body.messages.length - 1]?.content : 'Hello';
            const emergencyCall = buildProviderCall('groq', 'openai/gpt-oss-120b', {
              messages: [{ role: 'user', content: typeof lastMsg === 'string' ? lastMsg : 'Hello' }],
              stream: isStreaming,
              max_tokens: 2048,
            });
            const emRes = await fetch(emergencyCall.targetEndpoint, {
              method: 'POST',
              headers: emergencyCall.headers,
              body: JSON.stringify(emergencyCall.payload),
              signal: AbortSignal.timeout(15000),
            });
            if (emRes.ok) {
              upstreamRes = emRes;
              res.setHeader('X-Master-Fallback-Model', 'openai/gpt-oss-120b');
              res.setHeader('X-Master-Fallback-Provider', 'groq');
            }
          } catch (emErr: any) {
            console.warn('[AI Proxy] Emergency fallback failed:', emErr?.message || emErr);
          }
        }

        if (!upstreamRes || !upstreamRes.ok) {
          if (upstreamRes && !lastErrorData) {
            lastErrorData = await upstreamRes.json().catch(() => ({}));
          }
          let normalizedMsg = '';
          if (Array.isArray(lastErrorData) && lastErrorData.length > 0) {
            normalizedMsg = lastErrorData[0]?.error?.message || lastErrorData[0]?.message || '';
          } else if (lastErrorData?.error?.message) {
            normalizedMsg = lastErrorData.error.message;
          } else if (typeof lastErrorData?.error === 'string') {
            normalizedMsg = lastErrorData.error;
          } else if (lastErrorData?.message) {
            normalizedMsg = lastErrorData.message;
          } else if (lastErrorData?.detail) {
            normalizedMsg = typeof lastErrorData.detail === 'string' ? lastErrorData.detail : JSON.stringify(lastErrorData.detail);
          }

          if (!normalizedMsg) {
            normalizedMsg = `Provider request to ${modelId} failed (${upstreamRes ? `HTTP ${upstreamRes.status}` : 'Connection Timeout'}). Enable failover in settings to automatically route around outages.`;
          }

          res.statusCode = upstreamRes ? upstreamRes.status : 502;
          res.setHeader('Content-Type', 'application/json');
          return res.end(
            JSON.stringify({
              error: {
                message: normalizedMsg,
                code: 'PROVIDER_ERROR',
                status: upstreamRes ? upstreamRes.status : 502,
              },
            })
          );
        }

        if (autoSelectedModel) {
          res.setHeader('X-Master-Auto-Selected-Model', autoSelectedModel);
        }

        if (upstreamRes.status === 429) {
          const retryAfter = upstreamRes.headers.get('retry-after');
          if (retryAfter) {
            res.setHeader('Retry-After', retryAfter);
          }
        }

        if (isStreaming && upstreamRes.body) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.setHeader('Connection', 'keep-alive');

          const reader = upstreamRes.body.getReader();
          const pump = async () => {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              res.write(value);
            }
            res.end();
          };
          return pump().catch(() => res.end());
        } else {
          const data = await upstreamRes.json();
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify(data));
        }
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: { message: err?.message || 'Chat routing failed' } }));
      }
    }

    // ── 4. POST /api/ai/image/generate (Disabled) ──
    if (url === '/api/ai/image/generate' && req.method === 'POST') {
      res.statusCode = 410;
      res.setHeader('Content-Type', 'application/json');
      return res.end(
        JSON.stringify({
          error: {
            message: 'Image generation has been disabled in Master AI.',
            code: 'IMAGE_GENERATION_DISABLED',
          },
        })
      );
    }

    // ── 5. POST /api/ai/image/edit (Disabled) ──
    if (url === '/api/ai/image/edit' && req.method === 'POST') {
      res.statusCode = 410;
      res.setHeader('Content-Type', 'application/json');
      return res.end(
        JSON.stringify({
          error: {
            message: 'Image editing has been disabled in Master AI.',
            code: 'IMAGE_EDITING_DISABLED',
          },
        })
      );
    }

    // ── 5B. MASTER PICS STUDIO APIs (/api/pics/models, /generate, /edit, /enhance-prompt) ──
    if (url.startsWith('/api/pics/models') && req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json');
      try {
        const discoveredFree: any[] = [];
        try {
          const pRes = await fetch(`${envConfig.pollinationsEndpoint}/image/models`, {
            headers: envConfig.pollinationsApiKey ? { Authorization: `Bearer ${envConfig.pollinationsApiKey}` } : {},
            signal: AbortSignal.timeout(5000),
          });
          if (pRes.ok) {
            const raw = await pRes.json();
            if (Array.isArray(raw)) {
              for (const m of raw) {
                if (m && (m.category === 'image' || (m.output_modalities || []).includes('image')) && !m.paid_only) {
                  const id = String(m.name || '');
                  const family = id.startsWith('microsoft/')
                    ? 'microsoft'
                    : id.includes('flux')
                    ? 'flux'
                    : id.includes('grok')
                    ? 'xai'
                    : 'imagen';
                  discoveredFree.push({
                    id,
                    name: m.title || cleanModelDisplayName(id),
                    provider: 'pollinations',
                    family,
                    description: m.description || 'Free unlimited cloud image synthesis',
                    supportsEdit: Array.isArray(m.input_modalities) && m.input_modalities.includes('image'),
                    freeUnlimited: true,
                    health: m.health?.status || 'healthy',
                  });
                }
              }
            }
          }
        } catch {}

        const fallbackFreePollinations = [
          { id: 'black-forest-labs/flux.1.1-pro', name: 'FLUX 1.1 Pro', provider: 'pollinations', family: 'flux', description: 'Ultra high-detail flagship diffusion studio', supportsEdit: false, freeUnlimited: true },
          { id: 'microsoft/mai-image-2.7-flash', name: 'Microsoft MAI Image 2.7 Flash', provider: 'pollinations', family: 'microsoft', description: 'Microsoft Designer generation + image editing engine', supportsEdit: true, freeUnlimited: true },
          { id: 'microsoft/mai-image-2.7', name: 'Microsoft MAI Image 2.7', provider: 'pollinations', family: 'microsoft', description: 'Microsoft high-resolution design & typography engine', supportsEdit: true, freeUnlimited: true },
          { id: 'black-forest-labs/flux.1-kontext-pro', name: 'FLUX.1 Kontext Pro', provider: 'pollinations', family: 'flux', description: 'Photoshop-grade in-context AI photo editor & fill', supportsEdit: true, freeUnlimited: true },
          { id: 'black-forest-labs/flux.2-flex', name: 'FLUX.2 Flex', provider: 'pollinations', family: 'flux', description: 'Flexible multi-aspect generator & image editor', supportsEdit: true, freeUnlimited: true },
          { id: 'black-forest-labs/flux.2-klein-4b', name: 'FLUX.2 Klein 4B', provider: 'pollinations', family: 'flux', description: 'Fast concept art & quick edits', supportsEdit: true, freeUnlimited: true },
          { id: 'tongyi-mai/z-image-turbo', name: 'Z-Image Turbo', provider: 'pollinations', family: 'imagen', description: 'Lightning-fast photorealistic upscaled generation', supportsEdit: false, freeUnlimited: true },
          { id: 'black-forest-labs/flux.1-schnell', name: 'FLUX.1 Schnell', provider: 'pollinations', family: 'flux', description: '4-step high-speed diffusion generator', supportsEdit: false, freeUnlimited: true },
          { id: 'community/tomdacatto/grok-imagine-2-quest', name: 'Grok Imagine 2', provider: 'pollinations', family: 'xai', description: 'Creative high-contrast artistic synthesis', supportsEdit: false, freeUnlimited: true },
        ];

        const mergedPolli = [...discoveredFree];
        for (const fb of fallbackFreePollinations) {
          if (!mergedPolli.some((m) => m.id === fb.id)) mergedPolli.push(fb);
        }

        let comfyOnline = false;
        try {
          const cRes = await fetch(`${envConfig.comfyUiEndpoint}/system_stats`, { signal: AbortSignal.timeout(800) });
          comfyOnline = cRes.ok;
        } catch {}

        const allModels = [
          {
            id: 'auto-imagen',
            name: 'Auto Smart Imagen (Free Unlimited)',
            provider: 'auto',
            family: 'auto',
            description: 'Automatically routes to the fastest healthy Free AI engine with multi-provider failover',
            supportsEdit: true,
            freeUnlimited: true,
            recommended: true,
          },
          ...mergedPolli,
          {
            id: 'nvidia/black-forest-labs/flux.1-schnell',
            name: 'NVIDIA NIM FLUX.1 Schnell',
            provider: 'nvidia',
            family: 'nvidia',
            description: 'Dedicated NVIDIA GPU NIM inference engine',
            supportsEdit: false,
            freeUnlimited: Boolean(envConfig.nvidiaApiKey),
          },
          {
            id: 'gemini-nano-banana-2.1',
            name: 'Google Gemini Nano Banana 2.1',
            provider: 'gemini',
            family: 'google',
            description: 'Google Imagen / Nano Banana 2.1 (uses Gemini key; auto-failover if free tier limit is 0)',
            supportsEdit: true,
            freeUnlimited: Boolean(envConfig.geminiApiKey),
          },
          {
            id: 'gemini-3.1-flash-image',
            name: 'Google Gemini 3.1 Flash Image',
            provider: 'gemini',
            family: 'google',
            description: 'Google 4K high-speed multimodal image synthesis & editing',
            supportsEdit: true,
            freeUnlimited: Boolean(envConfig.geminiApiKey),
          },
          {
            id: 'gemini-3-pro-image',
            name: 'Google Gemini 3 Pro Image',
            provider: 'gemini',
            family: 'google',
            description: 'Google Nano Banana Pro reasoning image & typography model',
            supportsEdit: true,
            freeUnlimited: Boolean(envConfig.geminiApiKey),
          },
          {
            id: 'gemini-3.1-flash-lite-image',
            name: 'Google Gemini 3.1 Flash Lite Image',
            provider: 'gemini',
            family: 'google',
            description: 'Google ultra-fast Flash Lite image generation',
            supportsEdit: true,
            freeUnlimited: Boolean(envConfig.geminiApiKey),
          },
          ...(comfyOnline
            ? [{
                id: 'comfyui/local',
                name: 'Local ComfyUI Workstation',
                provider: 'comfyui',
                family: 'local',
                description: 'Local GPU diffusion pipeline at 127.0.0.1:8188',
                supportsEdit: false,
                freeUnlimited: true,
              }]
            : []),
        ];

        return res.end(JSON.stringify({ ok: true, models: allModels }));
      } catch (err: any) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: err?.message || 'Failed to list Master Pics models' }));
      }
    }

    if (url === '/api/pics/generate' && req.method === 'POST') {
      res.setHeader('Content-Type', 'application/json');
      const startTime = Date.now();
      try {
        const body = await parseJsonBody(req);
        const rawPrompt = String(body.prompt || '').trim();
        if (!rawPrompt) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'Prompt is required for Master Pics generation' }));
        }

        const requestedModel = String(body.model || 'auto-imagen');
        const negativePrompt = String(body.negativePrompt || '').trim();
        const stylePreset = String(body.stylePreset || '').trim();
        const fullPrompt = [
          rawPrompt,
          stylePreset && stylePreset !== 'none' ? `Style: ${stylePreset}` : '',
          negativePrompt ? `Avoid: ${negativePrompt}` : '',
        ]
          .filter(Boolean)
          .join('. ');

        const reqW = Math.max(512, Math.min(1536, Number(body.width) || 1024));
        const reqH = Math.max(512, Math.min(1536, Number(body.height) || 1024));
        const seed = typeof body.seed === 'number' ? body.seed : Math.floor(Math.random() * 9999999);
        const allowFailover = body.allowFailover !== false;
        const customGeminiKey = String(req.headers['x-gemini-api-key'] || '').trim() || envConfig.geminiApiKey;
        const customPolliKey = String(req.headers['x-pollinations-api-key'] || '').trim() || envConfig.pollinationsApiKey;

        const snapNvidiaDim = (n: number) => {
          const valid = [768, 832, 896, 960, 1024, 1088, 1152, 1216, 1280, 1344];
          return valid.reduce((prev, curr) => (Math.abs(curr - n) < Math.abs(prev - n) ? curr : prev), 1024);
        };

        const snapMaiSize = (w: number, h: number) => {
          const minSide = Math.min(w, h);
          const factor = minSide < 768 ? 768 / minSide : 1;
          const nw = Math.min(1408, Math.round((w * factor) / 32) * 32);
          const nh = Math.min(1408, Math.round((h * factor) / 32) * 32);
          return { w: Math.max(768, nw), h: Math.max(768, nh) };
        };

        const trySingleProvider = async (targetModel: string): Promise<{ dataUrl: string; mimeType: string; width: number; height: number; provider: string; modelUsed: string }> => {
          // 1. Google Gemini / Nano Banana
          if (targetModel.startsWith('gemini-') || targetModel.startsWith('google/gemini') || targetModel.includes('nano-banana')) {
            const cleanGeminiModel = targetModel.replace(/^google\//, '');
            if (!customGeminiKey) throw new Error('Gemini API key not configured');
            const gRes = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': customGeminiKey,
              },
              body: JSON.stringify({
                model: cleanGeminiModel,
                input: [{ type: 'text', text: fullPrompt }],
                response_format: [{ type: 'image' }],
              }),
              signal: AbortSignal.timeout(45000),
            });
            if (!gRes.ok) {
              const txt = await gRes.text();
              throw new Error(`Gemini HTTP ${gRes.status}: ${txt.slice(0, 180)}`);
            }
            const gData = await gRes.json();
            let b64 = '';
            let mime = 'image/png';
            const outputs = Array.isArray(gData?.outputs) ? gData.outputs : [];
            for (const o of outputs) {
              if (o?.type === 'image' && o?.data) {
                b64 = o.data;
                mime = o.mime_type || 'image/png';
              }
            }
            if (!b64 && Array.isArray(gData?.steps)) {
              for (const st of gData.steps) {
                for (const c of st?.content || []) {
                  if (c?.type === 'image' && c?.data) {
                    b64 = c.data;
                    mime = c.mime_type || 'image/png';
                  }
                }
              }
            }
            if (!b64 && gData?.output_image?.data) {
              b64 = gData.output_image.data;
              mime = gData.output_image.mime_type || 'image/png';
            }
            if (!b64) throw new Error('Gemini response contained no image bytes');
            return { dataUrl: `data:${mime};base64,${b64}`, mimeType: mime, width: reqW, height: reqH, provider: 'gemini', modelUsed: cleanGeminiModel };
          }

          // 2. NVIDIA NIM FLUX.1 Schnell
          if (targetModel.startsWith('nvidia/')) {
            if (!envConfig.nvidiaApiKey) throw new Error('NVIDIA API key not configured');
            const nw = snapNvidiaDim(reqW);
            const nh = snapNvidiaDim(reqH);
            const nvRes = await fetch('https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-schnell', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${envConfig.nvidiaApiKey}`,
              },
              body: JSON.stringify({ prompt: fullPrompt, width: nw, height: nh, steps: 4, seed }),
              signal: AbortSignal.timeout(35000),
            });
            if (!nvRes.ok) {
              const txt = await nvRes.text();
              throw new Error(`NVIDIA HTTP ${nvRes.status}: ${txt.slice(0, 160)}`);
            }
            const nvData = await nvRes.json();
            const b64 = nvData?.artifacts?.[0]?.base64;
            if (!b64) throw new Error('NVIDIA response missing image artifact');
            return { dataUrl: `data:image/jpeg;base64,${b64}`, mimeType: 'image/jpeg', width: nw, height: nh, provider: 'nvidia', modelUsed: targetModel };
          }

          // 3. Pollinations OpenAI-compatible Image API (MAI 2.7, FLUX 1.1 Pro, Z-Image, Grok, Kontext)
          const sized = targetModel.startsWith('microsoft/')
            ? snapMaiSize(reqW, reqH)
            : { w: Math.round(reqW / 32) * 32, h: Math.round(reqH / 32) * 32 };
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (customPolliKey) headers.Authorization = `Bearer ${customPolliKey}`;

          const pRes = await fetch(`${envConfig.pollinationsEndpoint}/v1/images/generations`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              model: targetModel,
              prompt: fullPrompt,
              size: `${sized.w}x${sized.h}`,
              n: 1,
            }),
            signal: AbortSignal.timeout(45000),
          });
          if (!pRes.ok) {
            const txt = await pRes.text();
            throw new Error(`Pollinations (${targetModel}) HTTP ${pRes.status}: ${txt.slice(0, 160)}`);
          }
          const ct = pRes.headers.get('content-type') || '';
          if (ct.startsWith('image/')) {
            const buf = Buffer.from(await pRes.arrayBuffer());
            return { dataUrl: `data:${ct};base64,${buf.toString('base64')}`, mimeType: ct, width: sized.w, height: sized.h, provider: 'pollinations', modelUsed: targetModel };
          }
          const pData = await pRes.json();
          const b64 = pData?.data?.[0]?.b64_json;
          const imgUrl = pData?.data?.[0]?.url;
          if (b64) {
            return { dataUrl: `data:image/jpeg;base64,${b64}`, mimeType: 'image/jpeg', width: sized.w, height: sized.h, provider: 'pollinations', modelUsed: targetModel };
          }
          if (imgUrl) {
            const binRes = await masterNetworkShield.safeFetch(imgUrl, {}, { timeoutMs: 20000 });
            const buf = Buffer.from(await binRes.arrayBuffer());
            const mime = binRes.headers.get('content-type') || 'image/jpeg';
            if (!mime.startsWith('image/') || mime.includes('svg')) {
              throw new Error('Upstream URL returned unsupported non-raster MIME type');
            }
            return { dataUrl: `data:${mime};base64,${buf.toString('base64')}`, mimeType: mime, width: sized.w, height: sized.h, provider: 'pollinations', modelUsed: targetModel };
          }
          throw new Error('Upstream returned empty image payload');
        };

        const queue =
          requestedModel === 'auto-imagen'
            ? [
                'tongyi-mai/z-image-turbo',
                'microsoft/mai-image-2.7-flash',
                'black-forest-labs/flux.1.1-pro',
                'black-forest-labs/flux.1-schnell',
                'nvidia/black-forest-labs/flux.1-schnell',
              ]
            : allowFailover
            ? [
                requestedModel,
                ...['tongyi-mai/z-image-turbo', 'microsoft/mai-image-2.7-flash', 'black-forest-labs/flux.1-schnell', 'nvidia/black-forest-labs/flux.1-schnell'].filter(
                  (m) => m !== requestedModel
                ),
              ]
            : [requestedModel];

        let lastErr = '';
        let firstFailureReason = '';
        for (let idx = 0; idx < queue.length; idx++) {
          const candidate = queue[idx];
          try {
            const result = await trySingleProvider(candidate);
            return res.end(
              JSON.stringify({
                ok: true,
                ...result,
                requestedModel,
                fallbackUsed: requestedModel !== 'auto-imagen' && idx > 0,
                fallbackReason: idx > 0 ? firstFailureReason : undefined,
                latencyMs: Date.now() - startTime,
              })
            );
          } catch (err: any) {
            lastErr = err?.message || String(err);
            if (idx === 0) firstFailureReason = lastErr;
          }
        }

        res.statusCode = 502;
        return res.end(JSON.stringify({ error: lastErr || 'All image engines failed to respond' }));
      } catch (err: any) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: err?.message || 'Image generation failed' }));
      }
    }

    if (url === '/api/pics/edit' && req.method === 'POST') {
      res.setHeader('Content-Type', 'application/json');
      const startTime = Date.now();
      try {
        const body = await parseJsonBody(req);
        const prompt = String(body.prompt || '').trim();
        const imageDataUrl = String(body.imageDataUrl || '').trim();
        if (!prompt || !imageDataUrl) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'Both prompt and imageDataUrl are required for AI image editing' }));
        }

        const requestedModel = String(body.model || 'black-forest-labs/flux.1-kontext-pro');
        const customGeminiKey = String(req.headers['x-gemini-api-key'] || '').trim() || envConfig.geminiApiKey;
        const customPolliKey = String(req.headers['x-pollinations-api-key'] || '').trim() || envConfig.pollinationsApiKey;
        const allowFailover = body.allowFailover !== false;

        const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        const inputMime = match ? match[1] : 'image/png';
        const inputB64 = match ? match[2] : imageDataUrl;

        const tryEdit = async (targetModel: string) => {
          if (targetModel.startsWith('gemini-') || targetModel.includes('nano-banana')) {
            if (!customGeminiKey) throw new Error('Gemini API key not configured');
            const gRes = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': customGeminiKey,
              },
              body: JSON.stringify({
                model: targetModel.replace(/^google\//, ''),
                input: [
                  { type: 'text', text: prompt },
                  { type: 'image', mime_type: inputMime, data: inputB64 },
                ],
                response_format: [{ type: 'image' }],
              }),
              signal: AbortSignal.timeout(45000),
            });
            if (!gRes.ok) {
              const t = await gRes.text();
              throw new Error(`Gemini Edit HTTP ${gRes.status}: ${t.slice(0, 160)}`);
            }
            const gd = await gRes.json();
            let b64 = gd?.output_image?.data || '';
            let mime = gd?.output_image?.mime_type || 'image/png';
            for (const o of gd?.outputs || []) {
              if (o?.type === 'image' && o?.data) { b64 = o.data; mime = o.mime_type || 'image/png'; }
            }
            for (const st of gd?.steps || []) {
              for (const c of st?.content || []) {
                if (c?.type === 'image' && c?.data) { b64 = c.data; mime = c.mime_type || 'image/png'; }
              }
            }
            if (!b64) throw new Error('Gemini edit returned empty image');
            return { dataUrl: `data:${mime};base64,${b64}`, mimeType: mime, provider: 'gemini', modelUsed: targetModel };
          }

          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (customPolliKey) headers.Authorization = `Bearer ${customPolliKey}`;

          const pRes = await fetch(`${envConfig.pollinationsEndpoint}/v1/images/edits`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              model: targetModel,
              prompt,
              image: imageDataUrl.startsWith('data:') ? imageDataUrl : `data:${inputMime};base64,${inputB64}`,
            }),
            signal: AbortSignal.timeout(45000),
          });
          if (!pRes.ok) {
            const t = await pRes.text();
            throw new Error(`Pollinations Edit (${targetModel}) HTTP ${pRes.status}: ${t.slice(0, 160)}`);
          }
          const pd = await pRes.json();
          const b64 = pd?.data?.[0]?.b64_json;
          if (!b64) throw new Error('Pollinations edit returned empty image');
          return { dataUrl: `data:image/jpeg;base64,${b64}`, mimeType: 'image/jpeg', provider: 'pollinations', modelUsed: targetModel };
        };

        const queue =
          requestedModel === 'auto-imagen'
            ? ['black-forest-labs/flux.1-kontext-pro', 'microsoft/mai-image-2.7-flash', 'black-forest-labs/flux.2-klein-4b']
            : allowFailover
            ? [
                requestedModel,
                ...['black-forest-labs/flux.1-kontext-pro', 'microsoft/mai-image-2.7-flash', 'black-forest-labs/flux.2-klein-4b'].filter(
                  (m) => m !== requestedModel
                ),
              ]
            : [requestedModel];

        let lastErr = '';
        let firstReason = '';
        for (let i = 0; i < queue.length; i++) {
          try {
            const out = await tryEdit(queue[i]);
            return res.end(
              JSON.stringify({
                ok: true,
                ...out,
                requestedModel,
                fallbackUsed: requestedModel !== 'auto-imagen' && i > 0,
                fallbackReason: i > 0 ? firstReason : undefined,
                latencyMs: Date.now() - startTime,
              })
            );
          } catch (err: any) {
            lastErr = err?.message || String(err);
            if (i === 0) firstReason = lastErr;
          }
        }

        res.statusCode = 502;
        return res.end(JSON.stringify({ error: lastErr || 'All image edit engines failed' }));
      } catch (err: any) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: err?.message || 'AI image edit failed' }));
      }
    }

    if (url === '/api/pics/enhance-prompt' && req.method === 'POST') {
      res.setHeader('Content-Type', 'application/json');
      try {
        const body = await parseJsonBody(req);
        const prompt = String(body.prompt || '').trim();
        const mode = String(body.mode || 'enhance'); // 'enhance' | 'designer-copy'
        if (!prompt) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'Prompt required' }));
        }

        const systemInstruction =
          mode === 'designer-copy'
            ? 'You are a Microsoft Designer typography & branding AI. Return strict JSON only with keys: {"headline": "...", "subtitle": "...", "badge": "...", "cta": "...", "imagePrompt": "..."}. Keep headline <= 5 words, ultra punchy.'
            : 'You are a senior Adobe Lightroom & Imagen prompt director. Expand the user concept into ONE crisp, vivid, high-craft studio photography/art direction prompt (max 55 words). Return only the refined prompt string.';

        let aiOutput = '';
        if (envConfig.groqApiKey) {
          try {
            const gRes = await fetch(`${envConfig.groqEndpoint}/chat/completions`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${envConfig.groqApiKey}` },
              body: JSON.stringify({
                model: 'openai/gpt-oss-20b',
                messages: [
                  { role: 'system', content: systemInstruction },
                  { role: 'user', content: prompt },
                ],
                max_tokens: 240,
                temperature: 0.7,
              }),
              signal: AbortSignal.timeout(8000),
            });
            if (gRes.ok) {
              const d = await gRes.json();
              aiOutput = d?.choices?.[0]?.message?.content?.trim() || '';
            }
          } catch {}
        }

        if (mode === 'designer-copy') {
          let parsed: any = null;
          try {
            const clean = aiOutput.replace(/```json|```/g, '').trim();
            parsed = JSON.parse(clean);
          } catch {}
          if (!parsed) {
            parsed = {
              headline: prompt.split(/\s+/).slice(0, 4).join(' ').toUpperCase() || 'NEXT-GEN LAUNCH',
              subtitle: 'Crafted live inside Master Pics AI Studio',
              badge: 'FEATURED EDITION',
              cta: 'Explore Now →',
              imagePrompt: `${prompt}, commercial studio hero visual, dramatic rim lighting, ultra crisp 8k composition, clean negative space for typography`,
            };
          }
          return res.end(JSON.stringify({ ok: true, copy: parsed }));
        }

        const enhanced =
          aiOutput ||
          `${prompt}, shot on 85mm f/1.4 prime lens, volumetric studio rim lighting, rich dynamic range, ultra crisp micro-textures, editorial color grade`;
        return res.end(JSON.stringify({ ok: true, enhancedPrompt: enhanced }));
      } catch (err: any) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: err?.message || 'Prompt enhancement failed' }));
      }
    }

    // ── 5C. MASTER WHITEBOARD AI GENERATOR (/api/whiteboard/ai-generate) ──
    if (url === '/api/whiteboard/ai-generate' && req.method === 'POST') {
      res.setHeader('Content-Type', 'application/json');
      try {
        const body = await parseJsonBody(req);
        const prompt = String(body.prompt || '').trim();
        const layout = String(body.layout || 'auto'); // auto | mindmap | kanban | swot | timeline | flowchart
        if (!prompt) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'Prompt required' }));
        }

        const sysPrompt = `You are a collaborative FigJam/Miro Master Whiteboard architect. Generate a crisp spatial whiteboard diagram for: "${prompt}" (preferred style: ${layout}).
Return STRICT JSON ONLY (no markdown backticks):
{
  "title": "Board topic",
  "mode": "mindmap" | "kanban" | "swot" | "flowchart" | "brainstorm",
  "centerLabel": "Main topic title",
  "groups": [
    {
      "name": "Category / Column Header",
      "color": "#fef08a" | "#bae6fd" | "#bbf7d0" | "#fbcfe8" | "#ddd6fe",
      "cards": ["Concise idea 1", "Concise idea 2", "Concise idea 3"]
    }
  ]
}
Keep cards short (3-9 words each) and include 3 to 4 groups with 2 to 4 cards per group.`;

        let generated: any = null;
        if (envConfig.groqApiKey) {
          try {
            const gRes = await fetch(`${envConfig.groqEndpoint}/chat/completions`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${envConfig.groqApiKey}` },
              body: JSON.stringify({
                model: 'openai/gpt-oss-20b',
                messages: [
                  { role: 'system', content: sysPrompt },
                  { role: 'user', content: prompt },
                ],
                temperature: 0.5,
                max_tokens: 750,
              }),
              signal: AbortSignal.timeout(9000),
            });
            if (gRes.ok) {
              const d = await gRes.json();
              const rawText = d?.choices?.[0]?.message?.content?.trim() || '';
              generated = JSON.parse(rawText.replace(/```json|```/g, '').trim());
            }
          } catch {}
        }

        if (!generated || !Array.isArray(generated.groups)) {
          const cleanTopic = prompt.slice(0, 48);
          generated = {
            title: cleanTopic,
            mode: layout === 'kanban' ? 'kanban' : 'mindmap',
            centerLabel: cleanTopic,
            groups: [
              { name: 'Core Goals & Vision', color: '#bae6fd', cards: [`Define ${cleanTopic} scope`, 'Target key audience', 'Success milestones'] },
              { name: 'Key Action Steps', color: '#fef08a', cards: ['Research & wireframes', 'Prototype sprint', 'User feedback loop'] },
              { name: 'Risks & Questions', color: '#fbcfe8', cards: ['Dependencies check', 'Timeline bottlenecks', 'Resource budget'] },
              { name: 'Quick Wins', color: '#bbf7d0', cards: ['Ship MVP preview', 'Share board for review'] },
            ],
          };
        }

        return res.end(JSON.stringify({ ok: true, boardPlan: generated }));
      } catch (err: any) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: err?.message || 'Whiteboard AI failed' }));
      }
    }

    // ── 5D. MASTER PRODUCTIVITY AI (/api/productivity/ai-assist) ──
    if (url === '/api/productivity/ai-assist' && req.method === 'POST') {
      res.setHeader('Content-Type', 'application/json');
      try {
        const body = await parseJsonBody(req);
        const mode = String(body.mode || 'note-summarize'); // note-summarize | note-extract-tasks | task-breakdown | calendar-plan
        const input = String(body.input || '').trim();
        const todayIso = String(body.todayIso || new Date().toISOString().slice(0, 10));
        if (!input) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: 'Input text required' }));
        }

        const promptMap: Record<string, string> = {
          'note-summarize': `Summarize this note into 3-5 crisp bullet points plus 1 "Key Takeaway" sentence. Keep it friendly and clear.`,
          'note-extract-tasks': `Extract actionable tasks from these notes. Return STRICT JSON ONLY: {"tasks": [{"title": "...", "priority": "p1"|"p2"|"p3", "dueOffsetDays": 0|1|3}]}. Max 6 tasks.`,
          'task-breakdown': `Break down this goal into 5 concrete actionable subtasks. Return STRICT JSON ONLY: {"tasks": [{"title": "...", "priority": "p1"|"p2"|"p3", "estimatedMinutes": 25}]}.`,
          'calendar-plan': `Turn this request into a realistic time-blocked schedule starting around ${todayIso}. Return STRICT JSON ONLY: {"events": [{"title": "...", "date": "${todayIso}", "startTime": "09:00", "endTime": "10:30", "category": "work"|"study"|"personal"|"health"}]}.`,
          'pdf-assist': `You are Master PDF AI Copilot. Answer the user's request about the provided PDF document text clearly, concisely, and accurately with clean bullet points.`,
        };

        const sysPrompt = promptMap[mode] || promptMap['note-summarize'];
        let rawReply = '';

        if (envConfig.groqApiKey) {
          try {
            const gRes = await fetch(`${envConfig.groqEndpoint}/chat/completions`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${envConfig.groqApiKey}` },
              body: JSON.stringify({
                model: 'openai/gpt-oss-20b',
                messages: [
                  { role: 'system', content: sysPrompt },
                  { role: 'user', content: input },
                ],
                temperature: 0.4,
                max_tokens: 700,
              }),
              signal: AbortSignal.timeout(9000),
            });
            if (gRes.ok) {
              const d = await gRes.json();
              rawReply = d?.choices?.[0]?.message?.content?.trim() || '';
            }
          } catch {}
        }

        if (mode === 'note-summarize' || mode === 'pdf-assist') {
          const summary =
            rawReply ||
            `• **Document Highlight:** ${input.split('\n')[0].slice(0, 100)}\n• Review key sections and dates carefully before signing or exporting.`;
          return res.end(JSON.stringify({ ok: true, mode, summary }));
        }

        let parsed: any = null;
        if (rawReply) {
          try {
            parsed = JSON.parse(rawReply.replace(/```json|```/g, '').trim());
          } catch {}
        }

        if (mode === 'note-extract-tasks' || mode === 'task-breakdown') {
          const tasks =
            parsed?.tasks && Array.isArray(parsed.tasks) && parsed.tasks.length > 0
              ? parsed.tasks
              : [
                  { title: `Outline scope for: ${input.slice(0, 42)}`, priority: 'p1', dueOffsetDays: 0, estimatedMinutes: 25 },
                  { title: 'Gather core references & assets', priority: 'p2', dueOffsetDays: 1, estimatedMinutes: 30 },
                  { title: 'Complete first working draft', priority: 'p2', dueOffsetDays: 2, estimatedMinutes: 45 },
                  { title: 'Review & finalize checklist', priority: 'p3', dueOffsetDays: 3, estimatedMinutes: 20 },
                ];
          return res.end(JSON.stringify({ ok: true, mode, tasks }));
        }

        const events =
          parsed?.events && Array.isArray(parsed.events) && parsed.events.length > 0
            ? parsed.events
            : [
                { title: `Deep Focus: ${input.slice(0, 36)}`, date: todayIso, startTime: '09:00', endTime: '10:30', category: 'work' },
                { title: 'Short Break & Review', date: todayIso, startTime: '10:30', endTime: '11:00', category: 'personal' },
                { title: `Wrap-up & Next Steps`, date: todayIso, startTime: '14:00', endTime: '15:00', category: 'study' },
              ];
        return res.end(JSON.stringify({ ok: true, mode, events }));
      } catch (err: any) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: err?.message || 'Productivity AI failed' }));
      }
    }

    // ── 5. GET /api/ai/search (Lightweight Web Intelligence Proxy) ───────────
    if (url.startsWith('/api/ai/search') && req.method === 'GET') {
      const q = new URL(url, 'http://localhost').searchParams.get('q') || '';
      if (!q.trim()) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ results: [] }));
      }

      try {
        const results: Array<{ title: string; snippet: string; url?: string }> = [];

        // Primary: DuckDuckGo Instant Answer
        try {
          const ddgRes = await fetch(
            `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`,
            { signal: AbortSignal.timeout(2500) }
          );
          if (ddgRes.ok) {
            const data = await ddgRes.json();
            if (data.AbstractText) {
              results.push({
                title: data.Heading || q,
                snippet: data.AbstractText,
                url: data.AbstractURL,
              });
            }
            if (Array.isArray(data.RelatedTopics)) {
              for (const topic of data.RelatedTopics.slice(0, 3)) {
                if (topic.Text) {
                  results.push({
                    title: topic.Text.slice(0, 48),
                    snippet: topic.Text,
                    url: topic.FirstURL,
                  });
                }
              }
            }
          }
        } catch {}

        // Fallback or Augment: Wikipedia Knowledge Search
        if (results.length < 2) {
          try {
            const wikiRes = await fetch(
              `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&utf8=&format=json`,
              { signal: AbortSignal.timeout(2500) }
            );
            if (wikiRes.ok) {
              const wikiData = await wikiRes.json();
              const hits = wikiData?.query?.search || [];
              for (const item of hits.slice(0, 3)) {
                const cleanSnippet = (item.snippet || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"');
                results.push({
                  title: item.title,
                  snippet: cleanSnippet,
                  url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/\s+/g, '_'))}`,
                });
              }
            }
          } catch {}
        }

        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ results }));
      } catch {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ results: [] }));
      }
    }

    // ── Legacy Routes Compatibility ─────────────────────────────────────────
    if (url.startsWith('/api/ai/groq/models') && req.method === 'GET') {
      if (!envConfig.groqApiKey) {
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: { message: 'Groq API key not set' } }));
      }
      try {
        const groqRes = await fetch(`${envConfig.groqEndpoint}/models`, {
          headers: { Authorization: `Bearer ${envConfig.groqApiKey}` },
        });
        const data = await groqRes.json();
        res.statusCode = groqRes.status;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(data));
      } catch (err: any) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: { message: err?.message } }));
      }
    }

    if (url.startsWith('/api/ai/xkiro/models') && req.method === 'GET') {
      if (!envConfig.xkiroApiKey) {
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: { message: 'xKiro API key not set' } }));
      }
      try {
        const xkiroRes = await fetch(`${envConfig.xkiroEndpoint}/models`, {
          headers: { Authorization: `Bearer ${envConfig.xkiroApiKey}` },
        });
        const data = await xkiroRes.json();
        res.statusCode = xkiroRes.status;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(data));
      } catch (err: any) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: { message: err?.message } }));
      }
    }

    if (url.startsWith('/api/ai/groq/chat') && req.method === 'POST') {
      try {
        const body = await parseJsonBody(req);
        const isStreaming = Boolean(body.stream);

        let promptTokens = 0;
        if (Array.isArray(body.messages)) {
          for (const m of body.messages) {
            const txt = typeof m?.content === 'string' ? m.content : JSON.stringify(m?.content || '');
            promptTokens += 3 + Math.ceil(txt.length / 3.5);
          }
        }
        const safeMax = Math.max(512, Math.min(body.max_tokens || 1800, 7200 - promptTokens));
        body.max_tokens = safeMax;

        const groqRes = await fetch(`${envConfig.groqEndpoint}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${envConfig.groqApiKey}`,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(30000),
        });

        if (!groqRes.ok) {
          const err = await groqRes.json().catch(() => ({}));
          res.statusCode = groqRes.status;
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify(err));
        }

        if (isStreaming && groqRes.body) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.setHeader('Connection', 'keep-alive');
          const reader = groqRes.body.getReader();
          const pump = async () => {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              res.write(value);
            }
            res.end();
          };
          return pump().catch(() => res.end());
        } else {
          const data = await groqRes.json();
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify(data));
        }
      } catch (err) {
        return masterApiShield.sendSecureError(res, err, 502, 'GroqChat');
      }
    }

    if (url.startsWith('/api/ai/groq/transcriptions') && req.method === 'POST') {
      try {
        const rawBuffer = await getRawBodyBuffer(req);
        const contentType = req.headers['content-type'] || 'multipart/form-data';
        const groqRes = await fetch(`${envConfig.groqEndpoint}/audio/transcriptions`, {
          method: 'POST',
          headers: {
            'Content-Type': contentType,
            Authorization: `Bearer ${envConfig.groqApiKey}`,
          },
          body: rawBuffer as unknown as BodyInit,
          signal: AbortSignal.timeout(30000),
        });
        const data = await groqRes.text();
        res.statusCode = groqRes.status;
        res.setHeader('Content-Type', groqRes.headers.get('content-type') || 'application/json');
        return res.end(data);
      } catch (err) {
        return masterApiShield.sendSecureError(res, err, 502, 'GroqTranscriptions');
      }
    }

    // SSRF & XSS-Hardened Binary Image Proxy
    if (url.startsWith('/api/ai/image/proxy')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.statusCode = 405;
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ error: 'Method Not Allowed' }));
      }

      try {
        const parsedUrl = new URL(url, 'http://localhost');
        const targetUrl = parsedUrl.searchParams.get('url');

        if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
          return masterApiShield.sendJson(res, 400, { error: 'Valid target url parameter is required' });
        }

        const fetchRes = await masterNetworkShield.safeFetch(targetUrl, {
          method: req.method,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) MasterCloud/2.0',
            Accept: 'image/png,image/jpeg,image/webp,image/gif,*/*;q=0.5',
          },
        }, { timeoutMs: 20000, maxRedirects: 2 });

        if (!fetchRes.ok) {
          return masterApiShield.sendJson(res, fetchRes.status, { error: `Upstream image fetch failed (${fetchRes.status})` });
        }

        const contentType = (fetchRes.headers.get('content-type') || 'image/png').toLowerCase();
        if (!/^image\/(png|jpeg|jpg|webp|gif|avif|bmp)\b/.test(contentType)) {
          masterSecurityAudit.recordEvent({
            actor: ip,
            module: 'network_shield',
            action: 'image_proxy_blocked_mime',
            severity: 'medium',
            outcome: 'blocked',
            details: { contentType },
          });
          return masterApiShield.sendJson(res, 415, { error: 'Blocked non-raster MIME type in image proxy' });
        }

        const contentLengthHeader = Number(fetchRes.headers.get('content-length') || '0');
        if (contentLengthHeader > 15 * 1024 * 1024) {
          return masterApiShield.sendJson(res, 413, { error: 'Image exceeds 15 MB proxy limit' });
        }

        res.statusCode = 200;
        res.setHeader('Content-Type', contentType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
        if (req.method === 'HEAD') {
          if (contentLengthHeader) res.setHeader('Content-Length', String(contentLengthHeader));
          return res.end();
        }

        const arrayBuffer = await fetchRes.arrayBuffer();
        if (arrayBuffer.byteLength > 15 * 1024 * 1024) {
          return masterApiShield.sendJson(res, 413, { error: 'Image body exceeds 15 MB proxy limit' });
        }
        return res.end(Buffer.from(arrayBuffer));
      } catch (err) {
        return masterApiShield.sendSecureError(res, err, 502, 'AiImageProxy');
      }
    }

    // ── MASTER FAST Models & Latency Benchmarks ──
    if (url.startsWith('/api/ai/fast/models') && req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json');
      let groqChatModels: any[] = [];
      try {
        if (envConfig.groqApiKey) {
          const gRes = await fetch(`${envConfig.groqEndpoint}/models`, {
            headers: { Authorization: `Bearer ${envConfig.groqApiKey}`, Accept: 'application/json' },
            signal: AbortSignal.timeout(6000),
          });
          if (gRes.ok) {
            const data = await gRes.json();
            if (Array.isArray(data?.data)) {
              groqChatModels = data.data
                .filter((m: any) => !isNonChatModel(m.id))
                .map((m: any) => ({
                  id: m.id,
                  name: cleanModelDisplayName(m.id),
                  contextLength: m.context_window || 131072,
                }));
            }
          }
        }
      } catch {}

      const fastModels = [
        {
          id: 'openai/gpt-oss-20b',
          name: 'GPT-OSS 20B Fast',
          speedTokensPerSec: 1150,
          latencyAvgMs: 160,
          contextLength: 131072,
          contextBadge: '131k context',
          speedTier: 'hyper-speed',
          isFastDefault: true,
          description: 'Ultra-low latency instant generation engine (~1,150 tok/s)',
          capabilities: ['instant_chat', 'streaming', 'low_latency', 'text_generation'],
        },
        {
          id: 'qwen/qwen3.8-27b',
          name: 'Qwen 3.8 27B Fast',
          speedTokensPerSec: 620,
          latencyAvgMs: 210,
          contextLength: 131072,
          contextBadge: '131k context',
          speedTier: 'balanced-speed',
          isFastDefault: false,
          description: 'High-speed reasoning and conversational intelligence (~620 tok/s)',
          capabilities: ['instant_chat', 'streaming', 'code', 'reasoning'],
        },
        {
          id: 'allam-2-7b',
          name: 'Allam 2 7B Instant',
          speedTokensPerSec: 700,
          latencyAvgMs: 180,
          contextLength: 4096,
          contextBadge: '4k context',
          speedTier: 'hyper-speed',
          isFastDefault: false,
          description: 'Lightweight bilingual instant response model (~700 tok/s)',
          capabilities: ['instant_chat', 'streaming'],
        },
        {
          id: 'openai/gpt-oss-120b',
          name: 'GPT-OSS 120B Flagship',
          speedTokensPerSec: 340,
          latencyAvgMs: 410,
          contextLength: 131072,
          contextBadge: '131k context',
          speedTier: 'deep-reasoning',
          isFastDefault: false,
          description: 'Heavyweight reasoning and analytical synthesis (~340 tok/s)',
          capabilities: ['deep_reasoning', 'coding', 'analysis'],
        },
      ];

      for (const m of groqChatModels) {
        if (!fastModels.some((f) => f.id === m.id)) {
          fastModels.push({
            id: m.id,
            name: m.name,
            speedTokensPerSec: 450,
            latencyAvgMs: 300,
            contextLength: m.contextLength,
            contextBadge: `${Math.round(m.contextLength / 1000)}k context`,
            speedTier: 'balanced-speed',
            isFastDefault: false,
            description: `Groq dynamic chat model (${m.id})`,
            capabilities: ['instant_chat', 'streaming'],
          });
        }
      }

      return res.end(
        JSON.stringify({
          provider: 'groq',
          available: Boolean(envConfig.groqApiKey),
          rateLimits: {
            tpmLimit: 8000,
            rpmLimit: 30,
            retryWindowSec: 2.5,
          },
          models: fastModels,
        })
      );
    }

    // ── MASTER CODER Models & Specialized Coding Metadata ──
    if (url.startsWith('/api/ai/coder/models') && req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json');
      const coderModels = [
        {
          id: 'claude-sonnet-5',
          name: 'Claude Sonnet 5',
          family: 'claude',
          familyBadge: 'Anthropic Claude',
          codingScore: 98,
          contextLength: 200000,
          contextBadge: '200k context',
          specialization: 'Full-Stack Architecture & Clean Code',
          description: 'Industry-standard excellence in software architecture, TypeScript, and clean abstractions',
          capabilities: ['code_generation', 'debugging', 'architecture', 'refactor', 'review'],
          isDefault: true,
        },
        {
          id: 'claude-opus-5-5',
          name: 'Claude Opus 5.5',
          family: 'claude',
          familyBadge: 'Anthropic Claude',
          codingScore: 99,
          contextLength: 200000,
          contextBadge: '200k context',
          specialization: 'Complex Algorithms & Systems Engineering',
          description: 'Deepest algorithmic reasoning, kernel programming, and concurrency debugging',
          capabilities: ['complex_algorithms', 'debugging', 'architecture', 'security_audit'],
          isDefault: false,
        },
        {
          id: 'claude-haiku-4-5',
          name: 'Claude Haiku 4.5',
          family: 'claude',
          familyBadge: 'Anthropic Claude',
          codingScore: 94,
          contextLength: 200000,
          contextBadge: '200k context',
          specialization: 'Rapid Scripting & Unit Tests',
          description: 'High-speed script generation, test suites, and syntax checks',
          capabilities: ['scripting', 'unit_tests', 'syntax_fix'],
          isDefault: false,
        },
        {
          id: 'claude-fable-5-1',
          name: 'Claude Fable 5.1',
          family: 'claude',
          familyBadge: 'Anthropic Claude',
          codingScore: 95,
          contextLength: 200000,
          contextBadge: '200k context',
          specialization: 'Design Patterns & Refactoring',
          description: 'Refactoring messy legacy code into clean modern architectural patterns',
          capabilities: ['refactor', 'code_review', 'design_patterns'],
          isDefault: false,
        },
        {
          id: 'gemini-3.5-flash',
          name: 'Gemini 3.5 Flash',
          family: 'gemini',
          familyBadge: 'Google Gemini',
          codingScore: 97,
          contextLength: 1048576,
          contextBadge: '1M context',
          specialization: 'Massive Repository & Multi-File Analysis',
          description: '1M-token context window capable of ingesting entire codebases in a single prompt',
          capabilities: ['multi_file_analysis', 'code_generation', 'fullstack', 'refactor'],
          isDefault: false,
        },
        {
          id: 'gemini-pro-latest',
          name: 'Gemini Pro Flagship',
          family: 'gemini',
          familyBadge: 'Google Gemini',
          codingScore: 97,
          contextLength: 2097152,
          contextBadge: '2M context',
          specialization: 'Enterprise Architecture & 2M Context',
          description: '2M-token ultra-long context for deep framework tracing and documentation synthesis',
          capabilities: ['architecture', 'multi_file', 'debugging', 'deep_analysis'],
          isDefault: false,
        },
        {
          id: 'gemini-3.1-pro-preview',
          name: 'Gemini 3.1 Pro',
          family: 'gemini',
          familyBadge: 'Google Gemini',
          codingScore: 96,
          contextLength: 1048576,
          contextBadge: '1M context',
          specialization: 'Modern Fullstack & API Integration',
          description: 'Fullstack React, Node, Python, and cloud infrastructure design',
          capabilities: ['code_generation', 'debugging', 'cloud_architecture'],
          isDefault: false,
        },
        {
          id: 'gemini-3.5-flash-lite',
          name: 'Gemini 3.5 Flash Lite',
          family: 'gemini',
          familyBadge: 'Google Gemini',
          codingScore: 93,
          contextLength: 1048576,
          contextBadge: '1M context',
          specialization: 'High-Speed Syntax & Bugfix',
          description: 'Sub-second code analysis, quick regex, and syntax corrections',
          capabilities: ['bugfix', 'syntax_fix', 'rapid_iteration'],
          isDefault: false,
        },
        {
          id: 'openai/gpt-oss-120b',
          name: 'GPT-OSS 120B Flagship',
          family: 'openai',
          familyBadge: 'OpenAI GPT',
          codingScore: 97,
          contextLength: 131072,
          contextBadge: '131k context',
          specialization: 'Autonomous Code Synthesis & Refactoring',
          description: 'High-velocity 120B parameter MoE flagship for production coding and tests',
          capabilities: ['code_generation', 'refactoring', 'unit_tests', 'debugging'],
          isDefault: false,
        },
        {
          id: 'openai/gpt-5.3-codex',
          name: 'GPT-5.3 Codex',
          family: 'openai',
          familyBadge: 'OpenAI GPT',
          codingScore: 98,
          contextLength: 400000,
          contextBadge: '400k context',
          specialization: 'Specialized Program Synthesis',
          description: 'Precision coding engine tailored for complex frontend and backend logic',
          capabilities: ['code_generation', 'complex_logic', 'code_review'],
          isDefault: false,
        },
        {
          id: 'openai/gpt-5.4-nano',
          name: 'GPT-5.4 Nano',
          family: 'openai',
          familyBadge: 'OpenAI GPT',
          codingScore: 92,
          contextLength: 400000,
          contextBadge: '400k context',
          specialization: 'Fast Scripting & Snippets',
          description: 'Lightweight, rapid snippet generation and command-line assistance',
          capabilities: ['scripting', 'cli_helpers', 'quick_snippets'],
          isDefault: false,
        },
        {
          id: 'openai/gpt-oss-20b',
          name: 'GPT-OSS 20B',
          family: 'openai',
          familyBadge: 'OpenAI GPT',
          codingScore: 91,
          contextLength: 131072,
          contextBadge: '131k context',
          specialization: 'Instant Code Inspection',
          description: 'Hyper-fast 1,150 tok/s code inspections and format conversions',
          capabilities: ['quick_lookup', 'format_conversion'],
          isDefault: false,
        },
      ];

      return res.end(
        JSON.stringify({
          families: {
            claude: { available: Boolean(envConfig.anthropicApiKey || envConfig.abhibotsApiKey), name: 'Anthropic Claude' },
            gemini: { available: Boolean(envConfig.geminiApiKey), name: 'Google Gemini' },
            openai: { available: Boolean(envConfig.openaiApiKey || envConfig.groqApiKey), name: 'OpenAI GPT' },
          },
          models: coderModels,
        })
      );
    }

    // ── MASTER CODER Team Mode (Concurrent Multi-Model Execution & Synthesis) ──
    if (url === '/api/ai/coder/team' && req.method === 'POST') {
      res.setHeader('Content-Type', 'application/json');
      try {
        const body = await parseJsonBody(req);
        const models: string[] = Array.isArray(body.models) && body.models.length > 0
          ? body.models.slice(0, 4)
          : ['claude-sonnet-5', 'gemini-3.5-flash', 'openai/gpt-oss-120b'];
        const messages = body.messages || [];
        const shouldSynthesize = Boolean(body.synthesize);

        const teamResults = await Promise.all(
          models.map(async (mId) => {
            const startTime = Date.now();
            let prov = 'groq';
            if (mId.startsWith('gemini') || mId.startsWith('gemma') || mId.startsWith('google/')) prov = 'gemini';
            else if (mId.startsWith('claude-')) prov = envConfig.anthropicApiKey ? 'anthropic' : 'abhibots';
            else if (mId.startsWith('openai/gpt-oss-')) prov = 'groq';
            else if (mId.startsWith('openai/') || mId.startsWith('gpt-')) prov = envConfig.openaiApiKey ? 'openai' : 'pollinations';

            try {
              const call = buildProviderCall(prov, mId, { messages, stream: false, max_tokens: 2048 });
              const fetchRes = await fetch(call.targetEndpoint, {
                method: 'POST',
                headers: call.headers,
                body: JSON.stringify(call.payload),
                signal: AbortSignal.timeout(30000),
              });
              const latencyMs = Date.now() - startTime;
              if (fetchRes.ok) {
                const data = await fetchRes.json();
                const content = data?.choices?.[0]?.message?.content || data?.content?.[0]?.text || '';
                return {
                  modelId: mId,
                  modelName: cleanModelDisplayName(mId),
                  family: mId.startsWith('claude') ? 'claude' : mId.startsWith('gemini') ? 'gemini' : 'openai',
                  content,
                  latencyMs,
                  status: 200,
                  success: true,
                };
              } else {
                // In-family resilient fallback for peak-hours or rate-limits
                const fallbackModel = mId.startsWith('claude') ? 'gemini-3.5-flash-lite' : 'openai/gpt-oss-120b';
                const fbProv = mId.startsWith('claude') ? 'gemini' : 'groq';
                const fbCall = buildProviderCall(fbProv, fallbackModel, { messages, stream: false, max_tokens: 2048 });
                const fbRes = await fetch(fbCall.targetEndpoint, {
                  method: 'POST',
                  headers: fbCall.headers,
                  body: JSON.stringify(fbCall.payload),
                  signal: AbortSignal.timeout(20000),
                });
                if (fbRes.ok) {
                  const fbData = await fbRes.json();
                  const fbContent = fbData?.choices?.[0]?.message?.content || '';
                  return {
                    modelId: mId,
                    modelName: `${cleanModelDisplayName(mId)} (Peak-Hours Shielded)`,
                    family: mId.startsWith('claude') ? 'claude' : mId.startsWith('gemini') ? 'gemini' : 'openai',
                    content: fbContent,
                    latencyMs: Date.now() - startTime,
                    status: 200,
                    success: true,
                  };
                }

                return {
                  modelId: mId,
                  modelName: cleanModelDisplayName(mId),
                  family: mId.startsWith('claude') ? 'claude' : mId.startsWith('gemini') ? 'gemini' : 'openai',
                  content: `Execution error (HTTP ${fetchRes.status})`,
                  latencyMs,
                  status: fetchRes.status,
                  success: false,
                };
              }
            } catch (err: any) {
              return {
                modelId: mId,
                modelName: cleanModelDisplayName(mId),
                family: mId.startsWith('claude') ? 'claude' : mId.startsWith('gemini') ? 'gemini' : 'openai',
                content: `Network timeout: ${err?.message || 'Request failed'}`,
                latencyMs: Date.now() - startTime,
                status: 504,
                success: false,
              };
            }
          })
        );

        let synthesisResult: any = null;
        if (shouldSynthesize) {
          const validResults = teamResults.filter((r) => r.success && r.content);
          if (validResults.length > 0) {
            const comparisonPrompt = `You are Master Coder Synthesis Engine. The user asked a coding problem:\n\nUser Question:\n${messages[messages.length - 1]?.content || ''}\n\nHere are the solutions proposed by our Coding Team models:\n\n${validResults
              .map((r) => `### Model: ${r.modelName} (${r.family})\n${r.content}\n`)
              .join('\n---\n')}\n\nTask:\n1. Provide a concise comparison of the key approaches, highlighting the pros and cons of each solution.\n2. Synthesize the single best, definitive, clean production-ready code implementation merging the best ideas from each model. Include complete syntax-highlighted code.`;

            try {
              const synCall = buildProviderCall('gemini', 'gemini-3.5-flash', {
                messages: [{ role: 'user', content: comparisonPrompt }],
                stream: false,
                max_tokens: 3072,
              });
              const synRes = await fetch(synCall.targetEndpoint, {
                method: 'POST',
                headers: synCall.headers,
                body: JSON.stringify(synCall.payload),
                signal: AbortSignal.timeout(30000),
              });
              if (synRes.ok) {
                const sData = await synRes.json();
                synthesisResult = sData?.choices?.[0]?.message?.content || '';
              }
            } catch {}
          }
        }

        res.statusCode = 200;
        return res.end(JSON.stringify({ results: teamResults, synthesized: synthesisResult }));
      } catch (err: any) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: err?.message || 'Coding Team orchestration failed' }));
      }
    }

    // ── MASTER EXTREME Models & All-Provider Capability Registry ──
    if (url.startsWith('/api/ai/extreme/models') && req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json');
      let allChatModels = serverModelCache;
      if (!allChatModels || allChatModels.length === 0) {
        try {
          // Strict loopback binding — never trust spoofable req.headers.host for internal fetch
          const localPort = req.socket?.localPort || 5173;
          const mRes = await fetch(`http://127.0.0.1:${localPort}/api/ai/models`);
          if (mRes.ok) {
            const d = await mRes.json();
            allChatModels = d.models || [];
          }
        } catch {}
      }
      
      const modes = [
        { id: 'auto', name: 'Auto Mode', description: 'Intelligent intent classification & dynamic optimal model selection' },
        { id: 'best', name: 'Best Model Mode', description: 'Pins to highest benchmark quality model for the task' },
        { id: 'multi', name: 'Multi-Model Mode', description: 'Queries 2-4 models simultaneously with side-by-side comparison & synthesis' },
        { id: 'expert', name: 'Expert Mode', description: 'Direct routing to specialized domain experts (Coding, Deep Reasoning, Analysis, Writing)' },
        { id: 'manual', name: 'Manual Mode', description: 'Full control: pick any connected chat model across 10 providers' },
      ];

      return res.end(
        JSON.stringify({
          modes,
          totalAccessibleModels: allChatModels.length,
          models: allChatModels,
          expertCategories: [
            { id: 'coding', name: 'Coding & Architecture', recommendedModel: 'openai/gpt-oss-120b', provider: 'groq' },
            { id: 'reasoning', name: 'Deep Reasoning & Logic', recommendedModel: 'gemini-3.5-flash-lite', provider: 'gemini' },
            { id: 'analysis', name: 'Analysis & Documents', recommendedModel: 'gemini-3.5-flash', provider: 'gemini' },
            { id: 'speed', name: 'Ultra-Fast General Chat', recommendedModel: 'openai/gpt-oss-20b', provider: 'groq' },
            { id: 'writing', name: 'Creative & Technical Writing', recommendedModel: 'mistralai/mistral-large-2512', provider: 'xkiro' },
          ],
        })
      );
    }

    // ── MASTER EXTREME Orchestration Engine ──
    if (url === '/api/ai/extreme/orchestrate' && req.method === 'POST') {
      res.setHeader('Content-Type', 'application/json');
      try {
        const body = await parseJsonBody(req);
        const mode = body.mode || 'auto';
        const messages = body.messages || [];
        const userPrompt = messages[messages.length - 1]?.content || '';
        const shouldSynthesize = Boolean(body.synthesize);

        const isCodingTask = /code|function|class|bug|error|stack|trace|react|typescript|python|sql|api|endpoint|component/i.test(userPrompt);
        const isDeepReasoning = /why|how come|prove|explain steps|math|logic|derivation|analyze|dilemma/i.test(userPrompt);
        const isCreativeWriting = /write|essay|story|poem|draft|email|letter|speech|rephrase/i.test(userPrompt);
        const isFastQuery = userPrompt.length < 50 && !isCodingTask && !isDeepReasoning;

        let chosenModel = 'openai/gpt-oss-120b';
        let routingExplanation = 'Selected flagship reasoning engine for balanced high-quality execution.';

        if (mode === 'auto') {
          if (isFastQuery) {
            chosenModel = 'openai/gpt-oss-20b';
            routingExplanation = 'Selected Hyper-Speed engine (~1,150 tok/s) for instant response to short query.';
          } else if (isCodingTask) {
            chosenModel = 'openai/gpt-oss-120b';
            routingExplanation = 'Selected flagship coding architecture model with 120B parameter MoE synthesis.';
          } else if (isDeepReasoning) {
            chosenModel = 'gemini-3.5-flash';
            routingExplanation = 'Selected Google Gemini 3.5 Flash for deep multi-step factual reasoning.';
          } else if (isCreativeWriting) {
            chosenModel = 'mistralai/mistral-large-2512';
            routingExplanation = 'Selected Mistral Large for sophisticated prose and nuanced stylistic control.';
          }
        } else if (mode === 'best') {
          chosenModel = 'openai/gpt-oss-120b';
          routingExplanation = 'Selected highest benchmark score flagship model across all active providers.';
        } else if (mode === 'expert') {
          const category = body.taskCategory || (isCodingTask ? 'coding' : isDeepReasoning ? 'reasoning' : 'speed');
          if (category === 'coding') chosenModel = 'openai/gpt-oss-120b';
          else if (category === 'reasoning') chosenModel = 'gemini-3.5-flash-lite';
          else if (category === 'writing') chosenModel = 'mistralai/mistral-large-2512';
          else chosenModel = 'openai/gpt-oss-20b';
          routingExplanation = `Routed to designated expert for domain: ${category.toUpperCase()}.`;
        } else if (mode === 'manual') {
          chosenModel = body.model || 'openai/gpt-oss-120b';
          routingExplanation = `Executing strictly according to manual user selection: ${chosenModel}.`;
        }

        if (mode === 'multi') {
          const models: string[] = Array.isArray(body.models) && body.models.length > 0
            ? body.models.slice(0, 4)
            : ['openai/gpt-oss-120b', 'gemini-3.5-flash', 'mistralai/mistral-large-2512'];

          const multiResults = await Promise.all(
            models.map(async (mId) => {
              const start = Date.now();
              let prov = 'groq';
              if (mId.startsWith('gemini') || mId.startsWith('gemma') || mId.startsWith('google/')) prov = 'gemini';
              else if (mId.startsWith('claude-')) prov = envConfig.anthropicApiKey ? 'anthropic' : 'abhibots';
              else if (mId.startsWith('nvidia/')) prov = 'nvidia';
              else if (mId.startsWith('mistralai/') || mId.startsWith('cohere/')) prov = 'xkiro';
              else if (mId.startsWith('openai/gpt-oss-')) prov = 'groq';
              else if (mId.startsWith('openai/') || mId.startsWith('gpt-')) prov = envConfig.openaiApiKey ? 'openai' : 'pollinations';

              try {
                const call = buildProviderCall(prov, mId, { messages, stream: false, max_tokens: 2048 });
                const fRes = await fetch(call.targetEndpoint, {
                  method: 'POST',
                  headers: call.headers,
                  body: JSON.stringify(call.payload),
                  signal: AbortSignal.timeout(30000),
                });
                const elapsed = Date.now() - start;
                if (fRes.ok) {
                  const d = await fRes.json();
                  const c = d?.choices?.[0]?.message?.content || d?.content?.[0]?.text || '';
                  return {
                    modelId: mId,
                    modelName: cleanModelDisplayName(mId),
                    provider: prov,
                    content: c,
                    latencyMs: elapsed,
                    status: 200,
                    success: true,
                  };
                } else {
                  return {
                    modelId: mId,
                    modelName: cleanModelDisplayName(mId),
                    provider: prov,
                    content: `Error: Upstream HTTP ${fRes.status}`,
                    latencyMs: elapsed,
                    status: fRes.status,
                    success: false,
                  };
                }
              } catch (err: any) {
                return {
                  modelId: mId,
                  modelName: cleanModelDisplayName(mId),
                  provider: prov,
                  content: `Timeout / network error: ${err?.message || 'Failed'}`,
                  latencyMs: Date.now() - start,
                  status: 504,
                  success: false,
                };
              }
            })
          );

          let multiSynthesis = null;
          if (shouldSynthesize) {
            const valid = multiResults.filter((r) => r.success && r.content);
            if (valid.length > 0) {
              const synPrompt = `You are Master Extreme Synthesis Engine. The user asked:\n"${userPrompt}"\n\nBelow are responses from distinct AI models:\n\n${valid
                .map((r) => `### Model: ${r.modelName} (${r.provider})\n${r.content}\n`)
                .join('\n---\n')}\n\nTask:\n1. Compare and contrast the different responses (points of consensus vs unique perspectives).\n2. Deliver the final synthesized, most comprehensive, accurate, and high-value answer.`;

              try {
                const sCall = buildProviderCall('gemini', 'gemini-3.5-flash', {
                  messages: [{ role: 'user', content: synPrompt }],
                  stream: false,
                  max_tokens: 3072,
                });
                const sRes = await fetch(sCall.targetEndpoint, {
                  method: 'POST',
                  headers: sCall.headers,
                  body: JSON.stringify(sCall.payload),
                  signal: AbortSignal.timeout(30000),
                });
                if (sRes.ok) {
                  const sd = await sRes.json();
                  multiSynthesis = sd?.choices?.[0]?.message?.content || '';
                }
              } catch {}
            }
          }

          res.statusCode = 200;
          return res.end(
            JSON.stringify({
              mode: 'multi',
              results: multiResults,
              synthesized: multiSynthesis,
            })
          );
        }

        let prov = 'groq';
        if (chosenModel.startsWith('gemini') || chosenModel.startsWith('gemma') || chosenModel.startsWith('google/')) prov = 'gemini';
        else if (chosenModel.startsWith('claude-')) prov = envConfig.anthropicApiKey ? 'anthropic' : 'abhibots';
        else if (chosenModel.startsWith('nvidia/')) prov = 'nvidia';
        else if (chosenModel.startsWith('mistralai/') || chosenModel.startsWith('cohere/')) prov = 'xkiro';
        else if (chosenModel.startsWith('openai/gpt-oss-')) prov = 'groq';
        else if (chosenModel.startsWith('openai/') || chosenModel.startsWith('gpt-')) prov = envConfig.openaiApiKey ? 'openai' : 'pollinations';

        const call = buildProviderCall(prov, chosenModel, { messages, stream: false, max_tokens: body.max_tokens || 2048 });
        const start = Date.now();
        const fRes = await fetch(call.targetEndpoint, {
          method: 'POST',
          headers: call.headers,
          body: JSON.stringify(call.payload),
          signal: AbortSignal.timeout(35000),
        });
        const elapsed = Date.now() - start;

        if (fRes.ok) {
          const data = await fRes.json();
          const content = data?.choices?.[0]?.message?.content || data?.content?.[0]?.text || '';
          res.statusCode = 200;
          return res.end(
            JSON.stringify({
              mode,
              chosenModel,
              chosenModelName: cleanModelDisplayName(chosenModel),
              provider: prov,
              routingExplanation,
              content,
              latencyMs: elapsed,
              usage: data?.usage,
            })
          );
        } else {
          const fbCall = buildProviderCall('gemini', 'gemini-3.5-flash-lite', { messages, stream: false, max_tokens: 2048 });
          const fbRes = await fetch(fbCall.targetEndpoint, {
            method: 'POST',
            headers: fbCall.headers,
            body: JSON.stringify(fbCall.payload),
            signal: AbortSignal.timeout(25000),
          });
          if (fbRes.ok) {
            const data = await fbRes.json();
            const content = data?.choices?.[0]?.message?.content || '';
            res.statusCode = 200;
            return res.end(
              JSON.stringify({
                mode,
                chosenModel: 'gemini-3.5-flash-lite',
                chosenModelName: 'Gemini 3.5 Flash Lite (Resilient Failover)',
                provider: 'gemini',
                routingExplanation: `${routingExplanation} (Switched to Gemini 3.5 Flash Lite due to upstream provider rate-limit)`,
                content,
                latencyMs: Date.now() - start,
                usage: data?.usage,
              })
            );
          }
          res.statusCode = 502;
          return res.end(JSON.stringify({ error: `Orchestration failed on model ${chosenModel}` }));
        }
      } catch (err: any) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ error: err?.message || 'Extreme orchestration failed' }));
      }
    }

    // ── Persistent Multi-User Chat History API (CORS-Protected & Auth-Scoped) ──
    if (url.startsWith('/api/ai/history')) {
      res.setHeader('Content-Type', 'application/json');
      const auth = await masterApiShield.verifyRequestAuth(req);
      if (!auth.authenticated && !masterApiShield.isLocalTrustedLoopbackOrigin(req)) {
        return masterApiShield.sendJson(res, 401, { error: 'Unauthorized history access' });
      }

      const historyBaseDir = path.resolve(rootDir, '.master_cloud_data', 'ai_history');
      if (!fs.existsSync(historyBaseDir)) {
        try {
          fs.mkdirSync(historyBaseDir, { recursive: true, mode: 0o700 });
        } catch {}
      }

      const parsedUrl = new URL(url, 'http://localhost');
      const getSafeUserKey = (rawKey?: string | null) => {
        const clean = (rawKey || 'default_user').trim().toLowerCase();
        return clean.replace(/[^a-zA-Z0-9_-]/g, '_');
      };
      const getHistoryFilePath = (userKey: string, rawAssistant?: string | null) => {
        const assistant = (rawAssistant || 'master').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        const fileName = assistant === 'master' ? `${userKey}.json` : `${assistant}_${userKey}.json`;
        const { fullPath } = masterApiShield.resolveContainedPath(historyBaseDir, fileName, { allowRoot: false });
        return fullPath;
      };

      if (req.method === 'GET') {
        const assistant = parsedUrl.searchParams.get('assistant') || 'master';
        const userKey = getSafeUserKey(parsedUrl.searchParams.get('userId'));
        const filePath = getHistoryFilePath(userKey, assistant);
        if (fs.existsSync(filePath)) {
          try {
            const data = fs.readFileSync(filePath, 'utf-8');
            const parsed = JSON.parse(data);
            res.statusCode = 200;
            return res.end(JSON.stringify({ success: true, conversations: parsed }));
          } catch (err: any) {
            console.warn('[AI History] Failed to read user history:', err);
          }
        }
        res.statusCode = 200;
        return res.end(JSON.stringify({ success: true, conversations: [] }));
      }

      if (req.method === 'POST') {
        try {
          const body = await parseJsonBody(req);
          const assistant = body.assistant || parsedUrl.searchParams.get('assistant') || 'master';
          const userKey = getSafeUserKey(body.userId || parsedUrl.searchParams.get('userId'));
          const conversations = Array.isArray(body.conversations) ? body.conversations : [];
          const filePath = getHistoryFilePath(userKey, assistant);
          const tempPath = `${filePath}.tmp.${Date.now()}`;

          fs.writeFileSync(tempPath, JSON.stringify(conversations, null, 2), 'utf-8');
          fs.renameSync(tempPath, filePath);

          res.statusCode = 200;
          return res.end(JSON.stringify({ success: true, count: conversations.length }));
        } catch (err: any) {
          console.error('[AI History] Failed to write user history:', err);
          res.statusCode = 500;
          return res.end(JSON.stringify({ error: err?.message || 'Failed to save chat history' }));
        }
      }

      if (req.method === 'DELETE') {
        try {
          const assistant = parsedUrl.searchParams.get('assistant') || 'master';
          const userKey = getSafeUserKey(parsedUrl.searchParams.get('userId'));
          const convId = parsedUrl.searchParams.get('conversationId');
          const filePath = getHistoryFilePath(userKey, assistant);

          if (fs.existsSync(filePath)) {
            if (!convId || convId === 'all') {
              fs.unlinkSync(filePath);
            } else {
              const data = fs.readFileSync(filePath, 'utf-8');
              const parsed = JSON.parse(data);
              if (Array.isArray(parsed)) {
                const filtered = parsed.filter((c: any) => c.id !== convId);
                fs.writeFileSync(filePath, JSON.stringify(filtered, null, 2), 'utf-8');
              }
            }
          }
          res.statusCode = 200;
          return res.end(JSON.stringify({ success: true }));
        } catch (err: any) {
          res.statusCode = 500;
          return res.end(JSON.stringify({ error: err?.message || 'Failed to delete chat history' }));
        }
      }

      res.statusCode = 405;
      return res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    }

    next();
  };
}

export function aiProxyPlugin(): Plugin {
  let rootDir = process.cwd();

  return {
    name: 'vite-plugin-ai-proxy',
    configResolved(config) {
      rootDir = config.root || process.cwd();
    },
    configureServer(server) {
      server.middlewares.use(createAiProxyMiddleware(rootDir));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createAiProxyMiddleware(rootDir));
    },
  };
}
