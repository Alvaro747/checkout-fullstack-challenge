import { err, ok, ResultAsync } from 'neverthrow';
import { DomainError, transactionNotFound } from '../domain/errors';
import type { Transaction } from '../domain/transaction';
import type { TransactionRepository } from '../domain/repositories';

/**
 * Lectura pura del estado (GET /transactions/:id): no cambia nada. El cierre de los pagos lo hace
 * el servidor en segundo plano (ReconcilePendingPayments), así el GET es seguro e idempotente.
 */
export class GetTransaction {
  constructor(private readonly transactions: TransactionRepository) {}

  execute(transactionId: string): ResultAsync<Transaction, DomainError> {
    return this.transactions
      .findById(transactionId) // Ok(Transaction | null) | PERSISTENCE_ERROR
      .andThen((tx) => (tx ? ok(tx) : err(transactionNotFound(transactionId)))); // | TRANSACTION_NOT_FOUND
  }
}
