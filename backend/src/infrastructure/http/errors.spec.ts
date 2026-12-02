import { HttpException } from '@nestjs/common';
import { err, ok } from 'neverthrow';
import {
  DomainError,
  persistenceError,
  productNotFound,
} from '../../domain/errors';
import {
  apiError,
  isApiErrorBody,
  toHttpException,
  unwrapOrThrow,
} from './errors';

describe('apiError', () => {
  it('takes status and message from the catalog, without details by default', () => {
    const exception = apiError('DATABASE_UNAVAILABLE');

    expect(exception.getStatus()).toBe(503);
    expect(exception.getResponse()).toEqual({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'La base de datos no responde.',
      },
    });
  });

  it('includes details when they are given', () => {
    const exception = apiError('VALIDATION_ERROR', { fields: [] });

    expect(exception.getStatus()).toBe(400);
    expect(exception.getResponse()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Revisa los datos enviados.',
        details: { fields: [] },
      },
    });
  });
});

describe('toHttpException', () => {
  it('maps PRODUCT_NOT_FOUND to 404 without exposing internal ids', () => {
    const exception = toHttpException(productNotFound('some-id'));

    expect(exception.getStatus()).toBe(404);
    expect(exception.getResponse()).toEqual({
      error: {
        code: 'PRODUCT_NOT_FOUND',
        message: 'El producto no existe o ya no está disponible.',
      },
    });
  });
});

describe('toHttpException (persistence)', () => {
  it('maps PERSISTENCE_ERROR to a generic 500 that hides the operation', () => {
    const exception = toHttpException(persistenceError('products.findAll'));

    expect(exception.getStatus()).toBe(500);
    expect(exception.getResponse()).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Algo salió mal. Inténtalo de nuevo.',
      },
    });
    expect(JSON.stringify(exception.getResponse())).not.toContain('products');
  });
});

describe('toHttpException (every business error)', () => {
  it.each([
    [
      { type: 'TRANSACTION_NOT_FOUND', transactionId: 'x' },
      404,
      'TRANSACTION_NOT_FOUND',
      undefined,
    ],
    [
      { type: 'CUSTOMER_NOT_FOUND', customerId: 'x' },
      404,
      'CUSTOMER_NOT_FOUND',
      undefined,
    ],
    [
      { type: 'DELIVERY_NOT_FOUND', deliveryId: 'x' },
      404,
      'DELIVERY_NOT_FOUND',
      undefined,
    ],
    [
      { type: 'OUT_OF_STOCK', available: 2, requested: 3 },
      409,
      'OUT_OF_STOCK',
      { available: 2, requested: 3 },
    ],
    [
      { type: 'TRANSACTION_NOT_PENDING', status: 'APPROVED' },
      409,
      'TRANSACTION_NOT_PENDING',
      { status: 'APPROVED' },
    ],
    [{ type: 'PAYMENT_IN_PROGRESS' }, 409, 'PAYMENT_IN_PROGRESS', undefined],
    [
      { type: 'PAYMENT_DATA_REJECTED', gatewayMessages: ['m'] },
      422,
      'PAYMENT_DATA_REJECTED',
      { gatewayMessages: ['m'] },
    ],
    [
      { type: 'PAYMENT_GATEWAY_UNAVAILABLE' },
      502,
      'PAYMENT_GATEWAY_UNAVAILABLE',
      undefined,
    ],
  ] as const)('%j -> %i %s', (error, status, code, details) => {
    const exception = toHttpException(error as DomainError);

    expect(exception.getStatus()).toBe(status);
    expect(exception.getResponse()).toEqual({
      error: {
        code,
        message: expect.any(String) as unknown,
        ...(details ? { details } : {}),
      },
    });
  });
});

describe('unwrapOrThrow', () => {
  it('returns the value on the success track', () => {
    expect(unwrapOrThrow(ok(42))).toBe(42);
  });

  it('throws the mapped HTTP exception on the error track', () => {
    expect(() => unwrapOrThrow(err(productNotFound('x')))).toThrow(
      HttpException,
    );
  });
});

describe('isApiErrorBody', () => {
  it.each([
    [{ error: { code: 'X', message: 'm' } }, true],
    [{ error: { message: 'm' } }, false],
    [{ message: 'Not Found', statusCode: 404 }, false],
    ['texto', false],
    [null, false],
  ])('%j -> %s', (body, expected) => {
    expect(isApiErrorBody(body)).toBe(expected);
  });
});
