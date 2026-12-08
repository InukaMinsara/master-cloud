/**
 * src/features/ai/extreme/brain/ExtremeWorkflowEngine.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * MASTER EXTREME — MULTI-STEP TASK PLANNER & WORKFLOW ENGINE
 * Decomposes complex multi-module user queries into ordered steps, executes
 * Level 1 tools automatically, pauses for Level 2/3 confirmations, and supports
 * step-by-step progress tracking and cancellation.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { ExtremeToolRegistry, ApplicationToolDefinition } from './ExtremeToolRegistry';
import { ExtremePermissionManager, ActionPreview } from './ExtremePermissionManager';
import { ExtremeActivityLogger } from './ExtremeActivityLogger';

export interface WorkflowStep {
  id: string;
  stepNumber: number;
  title: string;
  toolId: string;
  args: Record<string, any>;
  level: number;
  status: 'pending' | 'running' | 'waiting_confirmation' | 'completed' | 'failed' | 'cancelled';
  result?: any;
  error?: string;
  preview?: ActionPreview;
}

export interface WorkflowPlan {
  id: string;
  goal: string;
  steps: WorkflowStep[];
  currentStepIndex: number;
  status: 'planning' | 'in_progress' | 'waiting_confirmation' | 'completed' | 'cancelled' | 'failed';
  finalSummary?: string;
  createdAt: number;
}

export class ExtremeWorkflowEngine {
  private activePlan: WorkflowPlan | null = null;
  private isCancelled: boolean = false;
  private onUpdate: (plan: WorkflowPlan) => void;

  constructor(onUpdate: (plan: WorkflowPlan) => void) {
    this.onUpdate = onUpdate;
  }

  public getActivePlan(): WorkflowPlan | null {
    return this.activePlan;
  }

  public cancelWorkflow(): void {
    this.isCancelled = true;
    if (this.activePlan) {
      this.activePlan.status = 'cancelled';
      for (const step of this.activePlan.steps) {
        if (step.status === 'pending' || step.status === 'running' || step.status === 'waiting_confirmation') {
          step.status = 'cancelled';
        }
      }
      this.onUpdate(this.activePlan);
    }
  }

  /**
   * Initializes and executes a planned workflow.
   */
  public async executePlan(
    goal: string,
    stepsData: Array<{ title: string; toolId: string; args: Record<string, any> }>,
    userEmail?: string
  ): Promise<WorkflowPlan> {
    this.isCancelled = false;

    const steps: WorkflowStep[] = stepsData.map((s, idx) => {
      const tool = ExtremeToolRegistry.getTool(s.toolId);
      const level = tool ? tool.level : 1;
      return {
        id: `step_${idx + 1}_${Date.now()}`,
        stepNumber: idx + 1,
        title: s.title,
        toolId: s.toolId,
        args: s.args,
        level,
        status: 'pending',
      };
    });

    const plan: WorkflowPlan = {
      id: `wf_${Date.now()}`,
      goal,
      steps,
      currentStepIndex: 0,
      status: 'in_progress',
      createdAt: Date.now(),
    };

    this.activePlan = plan;
    this.onUpdate(plan);

    for (let i = 0; i < plan.steps.length; i++) {
      if (this.isCancelled) {
        plan.status = 'cancelled';
        this.onUpdate(plan);
        break;
      }

      plan.currentStepIndex = i;
      const step = plan.steps[i];
      const tool = ExtremeToolRegistry.getTool(step.toolId);

      if (!tool) {
        step.status = 'failed';
        step.error = `Tool "${step.toolId}" not recognized.`;
        plan.status = 'failed';
        this.onUpdate(plan);
        break;
      }

      // If tool requires confirmation (Level 2 or 3), pause workflow and await user approval
      if (!ExtremePermissionManager.canAutoExecute(tool)) {
        step.status = 'waiting_confirmation';
        step.preview = ExtremePermissionManager.createActionPreview(tool, step.args);
        plan.status = 'waiting_confirmation';
        this.onUpdate(plan);
        // Workflow halts here until approveAction is called
        return plan;
      }

      // Execute Level 1 tool
      step.status = 'running';
      this.onUpdate(plan);

      try {
        const result = await tool.execute(step.args);
        step.status = 'completed';
        step.result = result;

        ExtremeActivityLogger.log(
          {
            toolId: tool.id,
            toolName: tool.name,
            module: tool.module,
            level: tool.level,
            status: 'executed',
            summary: `Workflow Step ${step.stepNumber}: ${step.title}`,
            details: { args: step.args, resultSummary: typeof result === 'object' ? Object.keys(result) : result },
          },
          userEmail
        );
      } catch (err: any) {
        step.status = 'failed';
        step.error = err?.message || 'Execution error';
        plan.status = 'failed';
        this.onUpdate(plan);
        break;
      }

      this.onUpdate(plan);
    }

    if (plan.steps.every((s) => s.status === 'completed')) {
      plan.status = 'completed';
    }

    this.onUpdate(plan);
    return plan;
  }

  /**
   * Resumes workflow after user approves a pending Level 2/3 action.
   */
  public async resumeAfterApproval(userEmail?: string): Promise<WorkflowPlan | null> {
    if (!this.activePlan) return null;
    const plan = this.activePlan;
    const currentStep = plan.steps[plan.currentStepIndex];

    if (!currentStep || currentStep.status !== 'waiting_confirmation' || !currentStep.preview) {
      return plan;
    }

    const tool = ExtremeToolRegistry.getTool(currentStep.toolId);
    if (!tool) return plan;

    currentStep.status = 'running';
    plan.status = 'in_progress';
    this.onUpdate(plan);

    try {
      const result = await tool.execute(currentStep.args);
      currentStep.status = 'completed';
      currentStep.result = result;
      currentStep.preview.status = 'completed';

      ExtremeActivityLogger.log(
        {
          toolId: tool.id,
          toolName: tool.name,
          module: tool.module,
          level: tool.level,
          status: 'confirmed',
          summary: `Approved Action: ${currentStep.title}`,
          details: { args: currentStep.args, result },
        },
        userEmail
      );
    } catch (err: any) {
      currentStep.status = 'failed';
      currentStep.error = err?.message || 'Action execution failed';
      currentStep.preview.status = 'failed';
      plan.status = 'failed';
      this.onUpdate(plan);
      return plan;
    }

    // Continue remaining steps if any
    const remainingSteps = plan.steps.slice(plan.currentStepIndex + 1);
    if (remainingSteps.length === 0) {
      plan.status = 'completed';
      this.onUpdate(plan);
      return plan;
    }

    return this.executePlan(
      plan.goal,
      plan.steps.map((s) => ({ title: s.title, toolId: s.toolId, args: s.args })).slice(plan.currentStepIndex + 1),
      userEmail
    );
  }
}
