/**
 * The student routes the app uses, typed. Shapes are the API's
 * (blueprints/student.py in adam-elharouchi/AnalytIQ).
 */
import { timeZone } from '@/lib/timeZone';

import type { ApiClient } from './client';

export type Home = {
  due_today: number;
  reviewed_today: number;
  daily_goal: number;
  streak_days: number;
  recent_sources: RecentSource[];
};

/** A scan on Home. Servers before D-072 send only the first four fields. */
export type RecentSource = {
  id: string;
  title: string | null;
  status: string;
  page_count: number;
  mode?: string;
  kind?: string;
  cards?: number;
  exercises?: number;
  /** The first page's photo; null for a PDF, which has none. */
  thumb_page_id?: string | null;
};

export type Intervals = { again: number; hard: number; good: number; easy: number };

export type ReviewCard = {
  id: string;
  type: string;
  front: string;
  back: string;
  source_quote: string | null;
  course_id: string | null;
  page_no: number | null;
  /** Added to the queue in N3 part 3; older servers omit them. */
  source_title?: string | null;
  source_page_id?: string | null;
  reps: number;
  state: number;
  /** Minutes until the card returns for each rating. */
  intervals: Partial<Intervals>;
};

/** 1 Again · 2 Hard · 3 Good · 4 Easy (the API's FSRS ratings). */
export type Rating = 1 | 2 | 3 | 4;

export type SourcePage = {
  id: string;
  page_no: number;
  has_image: boolean;
  extracted_text: string | null;
  user_edited: boolean;
  confidence: number | null;
  needs_review: boolean;
};

export type Source = {
  id: string;
  title: string | null;
  /** 'photos' or 'pdf'. A PDF's pages all point at the one file, not at pictures. */
  kind?: string;
  status: string;
  page_count: number;
  pages: SourcePage[];
};

/** What "See the page" opens (GET /pages/<id>/access-token). */
export type PageAccess = {
  token: string;
  /** Servers before D-072 omit these. */
  kind?: 'image' | 'pdf';
  page_no?: number | null;
  /** The page's text, for a PDF only. */
  text?: string | null;
};

/** One scan in the Decks list (GET /sources). */
export type SourceSummary = {
  id: string;
  title: string | null;
  /** 'page' for slides and notes, 'problem' for a photo sent to Solve. */
  mode: string;
  kind: string;
  status: string;
  page_count: number;
  course: { id: string; name: string } | null;
  created_at: string | null;
  /** When the status last changed (a retry counts); older servers omit it. */
  updated_at?: string | null;
  cards: number;
  exercises: number;
  solutions: number;
};

export type DeckCard = {
  id: string;
  type: string;
  front: string;
  back: string;
  source_quote?: string | null;
  /** 'active' or 'suspended'; deleted cards are not returned. */
  status?: string;
  user_edited?: boolean;
  page_no: number | null;
};

export type DeckExercise = {
  id: string;
  type: 'mcq' | 'numeric' | 'short' | string;
  prompt: string;
  options: string[] | null;
  source_quote: string | null;
  status: string;
  page_no: number | null;
};

export type Deck = {
  source: { id: string; title: string | null; status: string; page_count: number };
  cards: DeckCard[];
  exercises?: DeckExercise[];
  generation: {
    status: string;
    items_generated: number | null;
    items_rejected?: number | null;
    rejected_samples?: { kind?: string; reason?: string; quote?: string; detail?: string }[];
    error: string | null;
    stalled?: boolean;
  } | null;
};

/** A question to practise. The answer is not sent until one is submitted. */
export type PracticeExercise = {
  id: string;
  type: 'mcq' | 'numeric' | 'short' | string;
  prompt: string;
  options: string[] | null;
  source_quote: string | null;
  page_no: number | null;
  page_id: string | null;
};

/** One rubric point of a short answer, and the student's words that earned it. */
export type Criterion = {
  point: string;
  met: boolean;
  evidence?: string | null;
  claimed_without_evidence?: boolean;
  note?: string | null;
};

export type AttemptResult = {
  attempt_id: string;
  exercise_id: string;
  /** 0–1, or null when the answer was saved but not marked. */
  score: number | null;
  correct: boolean | null;
  graded_by: 'code' | 'ai' | null;
  feedback: string | null;
  criteria: Criterion[];
  /** Saved but not marked: the daily marking limit, or the model was down. */
  pending: boolean;
  correct_answer: string | null;
  explanation: string | null;
  limit_reached?: boolean;
};

export type MarkResult = Omit<AttemptResult, 'exercise_id' | 'pending' | 'correct_answer' | 'limit_reached'>;

export type UnmarkedAttempt = { id: string; answer: string; created_at: string | null; prompt: string };

export type SolveStatus = {
  status: 'none' | 'queued' | 'running' | 'done' | 'failed' | string;
  error: string | null;
  /** Queued so long it never reached a worker; Try again starts a new one. */
  stalled?: boolean;
  solution_id: string | null;
  verified: boolean | null;
  steps_verified: number | null;
  steps_total: number | null;
};

/** One step: the model's words and expression; the result is SymPy's. */
export type SolutionStep = {
  explain: string;
  expression: string | null;
  result: string | null;
  latex: string | null;
  verified: boolean;
  reason?: string | null;
};

export type Solution = {
  id: string;
  source_id: string;
  problem: string | null;
  steps: SolutionStep[];
  /** Computed by SymPy, not read from the model. */
  computed_answer: string | null;
  /** What the model said the answer was; shown only when it disagreed. */
  ai_answer: string | null;
  verified: boolean;
  mismatch: boolean;
  steps_total: number;
  steps_verified: number;
  unverified_reason: string | null;
  created_at: string | null;
};

export type AskAnswer = {
  answer: string;
  citation: { page_no: number | null; quote: string } | null;
  from_page: boolean;
  questions_left_today: number;
};

const API = '/api/v1/student';

export function studentApi(client: ApiClient) {
  return {
    /** The phone's time zone goes along, so "today" and the streak follow its midnight. */
    home: () => {
      const tz = timeZone();
      return client.request<Home>(`${API}/home${tz ? `?tz=${encodeURIComponent(tz)}` : ''}`);
    },
    /** A tiny JPEG of a page, for an image view (it sends the headers itself). */
    thumbnail: (pageId: string) => client.imageSource(`${API}/pages/${encodeURIComponent(pageId)}/thumbnail`),
    reviewQueue: (limit = 100) =>
      client.request<{ cards: ReviewCard[]; due_total: number }>(`${API}/review/queue?limit=${limit}`),
    sourceStatus: (id: string) =>
      client.request<import('@/scan/progress').SourceStatus>(`${API}/sources/${encodeURIComponent(id)}/status`),
    source: (id: string) => client.request<Source>(`${API}/sources/${encodeURIComponent(id)}`),
    /** Safe to repeat: it sets the text, it does not add to it. */
    savePageText: (pageId: string, text: string) =>
      client.request(`${API}/pages/${encodeURIComponent(pageId)}/text`, {
        method: 'PUT',
        body: { extracted_text: text },
        retry: true,
      }),
    retryReading: (id: string) => client.request(`${API}/sources/${encodeURIComponent(id)}/extract`, { body: {} }),
    /** Idempotent server-side (a second tap returns the job in flight). */
    generate: (id: string) =>
      client.request<{ job_id: string }>(`${API}/sources/${encodeURIComponent(id)}/generate`, { body: {} }),
    deck: (id: string) => client.request<Deck>(`${API}/sources/${encodeURIComponent(id)}/deck`),
    practice: (sourceId: string, limit = 50) =>
      client.request<{ exercises: PracticeExercise[] }>(
        `${API}/practice?source_id=${encodeURIComponent(sourceId)}&limit=${limit}`,
      ),
    /**
     * Never retried automatically: each one records an attempt, and a short
     * answer is a paid AI call counted against the daily marking limit.
     */
    attempt: (exerciseId: string, answer: string) =>
      client.request<AttemptResult>(`${API}/exercises/${encodeURIComponent(exerciseId)}/attempt`, {
        body: { answer },
        retry: false,
      }),
    unmarkedAttempts: () => client.request<{ attempts: UnmarkedAttempt[] }>(`${API}/attempts/unmarked`),
    /** A paid AI call against the daily limit: never retried automatically. */
    markAttempt: (attemptId: string) =>
      client.request<MarkResult>(`${API}/attempts/${encodeURIComponent(attemptId)}/mark`, { body: {}, retry: false }),
    solveStatus: (sourceId: string) =>
      client.request<SolveStatus>(`${API}/sources/${encodeURIComponent(sourceId)}/solve/status`),
    /** Joins a solve already running instead of paying twice; not retried, so a 429 reads as itself. */
    startSolve: (sourceId: string) =>
      client.request<{ job_id: string }>(`${API}/sources/${encodeURIComponent(sourceId)}/solve`, { body: {} }),
    solution: (id: string) => client.request<Solution>(`${API}/solutions/${encodeURIComponent(id)}`),
    solutions: (limit = 10) => client.request<{ solutions: Solution[] }>(`${API}/solutions?limit=${limit}`),
    /** How many cards will be due at each reminder time (ISO, with zone). */
    forecast: (at: string[]) =>
      client.request<{ forecast: { at: string; due: number }[] }>(
        `${API}/review/forecast?${at.map((t) => `at=${encodeURIComponent(t)}`).join('&')}`,
      ),
    sources: () => client.request<{ sources: SourceSummary[] }>(`${API}/sources`),
    /** Sets the given fields, so a repeat lands the same: safe to retry. */
    updateCard: (cardId: string, fields: { front?: string; back?: string; status?: 'active' | 'suspended' }) =>
      client.request<DeckCard>(`${API}/cards/${encodeURIComponent(cardId)}`, {
        method: 'PUT',
        body: fields,
        retry: true,
      }),
    /** A soft delete; a repeat finds the card already deleted. */
    deleteCard: (cardId: string) =>
      client.request<{ success: boolean }>(`${API}/cards/${encodeURIComponent(cardId)}`, {
        method: 'DELETE',
        retry: true,
      }),
    /**
     * One question about one card (D-058). Never retried automatically: each
     * attempt is a paid AI call and counts against the daily limit.
     */
    ask: (cardId: string, question: string, history: { role: 'user' | 'assistant'; text: string }[]) =>
      client.request<AskAnswer>(`${API}/cards/${encodeURIComponent(cardId)}/ask`, {
        body: { question, history },
        retry: false,
      }),
    pageAccess: (pageId: string) => client.request<PageAccess>(`${API}/pages/${encodeURIComponent(pageId)}/access-token`),
    /** A short-lived signed URL for a page's file (media token, then the URL). */
    pageImageUrl: async (pageId: string, access?: PageAccess) => {
      const { token } =
        access ?? (await client.request<PageAccess>(`${API}/pages/${encodeURIComponent(pageId)}/access-token`));
      const { url } = await client.request<{ url: string }>(
        `${API}/pages/${encodeURIComponent(pageId)}/image?token=${encodeURIComponent(token)}`,
        { auth: false },
      );
      return url;
    },
    /**
     * Never retried automatically: a review is not idempotent (each one
     * reschedules the card). A failed send goes to the offline queue instead,
     * which replays it exactly once.
     */
    review: (cardId: string, rating: Rating) =>
      client.request<{ card_id: string; due_at: string }>(`${API}/cards/${encodeURIComponent(cardId)}/review`, {
        body: { rating },
        retry: false,
      }),
  };
}

export type StudentApi = ReturnType<typeof studentApi>;
