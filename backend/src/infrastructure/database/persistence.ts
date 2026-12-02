import type { Logger } from '@nestjs/common';
import { ResultAsync } from 'neverthrow';
import { DomainError, persistenceError } from '../../domain/errors';

/**
 * Ejecuta una consulta de Prisma y convierte cualquier fallo en PERSISTENCE_ERROR
 * (riel de error de ROP). El detalle técnico solo va al log, nunca al cliente.
 */
export const fromPrisma = <T>(
  logger: Logger,
  operation: string,
  query: Promise<T>,
): ResultAsync<T, DomainError> =>
  ResultAsync.fromPromise(query, (cause) => {
    logger.error(
      `Falló ${operation}`,
      cause instanceof Error ? cause.stack : String(cause),
    );
    return persistenceError(operation);
  });
