import { err, ok, Result } from 'neverthrow';
import type { Delivery } from './delivery';
import {
  DomainError,
  paymentInProgress,
  transactionNotPending,
} from './errors';
import type { Amounts } from './money';

export const TRANSACTION_STATUSES = [
  'PENDING',
  'APPROVED',
  'DECLINED',
  'VOIDED',
  'ERROR',
] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];
export type FinalTransactionStatus = Exclude<TransactionStatus, 'PENDING'>;

export interface Card {
  brand: string;
  lastFour: string;
}

export interface Transaction extends Amounts {
  id: string;
  reference: string;
  productId: string;
  customerId: string;
  quantity: number;
  currency: string;
  status: TransactionStatus;
  statusMessage: string | null;
  gatewayTransactionId: string | null;
  paymentStartedAt: Date | null;
  card: Card | null;
  createdAt: Date;
  finalizedAt: Date | null;
  delivery: Delivery;
}

export const isFinal = (
  status: TransactionStatus,
): status is FinalTransactionStatus => status !== 'PENDING';

/** Se puede iniciar el cobro solo si la transacción sigue PENDING y nadie lo inició antes. */
export const ensurePayable = (
  transaction: Transaction,
): Result<Transaction, DomainError> => {
  if (isFinal(transaction.status)) {
    return err(transactionNotPending(transaction.status));
  }
  if (transaction.paymentStartedAt) {
    return err(paymentInProgress());
  }
  return ok(transaction);
};

/** Hay que preguntar a la pasarela solo si el cobro se inició y todavía no hay resultado final. */
export const needsStatusSync = (transaction: Transaction): boolean =>
  transaction.status === 'PENDING' && transaction.paymentStartedAt !== null;
