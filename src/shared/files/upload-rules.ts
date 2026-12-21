/**
 * Upload rules shared by the browser (to reject a file before sending it)
 * and the upload API (the authority). Keeping them in one place stops the
 * two from drifting apart.
 */

const BYTES_PER_MB = 1024 * 1024;

/** Largest file the upload API accepts. */
export const MAX_UPLOAD_MB = 50;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * BYTES_PER_MB;

/** Most files one "attach" action may send at once. */
export const MAX_FILES_PER_UPLOAD = 10;

/**
 * Why a file cannot be uploaded, or null when it can.
 *
 * Any file type is allowed: files go to the person's own cloud drive and
 * are opened there, never served from Swifter Manager.
 */
export function uploadProblem(file: { name: string; size: number }): string | null {
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name} is larger than ${MAX_UPLOAD_MB} MB.`;
  return null;
}
