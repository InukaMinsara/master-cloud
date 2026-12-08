/**
 * server/telegramPool.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * Owner-Managed Telegram Bot Storage Pool Controller.
 *
 * Uses ONLY the platform owner's configured Telegram Bot Token(s) and storage
 * Channel ID(s) from environment variables (.env / .env.local):
 *   TELEGRAM_BOT_TOKEN / TELEGRAM_BOT_TOKENS / TELEGRAM_BOT_TOKEN_2..10
 *   TELEGRAM_CHAT_ID   / TELEGRAM_CHAT_IDS   / TELEGRAM_CHAT_ID_2..10
 *
 * Never accepts third-party user bot tokens. Handles HTTP 429 FloodWait via
 * automatic backoff sleep + retry + failover so all users' encrypted chunks
 * upload reliably through the owner's Telegram bot infrastructure.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import fs from 'node:fs';
import path from 'node:path';

const cooldownUntilMs = new Map(); // botToken -> epochMs
let rrCounter = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseEnvFileMap(rootDirs) {
  const map = {};
  for (const dir of rootDirs) {
    if (!dir) continue;
    for (const fname of ['.env', '.env.local']) {
      const fpath = path.resolve(dir, fname);
      if (!fs.existsSync(fpath)) continue;
      try {
        for (const line of fs.readFileSync(fpath, 'utf8').split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const eq = trimmed.indexOf('=');
          if (eq <= 0) continue;
          const k = trimmed.slice(0, eq).trim();
          let v = trimmed.slice(eq + 1).trim();
          if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
            v = v.slice(1, -1);
          }
          if (v && !map[k]) map[k] = v;
        }
      } catch {}
    }
  }
  return map;
}

export function loadTelegramPool(rootDirs = [process.cwd()]) {
  const envMap = parseEnvFileMap(rootDirs);
  const readVar = (k) => (process.env[k] || envMap[k] || '').trim();

  const tokens = [];
  const chats = [];

  const pushUnique = (arr, raw) => {
    for (const part of String(raw || '').split(',')) {
      const val = part.trim();
      if (val && !arr.includes(val)) arr.push(val);
    }
  };

  pushUnique(tokens, readVar('TELEGRAM_BOT_TOKENS'));
  pushUnique(tokens, readVar('TELEGRAM_BOT_TOKEN'));
  for (let i = 1; i <= 10; i++) {
    pushUnique(tokens, readVar(`TELEGRAM_BOT_TOKEN_${i}`));
  }

  pushUnique(chats, readVar('TELEGRAM_CHAT_IDS') || readVar('VITE_TELEGRAM_CHAT_IDS'));
  pushUnique(chats, readVar('TELEGRAM_CHAT_ID') || readVar('VITE_TELEGRAM_CHAT_ID'));
  for (let i = 1; i <= 10; i++) {
    pushUnique(chats, readVar(`TELEGRAM_CHAT_ID_${i}`) || readVar(`VITE_TELEGRAM_CHAT_ID_${i}`));
  }

  const pool = [];
  const seenPairs = new Set();

  for (let i = 0; i < tokens.length; i++) {
    const botToken = tokens[i];
    const chatId = chats[i] || chats[0] || '';
    if (botToken && chatId) {
      const pairKey = `${botToken}::${chatId}`;
      if (!seenPairs.has(pairKey)) {
        seenPairs.add(pairKey);
        pool.push({
          botIndex: pool.length,
          botToken,
          chatId,
          label: i === 0 ? 'Owner Primary Bot' : `Owner Bot #${i + 1}`,
          source: 'owner_env',
        });
      }
    }
  }

  return pool;
}

function getOrderedCandidates(pool, preferredIndex = null) {
  const now = Date.now();
  const ready = [];
  const cooling = [];
  const start =
    Number.isInteger(preferredIndex) && preferredIndex >= 0
      ? preferredIndex % pool.length
      : rrCounter++ % pool.length;

  for (let offset = 0; offset < pool.length; offset++) {
    const slot = pool[(start + offset) % pool.length];
    const until = cooldownUntilMs.get(slot.botToken) || 0;
    if (until <= now) ready.push(slot);
    else cooling.push(slot);
  }
  return [...ready, ...cooling];
}

/**
 * Uploads a raw Node Buffer chunk strictly via Owner's Telegram Bot Token(s) with 429 FloodWait backoff & retry.
 */
export async function uploadChunkToTelegramPool(buffer, fileName, chunkIndex = null, rootDirs = [process.cwd()]) {
  const pool = loadTelegramPool(rootDirs);
  if (pool.length === 0) {
    throw new Error('Owner Telegram Bot Token / Chat ID not configured on server');
  }

  const partLabel = Number.isInteger(chunkIndex) ? chunkIndex : 0;
  let lastError = null;

  for (let round = 0; round < 3; round++) {
    const candidates = getOrderedCandidates(pool, Number.isInteger(chunkIndex) ? chunkIndex : null);
    let minWaitMs = 0;

    for (const slot of candidates) {
      const waitLeft = (cooldownUntilMs.get(slot.botToken) || 0) - Date.now();
      if (waitLeft > 0 && pool.length === 1) {
        await sleep(Math.min(waitLeft + 250, 32000));
      }

      try {
        const fd = new FormData();
        fd.append('document', new Blob([buffer], { type: 'application/octet-stream' }), `${fileName}.part${partLabel}.mcenc`);
        fd.append('caption', `MASTER_CLOUD_ENC#${partLabel}#${buffer.length}`);

        const upRes = await fetch(`https://api.telegram.org/bot${slot.botToken}/sendDocument?chat_id=${encodeURIComponent(slot.chatId)}`, {
          method: 'POST',
          body: fd,
          signal: AbortSignal.timeout(45000),
        });

        const json = await upRes.json().catch(() => null);
        if (upRes.status === 429 || json?.error_code === 429) {
          const retrySec = Number(json?.parameters?.retry_after || 5);
          const waitMs = Math.min((retrySec + 0.5) * 1000, 35000);
          cooldownUntilMs.set(slot.botToken, Date.now() + waitMs);
          minWaitMs = minWaitMs === 0 ? waitMs : Math.min(minWaitMs, waitMs);
          lastError = new Error(`Telegram 429 FloodWait (${retrySec}s) on owner bot #${slot.botIndex}`);
          continue;
        }

        if (!upRes.ok || !json?.ok || !json?.result?.document?.file_id) {
          lastError = new Error(json?.description || `Telegram HTTP ${upRes.status}`);
          continue;
        }

        const fileId = json.result.document.file_id;
        let filePath = '';
        try {
          const gRes = await fetch(`https://api.telegram.org/bot${slot.botToken}/getFile?file_id=${encodeURIComponent(fileId)}`, {
            signal: AbortSignal.timeout(10000),
          });
          const gJson = await gRes.json().catch(() => null);
          if (gJson?.ok && gJson?.result?.file_path) filePath = gJson.result.file_path;
        } catch {}

        return {
          index: partLabel,
          provider: 'telegram',
          fileId,
          filePath,
          botIndex: slot.botIndex,
          chatId: slot.chatId,
          size: buffer.length,
        };
      } catch (err) {
        lastError = err;
      }
    }

    if (minWaitMs > 0 && round < 2) {
      await sleep(minWaitMs);
    } else if (round < 2) {
      await sleep(1000 * (round + 1));
    }
  }

  throw lastError || new Error('Telegram owner bot upload failed');
}

/**
 * Relays a browser pre-encoded multipart FormData buffer strictly via Owner's Telegram Bot Token(s).
 */
export async function relayMultipartToTelegramPool(rawMultipartBuf, contentType, chunkHint = 0, rootDirs = [process.cwd()]) {
  const pool = loadTelegramPool(rootDirs);
  if (pool.length === 0) {
    return { status: 503, body: JSON.stringify({ ok: false, error: 'Owner Telegram storage bot not configured' }) };
  }

  let lastStatus = 502;
  let lastBody = '';

  for (let round = 0; round < 3; round++) {
    const candidates = getOrderedCandidates(pool, chunkHint);
    let minWaitMs = 0;

    for (const slot of candidates) {
      const waitLeft = (cooldownUntilMs.get(slot.botToken) || 0) - Date.now();
      if (waitLeft > 0 && pool.length === 1) {
        await sleep(Math.min(waitLeft + 250, 32000));
      }

      try {
        const upRes = await fetch(`https://api.telegram.org/bot${slot.botToken}/sendDocument?chat_id=${encodeURIComponent(slot.chatId)}`, {
          method: 'POST',
          headers: contentType ? { 'Content-Type': contentType } : undefined,
          body: rawMultipartBuf,
          signal: AbortSignal.timeout(45000),
        });

        const txt = await upRes.text();
        let parsed = null;
        try { parsed = JSON.parse(txt); } catch {}

        if (upRes.status === 429 || parsed?.error_code === 429) {
          const retrySec = Number(parsed?.parameters?.retry_after || 5);
          const waitMs = Math.min((retrySec + 0.5) * 1000, 35000);
          cooldownUntilMs.set(slot.botToken, Date.now() + waitMs);
          minWaitMs = minWaitMs === 0 ? waitMs : Math.min(minWaitMs, waitMs);
          lastStatus = 429;
          lastBody = txt;
          continue;
        }

        if (upRes.ok && parsed?.ok && parsed?.result?.document?.file_id) {
          let filePath = '';
          try {
            const gRes = await fetch(`https://api.telegram.org/bot${slot.botToken}/getFile?file_id=${encodeURIComponent(parsed.result.document.file_id)}`, {
              signal: AbortSignal.timeout(10000),
            });
            const gJson = await gRes.json().catch(() => null);
            if (gJson?.ok && gJson?.result?.file_path) filePath = gJson.result.file_path;
          } catch {}

          return {
            status: 200,
            body: JSON.stringify({
              ...parsed,
              botIndex: slot.botIndex,
              chatId: slot.chatId,
              filePath,
            }),
          };
        }

        lastStatus = upRes.status || 502;
        lastBody = txt;
      } catch (err) {
        lastStatus = 502;
        lastBody = JSON.stringify({ ok: false, error: err?.message || 'Telegram network error' });
      }
    }

    if (minWaitMs > 0 && round < 2) {
      await sleep(minWaitMs);
    } else if (round < 2 && lastStatus >= 500) {
      await sleep(1000 * (round + 1));
    } else {
      break;
    }
  }

  return { status: lastStatus, body: lastBody || JSON.stringify({ ok: false, error: 'Telegram upload failed' }) };
}

/**
 * Downloads a Telegram chunk buffer by file_id or file_path, trying preferred owner botIndex first then failover.
 */
export async function downloadFromTelegramPool(fileIdOrPath, preferredBotIndex = null, rootDirs = [process.cwd()]) {
  const pool = loadTelegramPool(rootDirs);
  if (pool.length === 0) {
    throw new Error('Owner Telegram storage bot not configured');
  }

  const ordered = Number.isInteger(preferredBotIndex) && preferredBotIndex >= 0 && preferredBotIndex < pool.length
    ? [pool[preferredBotIndex], ...pool.filter((_, idx) => idx !== preferredBotIndex)]
    : pool;

  const isDirectPath = String(fileIdOrPath).includes('/');
  let lastErr = null;

  for (const slot of ordered) {
    try {
      let filePath = isDirectPath ? String(fileIdOrPath) : '';
      if (!filePath) {
        const infoRes = await fetch(`https://api.telegram.org/bot${slot.botToken}/getFile?file_id=${encodeURIComponent(fileIdOrPath)}`, {
          signal: AbortSignal.timeout(15000),
        });
        const infoJson = await infoRes.json().catch(() => null);
        filePath = infoJson?.result?.file_path || '';
      }
      if (!filePath || filePath.includes('..')) {
        continue;
      }

      const dlRes = await fetch(`https://api.telegram.org/file/bot${slot.botToken}/${filePath}`, {
        signal: AbortSignal.timeout(60000),
      });
      if (!dlRes.ok) {
        lastErr = new Error(`Telegram file download HTTP ${dlRes.status}`);
        continue;
      }
      const buf = Buffer.from(await dlRes.arrayBuffer());
      return { ok: true, buffer: buf, filePath, botIndex: slot.botIndex };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error('Telegram file path unavailable');
}

export function getTelegramPoolSummary(rootDirs = [process.cwd()]) {
  const pool = loadTelegramPool(rootDirs);
  const distinctChats = new Set(pool.map((b) => b.chatId)).size;
  return {
    configured: pool.length > 0,
    ownerManaged: true,
    botCount: pool.length,
    channelCount: distinctChats,
    estimatedMsgsPerMinute: distinctChats * 20,
    bots: pool.map((b) => ({
      botIndex: b.botIndex,
      label: b.label,
      chatIdMasked: b.chatId ? `***${b.chatId.slice(-6)}` : '',
      source: b.source,
      coolingDown: (cooldownUntilMs.get(b.botToken) || 0) > Date.now(),
    })),
  };
}
