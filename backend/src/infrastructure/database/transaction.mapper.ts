import type { Transaction } from '../../domain/transaction';
import type { Prisma } from '../../generated/prisma/client';
import { toDelivery } from './delivery.mapper';

/** Las consultas de transacciones siempre traen su entrega. */
export const withDelivery = { delivery: true } as const;

export type TransactionRow = Prisma.TransactionGetPayload<{
  include: typeof withDelivery;
}>;

/** La fila de la BD no sale de la capa de datos: el dominio solo ve su propio modelo. */
export const toTransaction = (row: TransactionRow): Transaction => {
  if (!row.delivery) {
    throw new Error(`La transacción ${row.id} no tiene entrega`);
  }
  return {
    id: row.id,
    reference: row.reference,
    productId: row.productId,
    customerId: row.customerId,
    quantity: row.quantity,
    productAmountInCents: row.productAmountInCents,
    baseFeeInCents: row.baseFeeInCents,
    deliveryFeeInCents: row.deliveryFeeInCents,
    totalAmountInCents: row.totalAmountInCents,
    currency: row.currency,
    status: row.status,
    statusMessage: row.statusMessage,
    gatewayTransactionId: row.gatewayTransactionId,
    paymentStartedAt: row.paymentStartedAt,
    card:
      row.cardBrand && row.cardLastFour
        ? { brand: row.cardBrand, lastFour: row.cardLastFour }
        : null,
    createdAt: row.createdAt,
    finalizedAt: row.finalizedAt,
    delivery: toDelivery(row.delivery),
  };
};
