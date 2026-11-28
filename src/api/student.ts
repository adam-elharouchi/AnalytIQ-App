/**
 * The student routes the app uses, typed. Shapes are the API's
 * (blueprints/student.py in adam-elharouchi/AnalytIQ).
 */
import type { ApiClient } from './client';

export type Home = {
  due_today: number;
  reviewed_today: number;
  daily_goal: number;
  streak_days: number;
  recent_sources: { id: string; title: string | null; status: string; page_count: number }[];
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

export type Source = { id: string; title: string | null; status: string; page_count: number; pages: SourcePage[] };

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
  } | null;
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
    home: () => client.request<Home>(`${API}/home`),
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
    /** A short-lived signed URL for a page photo (media token, then the URL). */
    pageImageUrl: async (pageId: string) => {
      const { token } = await client.request<{ token: string }>(
        `${API}/pages/${encodeURIComponent(pageId)}/access-token`,
      );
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
