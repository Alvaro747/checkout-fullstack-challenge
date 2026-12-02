import { ArgumentMetadata, HttpException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { toFieldErrors, UuidParam, validationException } from './validation';

const nestedErrors: ValidationError[] = [
  {
    property: 'quantity',
    constraints: { min: 'quantity debe ser mayor o igual a 1' },
    children: [],
  },
  {
    property: 'customer',
    children: [
      {
        property: 'email',
        constraints: { isEmail: 'email debe ser un email válido' },
        children: [],
      },
    ],
  },
];

describe('toFieldErrors', () => {
  it('flattens nested errors using dotted paths', () => {
    expect(toFieldErrors(nestedErrors)).toEqual([
      { field: 'quantity', message: 'quantity debe ser mayor o igual a 1' },
      { field: 'customer.email', message: 'email debe ser un email válido' },
    ]);
  });
});

describe('validationException', () => {
  it('responds 400 VALIDATION_ERROR with the list of fields', () => {
    const exception = validationException(nestedErrors);

    expect(exception.getStatus()).toBe(400);
    expect(exception.getResponse()).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
        details: { fields: expect.any(Array) as unknown },
      },
    });
  });
});

describe('UuidParam', () => {
  const metadata: ArgumentMetadata = { type: 'param', data: 'id' };

  it('accepts a valid UUID', async () => {
    const uuid = '3f1c2a9e-8d4b-4c1e-9a7f-2b6d5e4c3a21';
    await expect(UuidParam('id').transform(uuid, metadata)).resolves.toBe(uuid);
  });

  it('rejects anything else with the catalog error shape', async () => {
    const error = await UuidParam('id')
      .transform('abc', metadata)
      .catch((e: HttpException) => e);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getResponse()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Revisa los datos enviados.',
        details: {
          fields: [{ field: 'id', message: 'id debe ser un UUID v4.' }],
        },
      },
    });
  });
});
