import { okAsync, ResultAsync } from 'neverthrow';
import type { DomainError } from '../domain/errors';
import { isFinal, Transaction } from '../domain/transaction';
import type { PaymentResult } from '../domain/payment-gateway';
import type { TransactionRepository } from '../domain/repositories';

export const NO_CHARGE_MESSAGE =
  'La pasarela no registró el cobro; no se realizó ningún cargo.';
export const DATA_REJECTED_MESSAGE =
  'La pasarela rechazó los datos del pago; no se realizó ningún cargo.';

/**
 * Registra lo que respondió la pasarela: guarda el id del cobro (si aún no estaba)
 * y, si el resultado ya es final, cierra la transacción (estado, stock y entrega).
 * Lo comparten PayTransaction y SyncPaymentStatus.
 */
export const recordPayment = (
  transactions: TransactionRepository,
  transaction: Transaction,
  payment: PaymentResult,
): ResultAsync<Transaction, DomainError> => {
  const saved = transaction.gatewayTransactionId
    ? okAsync<Transaction, DomainError>(transaction)
    : transactions.savePayment(transaction.id, {
        gatewayTransactionId: payment.gatewayTransactionId,
        card: payment.card,
      });

  return saved.andThen((current) =>
    isFinal(payment.status)
      ? transactions.finalize(
          transaction.id,
          payment.status,
          payment.statusMessage,
        )
      : okAsync<Transaction, DomainError>(current),
  );
};
