import { HttpException } from '@nestjs/common';
import type { Result } from 'neverthrow';
import type { DomainError } from '../../domain/errors';
import { ERROR_CATALOG, ErrorCode } from './error-catalog';

/** Forma única de toda respuesta de error (ver "Catálogo de errores" en docs/arquitectura.html). */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export const apiErrorBody = (
  code: ErrorCode,
  details?: Record<string, unknown>,
): ApiErrorBody => ({
  error: {
    code,
    message: ERROR_CATALOG[code].message,
    ...(details ? { details } : {}),
  },
});

/** Excepción HTTP con el estado y el mensaje que define el catálogo para ese código. */
export const apiError = (
  code: ErrorCode,
  details?: Record<string, unknown>,
): HttpException =>
  new HttpException(apiErrorBody(code, details), ERROR_CATALOG[code].status);

/** Única traducción de errores de negocio a HTTP. */
export const toHttpException = (error: DomainError): HttpException => {
  switch (error.type) {
    case 'PRODUCT_NOT_FOUND':
      return apiError('PRODUCT_NOT_FOUND');
    case 'PERSISTENCE_ERROR':
      // El detalle ya quedó en el log del adaptador; al cliente solo le llega un 500 genérico.
      return apiError('INTERNAL_ERROR');
  }
};

/** Final del riel ROP en el controller: Ok → valor; Err → excepción HTTP del catálogo. */
export const unwrapOrThrow = <T>(result: Result<T, DomainError>): T =>
  result.match(
    (value) => value,
    (error) => {
      throw toHttpException(error);
    },
  );

export const isApiErrorBody = (body: unknown): body is ApiErrorBody =>
  typeof body === 'object' &&
  body !== null &&
  'error' in body &&
  typeof (body as ApiErrorBody).error?.code === 'string';
