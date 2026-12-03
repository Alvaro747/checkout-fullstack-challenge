import type { ResultAsync } from 'neverthrow';
import type { DomainError } from '../domain/errors';
import { CURRENCY, Fees } from '../domain/money';
import type { Acceptance, PaymentGateway } from '../domain/payment-gateway';

export interface CheckoutConfig {
  currency: string;
  fees: Fees;
  publicKey: string;
  cardTokenizationUrl: string;
  acceptance: Acceptance;
}

/**
 * Todo lo que el front necesita antes de abrir el checkout: tarifas, la llave pública
 * para tokenizar la tarjeta y los dos tokens de aceptación (términos y datos personales).
 */
export class GetCheckoutConfig {
  constructor(
    private readonly gateway: PaymentGateway,
    private readonly fees: Fees,
  ) {}

  execute(): ResultAsync<CheckoutConfig, DomainError> {
    return this.gateway.getAcceptance().map((acceptance) => ({
      currency: CURRENCY,
      fees: this.fees,
      publicKey: this.gateway.publicKey(),
      cardTokenizationUrl: this.gateway.cardTokenizationUrl(),
      acceptance,
    }));
  }
}
