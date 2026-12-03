import type { ResultAsync } from 'neverthrow';
import type { DomainError } from './errors';
import type {
  Amounts,
  Card,
  Customer,
  Delivery,
  FinalTransactionStatus,
  Product,
  Transaction,
  TransactionStatus,
} from './models';

/**
 * Puertos: lo que el negocio necesita del mundo exterior, expresado como interfaces.
 * Devuelven ResultAsync: un fallo de infraestructura llega como DomainError por el riel de error.
 * Los adaptadores de infrastructure/ los implementan; app.module.ts los conecta.
 */

export const PRODUCT_REPOSITORY = Symbol('ProductRepository');
export const CUSTOMER_REPOSITORY = Symbol('CustomerRepository');
export const DELIVERY_REPOSITORY = Symbol('DeliveryRepository');
export const TRANSACTION_REPOSITORY = Symbol('TransactionRepository');
export const PAYMENT_GATEWAY = Symbol('PaymentGateway');
export const REFERENCE_GENERATOR = Symbol('ReferenceGenerator');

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

export interface NewDelivery {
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

export interface PaymentResult {
  gatewayTransactionId: string;
  status: TransactionStatus;
  statusMessage: string | null;
  card: Card | null;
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

export interface Acceptance {
  acceptanceToken: string;
  acceptancePermalink: string;
  personalAuthToken: string;
  personalAuthPermalink: string;
}

export interface ChargeRequest {
  reference: string;
  amountInCents: number;
  currency: string;
  customerEmail: string;
  cardToken: string;
  installments: number;
  acceptanceToken: string;
  personalAuthToken: string;
}

export interface PaymentGateway {
  publicKey(): string;
  /** URL a la que el navegador envía la tarjeta para tokenizarla (con la llave pública). */
  cardTokenizationUrl(): string;
  /** Tokens de aceptación de los términos y del tratamiento de datos. */
  getAcceptance(): ResultAsync<Acceptance, DomainError>;
  /**
   * Envía el cobro. Errores: PAYMENT_DATA_REJECTED (la pasarela rechazó los datos)
   * o PAYMENT_GATEWAY_UNAVAILABLE (timeout, 5xx o respuesta inválida: no se sabe si cobró).
   */
  charge(request: ChargeRequest): ResultAsync<PaymentResult, DomainError>;
  getTransaction(
    gatewayTransactionId: string,
  ): ResultAsync<PaymentResult | null, DomainError>;
  findByReference(
    reference: string,
  ): ResultAsync<PaymentResult | null, DomainError>;
}

export interface ReferenceGenerator {
  /** Número de transacción visible para el cliente, p. ej. TX-8F2K91QZ. */
  next(): string;
}
