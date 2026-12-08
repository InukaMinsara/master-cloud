import { PicsAiModelInfo } from '../types';

export interface PicsGenerateParams {
  prompt: string;
  negativePrompt?: string;
  model?: string;
  width?: number;
  height?: number;
  stylePreset?: string;
  allowFailover?: boolean;
  customGeminiKey?: string;
  customPollinationsKey?: string;
}

export interface PicsGenerateResult {
  ok: boolean;
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  modelUsed: string;
  requestedModel: string;
  provider: string;
  fallbackUsed?: boolean;
  fallbackReason?: string;
  latencyMs: number;
}

export interface PicsEditParams {
  prompt: string;
  imageDataUrl: string;
  model?: string;
  allowFailover?: boolean;
  customGeminiKey?: string;
  customPollinationsKey?: string;
}

export interface DesignerCopyResult {
  headline: string;
  subtitle: string;
  badge: string;
  cta: string;
  imagePrompt: string;
}

const PUTER_FREE_CLIENT_MODELS: PicsAiModelInfo[] = [
  {
    id: 'puter/black-forest-labs/FLUX.1-schnell',
    name: 'Puter Cloud FLUX.1 Schnell (Browser)',
    provider: 'puter',
    family: 'puter',
    description: 'Zero-server free browser synthesis via Puter.js',
    supportsEdit: false,
    freeUnlimited: true,
  },
  {
    id: 'puter/gpt-image-1',
    name: 'Puter Cloud GPT-Image-1 (Browser)',
    provider: 'puter',
    family: 'puter',
    description: 'Browser Puter AI engine for rich composition & text rendering',
    supportsEdit: false,
    freeUnlimited: true,
  },
];

function imgElementToDataUrl(img: HTMLImageElement, w: number, h: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || w;
  canvas.height = img.naturalHeight || h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return img.src;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  try {
    return canvas.toDataURL('image/png');
  } catch {
    return img.src;
  }
}

export async function fetchPicsModels(): Promise<PicsAiModelInfo[]> {
  try {
    const res = await fetch('/api/pics/models', { signal: AbortSignal.timeout(7000) });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.models)) {
        return [...data.models, ...PUTER_FREE_CLIENT_MODELS];
      }
    }
  } catch {}

  return [
    {
      id: 'auto-imagen',
      name: 'Auto Smart Imagen (Free Unlimited)',
      provider: 'auto',
      family: 'auto',
      description: 'Automatic fastest free image engine router',
      supportsEdit: true,
      freeUnlimited: true,
      recommended: true,
    },
    {
      id: 'tongyi-mai/z-image-turbo',
      name: 'Z-Image Turbo',
      provider: 'pollinations',
      family: 'imagen',
      description: 'Fast studio synthesis',
      supportsEdit: false,
      freeUnlimited: true,
    },
    {
      id: 'microsoft/mai-image-2.7-flash',
      name: 'Microsoft MAI Image 2.7 Flash',
      provider: 'pollinations',
      family: 'microsoft',
      description: 'Microsoft Designer generation + editing',
      supportsEdit: true,
      freeUnlimited: true,
    },
    {
      id: 'black-forest-labs/flux.1-kontext-pro',
      name: 'FLUX.1 Kontext Pro',
      provider: 'pollinations',
      family: 'flux',
      description: 'Photoshop magic edit & image-to-image engine',
      supportsEdit: true,
      freeUnlimited: true,
    },
    ...PUTER_FREE_CLIENT_MODELS,
  ];
}

export async function generatePicsImage(params: PicsGenerateParams): Promise<PicsGenerateResult> {
  const t0 = performance.now();
  const modelId = params.model || 'auto-imagen';
  const w = params.width || 1024;
  const h = params.height || 1024;

  // Browser-direct Puter.js Free Unlimited Engine
  if (modelId.startsWith('puter/')) {
    const realModel = modelId.replace(/^puter\//, '');
    const mod = await import('@heyputer/puter.js');
    const puter = (mod as any).default || (mod as any).puter || mod;
    if (!puter?.ai?.txt2img) {
      throw new Error('Puter browser AI client unavailable in this environment');
    }
    const imgEl = await puter.ai.txt2img(params.prompt, { model: realModel, width: w, height: h });
    const dataUrl = imgElementToDataUrl(imgEl, w, h);
    return {
      ok: true,
      dataUrl,
      mimeType: 'image/png',
      width: imgEl.naturalWidth || w,
      height: imgEl.naturalHeight || h,
      modelUsed: realModel,
      requestedModel: modelId,
      provider: 'puter',
      latencyMs: Math.round(performance.now() - t0),
    };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.customGeminiKey) headers['x-gemini-api-key'] = params.customGeminiKey;
  if (params.customPollinationsKey) headers['x-pollinations-api-key'] = params.customPollinationsKey;

  const res = await fetch('/api/pics/generate', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      prompt: params.prompt,
      negativePrompt: params.negativePrompt,
      model: modelId,
      width: w,
      height: h,
      stylePreset: params.stylePreset,
      allowFailover: params.allowFailover !== false,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.dataUrl) {
    throw new Error(data?.error || `Generation failed (HTTP ${res.status})`);
  }
  return data as PicsGenerateResult;
}

export async function editPicsImage(params: PicsEditParams): Promise<PicsGenerateResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.customGeminiKey) headers['x-gemini-api-key'] = params.customGeminiKey;
  if (params.customPollinationsKey) headers['x-pollinations-api-key'] = params.customPollinationsKey;

  const res = await fetch('/api/pics/edit', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      prompt: params.prompt,
      imageDataUrl: params.imageDataUrl,
      model: params.model || 'black-forest-labs/flux.1-kontext-pro',
      allowFailover: params.allowFailover !== false,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.dataUrl) {
    throw new Error(data?.error || `AI Edit failed (HTTP ${res.status})`);
  }
  return data as PicsGenerateResult;
}

export async function enhancePicsPrompt(prompt: string): Promise<string> {
  try {
    const res = await fetch('/api/pics/enhance-prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, mode: 'enhance' }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.enhancedPrompt) return data.enhancedPrompt;
    }
  } catch {}
  return `${prompt}, 85mm studio prime lens, golden rim lighting, rich contrast, ultra sharp textures`;
}

export async function generateDesignerCopy(topic: string): Promise<DesignerCopyResult> {
  try {
    const res = await fetch('/api/pics/enhance-prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: topic, mode: 'designer-copy' }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.copy) return data.copy;
    }
  } catch {}
  return {
    headline: topic.split(/\s+/).slice(0, 4).join(' ').toUpperCase() || 'FEATURED LAUNCH',
    subtitle: 'Crafted live in Master Pics Designer',
    badge: 'LIMITED DROP',
    cta: 'Explore Now →',
    imagePrompt: `${topic}, modern sleek commercial studio artwork, dramatic lighting, clean negative space`,
  };
}
