/** Lectura defensiva del JSON de la pasarela: nunca se confía en su forma. */
export type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const asString = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

/** Las respuestas de la pasarela vienen envueltas en { data: … }. */
export const dataOf = (body: unknown): unknown =>
  isObject(body) ? body.data : undefined;
