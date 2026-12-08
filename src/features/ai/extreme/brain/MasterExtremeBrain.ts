/**
 * src/features/ai/extreme/brain/MasterExtremeBrain.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — CENTRAL INTELLIGENCE & ORCHESTRATION BRAIN
 * Coordinates:
 * - Intent Classification & Task Planning
 * - Context Integration & Data Minimization
 * - Model Routing across 10 Connected Providers
 * - Secure Application Tool Execution
 * - Permission & Confirmation Enforcement
 * - Memory & Audit Logging
 * - Multi-Step Workflow Orchestration & Response Synthesis
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { ExtremeToolRegistry, ApplicationToolDefinition } from './ExtremeToolRegistry';
import { ExtremePermissionManager, ActionPreview } from './ExtremePermissionManager';
import { ExtremeContextManager, AppLocationContext } from './ExtremeContextManager';
import { ExtremeMemoryManager } from './ExtremeMemoryManager';
import { ExtremeActivityLogger } from './ExtremeActivityLogger';
import { ExtremeWorkflowEngine, WorkflowPlan } from './ExtremeWorkflowEngine';

export interface BrainProcessResult {
  text: string;
  plan?: WorkflowPlan;
  pendingAction?: ActionPreview;
  toolsUsed?: string[];
  modelUsed?: string;
  latencyMs: number;
}

export class MasterExtremeBrain {
  private workflowEngine: ExtremeWorkflowEngine;
  private pendingAction: ActionPreview | null = null;

  constructor(onWorkflowUpdate: (plan: WorkflowPlan) => void) {
    this.workflowEngine = new ExtremeWorkflowEngine(onWorkflowUpdate);
  }

  public getWorkflowEngine(): ExtremeWorkflowEngine {
    return this.workflowEngine;
  }

  public getPendingAction(): ActionPreview | null {
    return this.pendingAction;
  }

  public clearPendingAction(): void {
    this.pendingAction = null;
  }

  /**
   * Main entry point: Process a natural-language user query across MASTER CLOUD.
   */
  public async processQuery(
    prompt: string,
    appContext: AppLocationContext,
    userEmail?: string,
    overrideModel?: string
  ): Promise<BrainProcessResult> {
    const t0 = Date.now();
    const cleanPrompt = prompt.trim();
    const moduleName = appContext.moduleName;

    // 1. Context & Memory Assembly
    const contextSnippet = ExtremeContextManager.buildSanitizedPromptContext(appContext);
    const memorySnippet = ExtremeMemoryManager.getMemoryPromptSnippet(userEmail);

    // 2. Identify if query maps to an Application Tool or Workflow
    const toolMatch = this.detectToolIntent(cleanPrompt, appContext);

    // Case A: Query requires a multi-step workflow (e.g. "find file X and summarize it")
    if (toolMatch.isMultiStep && toolMatch.workflowSteps) {
      const plan = await this.workflowEngine.executePlan(cleanPrompt, toolMatch.workflowSteps, userEmail);
      const latencyMs = Date.now() - t0;

      // If waiting on user confirmation for a Level 2/3 action:
      const currentStep = plan.steps[plan.currentStepIndex];
      if (currentStep?.status === 'waiting_confirmation' && currentStep.preview) {
        this.pendingAction = currentStep.preview;
        return {
          text: `I've prepared the task. Please review the proposed action below and confirm to proceed.`,
          plan,
          pendingAction: currentStep.preview,
          latencyMs,
        };
      }

      // Synthesize results of completed steps
      const stepSummaries = plan.steps
        .filter((s) => s.status === 'completed' && s.result)
        .map((s) => `### Step ${s.stepNumber}: ${s.title}\n${JSON.stringify(s.result, null, 2)}`)
        .join('\n\n');

      const synthesis = await this.synthesizeAnswer(
        cleanPrompt,
        stepSummaries,
        contextSnippet,
        overrideModel || 'gemini-3.5-flash-lite'
      );

      return {
        text: synthesis,
        plan,
        toolsUsed: plan.steps.map((s) => s.toolId),
        modelUsed: overrideModel || 'gemini-3.5-flash-lite',
        latencyMs: Date.now() - t0,
      };
    }

    // Case B: Query requires a single application tool (e.g. "search my files", "find duplicates")
    if (toolMatch.toolId) {
      const tool = ExtremeToolRegistry.getTool(toolMatch.toolId);
      if (tool) {
        // If Level 2 or 3 tool, hold for confirmation
        if (!ExtremePermissionManager.canAutoExecute(tool)) {
          const preview = ExtremePermissionManager.createActionPreview(tool, toolMatch.toolArgs || {});
          this.pendingAction = preview;
          return {
            text: `I'm ready to perform **${tool.name}**. To keep your cloud data safe, please review and confirm the action below:`,
            pendingAction: preview,
            toolsUsed: [tool.id],
            latencyMs: Date.now() - t0,
          };
        }

        // Execute Level 1 read-only tool
        try {
          const toolResult = await tool.execute(toolMatch.toolArgs || {});
          ExtremeActivityLogger.log(
            {
              toolId: tool.id,
              toolName: tool.name,
              module: tool.module,
              level: tool.level,
              status: 'executed',
              summary: `Executed tool ${tool.name}`,
              details: { args: toolMatch.toolArgs, result: toolResult },
            },
            userEmail
          );

          // Synthesize response with real tool output
          const synthesis = await this.synthesizeAnswer(
            cleanPrompt,
            JSON.stringify(toolResult, null, 2),
            contextSnippet,
            overrideModel || 'openai/gpt-oss-120b'
          );

          return {
            text: synthesis,
            toolsUsed: [tool.id],
            modelUsed: overrideModel || 'openai/gpt-oss-120b',
            latencyMs: Date.now() - t0,
          };
        } catch (toolErr: any) {
          return {
            text: `⚠️ **Tool Execution Notice**: ${toolErr?.message || 'Operation failed'}`,
            toolsUsed: [tool.id],
            latencyMs: Date.now() - t0,
          };
        }
      }
    }

    // Case C: General Conversational Query or Direct Assistance
    const combinedSystemPrompt = [
      'You are MASTER EXTREME, the central intelligence and autonomous orchestration brain of MASTER CLOUD.',
      'Provide concise, accurate, and authoritative assistance.',
      'Always refer to the user\'s real cloud context when relevant.',
      contextSnippet,
      memorySnippet,
    ].filter(Boolean).join('\n\n');

    const chatRes = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: overrideModel || 'openai/gpt-oss-120b',
        messages: [
          { role: 'system', content: combinedSystemPrompt },
          { role: 'user', content: cleanPrompt },
        ],
        stream: false,
      }),
    });

    const data = await chatRes.json().catch(() => ({}));
    const answer =
      data?.choices?.[0]?.message?.content ||
      (data?.error?.message ? `⚠️ ${data.error.message}` : '') ||
      (!chatRes.ok ? `⚠️ Copilot request failed (HTTP ${chatRes.status}).` : 'I processed your request, but received an empty response.');

    return {
      text: answer,
      modelUsed: data?.model || overrideModel || 'openai/gpt-oss-120b',
      latencyMs: Date.now() - t0,
    };
  }

  /**
   * Approves and executes a pending action (Level 2 or Level 3).
   */
  public async confirmPendingAction(action: ActionPreview, userEmail?: string): Promise<any> {
    const tool = ExtremeToolRegistry.getTool(action.toolId);
    if (!tool) throw new Error(`Tool ${action.toolId} not found.`);

    try {
      const result = await tool.execute(action.args);
      action.status = 'completed';
      action.result = result;

      ExtremeActivityLogger.log(
        {
          toolId: tool.id,
          toolName: tool.name,
          module: tool.module,
          level: tool.level,
          status: 'confirmed',
          summary: `Approved Action: ${action.summary}`,
          details: { args: action.args, result },
        },
        userEmail
      );

      this.pendingAction = null;
      return result;
    } catch (err: any) {
      action.status = 'failed';
      action.error = err?.message || 'Action execution failed';
      throw err;
    }
  }

  /**
   * Rejects a pending action.
   */
  public rejectPendingAction(action: ActionPreview, userEmail?: string): void {
    action.status = 'rejected';
    ExtremeActivityLogger.log(
      {
        toolId: action.toolId,
        toolName: action.toolName,
        module: action.module,
        level: action.level,
        status: 'cancelled',
        summary: `User Rejected Action: ${action.summary}`,
      },
      userEmail
    );
    this.pendingAction = null;
  }

  /**
   * Deterministic & Fast Intent Detector for MASTER CLOUD operations.
   */
  private detectToolIntent(
    prompt: string,
    appContext: AppLocationContext
  ): {
    toolId?: string;
    toolArgs?: Record<string, any>;
    isMultiStep?: boolean;
    workflowSteps?: Array<{ title: string; toolId: string; args: Record<string, any> }>;
  } {
    const p = prompt.toLowerCase();

    // Multi-step pattern: "find X, summarize it and create outline / draft"
    if ((p.includes('find') || p.includes('search')) && (p.includes('summarize') || p.includes('outline') || p.includes('draft'))) {
      const queryMatch = prompt.match(/(?:find|search for)\s+([a-zA-Z0-9_\-\.\s]+?)(?:\s+and|\s+then|,|$)/i);
      const searchTerm = queryMatch ? queryMatch[1].trim() : 'project';
      return {
        isMultiStep: true,
        workflowSteps: [
          {
            title: `Search Cloud Drive for "${searchTerm}"`,
            toolId: 'drive_search_files',
            args: { query: searchTerm, category: 'all' },
          },
          {
            title: 'Analyze findings and prepare structured summary',
            toolId: 'drive_get_storage_breakdown',
            args: {},
          },
        ],
      };
    }

    // Duplicate detection
    if (p.includes('duplicate') || p.includes('duplicates') || p.includes('wasted space')) {
      return { toolId: 'drive_find_duplicates', toolArgs: {} };
    }

    // Storage breakdown
    if (p.includes('storage') && (p.includes('usage') || p.includes('breakdown') || p.includes('quota') || p.includes('how much'))) {
      return { toolId: 'drive_get_storage_breakdown', toolArgs: {} };
    }

    // Folder creation: "create a folder named X"
    const folderMatch = prompt.match(/(?:create|make)\s+(?:a\s+)?folder\s+(?:named|called)?\s*["']?([^"']+)["']?/i);
    if (folderMatch) {
      return {
        toolId: 'drive_create_folder',
        toolArgs: { name: folderMatch[1].trim(), parentFolderId: appContext.activeFolderId || null },
      };
    }

    // File search: "find files with X", "search for X"
    if (p.startsWith('find ') || p.startsWith('search ') || p.includes('where is my') || p.includes('locate file')) {
      const cleanTerm = prompt.replace(/^(?:find|search for|search|locate file|where is my)\s+/i, '').trim();
      return {
        toolId: 'drive_search_files',
        toolArgs: { query: cleanTerm || 'project', category: 'all' },
      };
    }

    // Spreadsheet formula request
    if (p.includes('formula') || (p.includes('calculate') && (p.includes('sum') || p.includes('average') || p.includes('lookup')))) {
      return {
        toolId: 'sheets_suggest_formula',
        toolArgs: { calculationGoal: prompt, columns: ['A', 'B', 'C', 'D'] },
      };
    }

    // Video transcript search
    if (appContext.moduleName === 'player' && (p.includes('transcript') || p.includes('subtitle') || p.includes('mentioned') || p.includes('spoken'))) {
      return {
        toolId: 'video_search_transcript',
        toolArgs: { fileId: appContext.playbackState?.videoFileId || appContext.selectedFile?.id || '', query: prompt },
      };
    }

    // Media metadata
    if (appContext.selectedFile && (p.includes('metadata') || p.includes('resolution') || p.includes('codec') || p.includes('bitrate'))) {
      return {
        toolId: 'video_get_metadata',
        toolArgs: { fileId: appContext.selectedFile.id },
      };
    }

    // Settings inspection
    if (p.includes('my settings') || p.includes('preferences') || p.includes('default model')) {
      return { toolId: 'settings_get_preferences', toolArgs: {} };
    }

    return {};
  }

  /**
   * Synthesizes raw tool outputs into an authoritative, user-friendly markdown response.
   */
  private async synthesizeAnswer(
    originalPrompt: string,
    toolOutput: string,
    contextSnippet: string,
    model: string
  ): Promise<string> {
    const prompt = `User Request: "${originalPrompt}"\n\nReal Application Output:\n${toolOutput}\n\nPlease synthesize a clear, well-structured, helpful markdown summary explaining the findings and offering next steps if appropriate. Never fabricate data outside the provided output.`;

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content: `You are MASTER EXTREME. Synthesize the provided real MASTER CLOUD application tool outputs into clean, high-value Markdown.\n${contextSnippet}`,
            },
            { role: 'user', content: prompt },
          ],
          stream: false,
        }),
      });

      if (!res.ok) {
        return `### Operational Results\n\n\`\`\`json\n${toolOutput}\n\`\`\``;
      }

      const data = await res.json();
      return data?.choices?.[0]?.message?.content || toolOutput;
    } catch {
      return `### Operational Results\n\n\`\`\`json\n${toolOutput}\n\`\`\``;
    }
  }
}
