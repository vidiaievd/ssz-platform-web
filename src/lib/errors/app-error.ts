export type AppErrorCode =
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'gone'
  | 'validation'
  | 'conflict'
  | 'rate_limited'
  | 'mfa_required'
  | 'upstream_unavailable'
  | 'timeout'
  | 'unknown';

export class AppError extends Error {
  constructor(
    public code: AppErrorCode,
    message: string,
    public details?: unknown,
    public override cause?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }

  toJSON() {
    return { code: this.code, message: this.message, details: this.details };
  }
}

/**
 * The digest of a "we cannot tell who you are right now" error. Next keeps a digest it is given and
 * sends only that to the browser in production, so the error boundary knows an outage by it.
 */
export const SERVICE_UNAVAILABLE_DIGEST = 'service-unavailable';

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/** Plain-object form of AppError — safe to cross the Server Action → Client boundary. */
export type SerializedAppError = {
  code: AppErrorCode;
  message: string;
  details?: unknown;
};
