export type FormsUiSkin = 'wps-violet' | 'wps-light' | 'wps-dark' | 'app';

export type FormFieldType =
  | 'short-text'
  | 'long-text'
  | 'multiple-choice'
  | 'checkboxes'
  | 'dropdown'
  | 'rating'
  | 'nps'
  | 'date'
  | 'file-upload'
  | 'section';

export type FormDisplayStyle = 'classic' | 'conversational';

export type FormModeView = 'builder' | 'preview' | 'responses' | 'settings';

export type FormsRibbonTab = 'menu' | 'design' | 'theme' | 'logic' | 'responses' | 'settings';

export interface FormBranchRule {
  optionValue: string;
  jumpToFieldId: string | 'submit';
}

export interface FormField {
  id: string;
  type: FormFieldType;
  title: string;
  subtitle?: string;
  required: boolean;
  placeholder?: string;
  options?: string[];
  allowOther?: boolean;
  maxRating?: number; // 5 or 10
  points?: number;
  correctOption?: string;
  validation?: 'none' | 'email' | 'number' | 'min-10';
  branchRules?: FormBranchRule[];
}

export interface FormThemeConfig {
  accentColor: string;
  headerGradient: string;
  headerBannerName: string;
  displayStyle: FormDisplayStyle;
}

export interface FormSettingsConfig {
  acceptingResponses: boolean;
  isQuiz: boolean;
  showProgressBar: boolean;
  shuffleQuestions: boolean;
  thankYouTitle: string;
  thankYouMessage: string;
}

export interface FormResponseSubmission {
  id: string;
  submittedAt: string;
  respondentName: string;
  completionSec: number;
  answers: Record<string, string | string[] | number>;
  quizScore?: number;
  quizTotal?: number;
}

export interface FormDocumentTab {
  id: string;
  fileId: string | null;
  title: string;
  description: string;
  fields: FormField[];
  responses: FormResponseSubmission[];
  theme: FormThemeConfig;
  settings: FormSettingsConfig;
  activeFieldId: string | null;
  historyPast: FormField[][];
  historyFuture: FormField[][];
  isDirty: boolean;
  lastSavedAt: string | null;
  author: string;
}

export interface FormTemplatePreset {
  id: string;
  name: string;
  category: 'Feedback' | 'HR & Hiring' | 'Education' | 'Events' | 'Minimal';
  description: string;
  accent: string;
  buildForm: () => Omit<
    FormDocumentTab,
    'id' | 'fileId' | 'historyPast' | 'historyFuture' | 'isDirty' | 'lastSavedAt' | 'author'
  >;
}
