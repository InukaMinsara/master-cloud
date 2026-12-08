import { FormTemplatePreset, FormField, FormResponseSubmission, FormThemeConfig } from './types';

export const genFormId = (prefix: string = 'fm') =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

export const FORM_THEME_BANNERS: Array<{ name: string; accent: string; gradient: string }> = [
  {
    name: 'Aurora Violet',
    accent: '#7c3aed',
    gradient: 'linear-gradient(120deg, #5b21b6 0%, #7c3aed 50%, #4f46e5 100%)',
  },
  {
    name: 'Emerald Breeze',
    accent: '#059669',
    gradient: 'linear-gradient(120deg, #065f46 0%, #059669 50%, #0d9488 100%)',
  },
  {
    name: 'Cobalt Enterprise',
    accent: '#2563eb',
    gradient: 'linear-gradient(120deg, #1e3a8a 0%, #2563eb 55%, #0284c7 100%)',
  },
  {
    name: 'Coral Sunset',
    accent: '#d24726',
    gradient: 'linear-gradient(120deg, #9a3412 0%, #d24726 50%, #f59e0b 100%)',
  },
  {
    name: 'Rose Velvet',
    accent: '#db2777',
    gradient: 'linear-gradient(120deg, #831843 0%, #db2777 50%, #9333ea 100%)',
  },
];

export const FORM_FIELD_CATALOG: Array<{
  type: FormField['type'];
  label: string;
  group: 'Choice' | 'Text' | 'Rating' | 'Structure';
  description: string;
}> = [
  { type: 'short-text', label: 'Short Answer', group: 'Text', description: 'Single-line text, name, or email' },
  { type: 'long-text', label: 'Long Paragraph', group: 'Text', description: 'Detailed multi-line comments' },
  { type: 'multiple-choice', label: 'Multiple Choice', group: 'Choice', description: 'Single option radio list + branching' },
  { type: 'checkboxes', label: 'Checkboxes', group: 'Choice', description: 'Multi-select checklist options' },
  { type: 'dropdown', label: 'Dropdown', group: 'Choice', description: 'Compact select dropdown list' },
  { type: 'rating', label: 'Star Rating', group: 'Rating', description: '5-star satisfaction scale' },
  { type: 'nps', label: 'NPS Scale (0–10)', group: 'Rating', description: 'Net Promoter Score likert bar' },
  { type: 'date', label: 'Date Picker', group: 'Structure', description: 'Calendar date selection' },
  { type: 'file-upload', label: 'File Upload', group: 'Structure', description: 'Attach PDF, DOCX, or Image' },
  { type: 'section', label: 'Section Header', group: 'Structure', description: 'Split form into titled pages' },
];

export function createFieldByType(type: FormField['type'], orderIndex: number = 1): FormField {
  const id = genFormId('q');
  switch (type) {
    case 'short-text':
      return {
        id,
        type,
        title: `Short Question ${orderIndex}`,
        subtitle: '',
        required: false,
        placeholder: 'Enter your answer...',
        validation: 'none',
      };
    case 'long-text':
      return {
        id,
        type,
        title: `Detailed Feedback ${orderIndex}`,
        subtitle: 'Please share specific examples',
        required: false,
        placeholder: 'Write your detailed response here...',
        validation: 'none',
      };
    case 'multiple-choice':
      return {
        id,
        type,
        title: `Select One Option ${orderIndex}`,
        required: true,
        options: ['Option A', 'Option B', 'Option C'],
        allowOther: false,
      };
    case 'checkboxes':
      return {
        id,
        type,
        title: `Select All That Apply ${orderIndex}`,
        required: false,
        options: ['Feature 1', 'Feature 2', 'Feature 3'],
      };
    case 'dropdown':
      return {
        id,
        type,
        title: `Choose Category ${orderIndex}`,
        required: false,
        options: ['Engineering', 'Product & Design', 'Finance & Ops', 'Executive'],
      };
    case 'rating':
      return {
        id,
        type,
        title: `Rate Your Experience ${orderIndex}`,
        required: true,
        maxRating: 5,
      };
    case 'nps':
      return {
        id,
        type,
        title: 'How likely are you to recommend Master Cloud to a colleague?',
        subtitle: '0 = Not at all likely, 10 = Extremely likely',
        required: true,
        maxRating: 10,
      };
    case 'date':
      return {
        id,
        type,
        title: `Preferred Date ${orderIndex}`,
        required: false,
      };
    case 'file-upload':
      return {
        id,
        type,
        title: `Upload Supporting Document ${orderIndex}`,
        subtitle: 'PDF, DOCX, or PNG up to 25 MB',
        required: false,
      };
    case 'section':
    default:
      return {
        id,
        type: 'section',
        title: `Section ${orderIndex}: Follow-up Questions`,
        subtitle: 'Additional optional details',
        required: false,
      };
  }
}

export const FORMS_TEMPLATES: FormTemplatePreset[] = [
  {
    id: 'product-feedback',
    name: 'Customer Product & Satisfaction Survey',
    category: 'Feedback',
    description: '6-question survey with Star Rating, NPS Score, conditional skip logic, and 6 live responses.',
    accent: '#7c3aed',
    buildForm: () => {
      const f1Id = 'q_sat';
      const f2Id = 'q_role';
      const f3Id = 'q_apps';
      const f4Id = 'q_nps';
      const f5Id = 'q_sec_ent';
      const f6Id = 'q_notes';

      const fields: FormField[] = [
        {
          id: f1Id,
          type: 'rating',
          title: 'Overall satisfaction with Master Cloud Office Suite',
          subtitle: 'Help us measure suite performance and desktop polish',
          required: true,
          maxRating: 5,
        },
        {
          id: f2Id,
          type: 'multiple-choice',
          title: 'What best describes your primary organization tier?',
          required: true,
          options: ['Individual Creator', 'Startup Team', 'Enterprise Organization'],
          branchRules: [
            { optionValue: 'Individual Creator', jumpToFieldId: f4Id },
          ],
        },
        {
          id: f3Id,
          type: 'checkboxes',
          title: 'Which Master Canvas apps do you use weekly?',
          required: false,
          options: ['Master Docs', 'Master Slides', 'Master Sheets', 'Master Forms', 'Master AI'],
        },
        {
          id: f4Id,
          type: 'nps',
          title: 'How likely are you to recommend Master Cloud (0–10)?',
          subtitle: '0 = Not Likely  •  10 = Extremely Likely',
          required: true,
          maxRating: 10,
        },
        {
          id: f5Id,
          type: 'dropdown',
          title: 'Primary department deploying Master Cloud',
          required: false,
          options: ['Engineering', 'Operations & Finance', 'Marketing & Sales', 'Product Design'],
        },
        {
          id: f6Id,
          type: 'long-text',
          title: 'What feature should we prioritize next?',
          placeholder: 'Tell us what workflow would save your team hours each week...',
          required: false,
        },
      ];

      const sampleResponses: FormResponseSubmission[] = [
        {
          id: 'resp_1',
          submittedAt: '2026-11-28 09:42',
          respondentName: 'Nethmi Perera',
          completionSec: 78,
          answers: {
            [f1Id]: 5,
            [f2Id]: 'Enterprise Organization',
            [f3Id]: ['Master Docs', 'Master Sheets', 'Master AI'],
            [f4Id]: 10,
            [f5Id]: 'Operations & Finance',
            [f6Id]: 'Cross-sheet formula linking in Master Sheets is super fast!',
          },
        },
        {
          id: 'resp_2',
          submittedAt: '2026-11-28 11:15',
          respondentName: 'Kasun Silva',
          completionSec: 64,
          answers: {
            [f1Id]: 5,
            [f2Id]: 'Startup Team',
            [f3Id]: ['Master Slides', 'Master Docs', 'Master Forms'],
            [f4Id]: 9,
            [f5Id]: 'Product Design',
            [f6Id]: 'Presenter View + Laser Pointer works smoothly on pitch decks.',
          },
        },
        {
          id: 'resp_3',
          submittedAt: '2026-11-28 14:20',
          respondentName: 'Dilshan Fernando',
          completionSec: 92,
          answers: {
            [f1Id]: 4,
            [f2Id]: 'Enterprise Organization',
            [f3Id]: ['Master Sheets', 'Master Docs'],
            [f4Id]: 8,
            [f5Id]: 'Engineering',
            [f6Id]: 'Would love automated PDF watermarking on batch exports.',
          },
        },
        {
          id: 'resp_4',
          submittedAt: '2026-11-29 08:05',
          respondentName: 'Amaya Jayawardena',
          completionSec: 52,
          answers: {
            [f1Id]: 5,
            [f2Id]: 'Individual Creator',
            [f3Id]: ['Master Docs', 'Master Slides'],
            [f4Id]: 10,
            [f5Id]: 'Marketing & Sales',
            [f6Id]: 'WPS skin themes make writing and slides effortless.',
          },
        },
        {
          id: 'resp_5',
          submittedAt: '2026-11-29 10:33',
          respondentName: 'Rohan Wijesinghe',
          completionSec: 110,
          answers: {
            [f1Id]: 4,
            [f2Id]: 'Startup Team',
            [f3Id]: ['Master Sheets', 'Master Forms', 'Master Slides'],
            [f4Id]: 9,
            [f5Id]: 'Operations & Finance',
            [f6Id]: 'Direct response export into Master Sheets saves hours.',
          },
        },
        {
          id: 'resp_6',
          submittedAt: '2026-11-29 13:18',
          respondentName: 'Kavindi Rodrigo',
          completionSec: 49,
          answers: {
            [f1Id]: 5,
            [f2Id]: 'Enterprise Organization',
            [f3Id]: ['Master Docs', 'Master Slides', 'Master Sheets', 'Master Forms'],
            [f4Id]: 10,
            [f5Id]: 'Engineering',
            [f6Id]: 'Full office suite integration without leaving Master Cloud!',
          },
        },
      ];

      const theme: FormThemeConfig = {
        accentColor: FORM_THEME_BANNERS[0].accent,
        headerGradient: FORM_THEME_BANNERS[0].gradient,
        headerBannerName: FORM_THEME_BANNERS[0].name,
        displayStyle: 'classic',
      };

      return {
        title: 'Product & Customer Satisfaction Survey',
        description:
          'Share quick feedback on Master Docs, Slides, Sheets, and Forms so we can make your workspace even faster.',
        fields,
        responses: sampleResponses,
        theme,
        settings: {
          acceptingResponses: true,
          isQuiz: false,
          showProgressBar: true,
          shuffleQuestions: false,
          thankYouTitle: 'Response Recorded — Thank You!',
          thankYouMessage:
            'Your feedback has been securely synced to Master Forms Analytics & Cloud Storage.',
        },
        activeFieldId: f1Id,
      };
    },
  },
  {
    id: 'job-application',
    name: 'Software Engineer Hiring Form',
    category: 'HR & Hiring',
    description: 'Collect candidate profiles, role tracks, years of experience, and resume uploads.',
    accent: '#2563eb',
    buildForm: () => {
      const f1: FormField = {
        id: 'hr_name',
        type: 'short-text',
        title: 'Full Name',
        required: true,
        placeholder: 'e.g. Alex Fernando',
      };
      const f2: FormField = {
        id: 'hr_email',
        type: 'short-text',
        title: 'Work or Personal Email',
        required: true,
        placeholder: 'name@company.com',
        validation: 'email',
      };
      const f3: FormField = {
        id: 'hr_role',
        type: 'dropdown',
        title: 'Primary Engineering Track',
        required: true,
        options: ['Frontend & Canvas Systems', 'Distributed Storage Backend', 'Applied AI / ML', 'Product Design'],
      };
      const f4: FormField = {
        id: 'hr_cv',
        type: 'file-upload',
        title: 'Attach Resume / Portfolio PDF',
        required: false,
      };

      return {
        title: 'Master Cloud Engineering Application',
        description: 'Apply to join our core cloud infrastructure & desktop office team.',
        fields: [f1, f2, f3, f4],
        responses: [],
        theme: {
          accentColor: FORM_THEME_BANNERS[2].accent,
          headerGradient: FORM_THEME_BANNERS[2].gradient,
          headerBannerName: FORM_THEME_BANNERS[2].name,
          displayStyle: 'classic',
        },
        settings: {
          acceptingResponses: true,
          isQuiz: false,
          showProgressBar: true,
          shuffleQuestions: false,
          thankYouTitle: 'Application Received!',
          thankYouMessage: 'Our engineering hiring team will review your profile shortly.',
        },
        activeFieldId: f1.id,
      };
    },
  },
  {
    id: 'knowledge-quiz',
    name: 'Product Certification Quiz (Auto-Graded)',
    category: 'Education',
    description: 'Scored assessment with answer keys, point weights, and instant grade calculation.',
    accent: '#059669',
    buildForm: () => {
      const q1: FormField = {
        id: 'qz_1',
        type: 'multiple-choice',
        title: 'Which OpenXML archive library powers local DOCX and PPTX exports in Master Canvas?',
        required: true,
        options: ['JSZip', 'WebSockets', 'Three.js', 'SQLite'],
        correctOption: 'JSZip',
        points: 10,
      };
      const q2: FormField = {
        id: 'qz_2',
        type: 'multiple-choice',
        title: 'Which keyboard shortcut opens the Tell Me Command Palette across Master Office?',
        required: true,
        options: ['Alt + Q', 'Ctrl + F12', 'Shift + Tab'],
        correctOption: 'Alt + Q',
        points: 10,
      };
      return {
        title: 'Master Cloud Workspace Certification Quiz',
        description: 'Score 100% to verify mastery of Master Docs, Slides, Sheets, and Forms.',
        fields: [q1, q2],
        responses: [],
        theme: {
          accentColor: FORM_THEME_BANNERS[1].accent,
          headerGradient: FORM_THEME_BANNERS[1].gradient,
          headerBannerName: FORM_THEME_BANNERS[1].name,
          displayStyle: 'classic',
        },
        settings: {
          acceptingResponses: true,
          isQuiz: true,
          showProgressBar: true,
          shuffleQuestions: false,
          thankYouTitle: 'Quiz Completed!',
          thankYouMessage: 'Your graded certificate breakdown is displayed below.',
        },
        activeFieldId: q1.id,
      };
    },
  },
  {
    id: 'blank-form',
    name: 'Blank Form',
    category: 'Minimal',
    description: 'Clean single-question canvas ready to build any questionnaire from scratch.',
    accent: '#7c3aed',
    buildForm: () => {
      const q1 = createFieldByType('short-text', 1);
      return {
        title: 'Untitled Form',
        description: 'Form description — click to customize instructions for respondents.',
        fields: [q1],
        responses: [],
        theme: {
          accentColor: FORM_THEME_BANNERS[0].accent,
          headerGradient: FORM_THEME_BANNERS[0].gradient,
          headerBannerName: FORM_THEME_BANNERS[0].name,
          displayStyle: 'classic',
        },
        settings: {
          acceptingResponses: true,
          isQuiz: false,
          showProgressBar: true,
          shuffleQuestions: false,
          thankYouTitle: 'Thank You!',
          thankYouMessage: 'Your response has been recorded.',
        },
        activeFieldId: q1.id,
      };
    },
  },
];
