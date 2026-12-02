import { HttpException, HttpStatus } from '@nestjs/common';
import type { Result } from 'neverthrow';
import type { DomainError } from '../../domain/errors';

/** Forma única de toda respuesta de error (ver "Catálogo de errores" en docs/arquitectura.html). */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export const apiError = (
  status: HttpStatus,
  code: string,
  message: string,
  details?: Record<string, unknown>,
): HttpException => {
  const body: ApiErrorBody = {
    error: { code, message, ...(details ? { details } : {}) },
  };
  return new HttpException(body, status);
};

/** Única traducción de errores de negocio a HTTP. */
export const toHttpException = (error: DomainError): HttpException => {
  switch (error.type) {
    case 'PRODUCT_NOT_FOUND':
      return apiError(
        HttpStatus.NOT_FOUND,
        'PRODUCT_NOT_FOUND',
        'El producto no existe o ya no está disponible.',
      );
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
