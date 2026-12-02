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
    /** Id de la petición: sirve para encontrar en los logs todo lo que pasó en ella. */
    requestId?: string;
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
    case 'TRANSACTION_NOT_FOUND':
    case 'CUSTOMER_NOT_FOUND':
    case 'DELIVERY_NOT_FOUND':
    case 'PAYMENT_IN_PROGRESS':
    case 'PAYMENT_GATEWAY_UNAVAILABLE':
      return apiError(error.type);
    case 'OUT_OF_STOCK':
      return apiError('OUT_OF_STOCK', {
        available: error.available,
        requested: error.requested,
      });
    case 'TRANSACTION_NOT_PENDING':
      return apiError('TRANSACTION_NOT_PENDING', { status: error.status });
    case 'PAYMENT_DATA_REJECTED':
      return apiError('PAYMENT_DATA_REJECTED', {
        gatewayMessages: error.gatewayMessages,
      });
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
