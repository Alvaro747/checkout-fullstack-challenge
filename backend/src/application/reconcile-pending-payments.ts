import { okAsync, ResultAsync } from 'neverthrow';
import type { DomainError } from '../domain/errors';
import type { TransactionRepository } from '../domain/repositories';
import type { SyncPaymentStatus } from './sync-payment-status';

/** Cuántas transacciones se revisan por ronda: acota las llamadas a la pasarela. */
export const RECONCILE_BATCH_SIZE = 25;

export interface ReconcileSummary {
  checked: number;
  closed: number;
  failed: number;
}

/**
 * Cierra en el servidor los pagos que esperan resultado de la pasarela: busca las transacciones
 * PENDING con el cobro enviado y sincroniza cada una (estado, stock y entrega).
 * Así la compra termina aunque el cliente cierre la pestaña, y el GET del front solo lee.
 * Se revisan en serie, y el fallo de una no detiene a las demás: la siguiente ronda la reintenta.
 */
export class ReconcilePendingPayments {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly syncPaymentStatus: SyncPaymentStatus,
  ) {}

  execute(): ResultAsync<ReconcileSummary, DomainError> {
    return this.transactions
      .findAwaitingPayment(RECONCILE_BATCH_SIZE) // Ok(ids) | PERSISTENCE_ERROR
      .andThen((ids) =>
        ids.reduce(
          (summary, id) =>
            summary.andThen((acc) =>
              this.syncPaymentStatus
                .execute(id)
                .map((tx) => ({
                  ...acc,
                  closed: acc.closed + (tx.status === 'PENDING' ? 0 : 1),
                }))
                // El error de una transacción no corta el riel de las demás.
                .orElse(() => okAsync({ ...acc, failed: acc.failed + 1 })),
            ),
          okAsync<ReconcileSummary, DomainError>({
            checked: ids.length,
            closed: 0,
            failed: 0,
          }),
        ),
      );
  }
}
