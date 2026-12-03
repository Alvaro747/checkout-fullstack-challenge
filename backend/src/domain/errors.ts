import type { TransactionStatus } from './transaction';

/**
 * Errores de negocio. Son datos (no excepciones): viajan por el riel de error de ROP
 * y la capa HTTP los traduce a códigos según el catálogo de errores (docs/arquitectura.html).
 */
export type DomainError =
  | { type: 'PRODUCT_NOT_FOUND'; productId: string }
  | { type: 'TRANSACTION_NOT_FOUND'; transactionId: string }
  | { type: 'CUSTOMER_NOT_FOUND'; customerId: string }
  | { type: 'DELIVERY_NOT_FOUND'; deliveryId: string }
  | { type: 'OUT_OF_STOCK'; available: number; requested: number }
  | { type: 'TRANSACTION_NOT_PENDING'; status: TransactionStatus }
  | { type: 'PAYMENT_IN_PROGRESS' }
  | { type: 'PAYMENT_DATA_REJECTED'; gatewayMessages: string[] }
  | { type: 'PAYMENT_GATEWAY_UNAVAILABLE' }
  | { type: 'PERSISTENCE_ERROR'; operation: string };

export const productNotFound = (productId: string): DomainError => ({
  type: 'PRODUCT_NOT_FOUND',
  productId,
});

export const transactionNotFound = (transactionId: string): DomainError => ({
  type: 'TRANSACTION_NOT_FOUND',
  transactionId,
});

export const customerNotFound = (customerId: string): DomainError => ({
  type: 'CUSTOMER_NOT_FOUND',
  customerId,
});

export const deliveryNotFound = (deliveryId: string): DomainError => ({
  type: 'DELIVERY_NOT_FOUND',
  deliveryId,
});

export const outOfStock = (
  available: number,
  requested: number,
): DomainError => ({ type: 'OUT_OF_STOCK', available, requested });

export const transactionNotPending = (
  status: TransactionStatus,
): DomainError => ({ type: 'TRANSACTION_NOT_PENDING', status });

export const paymentInProgress = (): DomainError => ({
  type: 'PAYMENT_IN_PROGRESS',
});

export const paymentDataRejected = (
  gatewayMessages: string[],
): DomainError => ({ type: 'PAYMENT_DATA_REJECTED', gatewayMessages });

export const paymentGatewayUnavailable = (): DomainError => ({
  type: 'PAYMENT_GATEWAY_UNAVAILABLE',
});

/** Un fallo de la base de datos también va por el riel de error, en vez de lanzar una excepción. */
export const persistenceError = (operation: string): DomainError => ({
  type: 'PERSISTENCE_ERROR',
  operation,
});
