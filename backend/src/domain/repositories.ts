import type { ResultAsync } from 'neverthrow';
import type { Customer } from './customer';
import type { Delivery } from './delivery';
import type { DomainError } from './errors';
import type { Amounts } from './money';
import type { PaymentResult } from './payment-gateway';
import type { Product } from './product';
import type { FinalTransactionStatus, Transaction } from './transaction';

/**
 * Puertos de persistencia: lo que el negocio necesita guardar y leer, como interfaces.
 * Devuelven ResultAsync: un fallo de la BD llega como PERSISTENCE_ERROR por el riel de error.
 * Los implementan los adaptadores de infrastructure/database (ver infrastructure/wiring).
 */

export const PRODUCT_REPOSITORY = Symbol('ProductRepository');
export const CUSTOMER_REPOSITORY = Symbol('CustomerRepository');
export const DELIVERY_REPOSITORY = Symbol('DeliveryRepository');
export const TRANSACTION_REPOSITORY = Symbol('TransactionRepository');

export interface ProductRepository {
  findAll(): ResultAsync<Product[], DomainError>;
  findById(id: string): ResultAsync<Product | null, DomainError>;
}

export interface NewCustomer {
  email: string;
  fullName: string;
  phoneNumber: string;
}

export interface CustomerRepository {
  /**
   * Devuelve el cliente con ese email o lo crea. Nunca modifica uno existente:
   * desde un checkout anónimo nadie puede cambiar los datos de otra persona.
   */
  findOrCreate(customer: NewCustomer): ResultAsync<Customer, DomainError>;
  findById(id: string): ResultAsync<Customer | null, DomainError>;
}

export interface DeliveryRepository {
  findById(id: string): ResultAsync<Delivery | null, DomainError>;
}

interface NewDelivery {
  recipientName: string;
  phoneNumber: string;
  addressLine: string;
  city: string;
  region: string;
  postalCode: string | null;
}

export interface NewTransaction extends Amounts {
  reference: string;
  productId: string;
  customerId: string;
  quantity: number;
  currency: string;
  delivery: NewDelivery;
}

export interface TransactionRepository {
  /** Crea la transacción y su entrega, ambas en PENDING, en una sola operación. */
  createPending(data: NewTransaction): ResultAsync<Transaction, DomainError>;
  findById(id: string): ResultAsync<Transaction | null, DomainError>;
  /**
   * Ids de las transacciones PENDING con el cobro ya enviado (esperan resultado de la pasarela),
   * las más antiguas primero.
   */
  findAwaitingPayment(limit: number): ResultAsync<string[], DomainError>;
  /**
   * Marca el inicio del cobro con un UPDATE condicional (status = PENDING y sin cobro iniciado).
   * Devuelve false si otra petición ya lo inició: así nunca se cobra dos veces.
   */
  startPayment(id: string): ResultAsync<boolean, DomainError>;
  /** Guarda el id del cobro en la pasarela y los datos visibles de la tarjeta. */
  savePayment(
    id: string,
    payment: Pick<PaymentResult, 'gatewayTransactionId' | 'card'>,
  ): ResultAsync<Transaction, DomainError>;
  /**
   * Cierra la transacción en una sola transacción de BD: estado final, stock y entrega.
   * Idempotente: si ya estaba cerrada, la devuelve sin cambios.
   */
  finalize(
    id: string,
    status: FinalTransactionStatus,
    statusMessage: string | null,
  ): ResultAsync<Transaction, DomainError>;
}
