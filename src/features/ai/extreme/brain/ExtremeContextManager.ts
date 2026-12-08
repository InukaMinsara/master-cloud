/**
 * src/features/ai/extreme/brain/ExtremeContextManager.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — CONTEXT-AWARE INTELLIGENCE MANAGER
 * Captures active location, selected files, video playback timestamp, and module
 * state while applying strict data minimization before sending to AI providers.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { FileItem } from '@/types/file';

export interface AppLocationContext {
  pathname: string;
  moduleName: 'drive' | 'docs' | 'sheets' | 'slides' | 'forms' | 'draw' | 'whiteboard' | 'sites' | 'notes' | 'tasks' | 'calendar' | 'pdf' | 'play' | 'vids' | 'pics' | 'maps' | 'media' | 'player' | 'storage' | 'settings' | 'general';
  activeFolderId?: string | null;
  selectedFile?: {
    id: string;
    name: string;
    size: number;
    mimeType: string;
  } | null;
  playbackState?: {
    videoFileId?: string;
    videoName?: string;
    currentTimeSeconds?: number;
    durationSeconds?: number;
  } | null;
  userEmail?: string;
}

export class ExtremeContextManager {
  private static isContextSharingEnabled: boolean = true;

  public static setContextSharing(enabled: boolean) {
    this.isContextSharingEnabled = enabled;
  }

  public static isEnabled(): boolean {
    return this.isContextSharingEnabled;
  }

  /**
   * Resolves the module name from URL pathname.
   */
  public static resolveModuleName(pathname: string): AppLocationContext['moduleName'] {
    if (pathname.startsWith('/canvas/slides')) return 'slides';
    if (pathname.startsWith('/canvas/sheets')) return 'sheets';
    if (pathname.startsWith('/canvas/forms')) return 'forms';
    if (pathname.startsWith('/canvas/draw')) return 'draw';
    if (pathname.startsWith('/canvas/sites')) return 'sites';
    if (pathname.startsWith('/canvas/vids')) return 'vids';
    if (pathname.startsWith('/canvas/pics')) return 'pics';
    if (pathname.startsWith('/canvas/maps')) return 'maps';
    if (pathname.startsWith('/canvas/whiteboard') || pathname.startsWith('/whiteboard')) return 'whiteboard';
    if (pathname.startsWith('/canvas/notes') || pathname.startsWith('/notes')) return 'notes';
    if (pathname.startsWith('/canvas/tasks') || pathname.startsWith('/tasks')) return 'tasks';
    if (pathname.startsWith('/canvas/calendar') || pathname.startsWith('/calendar')) return 'calendar';
    if (pathname.startsWith('/canvas/pdf') || pathname.startsWith('/pdf')) return 'pdf';
    if (pathname.startsWith('/play') || pathname.startsWith('/canvas/play')) return 'play';
    if (pathname.startsWith('/canvas/docs')) return 'docs';
    if (pathname.startsWith('/drive')) return 'drive';
    if (pathname.startsWith('/player') || pathname.startsWith('/video-player')) return 'player';
    if (pathname.startsWith('/media')) return 'media';
    if (pathname.startsWith('/storage')) return 'storage';
    if (pathname.startsWith('/settings')) return 'settings';
    return 'general';
  }

  /**
   * Builds sanitized, data-minimized context summary for model inference.
   */
  public static buildSanitizedPromptContext(ctx: AppLocationContext): string {
    if (!this.isContextSharingEnabled) {
      return '';
    }

    const lines: string[] = ['[Active Application Context]:'];
    lines.push(`- Current Module: ${ctx.moduleName.toUpperCase()} (${ctx.pathname})`);

    if (ctx.selectedFile) {
      lines.push(`- Selected File: "${ctx.selectedFile.name}" (Type: ${ctx.selectedFile.mimeType}, Size: ${ctx.selectedFile.size} bytes)`);
    }

    if (ctx.playbackState && ctx.playbackState.videoName) {
      const timeStr = ctx.playbackState.currentTimeSeconds
        ? `${Math.floor(ctx.playbackState.currentTimeSeconds / 60)}m ${Math.floor(ctx.playbackState.currentTimeSeconds % 60)}s`
        : '0s';
      lines.push(`- Active Media Playback: "${ctx.playbackState.videoName}" at ${timeStr}`);
    }

    return lines.join('\n');
  }

  /**
   * Contextual quick starter prompts based on where the user currently is.
   */
  public static getContextualSuggestions(moduleName: AppLocationContext['moduleName']): string[] {
    switch (moduleName) {
      case 'drive':
        return [
          'Find my recently updated project files.',
          'Analyze storage usage and find duplicates.',
          'Suggest a clean folder structure for these files.',
          'Create a new folder for meeting notes.',
        ];
      case 'player':
        return [
          'Summarize this video if subtitles or transcript are available.',
          'Search for topics in the video transcript.',
          'Explain the available video resolution and bitrate.',
          'Find timestamps where specific keywords were mentioned.',
        ];
      case 'media':
        return [
          'Show me all audio and video recordings in my library.',
          'Organize media by file format and size.',
          'Find large media files consuming storage quota.',
          'Inspect metadata for selected media.',
        ];
      case 'storage':
        return [
          'Explain my storage breakdown and largest categories.',
          'Find duplicate files to free up space safely.',
          'How much free quota do I have left?',
          'Recommend cleanup actions for old downloads.',
        ];
      case 'settings':
        return [
          'Explain connected AI providers and available models.',
          'What is my current default AI model?',
          'Help me customize theme and playback settings.',
          'Audit active user devices and security settings.',
        ];
      case 'forms':
        return [
          'Draft a 5-question Customer NPS survey outline.',
          'Suggest conditional branching logic for an onboarding form.',
          'Analyze survey satisfaction trends & key bottlenecks.',
          'Write clear thank-you confirmation copy.',
        ];
      case 'draw':
        return [
          'Draft a microservices architecture diagram syntax.',
          'Design an onboarding decision flowchart outline.',
          'Suggest cloud database & caching layers for high availability.',
          'Outline a product sprint mind map structure.',
        ];
      case 'sites':
        return [
          'Write conversion-focused Hero headline and subheading copy.',
          'Outline a 3-tier SaaS pricing comparison section.',
          'Generate clear product FAQ questions & answers.',
          'Improve SEO meta description for a landing page.',
        ];
      case 'vids':
        return [
          'Write a punchy 15-second TikTok / Reels video hook script.',
          'Suggest scene cuts and caption timing for a SaaS promo video.',
          'Recommend color grading & transition pacing for a product reel.',
          'Draft concise on-screen kinetic text overlays.',
        ];
      case 'pics':
        return [
          'Write a detailed photorealistic 85mm studio Imagen prompt.',
          'Suggest Lightroom color grading curves for golden hour portraits.',
          'Create Microsoft Designer poster headline & CTA copy.',
          'Propose a non-destructive multi-layer Photoshop composition.',
        ];
      case 'whiteboard':
        return [
          'Generate an interactive Product Launch Mindmap onto the whiteboard.',
          'Organize brainstorm sticky notes into Kanban & SWOT themes.',
          'Convert whiteboard notes into a clean summary document.',
        ];
      case 'notes':
        return [
          'Summarize my active Master Note into crisp bullet points.',
          'Extract actionable checklists into Master Tasks.',
          'Build study flashcards from these Markdown notes.',
        ];
      case 'tasks':
        return [
          'Break down my main project goal into prioritized subtasks.',
          'Prioritize P1 and today due tasks for a focused 2h sprint.',
          'Sync upcoming deadlines directly with Master Calendar.',
        ];
      case 'calendar':
        return [
          'Create a balanced deep-work + study schedule for today.',
          'Summarize busy blocks and available free slots this week.',
          'Suggest time blocks for open overdue tasks.',
        ];
      case 'pdf':
        return [
          'Summarize this PDF document and extract key dates & amounts.',
          'Highlight action clauses or explain technical sections simply.',
          'Convert extracted PDF text cleanly into a Master Docs file.',
        ];
      case 'play':
        return [
          'Recommend open-licensed focus or coding study ambient genres.',
          'Suggest a playlist theme based on electronic & synthwave moods.',
          'Find public Internet Radio genres for chill concentration.',
        ];
      case 'maps':
        return [
          'Plan a multi-day Colombo to Ella scenic road trip avoiding highways.',
          'Analyze flood discharge risk and steep slope hazards nearby.',
          'Find fair Meet-in-the-Middle cafes between two cities.',
          'Compute Sri Lanka A-R-P survey metrics and solar shadow angles.',
        ];
      case 'sheets':
        return [
          'Write a =SUMIF or =VLOOKUP formula for my dataset.',
          'Analyze profit margin trends across Q1 to Q4.',
          'Suggest KPI metrics and chart visualizations for this sheet.',
          'Find anomalies or budget variances in my numbers.',
        ];
      case 'slides':
        return [
          'Draft a 5-slide Series A pitch deck outline.',
          'Write concise bullet points for my current slide.',
          'Suggest impactful speaker notes for executives.',
          'Recommend data visualizations for quarterly KPIs.',
        ];
      case 'docs':
        return [
          'Summarize or polish the active document section.',
          'Convert rough notes into an executive proposal.',
          'Check grammar, tone, and structure clarity.',
          'Generate an executive summary header.',
        ];
      default:
        return [
          'Search files across my Cloud Drive.',
          'Summarize my latest document.',
          'Plan an intelligent multi-step task.',
          'Check system health and connected models.',
        ];
    }
  }
}
