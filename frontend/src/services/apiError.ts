import type { AppError, ErrorCode } from '../types';

/** Error de la API o de la red. La interfaz lo muestra por su `code`, traducido (ver i18n/errors.ts). */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string = code,
    readonly status = 0,
    readonly details?: Record<string, unknown>,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  toAppError(): AppError {
    return {
      code: this.code,
      ...(this.details ? { details: this.details } : {}),
      ...(this.retryAfterSeconds
        ? { retryAfterSeconds: this.retryAfterSeconds }
        : {}),
    };
  }
}

/** Convierte cualquier error en uno serializable para Redux. */
export const toAppError = (error: unknown): AppError =>
  error instanceof ApiError ? error.toAppError() : { code: 'INTERNAL_ERROR' };
