import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ApiErrorResponse } from './dto/api-error.response';
import { ERROR_CATALOG, ErrorCode } from './error-catalog';
import { apiErrorBody } from './errors';

type HeadersObject = Record<
  string,
  { description: string; schema: { type: 'integer'; example: number } }
>;

/** Cabeceras que el rate limiting agrega a cada respuesta. */
export const RATE_LIMIT_HEADERS: HeadersObject = {
  'X-RateLimit-Limit': {
    description: 'Solicitudes permitidas por minuto.',
    schema: { type: 'integer', example: 120 },
  },
  'X-RateLimit-Remaining': {
    description: 'Solicitudes que quedan en la ventana actual.',
    schema: { type: 'integer', example: 119 },
  },
  'X-RateLimit-Reset': {
    description: 'Segundos para que se reinicie la ventana.',
    schema: { type: 'integer', example: 60 },
  },
};

const RETRY_AFTER_HEADER: HeadersObject = {
  'Retry-After': {
    description: 'Segundos que hay que esperar antes de reintentar.',
    schema: { type: 'integer', example: 60 },
  },
};

/**
 * Documenta las respuestas de error de un endpoint a partir del catálogo:
 * agrupa los códigos por estado HTTP y agrega un ejemplo real por cada código.
 * Siempre incluye INTERNAL_ERROR y, salvo que el endpoint no tenga rate limiting, TOO_MANY_REQUESTS.
 */
export function ApiErrors(
  codes: ErrorCode[],
  { rateLimited = true }: { rateLimited?: boolean } = {},
) {
  const all = new Set<ErrorCode>([
    ...codes,
    ...(rateLimited ? (['TOO_MANY_REQUESTS'] as const) : []),
    'INTERNAL_ERROR',
  ]);

  const byStatus = new Map<number, ErrorCode[]>();
  for (const code of all) {
    const { status } = ERROR_CATALOG[code];
    byStatus.set(status, [...(byStatus.get(status) ?? []), code]);
  }

  return applyDecorators(
    ...[...byStatus.entries()].map(([status, statusCodes]) =>
      ApiResponse({
        status,
        type: ApiErrorResponse,
        description: statusCodes
          .map((code) => `**${code}**: ${ERROR_CATALOG[code].when}`)
          .join('<br>'),
        headers: statusCodes.includes('TOO_MANY_REQUESTS')
          ? RETRY_AFTER_HEADER
          : undefined,
        examples: Object.fromEntries(
          statusCodes.map((code) => [
            code,
            {
              summary: code,
              value: apiErrorBody(code, ERROR_CATALOG[code].exampleDetails),
            },
          ]),
        ),
      }),
    ),
  );
}
