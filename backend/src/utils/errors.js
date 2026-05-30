/**
 * Standardised error format used across every route.
 *
 * Wire shape:
 * {
 *   "error": { "code": "PRODUCT_NOT_FOUND", "message": "...", "request_id": "uuid" }
 * }
 */

/** Application error carrying an HTTP status and a machine-readable code. */
export class AppError extends Error {
  /**
   * @param {string} code - Machine-readable error code (UPPER_SNAKE_CASE).
   * @param {string} message - Human-readable message (safe to expose).
   * @param {number} [statusCode=500] - HTTP status code.
   */
  constructor(code, message, statusCode = 500) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

/** 400 — request failed validation. */
export const validationError = (message) =>
  new AppError('VALIDATION_ERROR', message, 400);

/** 404 — resource not found. */
export const notFoundError = (message) =>
  new AppError('NOT_FOUND', message, 404);

/** 404 — product specifically not found. */
export const productNotFound = (id) =>
  new AppError('PRODUCT_NOT_FOUND', `Product with id '${id}' not found`, 404);

/** 429 — rate limit exceeded. */
export const rateLimitError = () =>
  new AppError('RATE_LIMIT_EXCEEDED', 'Too many requests, please retry later', 429);

/**
 * Serialise any thrown value into the standard error envelope.
 * Never leaks stack traces to clients.
 * @param {unknown} err
 * @param {string} requestId
 * @returns {{ statusCode: number, body: object }}
 */
export function toErrorResponse(err, requestId) {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      body: {
        error: { code: err.code, message: err.message, request_id: requestId },
      },
    };
  }

  // Fastify validation errors carry a `validation` array.
  if (err && err.validation) {
    return {
      statusCode: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: err.message || 'Invalid request',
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
