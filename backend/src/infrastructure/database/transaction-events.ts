import type { Logger } from '@nestjs/common';
import type {
  FinalTransactionStatus,
  Transaction,
} from '../../domain/transaction';

/**
 * Logs de negocio del ciclo de una transacción. Solo ids, referencias, estados y montos:
 * nunca datos personales ni de la tarjeta.
 */
export const transactionEvents = (logger: Logger) => ({
  created(tx: Transaction): void {
    logger.log({
      msg: 'Transacción creada',
      event: 'transaction.created',
      transactionId: tx.id,
      reference: tx.reference,
      productId: tx.productId,
      quantity: tx.quantity,
      totalAmountInCents: tx.totalAmountInCents,
    });
  },

  /** Se registra después del commit, para no anunciar un cierre que se revirtió. */
  closed(
    tx: Transaction,
    status: FinalTransactionStatus,
    result: { closedNow: boolean; stockReserved: boolean },
  ): void {
    const base = { transactionId: tx.id, reference: tx.reference };
    if (!result.closedNow) {
      logger.debug({
        msg: 'La transacción ya estaba cerrada (cierre idempotente)',
        event: 'transaction.already_final',
        ...base,
        status: tx.status,
      });
    } else if (status === 'APPROVED' && !result.stockReserved) {
      logger.warn({
        msg: 'Pago aprobado sin stock: entrega ON_HOLD, requiere reembolso',
        event: 'transaction.paid_without_stock',
        ...base,
        quantity: tx.quantity,
        productId: tx.productId,
      });
    } else {
      logger.log({
        msg: 'Transacción cerrada',
        event: 'transaction.finalized',
        ...base,
        status,
        deliveryStatus: tx.delivery.status,
        stockReserved: result.stockReserved,
      });
    }
  },
});
