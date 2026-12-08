export type CalendarCategory = 'work' | 'personal' | 'study' | 'health' | 'holiday';
export type CalendarViewMode = 'month' | 'week' | 'day' | 'agenda';

export interface MasterCalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  allDay?: boolean;
  category: CalendarCategory;
  location?: string;
  description?: string;
  linkedTaskId?: string | null;
  isVirtualTask?: boolean;
  isHoliday?: boolean;
}

export interface MasterCalendarBundle {
  version: number;
  id: string;
  fileId: string | null;
  title: string;
  events: MasterCalendarEvent[];
  updatedAt: string;
}
