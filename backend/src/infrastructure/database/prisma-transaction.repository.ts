import { Injectable, Logger } from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import type { DomainError } from '../../domain/errors';
import type {
  FinalTransactionStatus,
  Transaction,
} from '../../domain/transaction';
import type { PaymentResult } from '../../domain/payment-gateway';
import type {
  NewTransaction,
  TransactionRepository,
} from '../../domain/repositories';
import { closeTransaction } from './close-transaction';
import { fromPrisma } from './persistence';
import { PrismaService } from './prisma.service';
import { transactionEvents } from './transaction-events';
import { toTransaction, withDelivery } from './transaction.mapper';

/** Adaptador: implementa el puerto TransactionRepository con Prisma y PostgreSQL. */
@Injectable()
export class PrismaTransactionRepository implements TransactionRepository {
  private readonly logger = new Logger(PrismaTransactionRepository.name);
  private readonly events = transactionEvents(this.logger);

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
    )
      .map(toTransaction)
      .map((tx) => {
        this.events.created(tx);
        return tx;
      });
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

  findAwaitingPayment(limit: number): ResultAsync<string[], DomainError> {
    return fromPrisma(
      this.logger,
      'transactions.findAwaitingPayment',
      this.prisma.transaction.findMany({
        where: { status: 'PENDING', paymentStartedAt: { not: null } },
        orderBy: { paymentStartedAt: 'asc' },
        take: limit,
        select: { id: true },
      }),
    ).map((rows) => rows.map((row) => row.id));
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
    ).map(({ count }) => {
      const started = count === 1;
      if (started) {
        this.logger.log({
          msg: 'Cobro reservado',
          event: 'transaction.payment_started',
          transactionId: id,
        });
      } else {
        this.logger.warn({
          msg: 'Cobro ya iniciado por otra petición: no se cobra dos veces',
          event: 'transaction.payment_already_started',
          transactionId: id,
        });
      }
      return started;
    });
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
    )
      .map(toTransaction)
      .map((tx) => {
        this.logger.log({
          msg: 'Cobro registrado en la pasarela',
          event: 'transaction.payment_registered',
          transactionId: tx.id,
          reference: tx.reference,
          gatewayTransactionId: tx.gatewayTransactionId,
        });
        return tx;
      });
  }

  finalize(
    id: string,
    status: FinalTransactionStatus,
    statusMessage: string | null,
  ): ResultAsync<Transaction, DomainError> {
    return fromPrisma(
      this.logger,
      'transactions.finalize',
      this.prisma.$transaction((db) =>
        closeTransaction(db, id, status, statusMessage),
      ),
    ).map((result) => {
      const tx = toTransaction(result.row);
      this.events.closed(tx, status, result);
      return tx;
    });
  }
}
