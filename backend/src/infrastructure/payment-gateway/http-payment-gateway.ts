import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import {
  DomainError,
  paymentDataRejected,
  paymentGatewayUnavailable,
} from '../../domain/errors';
import type {
  Acceptance,
  ChargeRequest,
  PaymentGateway,
  PaymentResult,
} from '../../domain/payment-gateway';
import type { AppConfig } from '../config';
import { GatewayHttpClient, type HttpReply } from './gateway-http.client';
import { dataOf } from './gateway-json';
import {
  toAcceptance,
  toChargeBody,
  toPaymentResult,
  validationMessages,
} from './gateway-mappers';
import { integritySignature } from './integrity-signature';

/** Tiempos máximos de espera. El cobro queda por debajo de los 30 s del origen de CloudFront. */
export const TIMEOUTS = { charge: 20_000, query: 8_000 };

/**
 * Adaptador de la pasarela de pagos (API REST). Implementa el puerto PaymentGateway:
 * firma de integridad, llaves, timeouts y traducción de respuestas a resultados del dominio.
 * Cualquier respuesta inesperada se trata como "no disponible": el caso de uso busca por referencia.
 */
@Injectable()
export class HttpPaymentGateway implements PaymentGateway {
  private readonly logger = new Logger(HttpPaymentGateway.name);
  private readonly settings: AppConfig['payment'];
  private readonly http: GatewayHttpClient;

  constructor(
    config: ConfigService<AppConfig, true>,
    now: () => number = () => Date.now(),
  ) {
    this.settings = config.get('payment', { infer: true });
    this.http = new GatewayHttpClient(this.settings, this.logger, now);
  }

  publicKey(): string {
    return this.settings.publicKey;
  }

  cardTokenizationUrl(): string {
    return `${this.settings.apiUrl}/tokens/cards`;
  }

  /**
   * Tokens nuevos en cada llamada: son de un solo uso (la pasarela rechaza un token ya usado
   * con «El token de aceptación ya fue usado»), así que no se pueden cachear ni compartir.
   */
  getAcceptance(): ResultAsync<Acceptance, DomainError> {
    return this.http
      .request('acceptance', 'GET', `/merchants/${this.settings.publicKey}`, {
        timeoutMs: TIMEOUTS.query,
      })
      .andThen((reply) => {
        const acceptance =
          reply.status === 200 ? toAcceptance(dataOf(reply.body)) : null;
        return acceptance
          ? okAsync(acceptance)
          : this.unavailable('acceptance', reply);
      });
  }

  charge(request: ChargeRequest): ResultAsync<PaymentResult, DomainError> {
    const body = toChargeBody(
      request,
      integritySignature(request, this.settings.integrityKey),
    );
    return this.http
      .request('charge', 'POST', '/transactions', {
        auth: 'private',
        body,
        timeoutMs: TIMEOUTS.charge,
      })
      .andThen((reply) => {
        if (reply.status === 400 || reply.status === 422) {
          const gatewayMessages = validationMessages(reply.body);
          this.logger.warn({
            msg: 'La pasarela rechazó los datos del cobro',
            event: 'gateway.charge_rejected',
            reference: request.reference,
            gatewayMessages,
          });
          return errAsync(paymentDataRejected(gatewayMessages));
        }
        const payment =
          reply.status >= 200 && reply.status < 300
            ? toPaymentResult(dataOf(reply.body))
            : null;
        if (!payment) {
          return this.unavailable('charge', reply);
        }
        this.logger.log({
          msg: 'Cobro enviado',
          event: 'gateway.charge',
          reference: request.reference,
          gatewayTransactionId: payment.gatewayTransactionId,
          status: payment.status,
          amountInCents: request.amountInCents,
        });
        return okAsync(payment);
      });
  }

  getTransaction(
    gatewayTransactionId: string,
  ): ResultAsync<PaymentResult | null, DomainError> {
    return this.http
      .request(
        'getTransaction',
        'GET',
        `/transactions/${encodeURIComponent(gatewayTransactionId)}`,
        { timeoutMs: TIMEOUTS.query },
      )
      .andThen((reply) => {
        if (reply.status === 404) {
          return okAsync(null);
        }
        const payment =
          reply.status === 200 ? toPaymentResult(dataOf(reply.body)) : null;
        return payment
          ? okAsync(payment)
          : this.unavailable('getTransaction', reply);
      });
  }

  findByReference(
    reference: string,
  ): ResultAsync<PaymentResult | null, DomainError> {
    return this.http
      .request(
        'findByReference',
        'GET',
        `/transactions?reference=${encodeURIComponent(reference)}`,
        { auth: 'private', timeoutMs: TIMEOUTS.query },
      )
      .andThen((reply) => {
        const items = dataOf(reply.body);
        if (reply.status !== 200 || !Array.isArray(items)) {
          return this.unavailable('findByReference', reply);
        }
        const payments = items
          .map(toPaymentResult)
          .filter((p): p is PaymentResult => p !== null);
        // Si hubiera varias, la más reciente es la última que devolvió la pasarela.
        return okAsync(payments.at(-1) ?? null);
      });
  }

  /** Siempre es un error: la pasarela respondió algo que no se puede interpretar. */
  private unavailable(
    operation: string,
    reply: HttpReply,
  ): ResultAsync<never, DomainError> {
    this.logger.warn({
      msg: `Respuesta inesperada de la pasarela en ${operation}`,
      event: 'gateway.unexpected_response',
      operation,
      status: reply.status,
    });
    return errAsync(paymentGatewayUnavailable());
  }
}
