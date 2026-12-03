import type { AppError } from '../types';
import type { MessageKey } from './messages';
import type { Params } from '.';

/** Texto para mostrar de un error del catálogo, en el idioma actual. */
export function errorMessage(
  t: (key: MessageKey, params?: Params) => string,
  error: AppError,
): string {
  if (error.code === 'OUT_OF_STOCK') {
    const available = Number(error.details?.available ?? 0);
    return available > 0
      ? t('error.OUT_OF_STOCK', { count: available })
      : t('error.SOLD_OUT');
  }
  const text = t(`error.${error.code}`);
  return error.retryAfterSeconds
    ? `${text} ${t('summary.retryIn', { seconds: error.retryAfterSeconds })}`
    : text;
}
