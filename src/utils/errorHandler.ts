export type ErrorCategory =
  | 'network'
  | 'timeout'
  | 'auth'
  | 'rate_limit'
  | 'unreadable'
  | 'validation'
  | 'generic';

export interface HandledError {
  category: ErrorCategory;
  message: string;
  retryable: boolean;
}

const MESSAGES: Record<ErrorCategory, string> = {
  network:
    'Unable to connect to the server. Please check your internet connection and try again.',
  timeout:
    'Document extraction is taking longer than usual. Please try again with a clear scan.',
  auth:
    'Your session has expired. Please refresh the page to continue.',
  rate_limit:
    'Our servers are currently experiencing high volume. Please wait a minute and try again.',
  unreadable:
    'Could not detect clear legal text in this document. Please ensure the file is legible and well-lit.',
  validation:
    'Invalid file format. Please upload an authentic PDF, JPG, or PNG document.',
  generic:
    'An unexpected error occurred while processing your document. Please try again.',
};

const RETRYABLE: Set<ErrorCategory> = new Set(['network', 'timeout', 'rate_limit', 'generic']);

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function extractHttpStatus(err: unknown): number | null {
  if (err && typeof err === 'object') {
    const status = (err as Record<string, unknown>).status;
    if (typeof status === 'number') return status;
    const context = (err as Record<string, unknown>).context;
    if (context && typeof context === 'object') {
      const ctxStatus = (context as Record<string, unknown>).status;
      if (typeof ctxStatus === 'number') return ctxStatus;
    }
  }
  return null;
}

function extractMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const m = (err as Record<string, unknown>).message;
    if (typeof m === 'string') return m;
  }
  return '';
}

function normalize(text: string): string {
  return text.toLowerCase().trim();
}

export function handleError(err: unknown): HandledError {
  const rawMessage = extractMessage(err);
  const lower = normalize(rawMessage);
  const status = extractHttpStatus(err);

  if (isOffline()) {
    return { category: 'network', message: MESSAGES.network, retryable: true };
  }

  if (status === 401) {
    return { category: 'auth', message: MESSAGES.auth, retryable: false };
  }

  if (status === 429) {
    return { category: 'rate_limit', message: MESSAGES.rate_limit, retryable: true };
  }

  if (status === 504 || lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborted')) {
    return { category: 'timeout', message: MESSAGES.timeout, retryable: true };
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('fetch') && lower.includes('error')
  ) {
    return { category: 'network', message: MESSAGES.network, retryable: true };
  }

  if (lower.includes('jwt') || lower.includes('token') && (lower.includes('expire') || lower.includes('invalid'))) {
    return { category: 'auth', message: MESSAGES.auth, retryable: false };
  }

  if (
    lower.includes('no response text') ||
    lower.includes('no transcription text') ||
    lower.includes('no translation text') ||
    lower.includes('no response from') ||
    lower.includes('empty') && lower.includes('ocr') ||
    lower.includes('no response') && lower.includes('extraction') ||
    lower.includes('malformed upstream')
  ) {
    return { category: 'unreadable', message: MESSAGES.unreadable, retryable: false };
  }

  if (lower.includes('invalid file format') || lower.includes('file exceeds maximum size')) {
    return { category: 'validation', message: rawMessage || MESSAGES.validation, retryable: false };
  }

  return { category: 'generic', message: MESSAGES.generic, retryable: RETRYABLE.has('generic') };
}

export function getErrorMessage(err: unknown): string {
  return handleError(err).message;
}
