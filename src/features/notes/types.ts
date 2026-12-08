export interface NoteNotebook {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export interface NoteChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface MasterNoteItem {
  id: string;
  notebookId: string;
  title: string;
  icon: string;
  accentColor: string;
  content: string;
  checklist: NoteChecklistItem[];
  tags: string[];
  pinned: boolean;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MasterNotesBundle {
  version: number;
  id: string;
  fileId: string | null;
  title: string;
  notebooks: NoteNotebook[];
  notes: MasterNoteItem[];
  updatedAt: string;
}
