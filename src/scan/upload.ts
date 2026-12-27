/**
 * Sending a scan to the server — the same steps as the PWA
 * (static/js/student-scan.js), in the same order:
 *
 *   1. create the source;
 *   2. for each page: ask for a signed upload URL, PUT the bytes straight to
 *      storage (not through the API server), then register the page with
 *      its SHA-256 so an identical page is never read — or paid for — twice;
 *   3. start reading (extraction).
 *
 * Every phone-specific step (resizing, reading bytes, hashing, the PUT) is
 * injected, so the order and the failure handling can be tested.
 */
import type { ApiClient } from '@/api/client';
import { ApiError } from '@/api/client';

/** The API's limit (MAX_PAGES_PER_SOURCE). */
export const MAX_PAGES = 50;

/** The API's limit (MAX_PDF_BYTES). */
export const MAX_PDF_BYTES = 50 * 1024 * 1024;

export type UploadDeps = {
  /** Shrink and re-encode a photo; returns the bytes that will be sent. */
  prepare(uri: string): Promise<{ uri: string; bytes: Uint8Array<ArrayBuffer> }>;
  sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string>;
  /** PUT the prepared file (by its local uri) to a signed storage URL. */
  put(url: string, fileUri: string, contentType: string): Promise<void>;
};

export type PdfDeps = {
  /** The PDF at this local uri, as the upload form the API expects. */
  pdfForm(uri: string): FormData;
  /** Deletes the picker's own copy of the file, once it has been sent. */
  discard(uri: string): void;
};

export type PickedPdf = { uri: string; name: string; size?: number };

export type UploadProgress = { done: number; total: number; phase: 'uploading' | 'starting' };

const API = '/api/v1/student';

/**
 * `mode: 'problem'` is Solve: one photo of one problem, and the last step
 * asks for a solution instead of reading the pages into cards.
 */
export async function uploadScan(
  client: ApiClient,
  deps: UploadDeps,
  input: { title: string | null; photoUris: string[]; mode?: 'page' | 'problem' },
  onProgress?: (p: UploadProgress) => void,
): Promise<{ sourceId: string; pagesQueued: number }> {
  const { photoUris } = input;
  const mode = input.mode ?? 'page';
  if (!photoUris.length) throw new ApiError(mode === 'problem' ? 'Add a photo of the problem first.' : 'Add at least one page first.', 400);
  if (mode === 'problem' && photoUris.length > 1) throw new ApiError('Solve takes one photo of one problem.', 400);
  if (photoUris.length > MAX_PAGES) {
    throw new ApiError(`That's more than ${MAX_PAGES} pages. Split it into a few scans.`, 400);
  }

  const source = await client.request<{ id: string }>(`${API}/sources`, {
    body: { title: input.title?.trim() || null, mode, kind: 'photos' },
  });
  const sourceId = source.id;

  for (let i = 0; i < photoUris.length; i++) {
    const pageNo = i + 1;
    onProgress?.({ done: i, total: photoUris.length, phase: 'uploading' });
    const prepared = await deps.prepare(photoUris[i]);
    const hash = await deps.sha256(prepared.bytes);

    const signed = await client.request<{
      upload: { signedURL?: string; signed_url?: string };
      storage_path: string;
      content_type: string;
    }>(`${API}/sources/${sourceId}/upload-url`, {
      body: { filename: `${pageNo}_page.jpg` },
      // Asking twice for a URL is harmless: nothing is created until register.
      retry: true,
    });
    const url = signed.upload.signedURL ?? signed.upload.signed_url;
    if (!url) throw new ApiError('Could not get somewhere to upload the page.', 502);

    try {
      await deps.put(url, prepared.uri, signed.content_type);
    } catch {
      throw new ApiError(`Page ${pageNo} didn't upload. Check your connection and try again.`, 0, 'network');
    }

    await client.request(`${API}/sources/${sourceId}/pages`, {
      body: { storage_path: signed.storage_path, page_no: pageNo, image_hash: hash },
      // Registering the same page twice updates the same row: safe to repeat.
      retry: true,
    });
  }

  onProgress?.({ done: photoUris.length, total: photoUris.length, phase: 'starting' });
  // Not retried: it is idempotent server-side, but a 429 (daily page limit)
  // must reach the student as its own message, not as a second attempt.
  const started = await client.request<{ pages_queued?: number }>(
    `${API}/sources/${sourceId}/${mode === 'problem' ? 'solve' : 'extract'}`,
    { body: {} },
  );
  return { sourceId, pagesQueued: started.pages_queued ?? photoUris.length };
}

/** "Lecture_04 – NPV.pdf" → "Lecture 04 – NPV": a scan's title when none is typed. */
export function pdfTitle(name: string): string {
  return name.replace(/\.pdf$/i, '').replace(/_+/g, ' ').trim();
}

/** Why this file can't be sent, or null. Checked before anything is uploaded. */
export function pdfProblem(pdf: PickedPdf): string | null {
  if (pdf.size === 0) return 'That PDF is empty.';
  if ((pdf.size ?? 0) > MAX_PDF_BYTES) return "That PDF is over 50 MB. Split it, or export a smaller copy.";
  return null;
}

/**
 * Sending a PDF: one file, through the API server, which counts its pages
 * and refuses what it can't read (locked, damaged, over the daily limit).
 * A refused file leaves nothing to come back to, so its empty scan is
 * removed instead of sitting in Decks as "Not started".
 */
export async function uploadPdf(
  client: ApiClient,
  deps: PdfDeps,
  input: { title: string | null; pdf: PickedPdf },
  onProgress?: (p: UploadProgress) => void,
): Promise<{ sourceId: string; pagesQueued: number; pagesInPdf: number }> {
  const problem = pdfProblem(input.pdf);
  if (problem) throw new ApiError(problem, 400);

  onProgress?.({ done: 0, total: 1, phase: 'uploading' });
  const { id: sourceId } = await client.request<{ id: string }>(`${API}/sources`, {
    body: { title: input.title?.trim() || pdfTitle(input.pdf.name) || null, mode: 'page', kind: 'pdf' },
  });

  let sent: { page_count: number; pages_in_pdf?: number };
  try {
    sent = await client.request(`${API}/sources/${sourceId}/pdf`, { body: deps.pdfForm(input.pdf.uri) });
  } catch (e) {
    await client.request(`${API}/sources/${sourceId}`, { method: 'DELETE' }).catch(() => undefined);
    if (e instanceof ApiError && e.code === 'network')
      throw new ApiError("The PDF didn't upload. Check your connection and try again.", 0, 'network');
    throw e;
  }

  onProgress?.({ done: 1, total: 1, phase: 'starting' });
  await client.request(`${API}/sources/${sourceId}/extract`, { body: {} });
  deps.discard(input.pdf.uri);
  return { sourceId, pagesQueued: sent.page_count, pagesInPdf: sent.pages_in_pdf ?? sent.page_count };
}

export function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}
