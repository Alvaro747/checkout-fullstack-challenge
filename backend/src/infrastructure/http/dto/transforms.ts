import { Transform } from 'class-transformer';

/**
 * Normalizaciones que se aplican ANTES de validar, para aceptar lo que una persona
 * escribe de verdad (espacios de más, mayúsculas en el email, guiones en el teléfono).
 */

/** Quita espacios al inicio y al final y colapsa los repetidos. */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value,
  );

/** Email sin espacios y en minúsculas: "Ana@Correo.CO " → "ana@correo.co". */
export const NormalizeEmail = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );

/** Solo dígitos: "300 123-4567" → "3001234567". */
export const DigitsOnly = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[\s().-]/g, '') : value,
  );

/** Un campo opcional vacío ("") se trata como ausente. */
export const EmptyToNull = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  );
