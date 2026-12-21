export type RadioAnswers = {
  [key: string]: {
    label: string;
    value: boolean;
  };
};

export interface Question {
  question: string;
  type:
    | "reading"
    | "retryQuestion"
    | "exploratory-open-ended"
    | "exploratory-radio";
  title: string;
  body: string;
  references: string[];
  radioAnswers: RadioAnswers;
  textToCompare: string;
}

export interface AssignmentPayload {
  infractionName: string;
  level: number;
  questions: Question[];
}

// ------------------ v2 Template Types ------------------

export type QuestionType =
  | "READING_MC"
  | "EXPLORATORY_OPEN"
  | "EXPLORATORY_RADIO";
export type SelectionMode = "SINGLE" | "MULTIPLE";
export type GradingMode = "ALL_CORRECT" | "ANY_CORRECT";
export type RetryMode = "TEXT";

export interface RetryConfig {
  enabled: boolean;
  mode: RetryMode;
  textToCopy: string;
  requiredAccuracyPercent: number | null;
}

export interface AnswerOption {
  id: string;
  label: string;
  correct: boolean;
}

export interface TemplateQuestion {
  id: string;
  order: number;
  type: QuestionType;
  required: boolean;

  prompt: string;
  title: string;

  passageBody: string;
  passageReferences: string[];

  options: AnswerOption[] | null;
  selectionMode: SelectionMode | null;
  gradingMode: GradingMode | null;

  retry: RetryConfig | null;

  minLength: number | null;
  maxLength: number | null;
  graded: boolean | null;
  correctiveScenario?: CorrectiveScenario;
  correctiveScenarioIds?: string[];
}

export interface CorrectiveScenario {
  id: string;
  prompt: string;
  explanation: string;
  options: AnswerOption[];
}

export interface LearningObjective {
  id: string;
  title: string;
  primaryVariants: TemplateQuestion[];
  correctiveScenarios: CorrectiveScenario[];
}

export type Scope = "SYSTEM_DEFAULT" | "SCHOOL_DEFAULT" | "TEACHER_DEFAULT";
export type Visibility = "PRIVATE" | "SCHOOL";

export interface AssignmentTemplate {
  // ✅ optional on frontend – created by Mongo/Java
  id: string;
  name: string;

  infractionName: string;
  level: number;

  createdBySystem: boolean;
  createdByUserId: string;
  schoolId: string | null;

  scope: Scope;
  active: boolean;
  visibility: Visibility;

  // ✅ optional – set by backend
  createdAt: number;
  updatedAt: number;

  questions: TemplateQuestion[];
  learningObjectives?: LearningObjective[];
  guidedFormatVersion?: number;
  guidedQuestionCount?: number;
  explanationSeconds?: number;
  passingPercent?: number;
  randomizeGuidedAnswers?: boolean;
  completionPolicy?: "AUTOMATIC" | "STAFF_REVIEW";
}

export interface AssignmentTemplateSummaryDTO {
  id: string;
  name: string;
  infractionName: string;
  level: number;
  createdBySystem: boolean;
  createdByUserId: string | null;
  questionCount: number;
  firstQuestionPreview: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentTemplateBinding {
  id: string;
  teacherEmail: string | null;
  schoolId: string | null;
  infractionName: string;
  level: number;
  assignmentTemplateId: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

// ✅ Create payload: everything except id/createdAt/updatedAt
export type AssignmentTemplateCreatePayload = Omit<
  AssignmentTemplate,
  "id" | "createdAt" | "updatedAt"
>;

export const DEFAULT_INFRACTION_OPTIONS = [
  "Class Disruption",
  "Disrespect",
  "Unprepared for Class",
  "Missing Assignment",
  "Tardy",
] as const;

export const DEFAULT_LEVEL_OPTIONS = [1, 2, 3, 4];

export interface AssignmentTemplateSearchParams {
  infractionName?: string;
  level?: number;
  creatorEmail?: string;
  createdBySystem?: boolean;
  q?: string;
}

export interface SetTeacherDefaultBindingRequest {
  teacherEmail: string;
  infractionName: string;
  level: number;
  assignmentTemplateId: string;
  schoolId?: string | null; // optional for now
}

export type StudentAnswerPayload = { question: string; answer: string };
