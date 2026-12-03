import { err, errAsync, ok, okAsync, ResultAsync } from 'neverthrow';
import { DomainError, transactionNotFound } from '../domain/errors';
import { needsStatusSync, Transaction } from '../domain/transaction';
import type { PaymentGateway, PaymentResult } from '../domain/payment-gateway';
import type { TransactionRepository } from '../domain/repositories';
import { NO_CHARGE_MESSAGE, recordPayment } from './payment-outcome';

/**
 * Si el cobro se inició pero la pasarela no lo tiene registrado después de este tiempo,
 * se da por no realizado (ERROR, sin cargo).
 */
export const ABANDONED_PAYMENT_AFTER_MS = 2 * 60 * 1000;

/**
 * Sincroniza una transacción con la pasarela: si está PENDING con el cobro iniciado, consulta
 * el resultado y, si ya lo hay, la cierra (paso 5.3 del PDF: estado, stock y entrega).
 * Lo ejecuta el servidor (ReconcilePendingPayments), no el front: así la compra se cierra
 * aunque el cliente cierre la pestaña.
 */
export class SyncPaymentStatus {
  constructor(
    private readonly transactions: TransactionRepository,
    private readonly gateway: PaymentGateway,
    private readonly now: () => Date = () => new Date(),
  ) {}

  execute(transactionId: string): ResultAsync<Transaction, DomainError> {
    return this.transactions
      .findById(transactionId)
      .andThen((tx) => (tx ? ok(tx) : err(transactionNotFound(transactionId))))
      .andThen((tx) =>
        needsStatusSync(tx)
          ? this.sync(tx)
          : okAsync<Transaction, DomainError>(tx),
      );
  }

  private sync(tx: Transaction): ResultAsync<Transaction, DomainError> {
    const lookup = tx.gatewayTransactionId
      ? this.gateway.getTransaction(tx.gatewayTransactionId)
      : this.gateway.findByReference(tx.reference);

    return lookup
      .map((payment): PaymentResult | null | 'unknown' => payment)
      .orElse((error) =>
        error.type === 'PAYMENT_GATEWAY_UNAVAILABLE'
          ? okAsync<'unknown', DomainError>('unknown')
          : errAsync(error),
      )
      .andThen((payment) => {
        if (payment === 'unknown') {
          // La pasarela no respondió: sigue PENDING y el próximo polling lo intenta de nuevo.
          return okAsync<Transaction, DomainError>(tx);
        }
        if (payment === null) {
          return this.isAbandoned(tx)
            ? this.transactions.finalize(tx.id, 'ERROR', NO_CHARGE_MESSAGE)
            : okAsync<Transaction, DomainError>(tx);
        }
        return recordPayment(this.transactions, tx, payment);
      });
  }

  private isAbandoned(tx: Transaction): boolean {
    return (
      tx.gatewayTransactionId === null &&
      tx.paymentStartedAt !== null &&
      this.now().getTime() - tx.paymentStartedAt.getTime() >
        ABANDONED_PAYMENT_AFTER_MS
    );
  }
}
