/**
 * Standardised error format used across every route.
 *
 * Wire shape:
 * {
 *   "error": { "code": "PRODUCT_NOT_FOUND", "message": "...", "request_id": "uuid" }
 * }
 */

export interface ErrorBody {
  error: { code: string; message: string; request_id: string };
}

/** Application error carrying an HTTP status and a machine-readable code. */
export class AppError extends Error {
  code: string;
  statusCode: number;

  /**
   * @param code - Machine-readable error code (UPPER_SNAKE_CASE).
   * @param message - Human-readable message (safe to expose).
   * @param statusCode - HTTP status code.
   */
  constructor(code: string, message: string, statusCode = 500) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

/** 400 — request failed validation. */
export const validationError = (message: string): AppError =>
  new AppError('VALIDATION_ERROR', message, 400);

/** 404 — resource not found. */
export const notFoundError = (message: string): AppError =>
  new AppError('NOT_FOUND', message, 404);

/** 404 — product specifically not found. */
export const productNotFound = (id: string): AppError =>
  new AppError('PRODUCT_NOT_FOUND', `Product with id '${id}' not found`, 404);

/** 429 — rate limit exceeded. */
export const rateLimitError = (): AppError =>
  new AppError('RATE_LIMIT_EXCEEDED', 'Too many requests, please retry later', 429);

interface MaybeValidation {
  validation?: unknown;
  message?: string;
}

/**
 * Serialise any thrown value into the standard error envelope.
 * Never leaks stack traces to clients.
 */
export function toErrorResponse(
  err: unknown,
  requestId: string,
): { statusCode: number; body: ErrorBody } {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      body: {
        error: { code: err.code, message: err.message, request_id: requestId },
      },
    };
  }

  // Fastify validation errors carry a `validation` array.
  const maybe = err as MaybeValidation;
  if (maybe && maybe.validation) {
    return {
      statusCode: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: maybe.message || 'Invalid request',
          request_id: requestId,
        },
      },
    };
  }

  return {
    statusCode: 500,
    body: {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
        request_id: requestId,
      },
    },
  };
}
