import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import {
  DomainError,
  paymentDataRejected,
  paymentGatewayUnavailable,
} from '../../domain/errors';
import { TRANSACTION_STATUSES, TransactionStatus } from '../../domain/models';
import type {
  Acceptance,
  ChargeRequest,
  PaymentGateway,
  PaymentResult,
} from '../../domain/ports';
import type { AppConfig } from '../config';

/** Tiempos máximos de espera. El cobro queda por debajo de los 30 s del origen de CloudFront. */
export const TIMEOUTS = { charge: 20_000, query: 8_000 };
/** Los tokens de aceptación cambian poco: se cachean para no consultarlos en cada checkout. */
export const ACCEPTANCE_TTL_MS = 10 * 60 * 1000;

interface HttpReply {
  status: number;
  body: unknown;
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const asString = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;
const dataOf = (body: unknown): unknown =>
  isObject(body) ? body.data : undefined;

/**
 * Adaptador de la pasarela de pagos (API REST). Implementa el puerto PaymentGateway:
 * firma de integridad, llaves, timeouts y traducción de respuestas a resultados del dominio.
 * Cualquier respuesta inesperada se trata como "no disponible": el caso de uso busca por referencia.
 */
@Injectable()
export class HttpPaymentGateway implements PaymentGateway {
  private readonly logger = new Logger(HttpPaymentGateway.name);
  private readonly settings: AppConfig['payment'];
  private acceptanceCache: { value: Acceptance; expiresAt: number } | null =
    null;

  constructor(
    config: ConfigService<AppConfig, true>,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.settings = config.get('payment', { infer: true });
  }

  publicKey(): string {
    return this.settings.publicKey;
  }

  cardTokenizationUrl(): string {
    return `${this.settings.apiUrl}/tokens/cards`;
  }

  getAcceptance(): ResultAsync<Acceptance, DomainError> {
    const cached = this.acceptanceCache;
    if (cached && cached.expiresAt > this.now()) {
      return okAsync(cached.value);
    }
    return this.request(
      'acceptance',
      'GET',
      `/merchants/${this.settings.publicKey}`,
      {
        timeoutMs: TIMEOUTS.query,
      },
    ).andThen((reply) => {
      const acceptance =
        reply.status === 200 ? toAcceptance(dataOf(reply.body)) : null;
      if (!acceptance) {
        return this.unavailable('acceptance', reply);
      }
      this.acceptanceCache = {
        value: acceptance,
        expiresAt: this.now() + ACCEPTANCE_TTL_MS,
      };
      return okAsync(acceptance);
    });
  }

  charge(request: ChargeRequest): ResultAsync<PaymentResult, DomainError> {
    const body = {
      amount_in_cents: request.amountInCents,
      currency: request.currency,
      customer_email: request.customerEmail,
      reference: request.reference,
      signature: this.signature(request),
      acceptance_token: request.acceptanceToken,
      accept_personal_auth: request.personalAuthToken,
      payment_method: {
        type: 'CARD',
        token: request.cardToken,
        installments: request.installments,
      },
    };
    return this.request('charge', 'POST', '/transactions', {
      auth: 'private',
      body,
      timeoutMs: TIMEOUTS.charge,
    }).andThen((reply) => {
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
    return this.request(
      'getTransaction',
      'GET',
      `/transactions/${encodeURIComponent(gatewayTransactionId)}`,
      { timeoutMs: TIMEOUTS.query },
    ).andThen((reply) => {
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
    return this.request(
      'findByReference',
      'GET',
      `/transactions?reference=${encodeURIComponent(reference)}`,
      { auth: 'private', timeoutMs: TIMEOUTS.query },
    ).andThen((reply) => {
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

  /** Firma de integridad: SHA256(reference + amount_in_cents + currency + integrity_key). */
  private signature(request: ChargeRequest): string {
    return createHash('sha256')
      .update(
        `${request.reference}${request.amountInCents}${request.currency}${this.settings.integrityKey}`,
      )
      .digest('hex');
  }

  private request(
    operation: string,
    method: 'GET' | 'POST',
    path: string,
    options: { auth?: 'private'; body?: unknown; timeoutMs: number },
  ): ResultAsync<HttpReply, DomainError> {
    const startedAt = this.now();
    const call = async (): Promise<HttpReply> => {
      const response = await fetch(`${this.settings.apiUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(options.auth === 'private'
            ? { Authorization: `Bearer ${this.settings.privateKey}` }
            : {}),
        },
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: AbortSignal.timeout(options.timeoutMs),
      });
      const text = await response.text();
      let body: unknown = null;
      try {
        body = text ? (JSON.parse(text) as unknown) : null;
      } catch {
        body = null; // p. ej. la página HTML de un 504 de CloudFront
      }
      // Solo operación, método, código y latencia: nunca la URL completa, el cuerpo ni las cabeceras.
      this.logger.log({
        msg: `Pasarela ${operation} → HTTP ${response.status}`,
        event: 'gateway.response',
        operation,
        method,
        status: response.status,
        durationMs: this.now() - startedAt,
      });
      return { status: response.status, body };
    };

    return ResultAsync.fromPromise(call(), (cause) => {
      this.logger.warn({
        msg: `Pasarela sin respuesta en ${operation}`,
        event: 'gateway.unreachable',
        operation,
        method,
        reason: cause instanceof Error ? cause.name : 'unknown',
        durationMs: this.now() - startedAt,
      });
      return paymentGatewayUnavailable();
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

const toAcceptance = (data: unknown): Acceptance | null => {
  if (!isObject(data)) return null;
  const terms = data.presigned_acceptance;
  const personal = data.presigned_personal_data_auth;
  if (!isObject(terms) || !isObject(personal)) return null;
  const acceptance = {
    acceptanceToken: asString(terms.acceptance_token),
    acceptancePermalink: asString(terms.permalink),
    personalAuthToken: asString(personal.acceptance_token),
    personalAuthPermalink: asString(personal.permalink),
  };
  return Object.values(acceptance).every((v) => v !== null)
    ? (acceptance as Acceptance)
    : null;
};

const toStatus = (value: unknown): TransactionStatus =>
  TRANSACTION_STATUSES.find((status) => status === value) ?? 'PENDING';

export const toPaymentResult = (data: unknown): PaymentResult | null => {
  if (!isObject(data)) return null;
  const id = asString(data.id);
  if (!id) return null;
  const method = isObject(data.payment_method) ? data.payment_method : {};
  const extra = isObject(method.extra) ? method.extra : {};
  const brand = asString(extra.brand);
  const lastFour = asString(extra.last_four);
  return {
    gatewayTransactionId: id,
    status: toStatus(data.status),
    statusMessage: asString(data.status_message),
    card: brand && lastFour ? { brand, lastFour } : null,
  };
};

/**
 * Aplana los mensajes de validación de la pasarela, que pueden venir anidados:
 * { payment_method: { messages: { token: ["Formato inválido"] } } } → "payment_method.token: Formato inválido".
 */
export const validationMessages = (body: unknown): string[] => {
  const error = isObject(body) ? body.error : undefined;
  const messages = isObject(error) ? error.messages : undefined;

  const walk = (node: unknown, path: string[]): string[] => {
    if (typeof node === 'string') return [`${path.join('.')}: ${node}`];
    if (Array.isArray(node)) return node.flatMap((item) => walk(item, path));
    if (isObject(node)) {
      return Object.entries(node).flatMap(([key, value]) =>
        walk(value, key === 'messages' ? path : [...path, key]),
      );
    }
    return [];
  };

  const flattened = walk(messages, []);
  return flattened.length > 0
    ? flattened
    : ['La pasarela rechazó los datos del pago.'];
};
