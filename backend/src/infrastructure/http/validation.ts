import { HttpStatus, ParseUUIDPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { apiError } from './errors';

export interface FieldError {
  field: string;
  message: string;
}

/** Aplana los errores de class-validator, incluidos los de objetos anidados (customer.email). */
export const toFieldErrors = (
  errors: ValidationError[],
  parent = '',
): FieldError[] =>
  errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.values(error.constraints ?? {}).map((message) => ({
      field,
      message,
    }));
    return [...own, ...toFieldErrors(error.children ?? [], field)];
  });

/** exceptionFactory del ValidationPipe global: responde VALIDATION_ERROR con la lista de campos. */
export const validationException = (errors: ValidationError[]) =>
  apiError(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_ERROR',
    'Revisa los datos enviados.',
    { fields: toFieldErrors(errors) },
  );

/** Valida que un parámetro de ruta sea un UUID y, si no, responde con el formato del catálogo. */
export const UuidParam = (field: string) =>
  new ParseUUIDPipe({
    exceptionFactory: () =>
      apiError(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'Revisa los datos enviados.',
        { fields: [{ field, message: `${field} debe ser un UUID.` }] },
      ),
  });
