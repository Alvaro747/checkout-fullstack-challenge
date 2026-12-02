import { Injectable, Logger } from '@nestjs/common';
import type { ResultAsync } from 'neverthrow';
import type { DomainError } from '../../domain/errors';
import type { Delivery } from '../../domain/models';
import type { DeliveryRepository } from '../../domain/ports';
import type { Delivery as DeliveryRow } from '../../generated/prisma/client';
import { fromPrisma } from './persistence';
import { PrismaService } from './prisma.service';

/** Adaptador: implementa el puerto DeliveryRepository con Prisma. */
@Injectable()
export class PrismaDeliveryRepository implements DeliveryRepository {
  private readonly logger = new Logger(PrismaDeliveryRepository.name);

  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): ResultAsync<Delivery | null, DomainError> {
    return fromPrisma(
      this.logger,
      'deliveries.findById',
      this.prisma.delivery.findUnique({ where: { id } }),
    ).map((row) => (row ? toDelivery(row) : null));
  }
}

export const toDelivery = (row: DeliveryRow): Delivery => ({
  id: row.id,
  transactionId: row.transactionId,
  productId: row.productId,
  customerId: row.customerId,
  recipientName: row.recipientName,
  phoneNumber: row.phoneNumber,
  addressLine: row.addressLine,
  city: row.city,
  region: row.region,
  postalCode: row.postalCode,
  status: row.status,
  statusReason: row.statusReason,
});
