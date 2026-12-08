export type TaskPriority = 'p1' | 'p2' | 'p3' | 'p4';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskProject {
  id: string;
  name: string;
  color: string;
  icon: string;
}

export interface MasterTaskItem {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null; // YYYY-MM-DD
  dueTime?: string | null; // HH:mm
  projectId: string;
  tags: string[];
  recurrence: TaskRecurrence;
  subtasks: SubtaskItem[];
  estimatedMinutes?: number;
  pomodorosCompleted: number;
  createdAt: string;
  completedAt?: string | null;
}

export interface MasterTasksBundle {
  version: number;
  id: string;
  fileId: string | null;
  title: string;
  projects: TaskProject[];
  tasks: MasterTaskItem[];
  updatedAt: string;
}
