import { HttpException, HttpStatus } from '@nestjs/common';
import { err, ok } from 'neverthrow';
import { productNotFound } from '../../domain/errors';
import {
  apiError,
  isApiErrorBody,
  toHttpException,
  unwrapOrThrow,
} from './errors';

describe('apiError', () => {
  it('builds the catalog shape without details when none are given', () => {
    const exception = apiError(HttpStatus.CONFLICT, 'SOME_CODE', 'Mensaje.');

    expect(exception.getStatus()).toBe(409);
    expect(exception.getResponse()).toEqual({
      error: { code: 'SOME_CODE', message: 'Mensaje.' },
    });
  });

  it('includes details when they are given', () => {
    const exception = apiError(HttpStatus.CONFLICT, 'OUT', 'Mensaje.', {
      available: 2,
    });

    expect(exception.getResponse()).toEqual({
      error: { code: 'OUT', message: 'Mensaje.', details: { available: 2 } },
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
