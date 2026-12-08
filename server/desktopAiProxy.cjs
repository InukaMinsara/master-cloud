/**
 * server/desktopAiProxy.cjs
 * ─────────────────────────────────────────────────────────────
 * Standalone CommonJS AI Proxy for Master Cloud Desktop (.exe)
 * Handles /api/ai/chat, /api/ai/models, /api/ai/status inside
 * Electron's local app server with Groq/Gemini/OpenRouter + keyless
 * Pollinations failover so Copilot works out of the box.
 * ─────────────────────────────────────────────────────────────
 */
const fs = require('fs');
const path = require('path');
const os = require('os');

function loadAiEnvConfig() {
  const cfg = {
    groqEndpoint: 'https://api.groq.com/openai/v1',
    groqApiKey: process.env.GROQ_API_KEY || '',
    geminiEndpoint: 'https://generativelanguage.googleapis.com/v1beta/openai',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    openrouterEndpoint: 'https://openrouter.ai/api/v1',
    openrouterApiKey: process.env.OPENROUTER_API_KEY || '',
    xkiroEndpoint: 'https://api.xkiro.com/v1',
    xkiroApiKey: process.env.XKIRO_API_KEY || '',
    nvidiaEndpoint: 'https://integrate.api.nvidia.com/v1',
    nvidiaApiKey: process.env.NVIDIA_API_KEY || '',
    pollinationsEndpoint: 'https://gen.pollinations.ai',
    pollinationsApiKey: process.env.POLLINATIONS_API_KEY || '',
  };

  const candidates = [
    path.join(os.homedir(), '.mastercloud', '.env.local'),
    path.join(os.homedir(), '.mastercloud', '.env'),
    path.join(__dirname, '..', '.env.local'),
    path.join(__dirname, '..', '.env'),
    path.join(process.resourcesPath || '', 'app.asar.unpacked', '.env.local'),
    path.join(process.resourcesPath || '', 'app.asar.unpacked', '.env'),
    path.join(process.cwd(), '.env.local'),
    path.join(process.cwd(), '.env'),
  ];

  for (const file of candidates) {
    if (!file || !fs.existsSync(file)) continue;
    try {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      for (const raw of lines) {
        const line = raw.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq <= 0) continue;
        const k = line.slice(0, eq).trim();
        let v = line.slice(eq + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        if (!v) continue;
        if (k === 'GROQ_API_ENDPOINT') cfg.groqEndpoint = v.replace(/\/+$/, '');
        if (k === 'GROQ_API_KEY' && !cfg.groqApiKey) cfg.groqApiKey = v;
        if (k === 'GEMINI_API_ENDPOINT') cfg.geminiEndpoint = v.replace(/\/+$/, '');
        if (k === 'GEMINI_API_KEY' && !cfg.geminiApiKey) cfg.geminiApiKey = v;
        if (k === 'OPENROUTER_API_ENDPOINT') cfg.openrouterEndpoint = v.replace(/\/+$/, '');
        if (k === 'OPENROUTER_API_KEY' && !cfg.openrouterApiKey) cfg.openrouterApiKey = v;
        if (k === 'XKIRO_API_ENDPOINT') cfg.xkiroEndpoint = v.replace(/\/+$/, '');
        if (k === 'XKIRO_API_KEY' && !cfg.xkiroApiKey) cfg.xkiroApiKey = v;
        if (k === 'NVIDIA_API_ENDPOINT') cfg.nvidiaEndpoint = v.replace(/\/+$/, '');
        if (k === 'NVIDIA_API_KEY' && !cfg.nvidiaApiKey) cfg.nvidiaApiKey = v;
        if (k === 'POLLINATIONS_API_ENDPOINT') cfg.pollinationsEndpoint = v.replace(/\/+$/, '');
        if (k === 'POLLINATIONS_API_KEY' && !cfg.pollinationsApiKey) cfg.pollinationsApiKey = v;
      }
    } catch { /* ignore */ }
  }
  return cfg;
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res, status, data) {
  if (!res.headersSent) {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
    });
  }
  res.end(JSON.stringify(data));
}

function resolveProvider(modelId, cfg) {
  const m = String(modelId || 'openai/gpt-oss-120b');
  if (m.startsWith('gemini-') && cfg.geminiApiKey) return 'gemini';
  if ((m.includes(':free') || m.startsWith('openrouter/')) && cfg.openrouterApiKey) return 'openrouter';
  if (m.startsWith('nvidia/') && cfg.nvidiaApiKey) return 'nvidia';
  if (cfg.groqApiKey) return 'groq';
  if (cfg.geminiApiKey) return 'gemini';
  if (cfg.openrouterApiKey) return 'openrouter';
  return 'pollinations';
}

function buildUpstreamCall(prov, model, body, cfg) {
  const messages = Array.isArray(body.messages) ? body.messages : [{ role: 'user', content: 'Hello' }];
  const stream = Boolean(body.stream);
  const payload = {
    model,
    messages,
    stream,
  };
  if (typeof body.temperature === 'number') payload.temperature = body.temperature;
  if (typeof body.max_tokens === 'number') payload.max_tokens = body.max_tokens;

  const headers = { 'Content-Type': 'application/json' };
  let url = 'https://text.pollinations.ai/openai';

  if (prov === 'groq' && cfg.groqApiKey) {
    url = `${cfg.groqEndpoint}/chat/completions`;
    headers['Authorization'] = `Bearer ${cfg.groqApiKey}`;
  } else if (prov === 'gemini' && cfg.geminiApiKey) {
    url = `${cfg.geminiEndpoint}/chat/completions`;
    headers['Authorization'] = `Bearer ${cfg.geminiApiKey}`;
  } else if (prov === 'openrouter' && cfg.openrouterApiKey) {
    url = `${cfg.openrouterEndpoint}/chat/completions`;
    headers['Authorization'] = `Bearer ${cfg.openrouterApiKey}`;
    headers['HTTP-Referer'] = 'https://mastercloud.local';
    headers['X-Title'] = 'MASTER CLOUD';
  } else if (prov === 'nvidia' && cfg.nvidiaApiKey) {
    url = `${cfg.nvidiaEndpoint}/chat/completions`;
    headers['Authorization'] = `Bearer ${cfg.nvidiaApiKey}`;
  } else if (prov === 'xkiro' && cfg.xkiroApiKey) {
    url = `${cfg.xkiroEndpoint}/chat/completions`;
    headers['Authorization'] = `Bearer ${cfg.xkiroApiKey}`;
  } else {
    payload.model = 'openai';
    if (cfg.pollinationsApiKey) {
      url = `${cfg.pollinationsEndpoint}/v1/chat/completions`;
      headers['Authorization'] = `Bearer ${cfg.pollinationsApiKey}`;
    } else {
      url = 'https://text.pollinations.ai/openai';
    }
  }

  return { url, headers, payload };
}

async function handleDesktopAiRequest(req, res, pathname) {
  if (!pathname.startsWith('/api/ai/')) return false;
  const cfg = loadAiEnvConfig();

  if (pathname === '/api/ai/status' && req.method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      desktop: true,
      providers: {
        groq: Boolean(cfg.groqApiKey),
        gemini: Boolean(cfg.geminiApiKey),
        openrouter: Boolean(cfg.openrouterApiKey),
        pollinations: true,
      },
    });
    return true;
  }

  if (pathname === '/api/ai/models' && req.method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      models: [
        { id: 'openai/gpt-oss-120b', name: 'ChatGPT (GPT-OSS 120B)', provider: 'groq', isDefault: true },
        { id: 'qwen/qwen3.8-27b', name: 'Qwen 3.8 27B', provider: 'groq', isDefault: false },
        { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', provider: 'gemini', isDefault: false },
        { id: 'openai', name: 'Pollinations OpenAI (Keyless)', provider: 'pollinations', isDefault: false },
      ],
    });
    return true;
  }

  if (pathname === '/api/ai/chat' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const requestedModel = String(body.model || 'openai/gpt-oss-120b');
    const primaryProv = resolveProvider(requestedModel, cfg);

    const attempts = [
      { prov: primaryProv, model: requestedModel },
      ...(cfg.groqApiKey ? [{ prov: 'groq', model: 'openai/gpt-oss-120b' }, { prov: 'groq', model: 'llama-3.3-70b-versatile' }] : []),
      ...(cfg.geminiApiKey ? [{ prov: 'gemini', model: 'gemini-2.5-flash' }] : []),
      { prov: 'pollinations', model: 'openai' },
    ];

    // Deduplicate attempts
    const seen = new Set();
    const queue = attempts.filter((a) => {
      const k = `${a.prov}:${a.model}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    let lastStatus = 502;
    let lastError = 'All AI providers failed';

    for (const cand of queue) {
      try {
        const call = buildUpstreamCall(cand.prov, cand.model, body, cfg);
        const upstream = await fetch(call.url, {
          method: 'POST',
          headers: call.headers,
          body: JSON.stringify(call.payload),
          signal: AbortSignal.timeout(25000),
        });

        if (!upstream.ok) {
          lastStatus = upstream.status;
          lastError = await upstream.text().catch(() => upstream.statusText);
          continue;
        }

        if (body.stream && upstream.body) {
          res.writeHead(200, {
            'Content-Type': upstream.headers.get('content-type') || 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
          });
          const reader = upstream.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) res.write(Buffer.from(value));
          }
          res.end();
          return true;
        }

        const data = await upstream.json().catch(() => null);
        const text = data?.choices?.[0]?.message?.content;
        if (text) {
          sendJson(res, 200, data);
          return true;
        }
      } catch (err) {
        lastError = err?.message || String(err);
      }
    }

    sendJson(res, lastStatus, {
      error: { message: `Copilot upstream error: ${lastError}` },
    });
    return true;
  }

  sendJson(res, 404, { error: { message: `Unknown AI endpoint: ${pathname}` } });
  return true;
}

module.exports = { handleDesktopAiRequest };
