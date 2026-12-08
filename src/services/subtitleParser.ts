/**
 * MASTER CLOUD Subtitle Studio - SRT, WebVTT & ASS/SSA Parser & AI Translator
 * Features: 34, 35, 36, 37, 39
 */

export interface SubtitleCue {
  id: string;
  start: number; // in seconds
  end: number;   // in seconds
  text: string;
  style?: {
    color?: string;
    bold?: boolean;
    italic?: boolean;
    alignment?: string;
  };
}

export interface SubtitleTrack {
  id: string;
  label: string;
  language: string;
  cues: SubtitleCue[];
  isCustom?: boolean;
  format?: 'srt' | 'vtt' | 'ass';
}

/**
 * Parses timestamp string to seconds.
 * Supports:
 * - SRT: 00:01:23,456
 * - VTT: 00:01:23.456 or 01:23.456
 * - ASS: 0:01:23.45
 */
export function parseTimestamp(timeStr: string): number {
  const clean = timeStr.trim().replace(',', '.');
  const parts = clean.split(':');

  if (parts.length === 3) {
    const hours = parseFloat(parts[0]);
    const minutes = parseFloat(parts[1]);
    const seconds = parseFloat(parts[2]);
    return hours * 3600 + minutes * 60 + seconds;
  } else if (parts.length === 2) {
    const minutes = parseFloat(parts[0]);
    const seconds = parseFloat(parts[1]);
    return minutes * 60 + seconds;
  }
  return 0;
}

/**
 * Formats seconds into SRT timestamp (00:00:00,000)
 */
export function formatSrtTimestamp(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '00:00:00,000';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
}

/**
 * Formats seconds into WebVTT timestamp (00:00:00.000)
 */
export function formatVttTimestamp(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '00:00:00.000';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
}

/**
 * Formats seconds into ASS timestamp (0:00:00.00)
 */
export function formatAssTimestamp(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00:00.00';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const cs = Math.floor(((seconds % 1) * 100));
  return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${cs.toString().padStart(2, '0')}`;
}

/**
 * Exports cues to standard SubRip (.srt) string format
 */
export function exportToSrt(cues: SubtitleCue[]): string {
  const sorted = [...cues].sort((a, b) => a.start - b.start);
  return sorted
    .map((cue, idx) => {
      const num = idx + 1;
      const start = formatSrtTimestamp(cue.start);
      const end = formatSrtTimestamp(cue.end);
      return `${num}\n${start} --> ${end}\n${cue.text}\n`;
    })
    .join('\n');
}

/**
 * Exports cues to standard WebVTT (.vtt) format
 */
export function exportToVtt(cues: SubtitleCue[], title?: string): string {
  const sorted = [...cues].sort((a, b) => a.start - b.start);
  let out = 'WEBVTT\n';
  if (title) out += `NOTE ${title}\n\n`;
  else out += '\n';

  out += sorted
    .map((cue, idx) => {
      const start = formatVttTimestamp(cue.start);
      const end = formatVttTimestamp(cue.end);
      return `${idx + 1}\n${start} --> ${end}\n${cue.text}\n`;
    })
    .join('\n');
  return out;
}

/**
 * Exports cues to Advanced SubStation Alpha (.ass) format (Feature 35)
 */
export function exportToAss(cues: SubtitleCue[], title = 'MASTER CLOUD Export'): string {
  const sorted = [...cues].sort((a, b) => a.start - b.start);
  let out = `[Script Info]
Title: ${title}
ScriptType: v4.00+
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: None

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,20,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,2,2,2,10,10,20,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  sorted.forEach((cue) => {
    const start = formatAssTimestamp(cue.start);
    const end = formatAssTimestamp(cue.end);
    const cleanText = cue.text.replace(/\n/g, '\\N');
    out += `Dialogue: 0,${start},${end},Default,,0,0,0,,${cleanText}\n`;
  });

  return out;
}

/**
 * Triggers a browser file download of exported subtitle content
 */
export function downloadSubtitleFile(
  filename: string,
  content: string,
  mimeType: 'text/plain' | 'text/vtt' = 'text/plain',
) {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Cleans styling or tag annotations from subtitle text (e.g. <b>, <i>, <font>, <v Voice>)
 */
export function cleanSubtitleText(rawText: string): string {
  return rawText
    .replace(/<[^>]*>/g, '') // remove HTML tags
    .replace(/\{[^}]*\}/g, '') // remove ASS/SSA curly tags
    .replace(/\\N/g, '\n') // ASS line breaks
    .replace(/\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .trim();
}

/**
 * Parses Advanced SubStation Alpha (.ass / .ssa) subtitle files (Feature 35)
 */
export function parseAssSubtitle(rawContent: string, trackId: string, trackLabel = 'ASS Subtitles'): SubtitleTrack {
  const lines = rawContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const cues: SubtitleCue[] = [];
  let isInEvents = false;
  let formatIndices: { [key: string]: number } = {};
  let cueCount = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('[')) {
      isInEvents = trimmed.toLowerCase() === '[events]';
      continue;
    }

    if (!isInEvents) continue;

    if (trimmed.toLowerCase().startsWith('format:')) {
      const parts = trimmed.substring(7).split(',').map((p) => p.trim().toLowerCase());
      formatIndices = {};
      parts.forEach((col, idx) => {
        formatIndices[col] = idx;
      });
      continue;
    }

    if (trimmed.toLowerCase().startsWith('dialogue:')) {
      const rawValues = trimmed.substring(9).trim();
      // Split into at most (formatIndices length - 1) parts so Text remains intact
      const colsCount = Object.keys(formatIndices).length || 10;
      const parts: string[] = [];
      let currentPart = '';
      let commaCount = 0;

      for (let i = 0; i < rawValues.length; i++) {
        if (rawValues[i] === ',' && commaCount < colsCount - 1) {
          parts.push(currentPart.trim());
          currentPart = '';
          commaCount++;
        } else {
          currentPart += rawValues[i];
        }
      }
      parts.push(currentPart.trim());

      const startIdx = formatIndices['start'] ?? 1;
      const endIdx = formatIndices['end'] ?? 2;
      const textIdx = formatIndices['text'] ?? (colsCount - 1);

      const startStr = parts[startIdx] || '0:00:00.00';
      const endStr = parts[endIdx] || '0:00:00.00';
      const rawText = parts[textIdx] || '';

      const start = parseTimestamp(startStr);
      const end = parseTimestamp(endStr);
      const text = cleanSubtitleText(rawText);

      if (text && end > start) {
        cues.push({
          id: `cue_${++cueCount}`,
          start,
          end,
          text,
        });
      }
    }
  }

  return {
    id: trackId,
    label: trackLabel,
    language: 'und',
    cues,
    isCustom: true,
    format: 'ass',
  };
}

/**
 * Universal subtitle parser: detects SRT, WebVTT, and ASS/SSA
 */
export function parseSubtitleText(rawContent: string, trackId: string, trackLabel = 'Subtitles'): SubtitleTrack {
  const trimmed = rawContent.trim();

  // Detect ASS / SSA
  if (trimmed.includes('[Script Info]') || trimmed.includes('[Events]') || trimmed.includes('[V4+ Styles]')) {
    return parseAssSubtitle(rawContent, trackId, trackLabel);
  }

  const lines = rawContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const cues: SubtitleCue[] = [];

  let i = 0;
  let isVtt = false;
  // Skip WEBVTT header if present
  if (lines[0]?.trim().toUpperCase().startsWith('WEBVTT')) {
    isVtt = true;
    i = 1;
    while (i < lines.length && lines[i].trim() !== '') {
      i++; // Skip header metadata lines
    }
  }

  let currentCue: Partial<SubtitleCue> | null = null;
  let textLines: string[] = [];
  let cueCount = 0;

  const flushCue = () => {
    if (currentCue && currentCue.start !== undefined && currentCue.end !== undefined && textLines.length > 0) {
      cues.push({
        id: currentCue.id || `cue_${++cueCount}`,
        start: currentCue.start,
        end: currentCue.end,
        text: cleanSubtitleText(textLines.join('\n')),
      });
    }
    currentCue = null;
    textLines = [];
  };

  const timeRangeRegex = /((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d{1,2}:)?\d{2}:\d{2}[.,]\d{3})/;

  for (; i < lines.length; i++) {
    const line = lines[i].trim();

    if (line === '') {
      flushCue();
      continue;
    }

    const match = line.match(timeRangeRegex);
    if (match) {
      flushCue();
      const start = parseTimestamp(match[1]);
      const end = parseTimestamp(match[2]);
      currentCue = {
        id: `cue_${cueCount + 1}`,
        start,
        end,
      };
      textLines = [];
    } else if (currentCue) {
      textLines.push(line);
    } else if (/^\d+$/.test(line)) {
      // Possible SRT sequence number
    }
  }

  flushCue();

  return {
    id: trackId,
    label: trackLabel,
    language: 'en',
    cues,
    isCustom: true,
    format: isVtt ? 'vtt' : 'srt',
  };
}

/**
 * AI Subtitle Translation via MASTER EXTREME proxy (Feature 39)
 */
export async function translateSubtitlesWithAI(
  cues: SubtitleCue[],
  targetLanguage: string,
  onProgress?: (percent: number, translatedSoFar: number) => void,
): Promise<SubtitleCue[]> {
  if (cues.length === 0) return [];

  // Batch cues into groups of ~25 to avoid token limits while keeping context
  const batchSize = 25;
  const translatedCues: SubtitleCue[] = [];

  for (let i = 0; i < cues.length; i += batchSize) {
    const chunk = cues.slice(i, i + batchSize);
    const cueTexts = chunk.map((c, idx) => `[${idx}] ${c.text}`).join('\n');

    const prompt = `You are a professional film/video subtitle translator.
Translate the following subtitle lines into ${targetLanguage}.
Keep the meaning natural and concise so viewers can read easily.
Maintain the exact line bracket IDs [0], [1], etc.
Do not output commentary or explanations.

Input lines:
${cueTexts}

Output translated format:
[0] Translated text
[1] Translated text`;

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'profile:extreme',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.2,
        }),
      });

      if (!response.ok) {
        throw new Error(`AI translation request failed: ${response.statusText}`);
      }

      const data = await response.json();
      const reply = data.choices?.[0]?.message?.content || data.reply || '';

      const lines = reply.split('\n');
      const translationsMap: { [key: number]: string } = {};

      for (const line of lines) {
        const m = line.match(/^\[(\d+)\]\s*(.*)$/);
        if (m) {
          const idx = parseInt(m[1], 10);
          translationsMap[idx] = m[2].trim();
        }
      }

      chunk.forEach((cue, idx) => {
        translatedCues.push({
          ...cue,
          text: translationsMap[idx] || cue.text,
        });
      });
    } catch (err) {
      console.warn('AI translation fallback for chunk:', err);
      // Fallback: keep original text
      chunk.forEach((cue) => translatedCues.push({ ...cue }));
    }

    if (onProgress) {
      const percent = Math.round(((i + chunk.length) / cues.length) * 100);
      onProgress(percent, translatedCues.length);
    }
  }

  return translatedCues;
}
