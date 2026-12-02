import { Injectable, Logger } from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import type { DomainError } from '../../domain/errors';
import {
  deliveryOutcome,
  FinalTransactionStatus,
  Transaction,
} from '../../domain/models';
import type {
  NewTransaction,
  PaymentResult,
  TransactionRepository,
} from '../../domain/ports';
import type { Prisma } from '../../generated/prisma/client';
import { toDelivery } from './prisma-delivery.repository';
import { fromPrisma } from './persistence';
import { PrismaService } from './prisma.service';

const withDelivery = { delivery: true } as const;
type TransactionRow = Prisma.TransactionGetPayload<{
  include: typeof withDelivery;
}>;

/** Adaptador: implementa el puerto TransactionRepository con Prisma y PostgreSQL. */
@Injectable()
export class PrismaTransactionRepository implements TransactionRepository {
  private readonly logger = new Logger(PrismaTransactionRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  createPending(data: NewTransaction): ResultAsync<Transaction, DomainError> {
    const { delivery, ...transaction } = data;
    return fromPrisma(
      this.logger,
      'transactions.createPending',
      this.prisma.transaction.create({
        data: {
          ...transaction,
          delivery: {
            create: {
              ...delivery,
              productId: data.productId,
              customerId: data.customerId,
            },
          },
        },
        include: withDelivery,
      }),
    ).map(toTransaction);
  }

  findById(id: string): ResultAsync<Transaction | null, DomainError> {
    return fromPrisma(
      this.logger,
      'transactions.findById',
      this.prisma.transaction.findUnique({
        where: { id },
        include: withDelivery,
      }),
    ).map((row) => (row ? toTransaction(row) : null));
  }

  startPayment(id: string): ResultAsync<boolean, DomainError> {
    // UPDATE condicional: solo una petición puede pasar de "sin cobro" a "cobro iniciado".
    return fromPrisma(
      this.logger,
      'transactions.startPayment',
      this.prisma.transaction.updateMany({
        where: { id, status: 'PENDING', paymentStartedAt: null },
        data: { paymentStartedAt: new Date() },
      }),
    ).map(({ count }) => count === 1);
  }

  savePayment(
    id: string,
    payment: Pick<PaymentResult, 'gatewayTransactionId' | 'card'>,
  ): ResultAsync<Transaction, DomainError> {
    return fromPrisma(
      this.logger,
      'transactions.savePayment',
      this.prisma.transaction.update({
        where: { id },
        data: {
          gatewayTransactionId: payment.gatewayTransactionId,
          ...(payment.card
            ? {
                cardBrand: payment.card.brand,
                cardLastFour: payment.card.lastFour,
              }
            : {}),
        },
        include: withDelivery,
      }),
    ).map(toTransaction);
  }

  finalize(
    id: string,
    status: FinalTransactionStatus,
    statusMessage: string | null,
  ): ResultAsync<Transaction, DomainError> {
    return fromPrisma(
      this.logger,
      'transactions.finalize',
      this.prisma.$transaction(async (db) => {
        // 1. Cierra el estado solo si sigue PENDING. Con dos consultas simultáneas, PostgreSQL
        //    bloquea la fila y la segunda ve count = 0: el cierre es idempotente.
        const closed = await db.transaction.updateMany({
          where: { id, status: 'PENDING' },
          data: { status, statusMessage, finalizedAt: new Date() },
        });
        const current = await db.transaction.findUniqueOrThrow({
          where: { id },
        });
        if (closed.count === 0) {
          return db.transaction.findUniqueOrThrow({
            where: { id },
            include: withDelivery,
          });
        }

        // 2. Si se aprobó, descuenta el stock solo si alcanza (nunca queda negativo).
        let stockReserved = false;
        if (status === 'APPROVED') {
          const reserved = await db.product.updateMany({
            where: { id: current.productId, stock: { gte: current.quantity } },
            data: { stock: { decrement: current.quantity } },
          });
          stockReserved = reserved.count === 1;
          if (!stockReserved) {
            this.logger.warn(
              `Pago aprobado sin stock (${current.reference}): entrega ON_HOLD, requiere reembolso.`,
            );
          }
        }

        // 3. La entrega queda según el resultado.
        const outcome = deliveryOutcome(status, stockReserved);
        await db.delivery.update({
          where: { transactionId: id },
          data: { status: outcome.status, statusReason: outcome.reason },
        });

        return db.transaction.findUniqueOrThrow({
          where: { id },
          include: withDelivery,
        });
      }),
    ).map(toTransaction);
  }
}

/** La fila de la BD no sale de este archivo: el dominio solo ve su propio modelo. */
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
