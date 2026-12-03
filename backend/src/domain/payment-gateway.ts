import type { ResultAsync } from 'neverthrow';
import type { DomainError } from './errors';
import type { Card, TransactionStatus } from './transaction';

/** Puerto de la pasarela de pagos (lo implementa infrastructure/payment-gateway). */
export const PAYMENT_GATEWAY = Symbol('PaymentGateway');

export interface PaymentResult {
  gatewayTransactionId: string;
  status: TransactionStatus;
  statusMessage: string | null;
  card: Card | null;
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
