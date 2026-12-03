import {
  TRANSACTION_STATUSES,
  TransactionStatus,
} from '../../domain/transaction';
import type {
  Acceptance,
  ChargeRequest,
  PaymentResult,
} from '../../domain/payment-gateway';
import { asString, isObject } from './gateway-json';

/** Traduce las respuestas JSON de la pasarela a tipos del dominio. Devuelven null si no se entienden. */

export const toAcceptance = (data: unknown): Acceptance | null => {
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

/** Cuerpo de POST /transactions de la pasarela (cobro con tarjeta tokenizada). */
export const toChargeBody = (request: ChargeRequest, signature: string) => ({
  amount_in_cents: request.amountInCents,
  currency: request.currency,
  customer_email: request.customerEmail,
  reference: request.reference,
  signature,
  acceptance_token: request.acceptanceToken,
  accept_personal_auth: request.personalAuthToken,
  payment_method: {
    type: 'CARD',
    token: request.cardToken,
    installments: request.installments,
  },
});
